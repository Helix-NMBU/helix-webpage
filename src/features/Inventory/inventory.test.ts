import { describe, expect, it } from "vitest";
import { isLedgerStock, KIND_LABELS, readQuantity, searchItems, type InventoryItem } from "./inventory";
import { readItemRows } from "./item-rows";

const item = (fields: Partial<InventoryItem>): InventoryItem => ({ id: fields.name ?? "", kind: "part", name: "", details: "", quantity: 1, unit: "pcs", location: "", season: null, revision: 1, fitted: 0, updatedBy: null, updatedAt: null, ...fields });
const items = [
  item({ name: "Bolt M6 × 20", kind: "fastener", location: "Drawer 4" }), item({ name: "Wheel hub", details: "HUB · A", location: "Shelf B2", season: "S26" }),
  item({ name: "Låsemutter M6", kind: "fastener", location: "Drawer 5" }),
];
const names = (query: string) => searchItems(items, query, kind => KIND_LABELS[kind]).map(found => found.name);

describe("inventory", () => {
  it("finds items by any of their words, across seasons", () => {
    expect(names("")).toHaveLength(3);
    expect(names("m6 drawer")).toEqual(["Bolt M6 × 20", "Låsemutter M6"]);
    expect(names("6 x 20")).toEqual(["Bolt M6 × 20"]);
    expect(names("s26 HUB")).toEqual(["Wheel hub"]);
    expect(names("lasemutter")).toEqual(["Låsemutter M6"]);
    expect(names("bolts fasteners")).toHaveLength(2);
    expect(names("hub drawer")).toEqual([]);
  });
  it("reads quantities the way people write them", () => {
    expect(["2.5", "2,5", "1 200", "0"].map(readQuantity)).toEqual([2.5, 2.5, 1200, 0]);
    for (const wrong of ["", "-1", "many", "1.2345"]) expect(() => readQuantity(wrong)).toThrow("Enter a quantity of zero or more.");
  });
  it("leaves the stock of this season to its deliveries", () => {
    expect(isLedgerStock({ revision: 0, season: "S27" }, "S27")).toBe(true);
    expect(isLedgerStock({ revision: 0, season: "S26" }, "S27")).toBe(false);
    expect(isLedgerStock({ revision: 1, season: "S27" }, "S27")).toBe(false);
  });
});

describe("rows from a sheet", () => {
  it("reads rows without headings in the usual order", () => {
    expect(readItemRows("Bolt M8\t120\tDrawer 1\tGrade 8.8\nSteel tube\t2,5 m\nDrill", "tool")).toEqual([
      { name: "Bolt M8", item: { kind: "tool", name: "Bolt M8", quantity: 120, unit: "pcs", location: "Drawer 1", details: "Grade 8.8", season: null } },
      { name: "Steel tube", item: expect.objectContaining({ quantity: 2.5, unit: "m", location: "" }) },
      { name: "Drill", item: expect.objectContaining({ quantity: 1, unit: "pcs" }) },
    ]);
  });
  it("recognizes headings in English and Norwegian", () => {
    const expected = expect.objectContaining({ name: "Mutter M6", quantity: 40, unit: "pcs", location: "Skuff 2", season: "S26" });
    expect(readItemRows("Sted\tNavn\tAntall\tSesong\nSkuff 2\tMutter M6\t40 stk\ts26", "fastener")).toEqual([{ name: "Mutter M6", item: expected }]);
    expect(readItemRows("Item\tQty\tUnit\tStorage location\tSeason\nMutter M6\t40\tpcs\tSkuff 2\tS26", "fastener")).toEqual([{ name: "Mutter M6", item: expected }]);
  });
  it("says what to correct", () => {
    expect(readItemRows("Bolt\tsome\n\t3", "fastener")).toEqual([{ name: "Bolt", problem: "Enter a quantity of zero or more." }, { name: "", problem: "Enter a name." }]);
  });
});
