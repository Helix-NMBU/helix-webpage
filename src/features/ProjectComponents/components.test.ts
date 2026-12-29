import { describe, expect, it } from "vitest";
import { platformNorwegian } from "../MemberPlatform/platform-copy";
import type { PartStage } from "../Bom/types";
import { componentsNorwegian } from "./copy";
import {
  componentFields, conceptIsOpen, isUndecided, parseComponentChange, componentPermissions, componentProgress, componentsToBudget, componentTotals, itemFields, priceToOre, supplierFields, formatAmount, type ComponentConcept, type ProjectComponent, type ProjectItem,
} from "./components";

const item = (changes: Partial<ProjectItem> = {}): ProjectItem =>
  ({ id: "i", description: "Billet", quantity: 2, unitOre: "210050", source: "buy", supplier: "", link: null, extra: false, revisionId: null, part: null, ...changes });
const concept = (id: string, changes: Partial<ComponentConcept> = {}): ComponentConcept => ({ id, name: id, description: "", link: null, chosen: false, reason: "", items: [], ...changes });
const component = (changes: Partial<ProjectComponent> = {}): ProjectComponent =>
  ({ id: "a", subsystemId: "s", name: "Uprights", owners: [{ memberId: "owner", name: "Owner" }], description: "", link: null, readyAt: null, revision: 1, budget: null, items: [item()], concepts: [concept("only", { chosen: true })], ...changes });

describe("components", () => {
  it("adds exact amounts and keeps possible extras and missing prices apart", () => {
    expect(componentTotals([item(), item({ quantity: 1, unitOre: "0" }), item({ unitOre: "1", extra: true }), item({ unitOre: null })]))
      .toEqual({ expected: 420100n, extra: 2n, hasExtra: true, unpriced: 1 });
    expect(priceToOre("2 100,50")).toBe("210050");
    expect(priceToOre("0")).toBe("0");
    expect(priceToOre(" ")).toBeNull();
    for (const price of ["-1", "abc", "1000000000"]) expect(() => priceToOre(price)).toThrow("Enter a price of zero or more.");
  });
  it("offers a component to the budget only when it is ready and not there already", () => {
    const ready = component({ readyAt: "2027-01-04" });
    expect(componentsToBudget([component(), component({ readyAt: "2027-01-04", budget: "draft" }), ready])).toEqual([ready]);
  });
  it("keeps a concept open until another one is chosen or the design is finished", () => {
    const steel = concept("steel"), aluminium = concept("aluminium");
    expect(conceptIsOpen(component(), concept("only", { chosen: true }))).toBe(true);
    expect(isUndecided({ concepts: [steel, aluminium] })).toBe(true);
    expect(conceptIsOpen(component({ concepts: [steel, aluminium] }), steel)).toBe(true);
    const chosen = { ...steel, chosen: true }, decided = component({ concepts: [chosen, aluminium] });
    expect([conceptIsOpen(decided, chosen), conceptIsOpen(decided, aluminium), conceptIsOpen({ ...decided, readyAt: "2027-01-04" }, chosen)]).toEqual([true, false, false]);
    const id = "63000000-0000-4000-8000-000000000001", target = { componentId: id, conceptId: id, expectedRevision: 1 };
    expect(() => parseComponentChange({ action: "chooseConcept", ...target, reason: " " })).toThrow("Write why");
    expect(() => parseComponentChange({ action: "addConcept", ...target, name: " " })).toThrow("Give the concept a name");
    expect(() => parseComponentChange({ action: "chooseConcept", ...target, conceptId: undefined, reason: "Light" })).toThrow("Check the component details.");
  });
  it("gives every owner and the leads the same control", () => {
    const permissions = (access: "manage" | "member" | "view", viewerId: string, closed = false, managesCatalog = false) =>
      componentPermissions({ access, viewerId, closed, managesCatalog }, component({ owners: ["owner", "second", null].map(memberId => ({ memberId, name: "Person" })) }));
    const allowed = (...input: Parameters<typeof permissions>) => permissions(...input).canEdit;
    expect([allowed("manage", "lead"), allowed("member", "owner"), allowed("member", "second")]).toEqual([true, true, true]);
    expect([allowed("member", "other"), allowed("view", "owner"), allowed("manage", "lead", true)]).toEqual([false, false, false]);
    // The bill of materials follows the vehicle systems, so leading the project is not enough.
    expect([permissions("member", "owner"), permissions("manage", "lead"), permissions("manage", "lead", false, true), permissions("view", "owner")].map(item => item.canBuild))
      .toEqual([true, false, true, false]);
  });
  it("follows the parts from design to done", () => {
    const part = (stage: PartStage, committed = 0, received = 0) => ({ stage, required: 4, committed, received });
    const progress = (...parts: ReturnType<typeof part>[]) => { const { stage, done, total } = componentProgress("2027-01-04", parts); return [stage, done, total]; };
    expect(componentProgress(null, []).stage).toBe("designing");
    expect([progress(), progress(part("designed"), part("designed", 3))]).toEqual([["ready", 0, 0], ["ready", 0, 2]]);
    // Enough purchased or received parts move the status on without anybody setting it.
    expect(progress(part("designed", 4), part("designed"))).toEqual(["in_production", 0, 2]);
    expect(progress(part("designed", 4, 4), part("in_production", 4))).toEqual(["in_production", 1, 2]);
    expect(progress(part("done"), part("designed", 4, 4))).toEqual(["done", 2, 2]);
  });
  it("explains invalid input", () => {
    const fields = { description: " Machined ", link: " " };
    expect(componentFields(fields)).toEqual({ description: "Machined", link: null, name: "" });
    expect(() => componentFields({ ...fields, link: "http://example.com" })).toThrow("Paste a link that starts with https://.");
    expect(() => itemFields({ ...item(), quantity: 1.5 })).toThrow("Enter a whole quantity");
    expect(() => itemFields({ ...item(), source: "rent" })).toThrow("Check the component details.");
  });
  it("shows whole amounts without decimals", () => {
    expect([185000n, 38950n, 0n].map(formatAmount).map(text => text.replace(/\s/g, " "))).toEqual(["1 850", "389,50", "0"]);
  });
  it("reads a supplier or a product link from one field", () => {
    const before = { supplier: "shop.example", link: "https://shop.example/bolt" };
    expect(supplierFields(" Metal shop ")).toEqual({ supplier: "Metal shop", link: null });
    expect(supplierFields("https://www.shop.example/bolt")).toEqual({ ...before, link: "https://www.shop.example/bolt" });
    expect(supplierFields("shop.example", before)).toEqual(before);
    expect(supplierFields("", before)).toEqual({ supplier: "", link: null });
    expect(() => supplierFields("http://shop.example")).toThrow("Paste a link that starts with https://.");
  });
  it("does not change a translation used elsewhere", () => {
    for (const [key, text] of Object.entries(componentsNorwegian)) expect([key, platformNorwegian[key]]).toEqual([key, text]);
  });
});
