import { ProjectRequestError } from "../../ProjectManagement/repository";
import { hasProjectMembership } from "../access";
import { loadLocalBom } from "../local-repository";
import { BomError } from "../model";
import { localStockMovements } from "../stock/storage";
import { testEvent, testView, type TestChange } from "./model";
import { localTestEvents, testKey } from "./storage";

export function localTestingRequest(buildId: string, change?: TestChange) {
  return navigator.locks.request("helix-local-bom", async () => {
    try {
      const { workspace: bom, directory } = await loadLocalBom();
      const membership = { ...directory, canManageProjects: directory.canManage };
      const projects = directory.projects.filter(p => hasProjectMembership(membership, p));
      const tasks = directory.tasks.flatMap(({ id, title, projectId, season, followUpDealId, kind, revision }) => {
        const project = projects.find(p => p.id === projectId);
        return project && season === bom.season && kind === "task" && !followUpDealId ?
          [{ id, title, revision, project: project.name, projectId: project.id }] : [];
      });
      const movements = localStockMovements(bom.season, buildId);
      const events = localTestEvents(bom.season, buildId);
      const view = testView(bom, buildId, movements, events, tasks);
      if (change === undefined) return view;
      const next = [...events, testEvent(bom, view, movements, change)];
      localStorage.setItem(testKey(bom.season, buildId), JSON.stringify(next));
      return testView(bom, buildId, movements, next, tasks);
    } catch (error) {
      if (error instanceof BomError) throw new ProjectRequestError(error.message, error.status);
      throw error;
    }
  });
}
