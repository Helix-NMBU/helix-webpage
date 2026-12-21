import { canManageProject } from "../ProjectManagement/permissions";
import { ProjectRequestError } from "../ProjectManagement/repository";
import { loadLocalBom } from "./local-repository";
import { readLocalProjectLinks, saveLocalProjectLinks } from "./local-storage";
import { BomError } from "./model";
import { localSupply } from "./supply/storage";
import { changeProjectLinks, projectLinkId, type BomProjectScope, type ProjectLinkChange } from "./project-links";

async function loadProjects() {
  const { workspace: bom, directory } = await loadLocalBom();
  const departments = directory.departments.filter(item => item.season === bom.season);
  const projects = directory.projects.filter(project => project.season === bom.season &&
    (directory.canManage || departments.some(team =>
      team.memberIds.includes(directory.viewerId) && project.departments.includes(team.name))));
  return { bom, projects, access: { ...directory, departments }, links: readLocalProjectLinks(bom.season) };
}

export async function localBomProjectIndex() {
  const { bom, projects, links } = await loadProjects();
  return { season: bom.season, projects: projects.flatMap(({ id, name }) =>
    links[id]?.placementIds.length ? [{ id, name, placementIds: links[id].placementIds }] : []) };
}

// Call inside the same Web Lock as the mutation when using this scope for writes.
export async function readLocalBomProject(projectId: string): Promise<BomProjectScope> {
  const { bom, projects, access, links } = await loadProjects();
  const project = projects.find(item => item.id === projectId);
  if (!project) throw new ProjectRequestError("Project or vehicle access is required.", 403);
  return {
    bom, projectId, revision: project.revision, canManage: canManageProject(project, access),
    linkVersion: links[projectId]?.linkVersion ?? 0, placementIds: links[projectId]?.placementIds ?? [],
  };
}

export async function localBomProjectRequest(projectId: string, change?: ProjectLinkChange) {
  return navigator.locks.request("helix-local-bom", async () => {
    try {
      const scope = await readLocalBomProject(projectLinkId(projectId));
      if (!change) return scope;
      const { placementIds, linkVersion } = changeProjectLinks(scope, change);
      if (change.action === "unlink" && localSupply(scope.bom.season).some(item =>
          item.projectId === projectId && item.placementId === change.placementId && item.binding)) {
        throw new BomError("This item has linked records. Check its references before saving.", 409);
      }
      const links = readLocalProjectLinks(scope.bom.season);
      links[scope.projectId] = { placementIds, linkVersion };
      saveLocalProjectLinks(scope.bom.season, links);
      return { ...scope, placementIds, linkVersion };
    } catch (error) {
      if (error instanceof BomError) throw new ProjectRequestError(error.message, error.status);
      throw error;
    }
  });
}
