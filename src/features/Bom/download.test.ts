import { expect, it } from "vitest";
import { summarizeBuild } from "./build-summary";
import { bomDocument, bomFileName } from "./download";
import type { BomPlacement, BomRevision, BomWorkspace } from "./types";

const placement = (id: string, revisionId: string, quantity: number, parentId: string | null = null, buildId = "car"): BomPlacement =>
  ({ id, revisionId, parentId, quantity, buildId, unit: "pcs", ownerId: "member", subsystemId: "dash" });
const revision = (id: string, name: string, kind: BomRevision["kind"], drawingUrl: string | null = null): BomRevision =>
  ({ id, name, kind, drawingUrl, partNumber: name.toUpperCase(), revision: "A", source: "buy" });
const data: BomWorkspace = {
  season: "S27", closed: false, version: 4, viewerId: "member", canManage: false, editableSubsystemIds: [], members: [{ id: "member", name: "Sam Example" }],
  builds: [{ id: "car", name: "Car" }, { id: "other", name: "Other" }],
  subsystems: [{ id: "dash", systemName: "Electronics", systemId: "lv", code: "LV-DASH", name: "Dashboard", archived: false, owners: [{ memberId: "member", name: "Sam Example" }] }],
  revisions: [revision("plug", "Plug", "part", "https://example.org/drawing"), revision("panel", "Panel", "assembly")],
  // Stored with the contents first.
  placements: [placement("inside", "plug", 3, "top"), placement("top", "panel", 2), placement("loose", "plug", 2), placement("elsewhere", "plug", 50, null, "other")],
  stages: {},
};

it("lists one build with assemblies before their contents, and sums each part", () => {
  const file = bomDocument(data, data.builds[0], summarizeBuild(data, "car"), "2026-12-30T12:00:00.000Z");
  expect(file).toMatchObject({
    document: "bill-of-materials", formatVersion: 1, season: "S27", build: { id: "car", name: "Car" }, bomVersion: 4, exportedAt: "2026-12-30T12:00:00.000Z",
    placements: [
      { id: "top", parentId: null, system: "Electronics", subsystem: "Dashboard", subsystemCode: "LV-DASH", partNumber: "PANEL", kind: "assembly", quantityPerParent: 2, buildQuantity: 2 },
      { id: "inside", parentId: "top", partNumber: "PLUG", source: "buy", drawingUrl: "https://example.org/drawing", quantityPerParent: 3, buildQuantity: 6, unit: "pcs" },
      { id: "loose", parentId: null, buildQuantity: 2 },
    ],
    totals: [{ partNumber: "PANEL", quantity: 2 }, { partNumber: "PLUG", revision: "A", quantity: 8, unit: "pcs" }],
  });
  expect(file.placements).toHaveLength(3);
  expect(JSON.stringify(file)).not.toContain("Sam Example");
});

it("names the file after the season and build", () => {
  expect(bomFileName("S27", { id: "car", name: "Bil nr. 2 / Høst" })).toBe("bill-of-materials-s27-bil-nr-2-høst");
});
