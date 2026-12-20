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

const api = vi.hoisted(() => ({ load: vi.fn(), mutate: vi.fn(), refresh: vi.fn(), notify: vi.fn() }));
let directory = directoryFixture();
vi.mock("./WorkspaceContext", () => ({ useWorkspace: () => ({ data: directory, refresh: api.refresh }) }));
vi.mock("../MemberPlatform/MemberNotifications", () => ({ useNotify: () => api.notify }));
vi.mock("../ProjectManagement/repository", async original => ({
  ...await original<typeof import("../ProjectManagement/repository")>(),
  projectRepository: async () => ({ load: api.load, mutate: api.mutate }),
}));
vi.mock("./ProjectTaskList", () => ({
  ProjectTaskList: ({ tasks, onStatusChange }: ComponentProps<typeof ProjectTaskList>) =>
    tasks.map(task => <button key={task.id} onClick={() => void onStatusChange(task, "done", "")}>{task.title}</button>),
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
