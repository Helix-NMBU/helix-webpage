import { canManageProjectWork, departmentMemberIds } from "../ProjectManagement/permissions";
import type { Project, ProjectWorkspace } from "../ProjectManagement/types";
import { localOwnerIds, readLocalCatalog } from "../VehicleCatalog/local-repository";
import { componentArchived } from "../VehicleCatalog/model";
import type { ComponentAccess, ComponentSubsystem } from "./components";

/** Who works in the project, and what the viewer can do with its components. */
export function localProjectAccess(workspace: ProjectWorkspace, project: Project): { access: ComponentAccess; memberIds: string[] } {
  const memberIds = [...new Set(workspace.departments.filter(item => project.departments.includes(item.name)).flatMap(departmentMemberIds))];
  return { memberIds, access: canManageProjectWork(project, workspace) ? "manage" : memberIds.includes(workspace.viewerId) ? "member" : "view" };
}

/** Names, systems and owners come from the vehicle catalog. */
export function localSubsystems(workspace: ProjectWorkspace) {
  const catalog = readLocalCatalog(workspace);
  const { components, assignments } = catalog;
  const ownerIds = (id: string) => localOwnerIds(catalog, workspace.season, id);
  return {
    ownerIds,
    name: (id: string) => components.find(item => item.id === id)?.name ?? "",
    system: (id: string) => components.find(item => item.id === components.find(child => child.id === id)?.parentId)?.name ?? "",
    owners: (id: string) => ownerIds(id).map(memberId => ({ memberId, name: workspace.members.find(member => member.id === memberId)?.name ?? "Unknown member" }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    choices(projectId: string, access: ComponentAccess, used: string[]): ComponentSubsystem[] {
      const linked = components.find(item => item.id === assignments[projectId]?.componentId);
      const distance = (item: ComponentSubsystem & { systemId: string }) => item.id === linked?.id ? 0 : item.systemId === (linked?.parentId ?? linked?.id) ? 1 : 2;
      return components.flatMap(item => {
        const system = components.find(parent => parent.id === item.parentId);
        const allowed = access === "manage" || access === "member" && ownerIds(item.id).includes(workspace.viewerId);
        return system && allowed && !componentArchived(item, components) && !used.includes(item.id) ? [{ id: item.id, name: item.name, system: system.name, systemId: system.id }] : [];
      }).sort((a, b) => Number(distance(a) === 2) - Number(distance(b) === 2) || a.system.localeCompare(b.system) || distance(a) - distance(b) || a.name.localeCompare(b.name))
        .map(({ id, name, system }) => ({ id, name, system }));
    },
  };
}
