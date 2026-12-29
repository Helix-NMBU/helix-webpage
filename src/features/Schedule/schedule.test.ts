import { describe, expect, it } from "vitest";
import type { ProjectWorkspace, Task } from "../ProjectManagement/types";
import { withStepDeadlines } from "./deadlines";
import { applyScheduleChange, canPlan, columnStatus, componentStages, finishDesign, followConcepts, partStagesFrom, planSchedule, usualSteps, type Schedule, type ScheduledComponent, type Step } from "./schedule";

const step = (id: string, changes: Partial<Step> = {}): Step => ({ id, componentId: "hub", title: id, type: "manufacturing", status: "todo", days: 1, machine: "", waitsFor: [], assigneeIds: [], startedOn: null, revision: 1, ...changes });
const component: ScheduledComponent & { due: string } = { id: "hub", projectId: "rear", name: "Hub", system: "Suspension", owners: [{ memberId: "me", name: "Me" }], readyAt: "2027-01-01", due: "2027-01-15", sources: ["make"], concepts: [{ id: "only", name: "", chosen: true, stepId: null }], choiceStepId: null };
const schedule = (changes: Partial<Schedule> = {}): Schedule => ({
  season: "S27", viewerId: "me", closed: false, seasonEnd: "2027-04-01", members: [], components: [component],
  projects: [{ id: "rear", name: "Rear", access: "member", deadline: null, memberIds: ["me", "other"] }], steps: [step("order", { type: "procurement" }), step("make", { waitsFor: ["order"] }), step("fit", { type: "assembly", waitsFor: ["make"] })], ...changes,
});
const fields = { title: "New", type: "testing" as const, days: 2, machine: "", waitsFor: [], assigneeIds: [] };

describe("a change to the schedule", () => {
  it("is for owners and project leads, while assignees report on their own steps", () => {
    const other = schedule({ viewerId: "other", steps: [step("make", { assigneeIds: ["other"] }), step("fit")] });
    expect(canPlan(schedule(), component)).toBe(true);
    expect(canPlan(other, component)).toBe(false);
    expect(applyScheduleChange(other, { action: "setStatus", id: "make", expectedRevision: 1, status: "done" }).steps[0]).toMatchObject({ status: "done", revision: 2 });
    expect(() => applyScheduleChange(other, { action: "setStatus", id: "fit", expectedRevision: 1, status: "done" })).toThrow("Only the owners");
    expect(() => applyScheduleChange({ ...other, projects: [{ ...other.projects[0], memberIds: ["me"] }] }, { action: "setStatus", id: "make", expectedRevision: 1, status: "done" })).toThrow("Only the owners");
    expect(() => applyScheduleChange(schedule({ closed: true }), { action: "setDue", componentId: "hub", due: "2027-02-01" })).toThrow("closed");
  });
  it("starts the clock when work begins and joins links around a removed step", () => {
    const started = applyScheduleChange(schedule(), { action: "setStatus", id: "order", expectedRevision: 1, status: "in_progress" }, "2027-01-04");
    expect(started.steps[0].startedOn).toBe("2027-01-04");
    expect(applyScheduleChange(started, { action: "setStatus", id: "order", expectedRevision: 2, status: "todo" }).steps[0].startedOn).toBeNull();
    expect(applyScheduleChange(schedule(), { action: "removeStep", id: "make", expectedRevision: 1 }).steps.map(item => item.waitsFor)).toEqual([[], ["order"]]);
  });
  it("refuses circles, also through itself", () => {
    const save = (id: string, waitsFor: string[]) => () => applyScheduleChange(schedule(), { action: "saveStep", id, expectedRevision: 1, fields: { ...fields, waitsFor } });
    expect(save("order", ["fit"])).toThrow("wait for each other");
    expect(save("order", ["order"])).toThrow("wait for each other");
    expect(save("fit", ["order"])).not.toThrow();
  });
  it("aims for the project's date, or else for when the car has to be finished", () => {
    const unplanned = (deadline: string | null, seasonEnd: string | null) => applyScheduleChange(schedule({ seasonEnd, components: [{ ...component, due: null }], steps: [], projects: [{ ...schedule().projects[0], deadline }] }), { action: "planComponent", componentId: "hub" }).components[0].due;
    expect(unplanned("2027-03-01", "2027-04-01")).toBe("2027-03-01");
    expect(unplanned(null, "2027-04-01")).toBe("2027-04-01");
    expect(() => unplanned(null, null)).toThrow("target date");
  });
});

it("makes a first plan that fits how the parts are made", () => {
  let next = 0;
  const steps = (sources: ("make" | "buy")[]) => usualSteps({ ...component, sources, owners: [...component.owners, { memberId: "elsewhere", name: "E" }, { memberId: null, name: "N" }] }, ["me"], () => String(next++));
  expect(steps(["buy"]).map(item => item.title)).toEqual(["Get parts for Hub", "Assemble Hub"]);
  expect(steps(["make"]).map(item => item.type)).toEqual(["procurement", "preparation", "manufacturing", "inspection", "assembly"]);
  expect(steps([])).toHaveLength(5);
  // A component that is still being designed gets its design steps too.
  expect(usualSteps({ ...component, sources: [], readyAt: null }, ["me"], () => String(next++)).map(item => item.type).slice(0, 3)).toEqual(["design", "design-review", "procurement"]);
  expect(steps(["buy"])[1]).toMatchObject({ assigneeIds: ["me"], waitsFor: [expect.any(String)] });
});

describe("the concepts of a component", () => {
  let next = 0;
  const newId = () => `new${next++}`;
  const concept = (id: string, changes = {}) => ({ id, name: id, chosen: false, stepId: null as string | null, ...changes });
  const designing = { ...component, readyAt: null };
  const planned = schedule({ components: [designing], steps: [step("draw", { type: "design" }), step("order", { type: "procurement", waitsFor: ["draw"] }), step("start", { type: "design", status: "in_progress" })] });
  const withComponent = (from: Schedule, changes: Partial<ScheduledComponent>) => ({ ...from, components: from.components.map(item => ({ ...item, ...changes })) });
  const explore = () => {
    const after = followConcepts(withComponent(planned, { concepts: [concept("steel"), concept("aluminium")] }), "hub", { concepts: [concept("steel", { name: "" })] }, newId);
    return { ...withComponent(planned, { concepts: after.concepts, choiceStepId: after.choiceStepId }), steps: after.steps };
  };
  const statusOf = (from: { steps: Step[] }) => Object.fromEntries(from.steps.map(item => [item.title, item.status]));

  it("are explored beside each other, and the rest of the plan waits for the choice", () => {
    const { steps, components: [{ concepts, choiceStepId }] } = explore();
    const choice = steps.find(item => item.id === choiceStepId)!;
    expect(steps.map(item => item.title)).toEqual(["draw", "order", "start", "Explore steel", "Explore aluminium", "Choose concept for Hub"]);
    expect(choice.waitsFor).toEqual(concepts.map(item => item.stepId));
    expect(steps[0].waitsFor).toEqual([choiceStepId]);
    // Work that has started keeps its links, and so does what already waits for something else.
    expect([steps[1].waitsFor, steps[2].waitsFor]).toEqual([["draw"], []]);
  });
  it("hold back everything after the design until one is chosen", () => {
    const from = explore();
    const start = (id: string, status: "in_progress" | "done" = "in_progress") => () => applyScheduleChange(from, { action: "setStatus", id, expectedRevision: 1, status });
    expect(start("order")).toThrow("Choose a concept before starting this.");
    expect(start("draw")).not.toThrow();
    const choice = from.components[0].choiceStepId!;
    expect(start(choice)).not.toThrow();
    expect(start(choice, "done")).toThrow("Choose the concept under Design");
    expect(() => applyScheduleChange(from, { action: "saveStep", id: "start", expectedRevision: 1, fields: { ...fields, type: "procurement" } })).toThrow("Choose a concept before");
  });
  it("close when one is chosen, and open again when the choice does", () => {
    const from = explore(), before = from.components[0];
    const decided = withComponent(from, { concepts: before.concepts.map(item => ({ ...item, chosen: item.id === "steel" })) });
    const after = { ...decided, ...followConcepts(decided, "hub", before, newId) };
    expect(statusOf(after)).toMatchObject({ "Explore steel": "done", "Explore aluminium": "cancelled", "Choose concept for Hub": "done", draw: "todo" });
    const again = followConcepts({ ...after, components: from.components }, "hub", decided.components[0], newId);
    expect(statusOf(again)).toMatchObject({ "Explore steel": "done", "Explore aluminium": "todo", "Choose concept for Hub": "todo" });
    expect(again.steps).toHaveLength(6);
  });
  it("leave with their steps, and one that is left needs no choice", () => {
    const from = explore(), before = from.components[0];
    const left = withComponent(from, { concepts: [{ ...before.concepts[0], chosen: true }] });
    const after = followConcepts(left, "hub", before, newId);
    expect(after.steps.map(item => item.title)).toEqual(["draw", "order", "start", "Explore steel"]);
    expect(after.steps[0].waitsFor).toEqual([before.concepts[0].stepId]);
    expect(after.choiceStepId).toBeNull();
  });
  it("have no steps without a plan", () => {
    const from = withComponent(planned, { due: null, concepts: [concept("steel"), concept("aluminium")] });
    expect(followConcepts(from, "hub", undefined, newId).steps).toBe(from.steps);
  });
  it("finish with the design, which drops steps for making what is only bought", () => {
    const from = schedule({ components: [{ ...component, sources: ["buy"] }], steps: [step("draw", { type: "design" }), step("order", { type: "procurement", waitsFor: ["draw"] }), step("make", { waitsFor: ["order"] }),
      step("special", { waitsFor: ["order"], revision: 2 }), step("fit", { type: "assembly", waitsFor: ["make"] })] });
    const steps = finishDesign(from, "hub");
    expect(steps.map(({ id, status, waitsFor }) => [id, status, waitsFor])).toEqual([["draw", "done", []], ["order", "todo", ["draw"]], ["special", "todo", ["order"]], ["fit", "todo", ["order"]]]);
  });
});

it("puts the steps of a component in stages", () => {
  const { steps } = schedule();
  const stages = (readyAt: string | null, items = steps) => componentStages({ ...component, readyAt }, items, planSchedule(schedule({ steps: items }), "2027-01-04").steps);
  expect(stages(null).map(({ stage, status, total }) => [stage, status, total])).toEqual([["design", "in_progress", 0], ["prepare", "todo", 1], ["production", "todo", 1], ["assembly", "todo", 1]]);
  expect(stages(null)[1].dates).toEqual({ start: "2027-01-04", finish: "2027-01-04", latest: "2027-01-13", slack: 7 });
  const ordered = [step("draw", { type: "design-review", status: "done" }), step("order", { type: "procurement", status: "done" }), step("rework", { type: "repair", status: "cancelled" })];
  expect(stages("2027-01-01", ordered).map(({ stage, readyForProduction }) => [stage, readyForProduction])).toEqual([["design", false], ["prepare", true]]);
  // The design is finished when its owners say so.
  expect(stages(null, ordered).map(({ status, readyForProduction }) => [status, readyForProduction])).toEqual([["in_progress", false], ["done", false]]);
});

it("sums up the steps of one stage", () => {
  const of = (...statuses: Step["status"][]) => columnStatus(statuses.map(status => ({ status })));
  expect(of()).toBeNull();
  expect(of("cancelled")).toBeNull();
  expect(of("done", "cancelled")).toEqual({ status: "done", done: 1, total: 1 });
  expect(of("done", "todo")).toEqual({ status: "in_progress", done: 1, total: 2 });
  expect(of("done", "blocked")?.status).toBe("blocked");
  expect(of("backlog", "todo")?.status).toBe("todo");
});

it("moves parts on with the work", () => {
  expect(partStagesFrom([step("a", { type: "procurement" }), step("b")])).toEqual({});
  expect(partStagesFrom([step("a", { type: "procurement", status: "done" }), step("b", { type: "procurement" })])).toEqual({ buy: "ordered" });
  expect(partStagesFrom([step("a", { status: "done" }), step("b", { type: "inspection" })])).toEqual({ make: "in_production" });
  expect(partStagesFrom([step("a", { status: "done" }), step("b", { type: "inspection", status: "cancelled" })])).toEqual({ make: "done" });
  expect(partStagesFrom([step("b", { type: "inspection", status: "done" })])).toEqual({});
});

it("gives tasks the deadline that the plan shows", () => {
  const steps = schedule().steps.map(item => ({ ...item, due: component.due }));
  const task = (id: string, deadline: string | null) => ({ id, deadline }) as Task;
  const workspace = { tasks: [task("fit", null), task("order", "2030-01-01"), task("elsewhere", "2027-01-14")] } as ProjectWorkspace;
  const { tasks } = withStepDeadlines(workspace, steps);
  expect(tasks).toEqual([{ id: "order", deadline: "2027-01-13", scheduled: true }, { id: "elsewhere", deadline: "2027-01-14" }, { id: "fit", deadline: "2027-01-15", scheduled: true }]);
  expect(planSchedule(schedule(), "2027-01-04").steps.get("order")!.latest).toBe("2027-01-13");
  expect(withStepDeadlines(workspace, [])).toBe(workspace);
});
