import { inTaskScope, type TaskScope } from "../ProjectManagement/task-scopes";
import type { ProjectWorkspace } from "../ProjectManagement/types";
import type { WorkspaceDirectory } from "./types";

export function moduleTaskWorkspace(directory: WorkspaceDirectory, work: ProjectWorkspace, moduleKey: TaskScope): ProjectWorkspace | null {
  if (!directory.projectAccess || directory.viewerId !== work.viewerId || (directory.season && directory.season !== work.season)) return null;
  const allowed = new Set(directory.projects
    .filter(project => project.season === work.season && inTaskScope(project, moduleKey))
    .map(project => project.id));
  const projects = work.projects.filter(project =>
    project.season === work.season && allowed.has(project.id) && inTaskScope(project, moduleKey));
  const ids = new Set(projects.map(project => project.id));
  const tasks = new Map(work.tasks
    .filter(task => task.season === work.season && task.projectId && ids.has(task.projectId))
    .map(task => [task.id, task]));
  return { ...work, projects, tasks: [...tasks.values()], progressEvents: work.progressEvents.filter(event => tasks.has(event.taskId)) };
}

export function moduleTeams(work: ProjectWorkspace) {
  const names = new Set(work.projects.flatMap(project => project.departments));
  return work.departments.filter(team => team.season === work.season && names.has(team.name));
}

export function eligibleAssignees(work: ProjectWorkspace) {
  const ids = new Set(work.tasks.flatMap(task => task.kind === "task" ? task.assigneeIds : []));
  return work.members.filter(member => ids.has(member.id));
}

// A revoked record must not remain selected or be restored as a private filter.
export function cleanModuleFilters(work: ProjectWorkspace, params: URLSearchParams) {
  const next = new URLSearchParams(params);
  for (const [key, choices] of [
    ["project", work.projects], ["team", moduleTeams(work)], ["assignee", eligibleAssignees(work)],
  ] as const) {
    const value = params.get(key);
    if (value && value !== "all" && !(key === "assignee" && value === "none") && !choices.some(choice => choice.id === value)) next.delete(key);
  }
  return next;
}
