import { describe, expect, it } from "vitest";
import type { ProjectWorkspace, Task } from "../ProjectManagement/types";
import { withStepDeadlines } from "./deadlines";
import { applyScheduleChange, canPlan, columnStatus, componentStages, finishDesign, followConcepts, openStages, partStagesFrom, planSchedule, usualSteps, type Schedule, type ScheduledComponent, type Step } from "./schedule";

const step = (id: string, changes: Partial<Step> = {}): Step => ({ id, componentId: "hub", title: id, type: "manufacturing", status: "todo", days: 1, machine: "", waitsFor: [], assigneeIds: [], startedOn: null, revision: 1, suggested: false, ...changes });
const component: ScheduledComponent & { due: string } = { id: "hub", subsystemId: "hub-system", projectId: "rear", name: "Hub", system: "Suspension", owners: [{ memberId: "me", name: "Me" }], readyAt: "2027-01-01", due: "2027-01-15", sources: ["make"], supplies: [], concepts: [{ id: "only", name: "", chosen: true, stepId: null }], choiceStepId: null, confirmations: [], openFeedback: 0 };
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

describe("a suggested plan", () => {
  const suggested = (type: Step["type"], id: string, waitsFor: string[] = []) => step(id, { type, waitsFor, suggested: true });
  const from = schedule({ members: [{ id: "me", name: "Me" }], components: [{ ...component, readyAt: null }], steps: [suggested("design", "draw"), suggested("procurement", "order", ["draw"]), suggested("preparation", "book", ["order"]), suggested("manufacturing", "make", ["book"])] });
  /** The design is finished, and every part is in stock. */
  const ready = { ...from, components: [component] };
  const confirm = (schedule: Schedule, stage: "design" | "prepare" | "production" | "assembly") => applyScheduleChange(schedule, { action: "confirmStage", componentId: "hub", stage });
  const flags = ({ steps }: Schedule) => Object.fromEntries(steps.map(item => [item.id, item.suggested]));
  const add = (schedule: Schedule, type: Step["type"], last?: true) => applyScheduleChange(schedule, { action: "addStep", componentId: "hub", id: "new", fields: { ...fields, type }, ...last && { last } });

  it("is confirmed one stage at a time, in any order", () => {
    const after = confirm(ready, "prepare");
    expect(flags(after)).toEqual({ draw: true, order: false, book: false, make: true });
    expect(after.steps.map(item => item.revision)).toEqual([1, 2, 2, 1]);
    expect(after.components[0].confirmations).toEqual([{ stage: "prepare", name: "Me", at: expect.any(String) }]);
    expect(() => confirm(after, "prepare")).toThrow("already confirmed");
    expect(() => confirm(ready, "assembly")).toThrow("already confirmed");
    expect(() => confirm({ ...ready, viewerId: "other" }, "design")).toThrow("Only the owners");
  });
  it("can be edited but not worked on", () => {
    expect(() => applyScheduleChange(from, { action: "setStatus", id: "draw", expectedRevision: 1, status: "in_progress" })).toThrow("Confirm the plan for this stage first.");
    expect(applyScheduleChange(from, { action: "saveStep", id: "draw", expectedRevision: 1, fields: { ...fields, type: "design" } }).steps[0]).toMatchObject({ title: "New", suggested: true });
    expect(applyScheduleChange(confirm(from, "design"), { action: "setStatus", id: "draw", expectedRevision: 2, status: "in_progress" }).steps[0].status).toBe("in_progress");
  });
  it("decides whether new and moved steps are suggested too", () => {
    const after = confirm(ready, "prepare");
    expect(flags(add(ready, "preparation")).new).toBe(true);
    expect(flags(add(after, "preparation")).new).toBe(false);
    // Nothing is confirmed in an empty stage, unless it was before the last step went away.
    expect(flags(add(after, "assembly")).new).toBe(true);
    const emptied = { ...after, steps: after.steps.filter(item => !["order", "book"].includes(item.id)) };
    expect(flags(add(emptied, "preparation")).new).toBe(false);
    const move = (id: string, type: Step["type"]) => flags(applyScheduleChange(after, { action: "saveStep", id, expectedRevision: after.steps.find(item => item.id === id)!.revision, fields: { ...fields, type } }))[id];
    expect([move("make", "procurement"), move("book", "manufacturing"), move("book", "procurement")]).toEqual([false, true, false]);
  });
  it("gets steps at the end of a stage, before whatever follows", () => {
    const { steps } = add(ready, "preparation", true);
    expect(Object.fromEntries(steps.map(item => [item.id, item.waitsFor]))).toEqual({ draw: [], order: ["draw"], book: ["order"], make: ["new"], new: ["book"] });
    expect(add(ready, "assembly", true).steps.slice(-1)[0].waitsFor).toEqual([]);
  });
  it("waits for a concept after the design, and leaves nothing of the concepts that were not chosen", () => {
    const concepts = [{ id: "steel", name: "Steel", chosen: false, stepId: null }, { id: "wood", name: "Wood", chosen: false, stepId: null }];
    let next = 0;
    const undecided = { ...from, components: [{ ...from.components[0], concepts }] };
    const explored = followConcepts(undecided, "hub", component, () => `new${next++}`);
    expect(explored.steps.slice(4).every(item => item.suggested)).toBe(true);
    const planned = { ...undecided, components: [{ ...undecided.components[0], concepts: explored.concepts, choiceStepId: explored.choiceStepId }], steps: explored.steps };
    expect(() => confirm(planned, "prepare")).toThrow("Choose a concept before confirming this.");
    expect(() => confirm(planned, "design")).not.toThrow();
    const decided = { ...planned, components: [{ ...planned.components[0], concepts: explored.concepts.map(item => ({ ...item, chosen: item.id === "steel" })) }] };
    const after = followConcepts(decided, "hub", planned.components[0], () => `new${next++}`);
    expect(after.steps.slice(4).map(item => [item.title, item.status, item.suggested])).toEqual([["Explore Steel", "done", false], ["Choose concept for Hub", "done", false]]);
    expect(after.concepts[1].stepId).toBeNull();
    const again = followConcepts({ ...planned, steps: after.steps, components: [{ ...planned.components[0], concepts: after.concepts.map(item => ({ ...item, chosen: false })) }] }, "hub", decided.components[0], () => `new${next++}`);
    expect(again.steps.slice(4).map(item => [item.title, item.status, item.suggested])).toEqual([["Explore Steel", "done", false], ["Choose concept for Hub", "todo", true], ["Explore Wood", "todo", true]]);
  });
  it("is confirmed by finishing the design", () => {
    expect(finishDesign({ ...from, components: [{ ...from.components[0], readyAt: "2027-01-04" }] }, "hub").map(item => [item.status, item.suggested])).toEqual([["done", false], ["todo", true], ["todo", true], ["todo", true]]);
  });
  it("is not a task for anybody", () => {
    const workspace = { tasks: [{ id: "draw", deadline: null }, { id: "order", deadline: null }], progressEvents: [{ taskId: "draw" }, { taskId: "order" }] } as unknown as ProjectWorkspace;
    const shown = withStepDeadlines(workspace, confirm(ready, "prepare").steps.map(item => ({ ...item, due: component.due })));
    expect([shown.tasks.map(task => task.id), shown.progressEvents.map(event => event.taskId)]).toEqual([["order"], ["order"]]);
  });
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
    expect(start(choice, "done")).toThrow("Choose the concept on the page");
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

it("is in the concept phase until one of several concepts is chosen", () => {
  const concept = (id: string, chosen = false) => ({ id, name: id, chosen, stepId: `explore-${id}` });
  const steps = [step("explore-steel", { type: "design", status: "done" }), step("explore-wood", { type: "design" }), step("choose", { type: "design" }), step("draw", { type: "design" })];
  const phases = (concepts: ScheduledComponent["concepts"], items = steps) => componentStages({ ...component, readyAt: null, concepts, choiceStepId: "choose" }, items, new Map()).map(({ stage, status, done, total }) => [stage, status, done, total]);
  expect(phases([concept("steel"), concept("wood")])).toEqual([["concept", "in_progress", 1, 3], ["design", "todo", 0, 1]]);
  expect(phases([concept("steel", true), concept("wood")])).toEqual([["concept", "done", 1, 3], ["design", "todo", 0, 1]]);
  // Before the plan there are no steps to count.
  expect(phases([concept("steel"), concept("wood")], [])).toEqual([["concept", "in_progress", 0, 0], ["design", "todo", 0, 0]]);
  expect(phases([concept("steel", true)]).map(([stage]) => stage)).toEqual(["design"]);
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
  expect(partStagesFrom([step("a", { type: "procurement", status: "done" }), step("b", { type: "procurement" })])).toEqual({});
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

describe("the way to production", () => {
  const steps = [step("draw", { type: "design" }), step("order", { type: "procurement", suggested: true, days: 10 }), step("make", { suggested: true, waitsFor: ["order"] }), step("fit", { type: "assembly", suggested: true, waitsFor: ["make"] })];
  const supply = (supply: "unchecked" | "order" | "ordered" | "have", deliveryOn: string | null = null, extra = false) => ({ id: "part", name: "Bearing", quantity: 1, source: "buy" as const, supply, deliveryOn, extra });
  const at = (changes: Partial<ScheduledComponent>, own = steps) => schedule({ components: [{ ...component, ...changes }], steps: own });
  const open = (value: Schedule) => openStages(value).steps.map(item => item.id);
  const confirm = (value: Schedule, stage: "prepare" | "production") => () => applyScheduleChange(value, { action: "confirmStage", componentId: "hub", stage });

  it("opens one stage at a time", () => {
    expect(open(at({ readyAt: null, supplies: [supply("have")] }))).toEqual(["draw"]);
    expect(confirm(at({ readyAt: null }), "prepare")).toThrow("Lock the design first.");
    const unchecked = at({ supplies: [supply("unchecked")] });
    expect(open(unchecked)).toEqual(["draw", "order"]);
    expect(confirm(unchecked, "prepare")).toThrow("Check which parts to order first.");
    for (const left of [supply("order"), supply("ordered")]) {
      const waiting = at({ supplies: [supply("have"), left] });
      expect(open(waiting)).toEqual(["draw", "order"]);
      expect(confirm(waiting, "prepare")).not.toThrow();
      expect(confirm(waiting, "production")).toThrow("Every part needs to be in stock or have a delivery date first.");
      expect(() => applyScheduleChange(waiting, { action: "addStep", componentId: "hub", id: "new", fields })).toThrow("Every part needs");
    }
    // A possible extra that nobody has decided on does not hold production back.
    const settled = at({ supplies: [supply("have"), supply("ordered", "2027-01-08"), supply("unchecked", null, true)] });
    expect(open(settled)).toEqual(["draw", "order", "make", "fit"]);
    expect(confirm(settled, "production")).not.toThrow();
  });

  it("keeps showing work that somebody has agreed to", () => {
    expect(open(at({ readyAt: null }, steps.map(item => item.id === "make" ? { ...item, suggested: false } : item)))).toEqual(["draw", "make"]);
  });

  it("starts production after the last delivery", () => {
    const own = steps.slice(1), dates = (supplies: ScheduledComponent["supplies"]) => { const plan = planSchedule(at({ supplies }, own), "2027-01-04"); return [plan.steps.get("order")!.finish, plan.steps.get("make")!.start]; };
    // The guess is ten working days until the dates are confirmed.
    expect(dates([supply("ordered")])).toEqual(["2027-01-15", "2027-01-18"]);
    expect(dates([supply("ordered", "2027-01-06"), supply("ordered", "2027-01-08")])).toEqual(["2027-01-08", "2027-01-11"]);
    expect(dates([supply("have")])).toEqual(["2027-01-04", "2027-01-05"]);
  });
});
