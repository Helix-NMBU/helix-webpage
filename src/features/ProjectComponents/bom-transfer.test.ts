import { expect, it } from "vitest";
import type { BomWorkspace } from "../Bom/types";
import { addItemsToBom, removeItemsFromBom } from "./bom-transfer";
import type { ProjectComponent, ProjectItem } from "./components";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const subsystemId = id(1), buildId = id(2), owner = id(3);
const empty: BomWorkspace = {
  season: "S27", version: 4, canManage: false, viewerId: owner, closed: false, editableSubsystemIds: [subsystemId],
  subsystems: [{ id: subsystemId, systemId: id(9), systemName: "Suspension", code: "SU-UP", name: "Uprights", archived: false, owners: [{ memberId: owner, name: "Owner" }] }],
  members: [{ id: owner, name: "Owner" }], builds: [{ id: buildId, name: "Car" }], revisions: [], placements: [], stages: {},
};
const item = (n: number, changes: Partial<ProjectItem> = {}): ProjectItem =>
  ({ id: id(n), description: `Item ${n}`, quantity: 2, unitOre: "100", source: "make", supplier: "", link: null, extra: false, supply: "unchecked", deliveryOn: null, revisionId: null, part: null, ...changes });
const component = (items: ProjectItem[], changes: Partial<ProjectComponent> = {}): ProjectComponent =>
  ({ id: id(5), subsystemId, name: "Uprights", owners: [{ memberId: owner, name: "Owner" }], description: "", link: "https://example.com/cad", readyAt: "2027-01-04", revision: 1, budget: null, items, concepts: [], ...changes });
const numbers = (bom: BomWorkspace) => bom.placements.map(({ revisionId }) => bom.revisions.find(revision => revision.id === revisionId)!).map(part => `${part.partNumber} ${part.revision}`);
/** Stores the result on the items, as both the server and the local mode do. */
const placed = (items: ProjectItem[], { items: saved }: ReturnType<typeof addItemsToBom>) => items.map(before => {
  const now = saved.find(entry => entry.itemId === before.id);
  return now ? { ...before, revisionId: now.revisionId, part: { placementId: now.placementId, buildId, number: "", revision: "", stage: "designed" as const, required: 2, committed: 0, received: 0 } } : before;
});

it("numbers parts after the subsystem and continues where the last one ended", () => {
  const items = [item(10), item(11, { source: "buy" })];
  const first = addItemsToBom(empty, component(items), buildId, items.map(({ id }) => id));
  expect(numbers(first.bom)).toEqual(["SU-UP-001 A", "SU-UP-002 A"]);
  expect(first.bom.version).toBe(5);
  // Only a part that Helix makes gets the design as its drawing.
  expect(first.revisions.map(({ name, kind, source, drawingUrl }) => ({ name, kind, source, drawingUrl }))).toEqual([
    { name: "Item 10", kind: "part", source: "make", drawingUrl: "https://example.com/cad" }, { name: "Item 11", kind: "part", source: "buy", drawingUrl: null }]);
  expect(first.placements[0]).toMatchObject({ buildId, subsystemId, parentId: null, quantity: 2, unit: "pcs", ownerId: owner });
  const added = [...first.bom.revisions, { ...first.revisions[0], id: id(80), partNumber: "su-up-041" }, { ...first.revisions[0], id: id(81), partNumber: "SU-UP-PIN" }];
  expect(numbers(addItemsToBom({ ...first.bom, revisions: added }, component([item(12)]), buildId, [id(12)]).bom)).toContain("SU-UP-042 A");
});

it("gives an item its number back, with a new revision only when the part changed", () => {
  const items = [item(10), item(11)];
  const first = addItemsToBom(empty, component(items), buildId, items.map(({ id }) => id));
  const inBom = placed(items, first);
  const removed = removeItemsFromBom({ ...first.bom, stages: { [first.placements[0].id]: "done" } }, { items: inBom });
  expect(removed.bom).toMatchObject({ placements: [], stages: {}, version: 6, revisions: first.revisions });
  const again = inBom.map(before => ({ ...before, part: null }));
  const second = addItemsToBom(removed.bom, component([{ ...again[0], description: "Lighter" }, { ...again[1], quantity: 9 }]), buildId, items.map(({ id }) => id));
  expect(numbers(second.bom)).toEqual(["SU-UP-001 B", "SU-UP-002 A"]);
  expect(second.revisions).toHaveLength(1);
});

it("assigns nobody when several people share the subsystem, and refuses what the viewer cannot build", () => {
  const items = [item(10)];
  const shared = component(items, { owners: [{ memberId: owner, name: "Owner" }, { memberId: null, name: "Second" }] });
  expect(addItemsToBom(empty, shared, buildId, [id(10)]).placements[0].ownerId).toBeNull();
  expect(() => addItemsToBom({ ...empty, editableSubsystemIds: [] }, component(items), buildId, [id(10)])).toThrow("You cannot edit this subsystem.");
  expect(() => addItemsToBom(empty, component(items), id(99), [id(10)])).toThrow();
  const first = addItemsToBom(empty, component(items), buildId, [id(10)]);
  for (const change of [() => addItemsToBom(first.bom, component(placed(items, first)), buildId, [id(10)]), () => removeItemsFromBom(first.bom, { items })])
    expect(change).toThrow("Someone else changed this subsystem.");
});
