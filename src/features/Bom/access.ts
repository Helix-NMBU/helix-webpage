import { canManageVehicleCatalog } from "../VehicleCatalog/access";
import type { WorkspaceDirectory } from "../Workspace/types";

export function canBrowseBom(workspace?: Pick<WorkspaceDirectory, "viewerId" | "departments" | "season" | "canManageProjects"> | null) {
  return Boolean(workspace && (canManageVehicleCatalog(workspace) || workspace.departments.some(team =>
    team.season === workspace.season && team.memberIds.includes(workspace.viewerId),
  )));
}

export function canBrowseProjectBom(workspace: WorkspaceDirectory | undefined | null, projectId: string) {
  const project = workspace?.projects.find(item => item.id === projectId);
  return Boolean(workspace?.projectAccess && project && canBrowseBom(workspace) && project.season === workspace.season &&
    (workspace.canManageProjects || workspace.departments.some(team => team.season === workspace.season &&
      team.memberIds.includes(workspace.viewerId) && project.departments.includes(team.name))));
}
