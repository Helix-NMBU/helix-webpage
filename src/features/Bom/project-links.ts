import { BomError } from "./model.js";
import type { BomWorkspace } from "./types.js";

export type BomProjectScope = {
  bom: BomWorkspace;
  projectId: string;
  revision: number;
  linkVersion: number;
  canManage: boolean;
  placementIds: string[];
};
export type BomProjectIndex = {
  season: string;
  projects: { id: string; name: string; placementIds: string[] }[];
};
export type ProjectLinkChange = {
  action: "link" | "unlink";
  season: string;
  placementId: string;
  expectedVersion: number;
  expectedRevision: number;
  expectedLinkVersion: number;
};

export function projectLinkId(value: unknown) {
  if (typeof value !== "string" || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value)) {
    throw new BomError("Choose a project and a placement.");
  }
  return value.toLowerCase();
}

export function changeProjectLinks(scope: BomProjectScope, input: unknown) {
  if (!scope.canManage) throw new BomError("Project management access is required.", 403);
  const change = input as Partial<ProjectLinkChange> | null;
  if (!change || (change.action !== "link" && change.action !== "unlink") ||
      typeof change.season !== "string" || ![change.expectedVersion, change.expectedRevision, change.expectedLinkVersion]
        .every(value => Number.isInteger(value) && Number(value) >= 0)) {
    throw new BomError("Choose a project and a placement.");
  }
  const placementId = projectLinkId(change.placementId);
  if (scope.bom.closed) throw new BomError("This season is closed.", 409);
  const ids = new Set(scope.placementIds);
  if (scope.bom.season !== change.season || scope.bom.version !== change.expectedVersion ||
      scope.revision !== change.expectedRevision || scope.linkVersion !== change.expectedLinkVersion ||
      !scope.bom.placements.some(item => item.id === placementId) || ids.has(placementId) === (change.action === "link")) {
    throw new BomError("The project or placement changed. Reload before saving.", 409);
  }
  if (change.action === "link") ids.add(placementId);
  else ids.delete(placementId);
  return { placementId, action: change.action, placementIds: [...ids], linkVersion: scope.linkVersion + 1 };
}
