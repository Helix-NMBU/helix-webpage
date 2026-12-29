import { expect, it } from "vitest";
import { summarizeBuild } from "../src/features/Bom/build-summary.js";
import type { BomPlacement, BomRevision, BomWorkspace } from "../src/features/Bom/types.js";
import { decimal, milligrams, rollup } from "../src/features/Bom/weight/rollup.js";
import { editableWeights, weightKey } from "../src/features/Bom/weight/model.js";

const assembly: BomRevision = { id: "dash", name: "Dashboard", kind: "assembly", partNumber: "D", revision: "A", source: "make", drawingUrl: null };
const connector: BomRevision = { ...assembly, id: "plug", name: "Connector", kind: "part", partNumber: "P" };
const root: BomPlacement = { id: "panel", buildId: "car", revisionId: assembly.id, parentId: null,
  quantity: 2, unit: "pcs", subsystemId: "display", ownerId: null };
const part = { ...root, id: "pins", parentId: root.id, revisionId: connector.id, quantity: 3 };
const branch = { id: "display", name: "Dashboard", code: "LV-DASH", systemId: "lv", systemName: "Electronics",
  archived: false, owners: [{ memberId: "engineer", name: "Engineer" }] };
const workspace: BomWorkspace = { builds: [{ id: "car", name: "Track" }], season: "S27", viewerId: "engineer",
  editableSubsystemIds: ["display"], subsystems: [branch, { ...branch, id: "other", name: "Lights", owners: [] }],
  placements: [root, part], stages: {}, revisions: [assembly, connector], version: 1, closed: false, canManage: false, members: [] };
const component = { revisionId: connector.id, unit: "pcs", measuredMg: 10000, targetMg: 9000, version: 1 };
const panel = { ...component, revisionId: assembly.id, measuredMg: 35000, targetMg: null };
const summary = summarizeBuild(workspace, "car");

it("multiplies per-parent quantities once and substitutes measured assemblies for their contents", () => {
  const parts = rollup(summary, [component]);
  expect(parts.total).toEqual({ current: 60000n, target: 54000n, leaves: 1, measured: 1 });
  const result = rollup(summary, [component, panel]);
  expect(result.total).toEqual({ current: 70000n, target: 54000n, leaves: 1, measured: 1 });
  expect(result.rows.get(part.id)?.current).toBe(60000n);
  expect(result.branches[0].total).toEqual(result.total);
  expect(rollup(summary, [panel]).total).toEqual({ current: 70000n, target: null, leaves: 1, measured: 1 });
  expect(rollup(summary, [{ ...panel, measuredMg: 0 }, component]).total.current).toBe(0n);
});

it("rejects an incomplete assembly estimate below its measured contents and keeps compatible targets", () => {
  const known = { ...part, quantity: 1 };
  const unknown = { ...known, id: "loose", unit: "pair" };
  const tree = summarizeBuild({ ...workspace, placements: [{ ...root, quantity: 1 }, known, unknown] }, "car");
  const target = { ...panel, measuredMg: null, targetMg: 50000 };
  const measured = { ...component, measuredMg: 80000 };
  const result = rollup(tree, [target, measured]);
  expect(result.total).toEqual({ current: null, target: 50000n, leaves: 2, measured: 1 });
  expect(result.branches[0].total).toEqual(result.total);
  expect(result.rows.get(root.id)).toEqual(result.total);
  expect(rollup(tree, [{ ...target, targetMg: 90000 }, measured]).total.current).toBe(90000n);
  expect(rollup(tree, [target, measured, { ...component, unit: "pair", measuredMg: null }]).total.current).toBe(89000n);
});

it("propagates partial measurements through nested quantities and replaces them with measured assemblies", () => {
  const subassembly = { ...assembly, id: "module", partNumber: "M" };
  const nested = { ...part, id: "inner", revisionId: subassembly.id };
  const unknown = { ...part, id: "loose", unit: "pair" };
  const missing = { ...unknown, id: "inner-loose", parentId: nested.id };
  const tree = summarizeBuild({ ...workspace, revisions: [...workspace.revisions, subassembly],
    placements: [root, nested, { ...part, parentId: nested.id }, missing, unknown] }, "car");
  const target = { ...panel, measuredMg: null, targetMg: 50000 };
  // Two panels each contain three modules with three measured 10 g connectors apiece.
  const partial = rollup(tree, [component, target]);
  expect(partial.rows.get(nested.id)?.current).toBeNull();
  expect(partial.total.current).toBeNull();
  const weighed = { ...component, revisionId: subassembly.id, measuredMg: 15000 };
  const result = rollup(tree, [component, target, weighed]);
  expect(result.rows.get(nested.id)?.current).toBe(90000n);
  expect(result.total).toEqual({ current: 100000n, target: 100000n, leaves: 3, measured: 2 });
});

it("keeps different units independent, exposes incomplete coverage and never counts unknown mass as zero", () => {
  const loose = { ...root, id: "loose", revisionId: connector.id, unit: "pair", subsystemId: "other" };
  const both = { ...workspace, placements: [root, part, loose] };
  const tree = summarizeBuild(both, "car");
  expect(rollup(tree, [component]).total).toEqual({ current: null, target: null, leaves: 2, measured: 1 });
  const estimate = rollup(tree, [component, { ...component, measuredMg: null, unit: "pair" }]);
  expect(estimate.total).toEqual({ current: 78000n, target: 72000n, leaves: 2, measured: 1 });
  expect(editableWeights(both, "car").has(weightKey(part))).toBe(true);
  loose.unit = part.unit;
  expect(editableWeights(both, "car").has(weightKey(part))).toBe(false);
  loose.buildId = "spare";
  expect(editableWeights(both, "car").has(weightKey(part))).toBe(true);
});

it("converts decimal grams and kilograms exactly, rejects invalid precision and keeps large totals exact", () => {
  expect(milligrams("0,035", "kg")).toBe(35000);
  expect(milligrams("0.001", "g")).toBe(1);
  expect(milligrams("0", "g")).toBe(0);
  expect(milligrams("", "kg")).toBeNull();
  expect(decimal(-12345n)).toBe("-12.345");
  expect(decimal(1, "kg")).toBe("0.000001");
  expect(decimal(0n)).toBe("0");
  for (const value of ["12e3", "-1", "0.0001", "9x", "9007199254741.992"]) {
    expect(() => milligrams(value, "g")).toThrow();
  }
  const result = rollup(summary, [{ ...component, measuredMg: Number.MAX_SAFE_INTEGER }]);
  expect(result.total.current).toBe(BigInt(Number.MAX_SAFE_INTEGER) * 6n);
});
