import { BomError, placementQuantities } from "../model.js";
import type { BomBuild, BomPlacement, BomRevision, BomWorkspace } from "../types.js";

export type Settings = { event: string; rules: string; scope: string; currency: string };
export type InputLine = {
  description: string; amount: string; unit: string; rate: string;
  currency: string; conversion: string; factor: string; evidence: string;
};
export type Mapping =
  | { included: false; reason: string }
  | { included: true; system: string; assembly: string; classification: "make" | "buy"; lines: InputLine[] };

export type CostRow = {
  placement: Omit<BomPlacement, "ownerId">; design: BomRevision;
  systemId: string; subsystem: string; quantity: number; mapping: Mapping | null; cost: string; kgCO2e: string;
};
export type Report = Settings & {
  id: string; version: number; season: string; build: BomBuild; bomVersion: number;
  catalogVersion: string; rows: CostRow[]; cost: string; kgCO2e: string; frozenAt: string | null;
};
export type Operation =
  | { action: "create"; settings: Settings }
  | { action: "map"; placementId: string; mapping: Mapping; expectedCatalogVersion: string }
  | { action: "freeze"; expectedCatalogVersion: string };
export type Change = Operation & { expectedVersion: number; bomVersion: number; season: string };
export type Summary = Pick<Report, "id" | "event" | "rules" | "frozenAt">;
export type CostView = { bomVersion: number; reports: Summary[]; report: Report | null };

function invalid(): never { throw new BomError("Check the report fields and evidence."); }
function conflict(): never { throw new BomError("The build or report changed. Reload before saving.", 409); }

export function costId(value: unknown): string {
  if (typeof value !== "string" || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(value)) return invalid();
  return value;
}

function text(value: unknown, max = 120): string {
  if (typeof value !== "string" || !value.trim() || value.length > max || /\p{Cc}/u.test(value)) return invalid();
  return value.trim();
}

function currency(value: unknown) {
  const code = text(value, 3).toUpperCase();
  if (!/^[A-Z]{3}$/.test(code)) return invalid();
  return code;
}

function decimal(value: unknown, positive = false) {
  if (typeof value !== "string" || !/^\d{1,12}(?:\.\d{1,6})?$/.test(value) || (positive && Number(value) === 0)) return invalid();
  return value;
}

function mapping(value: Mapping, target: string): Mapping {
  if (value?.included === false) return { included: false, reason: text(value.reason, 500) };
  if (value?.included !== true || !["make", "buy"].includes(value.classification)
    || !Array.isArray(value.lines) || !value.lines.length || value.lines.length > 50) return invalid();
  return {
    included: true, system: text(value.system), assembly: text(value.assembly), classification: value.classification,
    lines: Array.from(value.lines, line => {
      const code = currency(line?.currency);
      const conversion = decimal(line.conversion, true);
      if (code === target && Number(conversion) !== 1) throw new BomError("Use a conversion of 1 for the report currency.");
      return {
        description: text(line.description), amount: decimal(line.amount, true), unit: text(line.unit, 24),
        rate: decimal(line.rate), currency: code, conversion, factor: decimal(line.factor), evidence: text(line.evidence, 500),
      };
    }),
  };
}

// All inputs carry at most six decimal places. Preserve the full precision of a
// quantity × amount × rate × conversion through aggregation and JSON export.
function scaled(value: string) {
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole + fraction.padEnd(6, "0"));
}
function format(value: bigint, digits: number) {
  const raw = value.toString().padStart(digits + 1, "0");
  const fraction = raw.slice(-digits).replace(/0+$/, "");
  return raw.slice(0, -digits) + (fraction ? "." + fraction : "");
}

export function requireBuild(data: BomWorkspace, buildId: string) {
  const id = costId(buildId);
  const build = data.builds.find(item => item.id === id);
  if (!data.canManage || !build) throw new BomError("Vehicle systems access is required.", 403);
  return build;
}

async function review(data: BomWorkspace, report: Omit<Report, "catalogVersion">, edit?: { placementId: string; mapping: Mapping }): Promise<Report> {
  const build = requireBuild(data, report.build.id);
  const quantities = placementQuantities(data, build.id);
  const revisions = new Map(data.revisions.map(item => [item.id, item]));
  const subsystems = new Map(data.subsystems.map(item => [item.id, item]));
  const previous = new Map(report.rows.map(row => [row.placement.id, row]));
  if (edit && !quantities.has(edit.placementId)) return conflict();
  let total = 0n;
  let emissions = 0n;
  const rows = data.placements.filter(p => p.buildId === build.id).map(p => {
    const { id, buildId, revisionId, subsystemId, parentId, unit, quantity } = p;
    const old = previous.get(id);
    const prior = old?.placement;
    const retained = prior && prior.revisionId === revisionId && prior.parentId === parentId &&
      prior.subsystemId === subsystemId && prior.unit === unit ? old.mapping : null;
    const entry = id === edit?.placementId ? mapping(edit.mapping, report.currency) : retained;
    const count = quantities.get(id)!;
    let cost = 0n;
    let carbon = 0n;
    if (entry?.included) for (const line of entry.lines) {
      const amount = BigInt(count) * scaled(line.amount);
      cost += amount * scaled(line.rate) * scaled(line.conversion);
      carbon += amount * scaled(line.factor);
    }
    total += cost;
    emissions += carbon;
    const subsystem = subsystems.get(subsystemId);
    if (!subsystem) return conflict();
    return {
      placement: { id, buildId, revisionId, subsystemId, parentId, unit, quantity },
      design: revisions.get(revisionId)!, systemId: subsystem.systemId, subsystem: subsystem.systemName + " / " + subsystem.name,
      quantity: count, mapping: entry, cost: format(cost, 18), kgCO2e: format(carbon, 12),
    };
  });
  // Vehicle systems can be renamed or moved without advancing the BOM version.
  // Only paths used by this report belong in the review token.
  const paths = [...new Set(rows.map(row => row.placement.subsystemId))].sort().map(id => {
    const { systemId, systemName, name } = subsystems.get(id)!;
    return [id, systemId, systemName, name];
  });
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(paths)));
  const catalogVersion = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  return { ...report, rows, build, catalogVersion, bomVersion: data.version, cost: format(total, 18), kgCO2e: format(emissions, 12) };
}

export function ready(report: Report) {
  return report.rows.every(row => !!row.mapping) && report.rows.some(row => row.mapping?.included);
}

export async function costReport(data: BomWorkspace, buildId: string, id: string, report: Report | null, change?: Change) {
  const build = requireBuild(data, buildId);
  costId(id);
  if (report && (report.season !== data.season || report.build.id !== buildId || report.id !== id)) return conflict();
  if (change === undefined) return report && !report.frozenAt ? review(data, report) : report;
  if (!change || data.closed || report?.frozenAt || change.season !== data.season ||
    change.bomVersion !== data.version || change.expectedVersion !== (report?.version ?? 0)) return conflict();
  if (change.action === "create") {
    if (report) return conflict();
    const s = change.settings;
    return review(data, {
      id, event: text(s?.event), rules: text(s.rules), scope: text(s.scope, 500), currency: currency(s.currency),
      version: 1, build, season: data.season, bomVersion: data.version,
      rows: [], cost: "0", kgCO2e: "0", frozenAt: null,
    });
  }
  if (!report) return conflict();
  if (change.action !== "map" && change.action !== "freeze") return invalid();
  const next = { ...report, version: report.version + 1 };
  const snapshot = await review(data, next, change.action === "map" ? change : undefined);
  if (change.expectedCatalogVersion !== snapshot.catalogVersion) return conflict();
  if (change.action === "map") return snapshot;
  if (!ready(snapshot)) throw new BomError("Review every placement and include at least one.");
  return { ...snapshot, frozenAt: new Date().toISOString() };
}
