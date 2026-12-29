import { describe, expect, it } from "vitest";
import { applyBomChange, BomError, canEditSubsystem, parseBomChange, placementQuantities } from "../src/features/Bom/model.js";
import type { BomPlacement, BomRevision, BomWorkspace } from "../src/features/Bom/types.js";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const base = { season: "S27", expectedVersion: 0 };
const build = { id: id(1), name: "Track" };
const spare = { id: id(2), name: "Spare" };
const subsystemId = id(3);
const other = id(4);
const owner = { id: id(5), name: "Sam" };
const manager = { id: id(6), name: "Alex" };
const board: BomRevision = {
  id: id(7), kind: "assembly", partNumber: "DB", revision: "A", name: "Dashboard", source: "make",
  drawingUrl: "https://example.org/drawing.pdf",
};
const connector: BomRevision = {
  id: id(8), kind: "part", partNumber: "CN", revision: "1", name: "Connector", source: "buy", drawingUrl: null,
};
const root: BomPlacement = {
  id: id(9), buildId: build.id, subsystemId, parentId: null, revisionId: board.id, quantity: 2, unit: "each", ownerId: owner.id,
};
const child: BomPlacement = { ...root, id: id(10), parentId: root.id, revisionId: connector.id, quantity: 3 };
const empty: BomWorkspace = {
  season: base.season, closed: false, version: 0, viewerId: manager.id, canManage: true,
  editableSubsystemIds: [], members: [owner, manager], builds: [], revisions: [], placements: [], stages: {},
  subsystems: [
    { id: subsystemId, name: "Dashboard", code: "LV-DASH", systemId: id(11), systemName: "Electronics", archived: false,
      owners: [{ memberId: owner.id, name: owner.name }] },
    { id: other, name: "Sensors", code: "LV-ECU", systemId: id(11), systemName: "Electronics", archived: false,
      owners: [{ memberId: null, name: owner.name }] },
  ],
};
const existing = { ...empty, builds: [build, spare], revisions: [board, connector], placements: [root, child] };
const assigned = { ...existing, canManage: false, viewerId: owner.id, editableSubsystemIds: [subsystemId] };
const edit = (placement: BomPlacement) => ({ ...base, action: "edit_placement" as const, placement });
const remove = (item: BomPlacement) => ({ ...base, action: "remove_placement" as const, id: item.id });

describe("season bill of materials", () => {
  it("creates independent builds and keeps both pinned when adding another revision", () => {
    let state = applyBomChange(empty, { ...base, action: "create_build", build });
    state = applyBomChange(state, { ...base, expectedVersion: 1, action: "create_build", build: spare });
    state = applyBomChange(state, { ...base, expectedVersion: 2, action: "add_revision", subsystemId, revision: board });
    state = applyBomChange(state, { ...base, expectedVersion: 3, action: "place_revision", placement: root });
    const duplicate = { ...root, id: id(20), buildId: spare.id };
    state = applyBomChange(state, { ...base, expectedVersion: 4, action: "place_revision", placement: duplicate });
    const updated = { ...board, id: id(21), revision: "B", drawingUrl: null };
    state = applyBomChange(state, { ...base, expectedVersion: 5, action: "add_revision", subsystemId, revision: updated });
    expect(state).toMatchObject({ version: 6, builds: [build, spare], revisions: [board, updated], placements: [root, duplicate] });
    const changed = applyBomChange(state, { ...edit({ ...root, revisionId: updated.id }), expectedVersion: 6 });
    expect(changed.placements[1]).toEqual(duplicate);
    expect(state.placements[0]).toEqual(root);
    expect(empty.builds).toEqual([]);
  });

  it("requires an active subsystem assignment, never just a name or placement owner", () => {
    expect(applyBomChange(assigned, edit({ ...child, quantity: 4 })).placements[1].quantity).toBe(4);
    expect(canEditSubsystem({ ...assigned, editableSubsystemIds: [other] }, other)).toBe(false);
    expect(canEditSubsystem({ ...assigned, subsystems: [{ ...assigned.subsystems[0], archived: true }] }, subsystemId)).toBe(false);
    expect(() => applyBomChange({ ...assigned, editableSubsystemIds: [] }, remove(child))).toThrow(expect.objectContaining({ status: 403 }));
    expect(() => applyBomChange(assigned, { ...base, action: "create_build", build })).toThrow(expect.objectContaining({ status: 403 }));
    expect(() => applyBomChange(assigned, { ...base, action: "add_revision", subsystemId: other, revision: board })).toThrow(expect.objectContaining({ status: 403 }));
  });

  it("authorizes source and target and moves the entire branch together", () => {
    const move = edit({ ...root, subsystemId: other });
    expect(() => applyBomChange(assigned, move)).toThrow(expect.objectContaining({ status: 403 }));
    const moved = applyBomChange(existing, move);
    expect(moved.placements.map(item => item.subsystemId)).toEqual([other, other]);
    expect(() => applyBomChange({ ...assigned, placements: moved.placements, version: 1 }, { ...edit(root), expectedVersion: 1 }))
      .toThrow(expect.objectContaining({ status: 403 }));
    expect(placementQuantities(moved, build.id).get(child.id)).toBe(6);
  });

  it("rejects a stale write or a season change and prevents edits in closed seasons", () => {
    for (const change of [{ version: 1 }, { season: "S28" }, { closed: true }]) {
      expect(() => applyBomChange({ ...existing, ...change }, remove(child))).toThrow(expect.objectContaining({ status: 409 }));
    }
    expect(() => applyBomChange(existing, remove(root))).toThrow(BomError);
    expect(applyBomChange(existing, remove(child)).placements).toEqual([root]);
  });

  it("rejects missing references, cross-build placements and cycles without mutating anything", () => {
    const snapshot = structuredClone(existing);
    for (const placement of [
      { ...root, parentId: root.id }, { ...root, parentId: child.id }, { ...root, revisionId: connector.id },
      { ...child, parentId: id(30) }, { ...child, revisionId: id(31) }, { ...child, ownerId: id(32) },
      { ...child, buildId: spare.id, parentId: null }, { ...child, subsystemId: other },
    ]) expect(() => applyBomChange(existing, edit(placement))).toThrow(BomError);
    const inSpare = { ...child, id: id(33), buildId: spare.id };
    expect(() => applyBomChange(existing, { ...base, action: "place_revision", placement: inSpare })).toThrow(BomError);
    expect(existing).toEqual(snapshot);
  });

  it("rejects revision collisions and invalid links", () => {
    const add = (revision: BomRevision) => applyBomChange(existing, { ...base, action: "add_revision", subsystemId, revision });
    expect(() => add({ ...board, id: id(50), revision: "a" })).toThrow(BomError);
    expect(() => add({ ...board, id: id(51), revision: "B", kind: "part" })).toThrow(BomError);
    for (const drawingUrl of ["javascript:alert(0)", "https://me:password@example.org", "http://example.org", "bad link"]) {
      expect(() => add({ ...board, id: id(52), revision: "B", drawingUrl })).toThrow(BomError);
    }
  });

  it("ignores spoofed authorization and rejects malformed payloads", () => {
    expect(parseBomChange({ ...remove(child), canManage: true, viewerId: manager.id })).toEqual(remove(child));
    for (const input of [null, [], {}, { ...base, action: "delete_build" }, { ...remove(root), id: 1 },
      { ...edit(root), expectedVersion: -1 }, { ...edit(root), placement: { ...root, unit: "" } }]) {
      expect(() => parseBomChange(input)).toThrow(BomError);
    }
  });

  it.each([0, -1, 1.5, Number.NaN, Infinity, 2147483648])("rejects quantity %s", quantity => {
    expect(() => applyBomChange(existing, edit({ ...child, quantity }))).toThrow(BomError);
  });

  it("changes a status without touching the version, and drops it with the placement", () => {
    const stage = (id: string, value: unknown) => ({ ...base, action: "set_stage", id, stage: value });
    const done = applyBomChange(assigned, parseBomChange(stage(child.id, "done")));
    expect(done).toEqual({ ...assigned, stages: { [child.id]: "done" } });
    // Somebody else may have changed the bill of materials meanwhile.
    expect(applyBomChange({ ...done, version: 7 }, parseBomChange(stage(root.id, "ordered")))).toMatchObject({ version: 7, stages: { [root.id]: "ordered", [child.id]: "done" } });
    expect(applyBomChange(done, remove(child)).stages).toEqual({});
    expect(() => parseBomChange(stage(child.id, "lost"))).toThrow(BomError);
    for (const state of [{ ...assigned, closed: true }, { ...assigned, viewerId: manager.id }, { ...assigned, placements: [root] }])
      expect(() => applyBomChange(state, parseBomChange(stage(child.id, "done")))).toThrow(BomError);
  });

  it("bounds both multiplied demand and the sum of matching uses per unit and build", () => {
    const large = { ...root, quantity: 100_000_000 };
    const use = { ...child, quantity: 50_000_000 };
    const state = { ...existing, placements: [large, use] };
    expect(() => applyBomChange(state, edit({ ...large, quantity: 200_000_000 }))).toThrow(BomError);
    const again = { ...use, id: id(40) };
    const add = (placement: BomPlacement) => applyBomChange(state, { ...base, action: "place_revision", placement });
    expect(() => add(again)).toThrow(BomError);
    const separate = add({ ...again, unit: "box" });
    expect(placementQuantities(separate, build.id).get(again.id)).toBe(5_000_000_000_000_000);
    expect(placementQuantities(separate, spare.id).size).toBe(0);
  });
});
