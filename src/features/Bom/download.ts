import { drawingHref } from "./model";
import type { BuildSummary, PlacementNode } from "./build-summary";
import type { BomBuild, BomRevision, BomWorkspace } from "./types";

export function downloadJson(name: string, value: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const design = (item: BomRevision) => ({
  partNumber: item.partNumber, revision: item.revision, name: item.name, kind: item.kind, source: item.source, drawingUrl: drawingHref(item),
});

/** The bill of materials of one build. An assembly comes before its contents, which name it as their parent. It has no names of members. */
export function bomDocument({ season, version }: Pick<BomWorkspace, "season" | "version">, build: BomBuild, summary: BuildSummary, exportedAt: string) {
  const rows = (nodes: PlacementNode[]): object[] => nodes.flatMap(({ placement, revision, subsystem, quantity, children }) => [{
    id: placement.id, parentId: placement.parentId, system: subsystem.systemName, subsystem: subsystem.name, subsystemCode: subsystem.code,
    ...design(revision), quantityPerParent: placement.quantity, buildQuantity: quantity, unit: placement.unit,
  }, ...rows(children)]);
  return {
    document: "bill-of-materials", formatVersion: 1, season, build: { id: build.id, name: build.name }, bomVersion: version, exportedAt,
    placements: [...summary.systems.values()].flatMap(system => [...system.branches.values()].flatMap(branch => rows(branch.roots))),
    totals: summary.totals.map(({ revision, quantity, unit }) => ({ ...design(revision), quantity, unit })),
  };
}

export function bomFileName(season: string, build: BomBuild) {
  return ["bill-of-materials", season, build.name].join("-").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
}
