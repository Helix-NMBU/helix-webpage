import type { DepartmentAccess, Project, ProjectDepartment, ProjectWorkspace, Task, TaskInput } from "./types";

type ProjectAccess = Pick<ProjectWorkspace, "canManage" | "departments" | "viewerId">;

export function departmentMemberIds(department: ProjectDepartment): string[] {
  return department.memberIds.filter(id => !department.viewerIds?.includes(id));
}

export function departmentAccess(department: ProjectDepartment, memberId: string): DepartmentAccess | null {
  if ((department.leadIds ?? (department.leadId ? [department.leadId] : [])).includes(memberId)) return "lead";
  if (!department.memberIds.includes(memberId)) return null;
  return department.viewerIds?.includes(memberId) ? "viewer" : "member";
}

export function canManageProject(project: Pick<Project, "departments">, workspace: ProjectAccess) {
  return workspace.canManage || workspace.departments.some(department => project.departments.includes(department.name) && departmentAccess(department, workspace.viewerId) === "lead");
}

/** Leads of the project run its tasks and milestones, unless they are Viewers. Its settings stay with canManageProject. */
export function canManageProjectWork(project: Pick<Project, "departments" | "leadIds">, workspace: ProjectAccess) {
  return canManageProject(project, workspace) || !!project.leadIds?.includes(workspace.viewerId) && isProjectMember(project, workspace);
}

function isProjectMember(project: Pick<Project, "departments">, workspace: ProjectAccess) {
  return workspace.departments.some(department => project.departments.includes(department.name)
    && ["member", "lead"].includes(departmentAccess(department, workspace.viewerId) ?? ""));
}

/** Members can add tasks too, but only for themselves. See canSaveTask. */
export function canAddTask(project: Pick<Project, "departments" | "leadIds">, workspace: ProjectAccess) {
  return canManageProjectWork(project, workspace) || isProjectMember(project, workspace);
}

export function canSaveTask(task: TaskInput, previous: Task | undefined, workspace: ProjectWorkspace) {
  if (previous && !canManageTask(previous, workspace)) return false;
  if (canManageTask(task, workspace)) return true;
  const project = workspace.projects.find(project => project.id === task.projectId);
  return !previous && task.kind === "task" && task.assigneeIds.length === 1 && task.assigneeIds[0] === workspace.viewerId
    && !!project && isProjectMember(project, workspace);
}

/** Viewers read the thread. */
export function canCommentOnTask(task: Pick<Task, "projectId" | "followUpDealId">, workspace: ProjectWorkspace) {
  if (canManageTask(task, workspace)) return true;
  const project = workspace.projects.find(project => project.id === task.projectId);
  return !task.followUpDealId && !!project && isProjectMember(project, workspace);
}

export function canManageTask(task: Pick<Task, "projectId" | "followUpDealId">, workspace: ProjectWorkspace) {
  if (task.followUpDealId) return false;
  const project = workspace.projects.find(project => project.id === task.projectId);
  return workspace.canManage || !!project && canManageProjectWork(project, workspace);
}

export function canUpdateTaskStatus(task: Task, workspace: ProjectWorkspace) {
  if (task.followUpDealId) return false;
  if (canManageTask(task, workspace)) return true;
  const project = workspace.projects.find(project => project.id === task.projectId);
  return task.kind === "task" && task.assigneeIds.includes(workspace.viewerId) && !!project && workspace.departments.some(department => project.departments.includes(department.name) && departmentAccess(department, workspace.viewerId) === "member");
}

export function canManageArea(category: Task["category"], workspace: ProjectWorkspace) {
  return workspace.canManage || workspace.projects.some(project => project.category === category && canManageProjectWork(project, workspace));
}
