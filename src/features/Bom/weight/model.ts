import { BomError, canEditSubsystem } from "../model.js";
import type { BomWorkspace } from "../types.js";

export type Reference = { revisionId: string; unit: string };
export type Mass = { targetMg: number | null; measuredMg: number | null };
export type Weight = Reference & Mass & { version: number };
export type WeightChange = Reference & Mass & { season: string; expectedBomVersion: number; expectedVersion: number };
export type Weights = {
  viewerId: string; season: string; buildId: string; bomVersion: number; records: Weight[];
};

export function weightKey(item: Reference) {
  return item.revisionId + ":" + item.unit;
}

export function checkBuild(data: BomWorkspace, buildId: unknown): asserts buildId is string {
  if (!data.builds.some(item => item.id === buildId)) throw new BomError("This build is no longer available.", 409);
}

export function buildWeights(data: BomWorkspace, buildId: string, rows: Weight[]): Weights {
  checkBuild(data, buildId);
  const used = new Set(data.placements.filter(item => item.buildId === buildId).map(weightKey));
  return { buildId, season: data.season, viewerId: data.viewerId, bomVersion: data.version,
    records: rows.filter(row => used.has(weightKey(row))) };
}

export function editableWeights(data: BomWorkspace, buildId: string) {
  const allowed = new Set<string>();
  const denied = new Set<string>();
  for (const item of data.placements) {
    if (item.buildId !== buildId) continue;
    const key = weightKey(item);
    if (canEditSubsystem(data, item.subsystemId)) allowed.add(key);
    else denied.add(key);
  }
  for (const key of denied) allowed.delete(key);
  return allowed;
}

function validMass(value: unknown) {
  return value === null || (typeof value === "number" && Number.isSafeInteger(value) && value >= 0);
}

export function updateWeight(data: BomWorkspace, weights: Weights, body: unknown): Weight {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new BomError("Check the weight fields.");
  const { season, expectedBomVersion, expectedVersion, revisionId, unit, targetMg, measuredMg } = body as WeightChange;
  if (!validMass(targetMg) || !validMass(measuredMg) || typeof revisionId !== "string" || typeof unit !== "string" ||
      !Number.isInteger(expectedVersion) || expectedVersion < 0 || expectedVersion >= 2147483647) {
    throw new BomError("Check the weight fields.");
  }
  const key = weightKey({ revisionId, unit });
  const previous = weights.records.find(row => weightKey(row) === key);
  if (data.season !== season || data.version !== expectedBomVersion || (previous?.version ?? 0) !== expectedVersion) {
    throw new BomError("The build or its weights changed. Reload before saving.", 409);
  }
  if (!data.revisions.some(item => item.id === revisionId) || !editableWeights(data, weights.buildId).has(key)) {
    throw new BomError("Editing requires access to every branch using this revision and unit.", 403);
  }
  return { revisionId, unit, targetMg, measuredMg, version: expectedVersion + 1 };
}

export function withWeight(weights: Weights, row: Weight): Weights {
  return { ...weights, records: [...weights.records.filter(item => weightKey(item) !== weightKey(row)), row] };
}
