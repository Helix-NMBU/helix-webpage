import { canManageVehicleCatalog } from "../VehicleCatalog/access";
import type { WorkspaceDirectory } from "../Workspace/types";

export function canBrowseBom(workspace?: Pick<WorkspaceDirectory, "viewerId" | "departments" | "season" | "canManageProjects"> | null) {
  return Boolean(workspace && (canManageVehicleCatalog(workspace) || workspace.departments.some(team =>
    team.season === workspace.season && team.memberIds.includes(workspace.viewerId),
  )));
}
