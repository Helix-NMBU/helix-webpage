// @vitest-environment happy-dom
import { act, type ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { initialLocalWorkspace } from "../ProjectManagement/local-repository";
import { ProjectRequestError } from "../ProjectManagement/repository";
import type { ProjectWorkspace } from "../ProjectManagement/types";
import { directoryFixture } from "./fixtures.test-support";
import type { ProjectTaskList } from "./ProjectTaskList";
import ModuleTasksPage from "./ModuleTasksPage";

const api = vi.hoisted(() => ({ load: vi.fn(), index: vi.fn(), mutate: vi.fn(), refresh: vi.fn(), notify: vi.fn() }));
let directory = directoryFixture();
vi.mock("../Bom/repository", () => ({ bomProjectRepository: () => ({ index: api.index }) }));
vi.mock("./WorkspaceContext", () => ({ useWorkspace: () => ({ data: directory, refresh: api.refresh }) }));
vi.mock("../MemberPlatform/MemberNotifications", () => ({ useNotify: () => api.notify }));
vi.mock("../ProjectManagement/repository", async original => ({
  ...await original<typeof import("../ProjectManagement/repository")>(),
  projectRepository: async () => ({ load: api.load, mutate: api.mutate }),
}));
vi.mock("./ProjectTaskList", () => ({
  ProjectTaskList: ({ tasks, onStatusChange, renderReference }: ComponentProps<typeof ProjectTaskList>) =>
    tasks.map(task => <div key={task.id}>
      <button onClick={() => void onStatusChange(task, "done", "")}>{task.title}</button>
      {renderReference?.(task)}
    </div>),
}));

let container: HTMLDivElement;
let root: Root;
const work = initialLocalWorkspace();
const title = work.tasks[0].title;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  directory = directoryFixture();
  api.load.mockReset().mockResolvedValue(work);
  api.mutate.mockReset();
  api.index.mockReset();
  api.refresh.mockReset();
  api.notify.mockReset();
  container = document.createElement("div");
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
});
function show() {
  return act(async () => root.render(<MemoryRouter initialEntries={["/production/tasks"]}><Routes>
    <Route path="/production/tasks" element={<ModuleTasksPage moduleKey="production" />} />
    <Route path="/projects" element={<p>Workspace</p>} />
  </Routes></MemoryRouter>));
}

it("checks the directory before loading and stops on a denied task read", async () => {
  api.load.mockRejectedValue(new ProjectRequestError("Denied", 403));
  await show();
  expect(container.textContent).toBe("Workspace");
  expect(api.load).toHaveBeenCalledTimes(1);
  expect(api.notify).toHaveBeenCalledTimes(1);
  expect(api.refresh).toHaveBeenCalledTimes(1);
});

it("does not request protected work when a direct visitor lacks project access", async () => {
  directory.projectAccess = false;
  await show();
  expect(container.textContent).toBe("Workspace");
  expect(api.load).not.toHaveBeenCalled();
});

it("retries a failed read and ignores an older response after revocation", async () => {
  api.load.mockRejectedValueOnce(new Error("Offline"));
  await show();
  expect(container.textContent).toBe("Try again");
  await act(async () => container.querySelector("button")!.click());
  expect(api.refresh).toHaveBeenCalled();
  directory = directoryFixture();
  await show();
  expect(container.textContent).toContain(title);
  let finish!: (data: ProjectWorkspace) => void;
  api.load.mockReturnValueOnce(new Promise<ProjectWorkspace>(resolve => { finish = resolve; }));
  directory = directoryFixture();
  await show();
  directory = { ...directory, projectAccess: false };
  await show();
  await act(async () => finish(work));
  expect(container.textContent).toBe("Workspace");
});

it("invalidates stale changes and refreshes without resubmitting the edit", async () => {
  api.mutate.mockRejectedValueOnce(new ProjectRequestError("Changed", 409));
  await show();
  api.load.mockResolvedValue({ ...work, projects: [] });
  await act(async () => container.querySelector("button")!.click());
  expect(api.mutate).toHaveBeenCalledWith(expect.objectContaining({ expectedRevision: work.tasks[0].revision }));
  expect(api.mutate).toHaveBeenCalledTimes(1);
  expect(api.refresh).toHaveBeenCalled();
  expect(container.textContent).not.toContain(title);
});

it("retries a transient error by reading current work without replaying a stale mutation", async () => {
  api.mutate.mockRejectedValueOnce(new ProjectRequestError("Offline", 503));
  await show();
  await act(async () => container.querySelector("button")!.click());
  expect(api.notify).toHaveBeenCalledWith("Could not update task", "Offline", expect.objectContaining({
    action: expect.objectContaining({ label: "Reload tasks" }),
  }));
  api.load.mockResolvedValue({ ...work, projects: [] });
  await act(async () => api.notify.mock.calls[0][2].action.onClick());
  expect(api.mutate).toHaveBeenCalledOnce();
  expect(container.textContent).not.toContain(title);
});

it("waits for the in-flight write on ordinary refresh and drops a project moved out of scope", async () => {
  let finish!: (data: ProjectWorkspace) => void;
  api.mutate.mockReturnValueOnce(new Promise<ProjectWorkspace>(resolve => { finish = resolve; }));
  await show();
  await act(async () => container.querySelector("button")!.click());
  directory = { ...directory, projects: [] };
  await show();
  expect(container.textContent).not.toContain(title);
  expect(api.load).toHaveBeenCalledTimes(1);
  await act(async () => finish(work));
  expect(container.textContent).not.toContain(title);
});

it("shows only current authorized revisions, clears them on access loss and ignores a late response", async () => {
  directory.season = work.season;
  const task = { ...work.tasks[0], taskType: "manufacturing" as const };
  api.load.mockResolvedValue({ ...work, tasks: [task] });
  const index = { season: work.season, viewerId: work.viewerId, projects: [{ id: task.projectId, tasks: [{
    id: task.id, revisions: [
      { id: "A", partNumber: "S27", revision: "A", name: "Bracket", drawingUrl: "https://example.invalid/A" },
      { id: "B", partNumber: "S27", revision: "B", name: "Bracket", drawingUrl: "https://user@example.invalid/B" },
    ],
  }] }] };
  api.index.mockResolvedValueOnce({ ...index, viewerId: "other" });
  await show();
  expect(container.textContent).not.toContain("Bracket");
  directory = { ...directory };
  api.index.mockResolvedValueOnce({ ...index, season: "S28" });
  await show();
  expect(container.textContent).not.toContain("Bracket");
  directory = { ...directory };
  api.index.mockResolvedValueOnce(index);
  await show();
  expect(container.querySelectorAll("a")).toHaveLength(1);
  expect(container.textContent).toContain("No drawing linked");
  let finish!: (data: typeof index) => void;
  api.index.mockReturnValueOnce(new Promise<typeof index>(resolve => { finish = resolve; }));
  directory = { ...directory };
  await show();
  expect(container.textContent).not.toContain("Bracket");
  directory = { ...directory, canManageProjects: false, departments: [] };
  await show();
  await act(async () => finish(index));
  expect(container.textContent).toContain(title);
  expect(container.textContent).not.toContain("Bracket");
  expect(api.index).toHaveBeenCalledTimes(4);
});

it("offers a drawing retry, then clears the workspace when the server denies access", async () => {
  directory.season = work.season;
  api.load.mockResolvedValue({ ...work, tasks: [{ ...work.tasks[0], taskType: "manufacturing" }] });
  api.index.mockRejectedValueOnce(new Error("Offline")).mockRejectedValueOnce(new ProjectRequestError("Denied", 403));
  await show();
  expect(container.textContent).not.toContain("No revision linked");
  expect(api.notify).toHaveBeenCalledWith("Could not load task drawings", expect.any(String), expect.objectContaining({ variant: "error" }));
  await act(async () => api.notify.mock.calls[0][2].action.onClick());
  expect(container.textContent).toBe("Workspace");
  expect(api.refresh).toHaveBeenCalledOnce();
});
