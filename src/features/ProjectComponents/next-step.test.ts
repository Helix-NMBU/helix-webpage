import { expect, it } from "vitest";
import type { Step } from "../Schedule/schedule";
import type { ComponentConcept, ProjectItem } from "./components";
import { nextStep } from "./next-step";

const item = (changes: Partial<ProjectItem> = {}): ProjectItem => ({ id: "i", description: "Billet", quantity: 1, unitOre: "100", source: "buy", supplier: "", link: null, extra: false, revisionId: null, part: null, ...changes });
const concept = (id: string, changes: Partial<ComponentConcept> = {}): ComponentConcept => ({ id, name: id, description: "Milled", link: null, chosen: false, reason: "", items: [item()], ...changes });
const step = (id: string, changes: Partial<Step> = {}): Step => ({ id, componentId: "c", title: id, type: "assembly", status: "todo", days: 1, machine: "", waitsFor: [], assigneeIds: [], startedOn: null, suggested: false, revision: 1, ...changes });
const part = {} as ProjectItem["part"];
const none = { notes: "", link: null, previous: null };

function next(concepts: ComponentConcept[], { readyAt = null as string | null, notes = "Too heavy", openFeedback = 0, steps = [] as Step[], hasBuild = false, linked = false } = {}) {
  return nextStep({
    component: { readyAt, concepts, items: concepts.find(entry => entry.chosen)?.items ?? [] }, scheduled: { id: "c", concepts: concepts.map(({ id, name, chosen }) => ({ id, name, chosen, stepId: null })), openFeedback },
    steps, lastYear: { ...none, notes }, hasBuild,
    files: { files: linked ? (["cad", "report"] as const).map(kind => ({ id: kind, conceptId: "a", kind, title: kind, url: "https://drive.google.com/file/d/1/view" })) : [], notNeeded: [] },
  });
}

it("leads the owners through the design", () => {
  const only = (changes: Partial<ComponentConcept> = {}) => [concept("a", { chosen: true, ...changes })];
  expect(next(only({ description: "" }), { notes: "" })).toEqual({ kind: "lastYear" });
  expect(next(only({ description: "", items: [] }))).toEqual({ kind: "describe", conceptId: "a" });
  expect(next(only({ items: [] }))).toEqual({ kind: "cost", conceptId: "a" });
  expect(next(only({ items: [item({ unitOre: null })] }))).toEqual({ kind: "cost", conceptId: "a" });
  expect(next(only(), { openFeedback: 1 })).toEqual({ kind: "feedback" });
  expect(next(only())).toEqual({ kind: "finish" });
});

it("covers every concept until one is chosen, and then only that one", () => {
  expect(next([concept("a"), concept("b", { description: "" })])).toEqual({ kind: "describe", conceptId: "b" });
  expect(next([concept("a"), concept("b", { items: [] })])).toEqual({ kind: "cost", conceptId: "b" });
  expect(next([concept("a"), concept("b")])).toEqual({ kind: "choose" });
  expect(next([concept("a", { chosen: true }), concept("b", { description: "", items: [] })])).toEqual({ kind: "finish" });
});

it("follows a finished design to the car", () => {
  const readyAt = "2027-01-04T09:00:00Z";
  const ready = (...items: ProjectItem[]) => [concept("a", { chosen: true, items })];
  expect(next(ready(item()), { readyAt, hasBuild: true })).toEqual({ kind: "bom" });
  const steps = [step("Order", { type: "procurement" }), step("Assemble", { waitsFor: ["Order"], suggested: true })];
  expect(next(ready(item()), { readyAt, steps })).toEqual({ kind: "plan" });
  // An extra part can wait, and the plan is confirmed.
  const confirmed = steps.map(entry => ({ ...entry, suggested: false }));
  const placed = ready(item({ part }), item({ id: "j", extra: true }));
  expect(next(placed, { readyAt, hasBuild: true, steps: confirmed })).toEqual({ kind: "files", conceptId: "a" });
  expect(next(placed, { readyAt, hasBuild: true, steps: confirmed, linked: true, openFeedback: 2 })).toEqual({ kind: "feedback" });
  expect(next(placed, { readyAt, steps: confirmed, linked: true })).toEqual({ kind: "step", id: "Order", title: "Order" });
  const ordered = confirmed.map(entry => entry.id === "Order" ? { ...entry, status: "done" as const } : entry);
  expect(next(placed, { readyAt, steps: ordered, linked: true })).toEqual({ kind: "step", id: "Assemble", title: "Assemble" });
  expect(next(placed, { readyAt, steps: ordered.map(entry => ({ ...entry, status: "done" as const })), linked: true })).toBeNull();
});
