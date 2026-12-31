// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { currentAccess, keepRecord, keptRecord } from "../MemberPlatform/kept-records";
import { MEMBER_ACCESS_CHANGED } from "../MemberPlatform/member-access-api";
import { WorkspaceProvider, useWorkspace, useWorkAccessKey } from "./WorkspaceContext";
import { directoryFixture } from "./fixtures.test-support";
import { WorkspaceRequestError } from "./repository";
import type { WorkspaceDirectory } from "./types";

const api = vi.hoisted(() => ({ load: vi.fn(), clear: vi.fn(), saveOrder: vi.fn(), saveProject: vi.fn() }));
vi.mock("./repository", async importOriginal => ({
  ...await importOriginal<typeof import("./repository")>(),
  workspaceRepository: async () => ({ load: api.load, saveSpaceOrder: api.saveOrder, saveProject: api.saveProject }),
}));
vi.mock("../ProjectManagement/repository", () => ({
  clearProjectWorkspaceCache: api.clear,
  projectRepository: async () => ({ load: async () => ({}) }),
}));

let container: HTMLDivElement;
let root: Root;
let current: ReturnType<typeof useWorkspace>;
function VisibleProjects() {
  current = useWorkspace();
  const data = current?.data;
  return <div>{data?.projects.map(project => project.name).join(", ") ?? "No directory"}</div>;
}
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  api.load.mockReset();
  api.saveProject.mockReset();
  api.clear.mockClear();
  container = document.createElement("div");
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
function show() {
  return act(async () => root.render(<MemoryRouter><WorkspaceProvider><VisibleProjects /></WorkspaceProvider></MemoryRouter>));
}

it("discards an older directory read when access changes and clears the cached project list", async () => {
  const previous = directoryFixture();
  let finish!: (data: WorkspaceDirectory) => void;
  const delayed = new Promise<WorkspaceDirectory>(resolve => { finish = resolve; });
  api.load.mockResolvedValueOnce(previous).mockReturnValueOnce(delayed)
    .mockResolvedValueOnce({ ...previous, projects: [], projectAccess: false });
  await show();
  expect(container.textContent).toContain(previous.projects[0].name);
  await act(async () => { window.dispatchEvent(new Event("focus")); });
  await act(async () => { window.dispatchEvent(new Event(MEMBER_ACCESS_CHANGED)); });
  expect(container.textContent).not.toContain(previous.projects[0].name);
  expect(api.clear).toHaveBeenCalled();
  await act(async () => finish(previous));
  expect(container.textContent).not.toContain(previous.projects[0].name);
});

it("drops directory and project data after a denied refresh and can recover on focus", async () => {
  const previous = directoryFixture();
  api.load.mockResolvedValueOnce(previous).mockRejectedValueOnce(new WorkspaceRequestError("Denied", 403))
    .mockResolvedValueOnce(previous);
  await show();
  await act(async () => { window.dispatchEvent(new Event("focus")); });
  expect(container.textContent).toBe("No directory");
  expect(api.clear).toHaveBeenCalled();
  await act(async () => { window.dispatchEvent(new Event("focus")); });
  expect(container.textContent).toContain(previous.projects[0].name);
});

it("keeps page records on an ordinary refresh and drops them when the member can see less", async () => {
  const previous = directoryFixture();
  api.load.mockResolvedValueOnce(previous).mockResolvedValueOnce(structuredClone(previous)).mockResolvedValueOnce({ ...previous, projects: previous.projects.slice(1) });
  await show();
  keepRecord("schedule", "Kept", currentAccess());
  await act(async () => { window.dispatchEvent(new Event("focus")); });
  expect(keptRecord("schedule")).toBe("Kept");
  await act(async () => { window.dispatchEvent(new Event("focus")); });
  expect(keptRecord("schedule")).toBeUndefined();
  keepRecord("schedule", "Kept", currentAccess());
  await act(async () => { window.dispatchEvent(new Event(MEMBER_ACCESS_CHANGED)); });
  expect(keptRecord("schedule")).toBeUndefined();
});

it("removes denied project data while rechecking permissions and recovers on refresh", async () => {
  const previous = directoryFixture();
  const project = previous.projects[0];
  let finish!: (data: WorkspaceDirectory) => void;
  const checking = new Promise<WorkspaceDirectory>(resolve => { finish = resolve; });
  api.load.mockResolvedValueOnce(previous).mockReturnValueOnce(checking).mockResolvedValueOnce(previous);
  api.saveProject.mockRejectedValueOnce(new WorkspaceRequestError("Denied", 403));
  let workspace!: NonNullable<ReturnType<typeof useWorkspace>>;
  function Editor() {
    workspace = useWorkspace()!;
    return <VisibleProjects />;
  }
  await act(async () => root.render(<MemoryRouter><WorkspaceProvider><Editor /></WorkspaceProvider></MemoryRouter>));
  expect(container.textContent).toContain(project.name);
  await act(async () => {
    await expect(workspace.saveProject({
      action: "save_project", id: project.id, expectedRevision: project.revision, project,
    })).rejects.toMatchObject({ status: 403 });
  });
  expect(container.textContent).toBe("No directory");
  await act(async () => finish({ ...previous, projectAccess: false, projects: [] }));
  expect(container.textContent).not.toContain(project.name);
  await act(async () => workspace.refresh());
  expect(container.textContent).toContain(project.name);
});

function Draft({ path, data }: { path: string; data: WorkspaceDirectory }) {
  const key = useWorkAccessKey(path, data);
  return <input key={key} defaultValue="" />;
}

it("retains drafts for additions but discards work on partial revocation or rollover", () => {
  const data = directoryFixture();
  const fewer = { ...data, projects: data.projects.slice(1) };
  const edited = { ...data, projects: data.projects.map(project => ({ ...project, name: "New title" })) };
  for (const path of ["/tasks", "/tasks/id", "/projects/id", "/season-overview", "/business/tasks", "/production/tasks", "/business/partner-deliverables", "/finance/tasks", "/departments/finance/tasks", "/finance/purchases", "/members/id/assigned", "/profile"]) {
    function showDraft(directory: WorkspaceDirectory) {
      act(() => root.render(<Draft path={path} data={directory} />));
      return container.querySelector("input")!;
    }
    showDraft(fewer).value = "draft";
    expect(showDraft(data).value).toBe("draft");
    expect(showDraft(edited).value).toBe("draft");
    expect(showDraft(fewer).value).toBe(path === "/profile" ? "draft" : "");
    showDraft(fewer).value = "draft";
    expect(showDraft({ ...fewer, season: "S28" }).value).toBe(path === "/profile" ? "draft" : "");
  }
});

it("discards independent task responses on season rollover even with no visible projects or teams", () => {
  const empty = { ...directoryFixture(), projects: [], departments: [] };
  act(() => root.render(<Draft path="/tasks" data={{ ...empty, season: "S27" }} />));
  container.querySelector("input")!.value = "draft";
  act(() => root.render(<Draft path="/tasks" data={{ ...empty, season: "S28" }} />));
  expect(container.querySelector("input")!.value).toBe("");
});

it("does not restore a denied directory from a late sidebar preference save", async () => {
  const previous = directoryFixture();
  let finish!: (data: WorkspaceDirectory) => void;
  api.saveOrder.mockReturnValueOnce(new Promise<WorkspaceDirectory>(resolve => { finish = resolve; }));
  api.load.mockResolvedValueOnce(previous).mockRejectedValueOnce(new WorkspaceRequestError("Denied", 403));
  await show();
  const saving = current!.saveSpaceOrder(["finance"]);
  await act(async () => { window.dispatchEvent(new Event(MEMBER_ACCESS_CHANGED)); });
  await act(async () => { finish(previous); await saving; });
  expect(container.textContent).toBe("No directory");
});


it("rechecks directory permissions on focus even immediately after a successful read", async () => {
  const previous = directoryFixture();
  api.load.mockResolvedValueOnce(previous).mockResolvedValueOnce({ ...previous, projects: [], projectAccess: false }).mockResolvedValue(previous);
  await show();
  expect(container.textContent).toContain(previous.projects[0].name);
  await act(async () => window.dispatchEvent(new Event("focus")));
  expect(api.load).toHaveBeenCalledTimes(2);
  expect(container.textContent).not.toContain(previous.projects[0].name);
  expect(api.clear).toHaveBeenCalled();
  await act(async () => window.dispatchEvent(new Event("helix-workspace-updated")));
  expect(api.load).toHaveBeenCalledTimes(3);
  expect(container.textContent).toContain(previous.projects[0].name);
});
