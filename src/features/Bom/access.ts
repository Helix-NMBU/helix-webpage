import { canManageVehicleCatalog } from "../VehicleCatalog/access";
import type { Project } from "../ProjectManagement/types";
import type { WorkspaceDirectory } from "../Workspace/types";

export function canBrowseBom(workspace?: Pick<WorkspaceDirectory, "viewerId" | "departments" | "season" | "canManageProjects"> | null) {
  return Boolean(workspace && (canManageVehicleCatalog(workspace) || workspace.departments.some(team =>
    team.season === workspace.season && team.memberIds.includes(workspace.viewerId),
  )));
}

export function hasProjectMembership(workspace: Pick<WorkspaceDirectory, "viewerId" | "departments" | "season" | "canManageProjects">, project: Project) {
  return project.season === workspace.season && (workspace.canManageProjects || workspace.departments.some(team =>
    team.season === workspace.season && team.memberIds.includes(workspace.viewerId) && project.departments.includes(team.name)));
}

export function canBrowseProjectBom(workspace: WorkspaceDirectory | undefined | null, projectId: string) {
  const project = workspace?.projects.find(item => item.id === projectId);
  return Boolean(workspace?.projectAccess && project && canBrowseBom(workspace) && hasProjectMembership(workspace, project));
}
