// @vitest-environment happy-dom
import { act, type ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { TooltipProvider } from "@libs/components/ui/tooltip";
import { initialLocalWorkspace } from "../ProjectManagement/local-repository";
import { ProjectRequestError } from "../ProjectManagement/repository";
import type { ProjectWorkspace } from "../ProjectManagement/types";
import { DepartmentTasksPage } from "./DepartmentViews";
import { MembersPage } from "./MembersPage";
import MemberProfile from "./MemberProfile";
import { directoryFixture } from "./fixtures.test-support";
import type { ProjectTaskList } from "./ProjectTaskList";
import type { ProfileIssues } from "./ProfileWork";

const api = vi.hoisted(() => ({
  load: vi.fn(), mutate: vi.fn(), clear: vi.fn(), refresh: vi.fn(), notify: vi.fn(), access: vi.fn(),
}));
const work = initialLocalWorkspace();
let directory = directoryFixture();
vi.mock("./WorkspaceContext", () => ({ useWorkspace: () => ({ data: directory, refresh: api.refresh }) }));
vi.mock("../MemberPlatform/MemberNotifications", () => ({ useNotify: () => api.notify }));
vi.mock("../MemberPlatform/MemberFeatureAccess", () => ({
  useMemberFeatureAccess: () => ({ authUserId: "owner", canAccess: () => true }),
}));
vi.mock("../MemberPlatform/member-access-api", () => ({ getAccessDirectory: api.access }));
vi.mock("../ProjectManagement/repository", async original => ({
  ...await original<typeof import("../ProjectManagement/repository")>(),
  clearProjectWorkspaceCache: api.clear,
  projectRepository: async () => ({ load: api.load, mutate: api.mutate }),
}));
vi.mock("./ProjectTaskList", () => ({
  ProjectTaskList: ({ tasks, onStatusChange }: ComponentProps<typeof ProjectTaskList>) =>
    tasks.map(task => <button key={task.id} onClick={() => void onStatusChange(task, "done", "")}>{task.title}</button>),
}));
vi.mock("./ProfileWork", () => ({
  ProfileIssues: ({ tasks, save }: ComponentProps<typeof ProfileIssues>) =>
    <><input aria-label="Task draft" />{tasks.map(task => <button key={task.id} onClick={() => void save({
      action: "set_status", id: task.id, expectedRevision: task.revision, status: "done", blockedReason: "",
    })}>{task.title}</button>)}</>,
}));

let container: HTMLDivElement;
let root: Root;
const task = work.tasks[0];
const team = "/departments/mechanical-and-production/tasks";
const profile = "/members/" + work.viewerId;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  directory = { ...directoryFixture(), season: work.season };
  vi.resetAllMocks();
  api.load.mockResolvedValue(work);
  api.access.mockResolvedValue({ members: directory.members.map(({ id }) => ({ id, spaceKeys: [], roleKeys: [] })) });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});
function show(path: string) {
  return act(async () => root.render(<TooltipProvider><MemoryRouter initialEntries={[path]}><Routes>
    <Route path="/departments/:departmentId/tasks" element={<DepartmentTasksPage />} />
    <Route path="/members/:memberId" element={<MemberProfile />} />
    <Route path="/members" element={<MembersPage />} />
    <Route path="/departments" element={<p>Departments</p>} />
    <Route path="/login" element={<p>Sign in</p>} />
  </Routes></MemoryRouter></TooltipProvider>));
}
function saveTask() {
  const button = [...container.querySelectorAll("button")].find(row => row.textContent === task.title);
  expect(button).toBeDefined();
  return act(async () => button!.click());
}

it.each([401, 403, 404])("discards the team task snapshot after a rejected mutation (%i)", async status => {
  api.mutate.mockRejectedValueOnce(new ProjectRequestError("Denied", status));
  await show(team);
  await saveTask();
  expect(api.clear).toHaveBeenCalledTimes(1);
  expect(api.refresh).toHaveBeenCalledTimes(status === 401 ? 0 : 1);
  expect(container.textContent).toBe(status === 401 ? "Sign in" : "Departments");
  expect(api.mutate).toHaveBeenCalledTimes(1);
});

it("keeps a failed network edit recoverable without resubmitting it", async () => {
  api.mutate.mockRejectedValueOnce(new Error("Offline"));
  await show(team);
  await saveTask();
  expect(container.textContent).toContain(task.title);
  expect(api.mutate).toHaveBeenCalledTimes(1);
  expect(api.notify).toHaveBeenCalledWith("Could not update task", "Offline", expect.objectContaining({ variant: "error" }));
  await act(async () => api.notify.mock.calls[0][2].action.onClick());
  expect(api.load).toHaveBeenCalledTimes(2);
  expect(api.mutate).toHaveBeenCalledTimes(1);
});

it("preserves a profile task draft when another project becomes visible", async () => {
  await show(profile);
  const draft = () => container.querySelector<HTMLInputElement>('[aria-label="Task draft"]')!;
  draft().value = "Check the new drawings";
  directory = { ...directory, projects: [...directory.projects, { ...directory.projects[0], id: "another" }] };
  await show(profile);
  expect(draft().value).toBe("Check the new drawings");
  expect(api.load).toHaveBeenCalledTimes(1);
});

it.each(["viewer", "season", "projects", "grant"])("drops stale profile work when the %s changes", async change => {
  await show(profile);
  expect(container.textContent).toContain(task.title);
  if (change === "viewer") directory = { ...directory, viewerId: "new-viewer" };
  if (change === "season") directory = { ...directory, season: "S28" };
  if (change === "projects") directory = { ...directory, projects: directory.projects.filter(project => project.id !== task.projectId) };
  if (change === "grant") directory = { ...directory, projectAccess: false };
  await show(profile);
  expect(container.textContent).not.toContain(task.title);
});

it.each(["load", "mutate"] as const)("ignores a late profile %s after project visibility changes", async operation => {
  let resolve!: (work: ProjectWorkspace) => void;
  api[operation].mockReturnValueOnce(new Promise<ProjectWorkspace>(finish => { resolve = finish; }));
  await show(profile);
  if (operation === "mutate") await saveTask();
  directory = { ...directory, projects: [] };
  await show(profile);
  await act(async () => resolve(work));
  expect(container.textContent).not.toContain(task.title);
  expect(api.notify).not.toHaveBeenCalled();
});

it.each(["viewer", "season", "teams"])("preserves an access draft on refresh but closes it on a change to %s", async change => {
  await show("/members");
  const edit = container.querySelector<HTMLButtonElement>('[aria-label="Edit Sam Example"]')!;
  expect(edit.hasAttribute("title")).toBe(false);
  await act(async () => edit.click());
  const dialog = () => document.querySelector('[role="dialog"]');
  const save = () => dialog()!.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  await act(async () => dialog()!.querySelector<HTMLButtonElement>('[role="checkbox"]')!.click());
  expect(save().disabled).toBe(false);
  directory = { ...directory, departments: [...directory.departments].reverse() };
  await show("/members");
  expect(save().disabled).toBe(false);
  expect(api.access).toHaveBeenCalledTimes(1);
  if (change === "viewer") directory = { ...directory, viewerId: "new-viewer" };
  if (change === "season") directory = { ...directory, season: "S28" };
  if (change === "teams") directory = { ...directory, departments: directory.departments.slice(1) };
  await show("/members");
  expect(dialog()).toBeNull();
});
