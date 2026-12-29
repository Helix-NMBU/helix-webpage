import { expect, it } from "vitest";
import { checkInstalledComponents, stockMovement, stockState, stockView, type StockMovement } from "../src/features/Bom/stock/model.js";
import type { BomWorkspace } from "../src/features/Bom/types.js";

const id = (n: number) => "15000000-0000-4000-8000-" + String(n).padStart(12, "0");
const buildId = id(1), placementId = id(2), revisionId = id(3), subsystemId = id(4);
const placement = { id: placementId, buildId, revisionId, subsystemId, unit: "pcs", quantity: 1, parentId: null, ownerId: null };
const revision = { id: revisionId, name: "Hub", revision: "A", partNumber: "H", source: "make", kind: "part", drawingUrl: null } as const;
const subsystem = { id: subsystemId, name: "Front", code: "F", systemId: id(6), systemName: "Wheels",
  archived: false, owners: [{ memberId: id(8), name: "Editor" }] };
const bom: BomWorkspace = {
  season: "S27", closed: false, viewerId: id(8), version: 1, canManage: false, editableSubsystemIds: [subsystemId],
  builds: [{ id: buildId, name: "Track car" }], members: [], subsystems: [subsystem, { ...subsystem, id: id(7) }],
  revisions: [revision, { ...revision, revision: "B", id: id(9) }],
  placements: [placement, { ...placement, id: id(10), revisionId: id(9) }, { ...placement, id: id(11), subsystemId: id(7) }], stages: {},
};

function fixture() {
  const moves: StockMovement[] = [];
  function move(action: string, values: object = {}, workspace = bom) {
    const n = moves.length;
    const row = stockMovement(workspace, stockView(workspace, buildId, moves, []), {
      season: "S27", buildId, placementId, action, expectedCount: n, expectedVersion: 1, id: id(20 + n),
      at: new Date(Date.UTC(2026, 0, 1, n)).toISOString(), ...values,
    });
    moves.push(row);
    return row.id;
  }
  const batchId = move("add", { location: "Shelf 1", quantity: 3 });
  const componentId = move("register", { serial: "H1", batchId });
  return { moves, move, batchId, componentId };
}

it("requires the correct season, branch, IDs, quantity, revision and date", () => {
  const { moves, move, batchId, componentId } = fixture();
  const input = { batchId, quantity: 1 };
  for (const bad of [
    { season: "S26" }, { expectedVersion: 0 }, { buildId: id(0) }, { placementId: id(10) }, { batchId: id(50) },
    { quantity: 0 }, { quantity: -1 }, { quantity: 0.5 }, { quantity: 3 }, { at: "2026-02-30T12:00:00.000Z" },
    { at: "2025-01-01T12:00:00.000Z" }, { at: "9999-12-01T12:00:00.000Z" },
  ]) expect(() => move("consume", { ...input, ...bad })).toThrow();
  expect(() => move("consume", input, { ...bom, closed: true })).toThrow(/closed/);
  expect(() => move("consume", input, { ...bom, editableSubsystemIds: [] })).toThrow(/cannot edit/);
  expect(() => move("install", { componentId, placementId: id(11) })).toThrow(/cannot edit/);
  expect(() => move("install", { componentId, placementId: id(10) })).toThrow(/revision/);
  expect(() => move("install", { componentId }, { ...bom, placements: [{ ...placement, unit: "sets" }] })).toThrow(/unit/);
  expect(stockState(moves).batches[0].remaining).toBe(2);
});

it("protects the fitted set across a replacement, design edits and retirement", () => {
  const { moves, move, batchId, componentId } = fixture();
  const replacement = move("register", { serial: "H2", batchId });
  move("install", { componentId });
  const during = moves[3].at;
  expect(() => move("install", { componentId })).toThrow();
  expect(() => move("retire", { componentId })).toThrow();
  expect(() => checkInstalledComponents({ ...bom, placements: [{ ...placement, revisionId: id(9) }] }, buildId, moves)).toThrow();
  move("remove", { componentId });
  expect(() => move("install", { componentId: replacement, at: during })).toThrow(/time/);
  move("install", { componentId: replacement });
  move("retire", { componentId });
  expect(() => move("install", { componentId })).toThrow();
  expect(() => move("register", { serial: " h1 ", batchId })).toThrow(/already/);
  expect(stockState(moves, during).components.map(c => c.placementId)).toEqual([placementId, null]);
  expect(stockState(moves).components.map(c => c.placementId)).toEqual([null, placementId]);
});
