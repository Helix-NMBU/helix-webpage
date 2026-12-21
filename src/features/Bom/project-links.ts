import { BomError } from "./model.js";
import type { BomRevision, BomWorkspace } from "./types.js";

export type BomTaskLink = { id: string; title: string; placementIds: string[] };
export type BomProjectScope = {
  bom: BomWorkspace;
  projectId: string;
  revision: number;
  linkVersion: number;
  canManage: boolean;
  placementIds: string[];
  tasks: (BomTaskLink & { revision: number; canManage: boolean })[];
};
export type BomProjectIndex = {
  season: string;
  viewerId: string;
  projects: { id: string; name: string; placementIds: string[]; tasks: (BomTaskLink & { revisions: BomRevision[] })[] }[];
};
export type ProjectLinkChange = {
  season: string;
  placementId: string;
  expectedVersion: number;
  expectedRevision: number;
  expectedLinkVersion: number;
} & (
  | { action: "link" | "unlink" }
  | { action: "link_task" | "unlink_task"; taskId: string; expectedTaskRevision: number }
);

export function projectLinkId(value: unknown) {
  if (typeof value !== "string" || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value)) {
    throw new BomError("Choose a project and a placement.");
  }
  return value.toLowerCase();
}

export function changeProjectLinks(scope: BomProjectScope, input: unknown) {
  const change = input as Partial<ProjectLinkChange> | null;
  if (!change || !change.action || !["link", "unlink", "link_task", "unlink_task"].includes(change.action) ||
      typeof change.season !== "string" || ![change.expectedVersion, change.expectedRevision, change.expectedLinkVersion]
        .every(value => Number.isInteger(value) && Number(value) >= 0)) {
    throw new BomError("Choose a project and a placement.");
  }
  const placementId = projectLinkId(change.placementId);
  let task: BomProjectScope["tasks"][number] | undefined;
  if (change.action === "link_task" || change.action === "unlink_task") {
    const id = projectLinkId(change.taskId);
    task = scope.tasks.find(item => item.id === id);
    if (!task?.canManage) throw new BomError("Task management access is required.", 403);
    if (task.revision !== change.expectedTaskRevision || !scope.placementIds.includes(placementId)) {
      throw new BomError("The task or project placement changed. Reload before saving.", 409);
    }
  } else {
    if ("taskId" in change) throw new BomError("Choose a project and a placement.");
    if (!scope.canManage) throw new BomError("Project management access is required.", 403);
  }
  if (scope.bom.closed) throw new BomError("This season is closed.", 409);
  const ids = new Set((task ?? scope).placementIds);
  const adding = change.action === "link" || change.action === "link_task";
  if (scope.bom.season !== change.season || scope.bom.version !== change.expectedVersion ||
      scope.revision !== change.expectedRevision || scope.linkVersion !== change.expectedLinkVersion ||
      !scope.bom.placements.some(item => item.id === placementId) || ids.has(placementId) === adding) {
    throw new BomError("The project or placement changed. Reload before saving.", 409);
  }
  if (change.action === "unlink" && scope.tasks.some(item => item.placementIds.includes(placementId))) {
    throw new BomError("Unlink this placement from its tasks first.", 409);
  }
  if (adding) ids.add(placementId);
  else ids.delete(placementId);
  const next: BomProjectScope = {
    ...scope, linkVersion: scope.linkVersion + 1,
    placementIds: task ? scope.placementIds : [...ids],
    tasks: scope.tasks.map(item => item === task ? { ...item, placementIds: [...ids] } : item),
  };
  return { placementId, taskId: task?.id, adding, next };
}
