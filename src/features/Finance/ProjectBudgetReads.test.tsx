// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MEMBER_ACCESS_CHANGED } from "../MemberPlatform/member-access-api";
import { ProjectBudgetWidget } from "../Workspace/ProjectBudgetWidget";
import { ProjectBudgetsPanel } from "./ProjectBudgetsPanel";
import { APPROVED_MEMBER_BUDGET_CAPABILITIES as capabilities } from "./project-budget-member-view";
import { createProjectBudgetRepository } from "./project-budget-repository";

const session = vi.hoisted(() => ({ owner: "member", token: "token", notify: vi.fn() }));
vi.mock("../MemberPlatform/MemberNotifications", () => ({ useNotify: () => session.notify }));
vi.mock("../MemberCV/session", () => ({
  memberSessionToken: async (owner: { current: string | null }) => {
    owner.current ??= session.owner;
    return session.token;
  },
  watchMemberSession: () => () => undefined,
}));

const project = { projectId: "project" };
const summary = {
  ...project, id: "budget", projectName: "Chassis", seasonId: "season", seasonCode: "S27",
  responsibleDepartmentId: "department", responsibleDepartmentName: "Mechanical & Production",
  revision: 1, approvedVersionId: "approved", approvedTotalNok: "12000.00", actualNok: "500.00",
  unbudgetedNok: "0.00", pendingVersionId: null, pendingStage: null, pendingTotalNok: null, capabilities,
};
const workspace = { viewVersion: 1, scopes: [], budgets: [summary] };
const detail = {
  ...summary, pendingVersion: null, decisions: [], historyVersions: [],
  approvedVersion: { id: "approved", status: "approved", totalNok: "12000.00", entries: [] },
};
let root: Root, container: HTMLDivElement;
beforeEach(() => {
  session.owner = "member";
  session.token = "token";
  session.notify.mockClear();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function renderPair() {
  await act(async () => root.render(<MemoryRouter>
    <ProjectBudgetsPanel {...project} />
    <ProjectBudgetWidget {...project} viewerId="member" />
  </MemoryRouter>));
}

it("sends one summary and one authorized detail per visible refresh, with no settled response reuse", async () => {
  vi.useFakeTimers();
  const requests: string[] = [];
  vi.stubGlobal("fetch", async (url: string) => {
    requests.push(url);
    await new Promise(resolve => window.setTimeout(resolve, 5));
    return Response.json(url.includes("action=projectBudgets") ? workspace : detail);
  });
  await renderPair();
  for (const event of ["mount", "focus", "storage", "helix-workspace-updated", "poll"]) {
    await act(async () => {
      if (event === "poll") await vi.advanceTimersByTimeAsync(30_000);
      else if (event !== "mount") window.dispatchEvent(new Event(event));
      await vi.advanceTimersByTimeAsync(20);
    });
    expect(requests.splice(0)).toEqual([
      "/api/finance?action=projectBudgets&projectId=project",
      "/api/finance?action=projectBudget&projectBudgetId=budget",
    ]);
    expect(container.textContent).toContain("NOK 12\u00a0000,00");
    expect(session.notify).not.toHaveBeenCalled();
  }
  for (const key of ["helix-member-view-preferences:member:/projects/existing", "helix-app-visits:member:gmail",
    "helix-profile-preferences:member", "helix-member-theme", "helix-member-language-v1:member",
    "helix-member-local-space-access-v1", null]) {
    await act(async () => {
      window.dispatchEvent(new StorageEvent("storage", { key }));
      await vi.advanceTimersByTimeAsync(20);
    });
    expect(requests.splice(0), key ?? "storage cleared").toHaveLength(key === null || key === "helix-member-local-space-access-v1" ? 2 : 0);
  }
});

it("clears both views and supersedes a pending read on grant loss, even if the old response arrives late", async () => {
  let finish!: (response: Response) => void;
  const old = new Promise<Response>(resolve => { finish = resolve; });
  const fetcher = vi.fn().mockResolvedValueOnce(Response.json(workspace))
    .mockResolvedValueOnce(Response.json(detail))
    .mockReturnValueOnce(old)
    .mockResolvedValueOnce(Response.json({ error: "Revoked" }, { status: 403 }));
  vi.stubGlobal("fetch", fetcher);
  await renderPair();
  expect(container.textContent).toContain("NOK 12\u00a0000,00");
  await act(async () => window.dispatchEvent(new Event("focus")));
  await act(async () => window.dispatchEvent(new Event(MEMBER_ACCESS_CHANGED)));
  expect(fetcher.mock.calls[2][1].signal.aborted).toBe(true);
  await act(async () => finish(Response.json(workspace)));
  expect(fetcher).toHaveBeenCalledTimes(4);
  expect(container.textContent).not.toContain("12,000.00");
  expect(container.textContent).toContain("Budget access required");
});

it("lets one view time out without cancelling the other reader", async () => {
  let finish!: (response: Response) => void;
  const fetcher = vi.fn().mockReturnValue(new Promise<Response>(resolve => { finish = resolve; }));
  vi.stubGlobal("fetch", fetcher);
  const controller = new AbortController();
  const widget = createProjectBudgetRepository().load(project, controller.signal);
  const panel = createProjectBudgetRepository().load(project, new AbortController().signal);
  await vi.waitFor(() => expect(fetcher).toHaveBeenCalledOnce());
  controller.abort();
  await expect(widget).rejects.toMatchObject({ name: "AbortError" });
  expect(fetcher.mock.calls[0][1].signal.aborted).toBe(false);
  finish(Response.json(workspace));
  await expect(panel).resolves.toEqual(workspace);
});

it("isolates project, department, owner and token, including concurrent requests", async () => {
  const fetcher = vi.fn(async () => Response.json(workspace));
  vi.stubGlobal("fetch", fetcher);
  const first = createProjectBudgetRepository();
  const requests = [first.load(project), first.load({ projectId: "other" }), first.load({ ...project, departmentId: "department" })];
  session.owner = "other-member";
  requests.push(createProjectBudgetRepository().load(project));
  session.token = "renewed";
  requests.push(createProjectBudgetRepository().load(project));
  await Promise.all(requests);
  expect(fetcher).toHaveBeenCalledTimes(5);
});

it("starts a fresh summary after a successful write and never reuses a denied response", async () => {
  let finish!: (response: Response) => void;
  const old = new Promise<Response>(resolve => { finish = resolve; });
  const fetcher = vi.fn().mockReturnValueOnce(old)
    .mockResolvedValueOnce(Response.json({ ok: true, id: "budget", revision: 2, viewVersion: 2 }))
    .mockResolvedValueOnce(Response.json({ error: "Revoked" }, { status: 403 }))
    .mockResolvedValueOnce(Response.json({ ...workspace, viewVersion: 3 }));
  vi.stubGlobal("fetch", fetcher);
  const panel = createProjectBudgetRepository();
  const previous = panel.load(project);
  await panel.mutate({
    action: "submitProjectBudget", projectBudgetId: "budget",
    expectedRevision: 1, requestId: crypto.randomUUID(),
  });
  await expect(panel.load(project)).rejects.toMatchObject({ status: 403 });
  finish(Response.json(workspace));
  await previous;
  await expect(panel.load(project)).resolves.toMatchObject({ viewVersion: 3 });
  expect(fetcher).toHaveBeenCalledTimes(4);
});
