import { isLocalMemberMode, localMemberSignedIn } from "../MemberPlatform/local-mode";
import { createLocalProjectRepository } from "../ProjectManagement/local-repository";
import { departmentAccess } from "../ProjectManagement/permissions";
import { ProjectRequestError } from "../ProjectManagement/repository";
import { canManageVehicleCatalog } from "../VehicleCatalog/access";
import { readLocalCatalog } from "../VehicleCatalog/local-repository";
import { componentArchived } from "../VehicleCatalog/model";
import { localSupply } from "./supply/storage";
import { canBrowseBom } from "./access";
import { readLocalBom, saveLocalBom, readLocalProjectLinks } from "./local-storage";
import { applyBomChange, BomError } from "./model";
import { checkInstalledComponents } from "./stock/model";
import { localStockMovements } from "./stock/storage";
import type { BomChange, BomSubsystem, BomWorkspace } from "./types";

export async function loadLocalBom() {
  if (!isLocalMemberMode() || !localMemberSignedIn()) throw new ProjectRequestError("Log in to continue.", 401);
  const directory = await createLocalProjectRepository().load();
  const { viewerId, season } = directory;
  const departments = directory.departments.filter(team => team.season === season);
  const access = { season, departments, viewerId, canManageProjects: directory.canManage };
  if (!canBrowseBom(access)) throw new ProjectRequestError("Current membership is required.", 403);
  const canManage = canManageVehicleCatalog(access);
  const eligible = new Set(departments.flatMap(team => team.memberIds.filter(id => departmentAccess(team, id) !== "viewer")));
  const members = directory.members.filter(person => eligible.has(person.id));
  const { components, owners } = readLocalCatalog(directory);
  const subsystems = components.flatMap<BomSubsystem>(item => {
    const system = components.find(parent => parent.id === item.parentId);
    if (!system) return [];
    const assigned = owners?.[season]?.[item.id];
    return [{
      id: item.id, name: item.name, code: item.code, systemId: system.id, systemName: system.name,
      archived: componentArchived(item, components),
      owners: (typeof assigned === "string" ? [assigned] : assigned ?? []).map(memberId =>
        ({ memberId, name: directory.members.find(person => person.id === memberId)?.name ?? "Unknown member" })),
    }];
  });
  const editableSubsystemIds = subsystems.filter(item => !item.archived && (canManage ||
    (eligible.has(viewerId) && item.owners.some(owner => owner.memberId === viewerId)))).map(item => item.id);
  const workspace: BomWorkspace = {
    ...readLocalBom(season), season, closed: false, viewerId, canManage, editableSubsystemIds, members, subsystems,
  };
  return { workspace, directory };
}

export async function localBomRequest(input?: BomChange): Promise<BomWorkspace> {
  return navigator.locks.request("helix-local-bom", async () => {
    const { workspace } = await loadLocalBom();
    if (!input) return workspace;
    try {
      const next = applyBomChange(workspace, input);
      if (input.action === "edit_placement") {
        const buildId = input.placement.buildId.toLowerCase();
        checkInstalledComponents(next, buildId, localStockMovements(workspace.season, buildId));
      }
      if (input.action === "remove_placement") {
        const placement = workspace.placements.find(p => p.id === input.id.toLowerCase())!;
        if (localStockMovements(workspace.season, placement.buildId).some(m => m.placementId === placement.id) ||
            localSupply(workspace.season).some(item => item.placementId === placement.id && item.allocations.length) ||
            Object.values(readLocalProjectLinks(workspace.season)).some(link => link.placementIds.includes(placement.id))) {
          throw new BomError("This item has linked records. Check its references before saving.", 409);
        }
      }
      saveLocalBom(next);
      return next;
    } catch (error) {
      if (error instanceof BomError) throw new ProjectRequestError(error.message, error.status);
      throw error;
    }
  });
}
