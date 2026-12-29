import { describe, expect, it } from "vitest";
import { summarizeBuild } from "./build-summary";
import type { BomPlacement, BomRevision, BomWorkspace } from "./types";

function row(id: string, revisionId: string, quantity: number, parentId: string | null = null, unit = "pcs"): BomPlacement {
  return { id, revisionId, parentId, quantity, unit, buildId: "car", ownerId: null, subsystemId: "dash" };
}

function fixture(placements: BomPlacement[]): BomWorkspace {
  const revision = (id: string, kind: BomRevision["kind"], name: string): BomRevision => ({
    id, kind, partNumber: name.toUpperCase(), name, revision: id, source: "buy", drawingUrl: null,
  });
  return {
    season: "S27", closed: false, version: 1, viewerId: "member", canManage: false, editableSubsystemIds: [], members: [],
    builds: [{ id: "car", name: "Car" }, { id: "other", name: "Other" }],
    subsystems: [{ id: "dash", systemName: "Electronics", systemId: "lv", code: "LV-DASH", name: "Dashboard", archived: false, owners: [] }],
    revisions: [revision("A", "part", "Connector"), revision("B", "part", "Connector"),
      revision("panel", "assembly", "Panel"), revision("board", "assembly", "Board")],
    placements, stages: {},
  };
}

describe("quantities on the selected car", () => {
  const panel = row("top", "panel", 2);
  const underPanel = row("child", "A", 3, "top");
  const spare = row("separate", "A", 2);
  const quantities = (placements: BomPlacement[]) => summarizeBuild(fixture(placements), "car").totals
    .filter(item => item.revision.kind === "part").map(item => [item.revision.id, item.unit, item.quantity]);

  it("pins each demand to one revision and unit, regardless of storage order or other builds", () => {
    expect(quantities([underPanel, panel])).toEqual([["A", "pcs", 6]]);
    expect(quantities([spare, underPanel, panel])).toEqual([["A", "pcs", 8]]);
    expect(quantities([panel, underPanel, { ...spare, revisionId: "B" }, row("pack", "A", 4, null, "box"),
      { ...spare, id: "different", buildId: "other" }])).toEqual([["A", "box", 4], ["A", "pcs", 6], ["B", "pcs", 2]]);
  });

  it("shows the whole path to each location including nested parent assemblies", () => {
    const summary = summarizeBuild(fixture([row("plug", "A", 3, "middle"), row("middle", "board", 4, "top"), panel]), "car");
    const use = summary.totals.find(item => item.revision.id === "A")!.uses[0];
    expect(use.quantity).toBe(24);
    expect(summary.location(use)).toBe("Electronics / Dashboard / Panel / Board");
    expect(summary.systems.get("lv")?.branches.get("dash")?.roots[0].children[0].children[0]).toBe(use);
  });

  it("fails closed on unsafe totals before rendering partial demand", () => {
    expect(() => quantities([{ ...panel, quantity: 2147483647 }, { ...underPanel, quantity: 2147483647 }])).toThrow(/supported range/);
  });
});
