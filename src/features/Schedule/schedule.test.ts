import { describe, expect, it } from "vitest";
import type { ProjectWorkspace, Task } from "../ProjectManagement/types";
import { withStepDeadlines } from "./deadlines";
import { applyScheduleChange, canPlan, columnStatus, partStagesFrom, planSchedule, usualSteps, type Schedule, type Step } from "./schedule";

const step = (id: string, changes: Partial<Step> = {}): Step => ({ id, componentId: "hub", title: id, type: "manufacturing", status: "todo", days: 1, machine: "", waitsFor: [], assigneeIds: [], startedOn: null, revision: 1, ...changes });
const component = { id: "hub", projectId: "rear", name: "Hub", system: "Suspension", owners: [{ memberId: "me", name: "Me" }], readyAt: "2027-01-01", due: "2027-01-15", sources: ["make" as const] };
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
  expect(steps(["make"]).map(item => item.type)).toEqual(["procurement", "manufacturing", "inspection", "assembly"]);
  expect(steps([])).toHaveLength(4);
  expect(steps(["buy"])[1]).toMatchObject({ assigneeIds: ["me"], waitsFor: [expect.any(String)] });
});

it("sums up the steps of one type", () => {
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
