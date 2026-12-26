// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from "vitest";
import { clearProjectWorkspaceCache, projectRepository } from "../ProjectManagement/repository";
import { progressCounts } from "../ProjectManagement/progress";
import { memberSessionToken } from "../MemberCV/session";
import { MEMBER_ACCESS_CHANGED, saveFeatureToggle } from "./member-access-api";
import { submitMemberFeedback } from "./member-feedback";

vi.mock("../MemberCV/session", () => ({ memberSessionToken: vi.fn(async () => "verified"), memberLoadFailure: vi.fn() }));
const report = { submissionId: crypto.randomUUID(), type: "bug" as const, title: " Bug ", description: " Example " };

afterEach(() => {
  vi.useRealTimers();
  clearProjectWorkspaceCache();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  localStorage.clear();
});

it("uses only the authenticated workspace action and treats missing receipts as uncertain", async () => {
  const request = vi.fn()
    .mockRejectedValueOnce(new Error("Offline"))
    .mockResolvedValueOnce(Response.json({}))
    .mockResolvedValueOnce(Response.json({ code: "feedback_unavailable" }, { status: 503 }))
    .mockResolvedValueOnce(Response.json({ submissionId: report.submissionId }));
  vi.stubGlobal("fetch", request);
  for (const status of [0, 0, 503]) await expect(submitMemberFeedback(report)).rejects.toMatchObject({ status });
  expect(await submitMemberFeedback(report)).toEqual({ submissionId: report.submissionId });
  for (const [url, init] of request.mock.calls) {
    expect(url).toBe("/api/member-login?__module=workspace");
    expect(init).toMatchObject({ cache: "no-store", referrerPolicy: "no-referrer", method: "POST", headers: { Authorization: "Bearer verified" } });
    expect(JSON.parse(init.body)).toEqual({ action: "submit_member_feedback", ...report, title: "Bug", description: "Example" });
  }
});

it.each([false, true])("refreshes access when feedback is disabled (local mode: %s)", async local => {
  const request = vi.fn(async () => Response.json({}, { status: 403 }));
  vi.stubGlobal("fetch", request);
  if (local) {
    vi.stubEnv("DEV", true);
    vi.stubEnv("MODE", "member-local");
    await saveFeatureToggle({ current: null }, "feedback", false);
  }
  const refresh = vi.fn();
  window.addEventListener(MEMBER_ACCESS_CHANGED, refresh, { once: true });
  await expect(submitMemberFeedback(report)).rejects.toMatchObject({ status: 403 });
  expect(refresh).toHaveBeenCalledOnce();
  expect(request).toHaveBeenCalledTimes(local ? 0 : 1);
});

it.each(["token", "request", "receipt"])("bounds a stalled %s and ignores a late result", async stage => {
  vi.useFakeTimers();
  let release!: () => void;
  const stall = new Promise<void>(resolve => { release = resolve; });
  if (stage === "token") vi.mocked(memberSessionToken).mockImplementationOnce(async () => {
    await stall;
    return "late-token";
  });
  const request = vi.fn(async (_url: string, _options: RequestInit) => {
    if (stage === "request") await stall;
    return { ok: true, status: 200, json: async () => {
      if (stage === "receipt") await stall;
      return { submissionId: report.submissionId };
    } };
  });
  vi.stubGlobal("fetch", request);
  const failed = vi.fn();
  const pending = submitMemberFeedback(report).catch(failed);
  await vi.advanceTimersByTimeAsync(15000);
  expect(failed).toHaveBeenCalledWith(expect.objectContaining({ status: 0 }));
  if (stage !== "token") expect(request.mock.calls[0][1].signal?.aborted).toBe(true);
  release();
  await pending;
  await vi.advanceTimersByTimeAsync(0);
  expect(request).toHaveBeenCalledTimes(stage === "token" ? 0 : 1);
  expect(await submitMemberFeedback(report)).toEqual({ submissionId: report.submissionId });
  expect(vi.getTimerCount()).toBe(0);
});

it("keeps local receipts and tasks through reload and triage without granting the reporter project access", async () => {
  vi.stubEnv("DEV", true);
  vi.stubEnv("MODE", "member-local");
  const request = vi.fn();
  vi.stubGlobal("fetch", request);
  localStorage.setItem("helix-member-local-profile-v1", "project_member");
  const repo = await projectRepository();
  await repo.load();
  await Promise.all([submitMemberFeedback(report), submitMemberFeedback(report)]);
  await expect(submitMemberFeedback({ ...report, title: "Changed" })).rejects.toMatchObject({ status: 409 });
  const restricted = await repo.load();
  expect(restricted).not.toHaveProperty("feedbackReceipts");
  expect(restricted.tasks.some(t => t.title === "[Bug] Bug")).toBe(false);

  localStorage.setItem("helix-member-local-profile-v1", "default");
  clearProjectWorkspaceCache();
  const loaded = await (await projectRepository()).load();
  const reports = loaded.tasks.filter(t => t.title === "[Bug] Bug");
  expect(reports).toHaveLength(1);
  const task = reports[0];
  expect(task).toMatchObject({ creatorId: restricted.viewerId, description: "Example", status: "backlog", assigneeIds: [] });
  expect(loaded.projects.find(p => p.id === task.projectId)?.departments).toEqual(["Software & Autonomous"]);
  expect(loaded.progressEvents.filter(e => e.taskId === task.id)).toHaveLength(1);
  expect(progressCounts(reports)).toEqual({ scope: 1, started: 0, completed: 0 });
  await repo.mutate({ action: "set_status", id: task.id, expectedRevision: 1, status: "todo", blockedReason: "" });
  await submitMemberFeedback(report);
  expect((await repo.load()).tasks.filter(t => t.title === "[Bug] Bug")).toMatchObject([{ status: "todo" }]);
  expect(request).not.toHaveBeenCalled();
});

it("retains feedback receipts through position edits and local scenario setup", async () => {
  vi.stubEnv("DEV", true);
  vi.stubEnv("MODE", "member-local");
  await submitMemberFeedback(report);
  const { createLocalWorkspaceRepository } = await import("../Workspace/local-repository");
  const directory = createLocalWorkspaceRepository();
  const data = await directory.load();
  const member = data.members.find(item => item.id === data.viewerId)!;
  await directory.saveMember({
    action: "save_member", id: member.id, name: member.name, helixRole: "Engineer",
    expectedRevision: member.revision,
    departments: data.departments.map(d => ({
      id: d.id, revision: d.revision, member: d.memberIds.includes(member.id), lead: d.leadId === member.id,
    })),
  });
  expect((await directory.load()).members.find(item => item.id === member.id)?.helixRole).toBe("Engineer");
  await submitMemberFeedback(report);
  const second = { ...report, submissionId: crypto.randomUUID(), title: "Second" };
  await submitMemberFeedback(second);

  localStorage.setItem("helix-member-local-profile-v1", "platform_tester");
  const { prepareLocalPlatformScenario } = await import("./local-platform-scenario");
  await prepareLocalPlatformScenario();
  await submitMemberFeedback(report);
  await submitMemberFeedback(second);
  await submitMemberFeedback({ ...report, submissionId: crypto.randomUUID(), title: "Third" });
  const loaded = await (await projectRepository()).load();
  expect(loaded).not.toHaveProperty("feedbackReceipts");
  expect(loaded.tasks.filter(t => t.title.startsWith("[Bug] ")).map(t => t.title).sort())
    .toEqual(["[Bug] Bug", "[Bug] Second", "[Bug] Third"]);
});
