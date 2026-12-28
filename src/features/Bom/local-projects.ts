import { hasProjectMembership } from "./access";
import { canManageProject } from "../ProjectManagement/permissions";
import { ProjectRequestError } from "../ProjectManagement/repository";
import { loadLocalBom } from "./local-repository";
import { readLocalProjectLinks, saveLocalProjectLinks } from "./local-storage";
import { BomError } from "./model";
import { localPlacementSupply } from "./supply/local-read";
import { delivered } from "./supply/model";
import { localSupply } from "./supply/storage";
import { changeProjectLinks, projectLinkId, type BomProjectScope, type BomProjectIndex, type ProjectLinkChange } from "./project-links";

async function loadProjects() {
  const { workspace: bom, directory } = await loadLocalBom();
  const departments = directory.departments.filter(item => item.season === bom.season);
  const membership = { ...directory, canManageProjects: directory.canManage };
  const projects = directory.projects.filter(project => hasProjectMembership(membership, project));
  const access = { ...directory, departments, projects };
  const links = readLocalProjectLinks(bom.season);
  function tasks(projectId: string) {
    // Running a project's tasks does not include changing its BOM links.
    const project = projects.find(item => item.id === projectId);
    const canManage = !!project && canManageProject(project, access);
    return access.tasks.flatMap(task =>
      task.season === bom.season && task.projectId === projectId && task.kind === "task" && !task.followUpDealId ?
        [{ id: task.id, title: task.title, revision: task.revision, canManage,
          placementIds: links[projectId]?.byTask?.[task.id] ?? [] }] : []);
  }
  return { bom, projects, access, links, tasks };
}

export async function localBomProjectIndex(): Promise<BomProjectIndex> {
  const { bom, projects, links, tasks } = await loadProjects();
  const placements = new Map(bom.placements.map(item => [item.id, item.revisionId]));
  function drawings(ids: string[]) {
    const revisions = new Set(ids.map(id => placements.get(id)));
    return bom.revisions.filter(item => revisions.has(item.id))
      .sort((a, b) => a.partNumber.localeCompare(b.partNumber) || a.revision.localeCompare(b.revision));
  }
  return { season: bom.season, viewerId: bom.viewerId, version: bom.version, supply: localPlacementSupply(bom), projects: projects.flatMap(({ id, name }) =>
    links[id]?.placementIds.length ? [{ id, name, placementIds: links[id].placementIds,
      tasks: tasks(id).flatMap(({ id, title, placementIds }) => placementIds.length ? [{ id, title, placementIds, revisions: drawings(placementIds) }] : []) }] : []) };
}

// Call inside the same Web Lock as the mutation when using this scope for writes.
export async function readLocalBomProject(projectId: string): Promise<BomProjectScope> {
  const { bom, projects, access, links, tasks } = await loadProjects();
  const project = projects.find(item => item.id === projectId);
  if (!project) throw new ProjectRequestError("Project or vehicle access is required.", 403);
  return {
    bom, projectId, tasks: tasks(projectId), revision: project.revision, canManage: canManageProject(project, access),
    linkVersion: links[projectId]?.linkVersion ?? 0, placementIds: links[projectId]?.placementIds ?? [],
  };
}

export async function localBomProjectRequest(projectId: string, change?: ProjectLinkChange) {
  return navigator.locks.request("helix-local-bom", async () => {
    try {
      const scope = await readLocalBomProject(projectLinkId(projectId));
      if (!change) return scope;
      const { next, taskId, placementId } = changeProjectLinks(scope, change);
      if (change.action === "unlink" && localSupply(scope.bom.season).some(item =>
          item.projectId === scope.projectId && item.placementId === placementId && (item.binding || item.allocations.some(a => delivered(a) < a.quantity)))) {
        throw new BomError("Settle outstanding supply and unlink the budget entry first.", 409);
      }
      const links = readLocalProjectLinks(scope.bom.season);
      const byTask = { ...links[scope.projectId]?.byTask };
      if (taskId) byTask[taskId] = next.tasks.find(item => item.id === taskId)!.placementIds;
      if (change.action === "unlink" && Object.values(byTask).some(ids => ids.includes(placementId))) {
        throw new BomError("Unlink this placement from its tasks first.", 409);
      }
      links[scope.projectId] = { placementIds: next.placementIds, linkVersion: next.linkVersion, byTask };
      saveLocalProjectLinks(scope.bom.season, links);
      return next;
    } catch (error) {
      if (error instanceof BomError) throw new ProjectRequestError(error.message, error.status);
      throw error;
    }
  });
}
