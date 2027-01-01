import { randomUUID } from "node:crypto";
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, expect, it } from "vitest";
import { readBomProject } from "../../../api/_lib/bom-project-service.js";
import { createProjectComponentsService } from "../../../api/_lib/project-components-service.js";
import { createProjectServices } from "../../../api/_lib/project-management-service.js";
import { createScheduleService } from "../../../api/_lib/schedule-service.js";
import { createWorkspaceServices } from "../../../api/_lib/workspace-service.js";
import { stageOf, type ScheduleChange, type Step, type StepFields } from "../../../src/features/Schedule/schedule.js";
import { assign, authenticate, createComponentDatabase, dependencies, frontHub, otherProject, project, rearHub, uprights, user, type Role } from "./component-database.js";

let db: PGlite;
const load = (role: Role) => createScheduleService(dependencies(db))(role);
const change = (role: Role, body: ScheduleChange | Record<string, unknown>) => createScheduleService(dependencies(db))(role, body);
const components = (role: Role, body?: unknown) => createProjectComponentsService(dependencies(db)).project(role, project, body);
const tasks = () => createProjectServices({ db, authenticate });
const stepsOf = async (componentId: string) => (await load("lead")).steps.filter(step => step.componentId === componentId);
const refused = (status: number, message?: string) => ({ status, ...(message ? { message } : {}) });
const fields = ({ title, type, days, machine, waitsFor, assigneeIds }: Step, changes: Partial<StepFields> = {}): StepFields => ({ title, type, days, machine, waitsFor, assigneeIds, ...changes });
const save = (step: Step, changes: Partial<StepFields>) => ({ action: "saveStep", id: step.id, expectedRevision: step.revision, fields: fields(step, changes) });
const status = (step: Step, value: string) => ({ action: "setStatus", id: step.id, expectedRevision: step.revision, status: value });
/** Makes the suggested plan of a component into tasks. */
async function confirm(componentId: string, stages = ["design", "prepare", "production", "assembly"]) {
  for (const stage of stages) if ((await stepsOf(componentId)).some(step => step.suggested && stageOf(step) === stage)) await change("owner", { action: "confirmStage", componentId, stage });
}
async function component(subsystemId: string, ready = false, sources = ["make", "buy"]) {
  const id = randomUUID();
  await components("owner", { action: "createComponent", componentId: id, subsystemId });
  await components("owner", { action: "saveItems", componentId: id, expectedRevision: 1, items: sources.map(source =>
    ({ id: randomUUID(), description: `Part to ${source}`, quantity: 1, unitOre: "100", source, supplier: "", link: null, extra: false })) });
  if (ready) await components("owner", { action: "setReady", componentId: id, expectedRevision: 2, ready: true });
  return id;
}

const supply = (componentId: string, itemId: string, value: string, deliveryOn: string | null = null) => ({ action: "setSupply", componentId, itemId, supply: value, deliveryOn });
/** Every part is in stock, so production can be planned. */
async function stock(componentId: string) {
  for (const { id } of (await components("owner")).components.find(item => item.id === componentId)!.items) await components("owner", supply(componentId, id, "have"));
}

beforeAll(async () => { db = await createComponentDatabase(); }, 60000);
afterAll(async () => { await db?.close(); });

it("plans a component as a milestone with ordinary tasks", async () => {
  const id = await component(uprights);
  const plan = { action: "planComponent", componentId: id };
  expect((await load("colleague")).components).toEqual([expect.objectContaining({ id, name: "Test uprights", system: "Test gear", due: null, sources: ["buy", "make"] })]);
  // Without a date to aim for there is no plan, and the component can still become ready.
  await expect(change("owner", plan)).rejects.toMatchObject(refused(409, "Give the project a target date before planning its subsystems."));
  await components("owner", { action: "setReady", componentId: id, expectedRevision: 2, ready: true });
  expect(await stepsOf(id)).toEqual([]);
  await db.query("update project_management.projects set deadline='2027-03-01' where id=$1", [project]);
  for (const role of ["colleague", "viewer", "outsider"] as const) await expect(change(role, plan)).rejects.toMatchObject(refused(403));
  await change("owner", plan);
  await expect(change("coOwner", plan)).rejects.toMatchObject(refused(409));

  const steps = await stepsOf(id);
  expect(steps.map(({ title, type, days }) => [title, type, days])).toEqual([["Get parts for Test uprights", "procurement", 10], ["Prepare to make Test uprights", "preparation", 2], ["Make Test uprights", "manufacturing", 5],
    ["Inspect Test uprights", "inspection", 1], ["Assemble Test uprights", "assembly", 1]]);
  expect(steps.map(step => step.waitsFor)).toEqual([[], [steps[0].id], [steps[1].id], [steps[2].id], [steps[3].id]]);
  expect(steps[0].assigneeIds).toEqual([user("owner").userId, user("coOwner").userId].sort());

  // Nobody has them as a task until the plan for their stage is confirmed.
  const titles = async () => (await tasks().load("owner")).tasks.filter(task => task.kind === "task").map(task => task.title);
  expect(steps.every(step => step.suggested)).toBe(true);
  expect(await titles()).toEqual([]);
  // The project does not count them, and parts cannot be linked to them.
  const elsewhere = async () => [(await createWorkspaceServices({ db, authenticate }).load("owner")).projects.find(item => item.id === project)!.total, (await readBomProject(db, user("owner"), project)).tasks.length].map(Number);
  expect(await elsewhere()).toEqual([0, 0]);
  const early = (message: string) => ({ status: 409, message });
  await expect(change("owner", status(steps[0], "in_progress"))).rejects.toMatchObject(early("Confirm the plan for this stage first."));
  await expect(tasks().mutate("lead", { action: "set_status", id: steps[0].id, expectedRevision: 1, status: "in_progress", blockedReason: "" })).rejects.toMatchObject(early("Confirm the plan for this stage first."));
  for (const role of ["colleague", "viewer", "outsider"] as const) await expect(change(role, { action: "confirmStage", componentId: id, stage: "prepare" })).rejects.toMatchObject(refused(403));
  await expect(change("owner", { action: "confirmStage", componentId: id, stage: "party" })).rejects.toMatchObject(refused(400));
  // First the parts are gone over, then they are ordered, and production is planned when they have a date.
  const [make, buy] = (await components("owner")).components.find(item => item.id === id)!.items;
  expect(buy).toMatchObject({ supply: "unchecked", deliveryOn: null });
  const confirming = (stage: string) => change("owner", { action: "confirmStage", componentId: id, stage });
  await expect(confirming("prepare")).rejects.toMatchObject(early("Check which parts to order first."));
  for (const role of ["colleague", "viewer", "outsider"] as const) await expect(components(role, supply(id, buy.id, "have"))).rejects.toMatchObject(refused(403));
  for (const wrong of [supply(id, buy.id, "lost"), supply(id, buy.id, "have", "2027-01-08"), supply(id, buy.id, "ordered", "2027-02-30")]) await expect(components("owner", wrong)).rejects.toMatchObject(refused(400));
  await expect(components("owner", supply(id, randomUUID(), "have"))).rejects.toMatchObject(refused(404));
  await components("owner", supply(id, make.id, "have"));
  await components("coOwner", supply(id, buy.id, "ordered"));
  await expect(confirming("production")).rejects.toMatchObject(early("Every part needs to be in stock or have a delivery date first."));
  await confirming("prepare");
  await components("owner", supply(id, buy.id, "ordered", "2027-01-08"));
  expect((await load("colleague")).components[0].supplies).toEqual([
    { id: make.id, name: "Part to make", quantity: 1, source: "make", supply: "have", deliveryOn: null, extra: false }, { id: buy.id, name: "Part to buy", quantity: 1, source: "buy", supply: "ordered", deliveryOn: "2027-01-08", extra: false }]);
  expect(await titles()).toEqual(["Get parts for Test uprights", "Prepare to make Test uprights"]);
  expect((await load("lead")).components[0].confirmations).toEqual([{ stage: "prepare", name: "owner", at: expect.any(String) }]);
  await expect(change("owner", { action: "confirmStage", componentId: id, stage: "prepare" })).rejects.toMatchObject(early("This plan is already confirmed."));
  await confirm(id);
  expect(await elsewhere()).toEqual([5, 5]);

  // They are in My tasks with the deadline that the schedule gives them.
  const workspace = await tasks().load("owner");
  expect(workspace).not.toHaveProperty("steps");
  expect(workspace.tasks.filter(task => task.kind === "task").map(({ title, deadline, scheduled }) => [title, deadline, scheduled])).toEqual([
    ["Get parts for Test uprights", "2027-02-16", true], ["Prepare to make Test uprights", "2027-02-18", true], ["Make Test uprights", "2027-02-25", true], ["Inspect Test uprights", "2027-02-26", true], ["Assemble Test uprights", "2027-03-01", true]]);
  const milestone = workspace.tasks.find(task => task.kind === "milestone")!;
  expect(milestone).toMatchObject({ title: "Test uprights", deadline: "2027-03-01" });
  expect(milestone.scheduled).toBeUndefined();
  // Moving the milestone moves its steps, wherever that is done.
  await tasks().mutate("lead", { action: "update_milestone", id: milestone.id, expectedRevision: milestone.revision, changes: { deadline: "2027-03-08" } });
  expect((await tasks().load("owner")).tasks.find(task => task.id === steps[4].id)!.deadline).toBe("2027-03-08");
  await change("owner", { action: "setDue", componentId: id, due: "2027-03-01" });
  expect((await load("owner")).components[0].due).toBe("2027-03-01");
});

it("saves days, links, machines and people, and refuses what cannot work", async () => {
  const hub = await component(frontHub, true, ["buy"]);
  const [{ id: uprightsId }] = (await load("lead")).components.filter(item => item.name === "Test uprights");
  // A component gets its plan when it is added. Parts that are only bought need no making once the design is finished.
  const hubSteps = (await stepsOf(hub)).slice(2);
  expect((await stepsOf(hub)).map(step => [step.type, step.status])).toEqual([["design", "done"], ["design-review", "done"], ["procurement", "todo"], ["assembly", "todo"]]);
  const [order, prepare, make, inspect] = await stepsOf(uprightsId);
  await change("coOwner", save(make, { days: 8, machine: "  CNC   mill ", title: "Mill uprights", assigneeIds: [user("owner").userId], waitsFor: [prepare.id, hubSteps[0].id] }));
  expect((await stepsOf(uprightsId))[2]).toEqual({ ...make, title: "Mill uprights", days: 8, machine: "CNC mill", assigneeIds: [user("owner").userId], waitsFor: [prepare.id, hubSteps[0].id].sort(), revision: 3 });
  await expect(change("owner", save(make, { days: 9 }))).rejects.toMatchObject(refused(409));

  // The same machine keeps one spelling, also in another component.
  await change("owner", save(hubSteps[1], { machine: "cnc MILL" }));
  expect((await stepsOf(hub))[3].machine).toBe("CNC mill");
  await expect(change("owner", save((await stepsOf(hub))[2], { waitsFor: [inspect.id] }))).rejects.toMatchObject(refused(400, "These steps would wait for each other. Remove one of the links first."));
  await expect(change("owner", save(inspect, { assigneeIds: [user("outsider").userId] }))).rejects.toMatchObject(refused(400));
  await expect(change("owner", save(inspect, { assigneeIds: [user("viewer").userId] }))).rejects.toMatchObject(refused(400));
  await expect(change("owner", save(inspect, { waitsFor: [randomUUID()] }))).rejects.toMatchObject(refused(409));
  for (const wrong of [{ days: 0 }, { days: 1.5 }, { days: 261 }, { title: " " }, { type: "party" }, { machine: "x".repeat(61) }]) await expect(change("owner", save(inspect, wrong as Partial<StepFields>))).rejects.toMatchObject(refused(400));
  for (const body of [null, {}, { action: "setDue", componentId: hub, due: "2027-02-30" }, { action: "planComponent", componentId: "1" }]) await expect(change("owner", body as Record<string, unknown>)).rejects.toMatchObject(refused(400));

  // Removing a step joins the ones around it.
  const added = randomUUID();
  await change("lead", { action: "addStep", componentId: uprightsId, id: added, fields: { title: "Test fit", type: "testing", days: 2, machine: "", waitsFor: [inspect.id], assigneeIds: [] } });
  for (const role of ["colleague", "viewer", "outsider"] as const) await expect(change(role, { action: "removeStep", id: inspect.id, expectedRevision: 1 })).rejects.toMatchObject(refused(403));
  await change("owner", { action: "removeStep", id: inspect.id, expectedRevision: 2 });
  const left = await stepsOf(uprightsId);
  expect(left.map(step => step.title)).toEqual([order.title, prepare.title, "Mill uprights", "Assemble Test uprights", "Test fit"]);
  expect(left.slice(3).map(step => step.waitsFor)).toEqual([[make.id], [make.id]]);
  await expect(change("owner", { action: "removeStep", id: inspect.id, expectedRevision: 1 })).rejects.toMatchObject(refused(404));

  // A step at the end of a stage comes before whatever follows, and is suggested like the rest of its stage.
  const booking = randomUUID();
  await change("owner", { action: "addStep", componentId: hub, id: booking, last: true, fields: { title: "Book transport", type: "preparation", days: 1, machine: "", waitsFor: [], assigneeIds: [] } });
  const [, , bought, fit, last] = await stepsOf(hub);
  expect([last.waitsFor, fit.waitsFor, last.suggested]).toEqual([[bought.id], [booking], true]);
  await change("owner", { action: "removeStep", id: booking, expectedRevision: 1 });
  expect((await stepsOf(hub))[3].waitsFor).toEqual([bought.id]);
});

it("lets people report on their steps, which moves the parts on", async () => {
  const inComponent = async () => (await components("owner")).components.find(item => item.name === "Test uprights")!;
  const { id } = await inComponent();
  const parts = async () => Object.fromEntries((await inComponent()).items.map(({ source, part }) => [source, part!.stage]));
  const step = async (title: string) => (await stepsOf(id)).find(item => item.title.startsWith(title))!;
  await change("lead", save(await step("Get parts"), { assigneeIds: [user("colleague").userId] }));
  // An assignee reports on the step, but does not run the schedule.
  await change("colleague", status(await step("Get parts"), "in_progress"));
  await expect(change("colleague", save(await step("Get parts"), { days: 3 }))).rejects.toMatchObject(refused(403));
  await expect(change("colleague", status(await step("Mill"), "in_progress"))).rejects.toMatchObject(refused(403));
  await expect(change("owner", status(await step("Get parts"), "blocked"))).rejects.toMatchObject(refused(400));
  expect((await step("Get parts")).startedOn).toMatch(/^\d{4}-\d\d-\d\d$/);
  expect(await parts()).toEqual({ make: "designed", buy: "ordered" });
  await change("colleague", status(await step("Get parts"), "done"));
  expect(await step("Get parts")).toMatchObject({ status: "done", startedOn: null });
  expect(await parts()).toEqual({ make: "designed", buy: "done" });
  // The same happens when the task is changed in My tasks. Made parts wait for every inspection.
  const inspection = randomUUID();
  await change("owner", { action: "addStep", componentId: id, id: inspection, fields: { title: "Inspect", type: "inspection", days: 1, machine: "", waitsFor: [], assigneeIds: [] } });
  await change("owner", status(await step("Inspect"), "in_progress"));
  expect((await parts()).make).toBe("designed");
  const mill = await step("Mill");
  await tasks().mutate("owner", { action: "set_status", id: mill.id, expectedRevision: mill.revision, status: "done", blockedReason: "" });
  expect((await parts()).make).toBe("in_production");
  await change("owner", status(await step("Inspect"), "done"));
  expect((await parts()).make).toBe("done");
  // Reopening a step never takes a part back.
  await change("owner", status(await step("Mill"), "todo"));
  expect((await parts()).make).toBe("done");
});

it("uses a milestone that already exists, survives its removal and cannot be changed from the task pages", async () => {
  const { milestone_id: milestoneId } = (await db.query<{ milestone_id: string }>("select milestone_id from project_management.project_components c join project_management.vehicle_components v on v.id=c.subsystem_id where v.id=$1", [frontHub])).rows[0];
  const [{ id }] = (await load("lead")).components.filter(item => item.name === "Front hub");
  await db.query("update project_management.project_components set milestone_id=null where id=$1", [id]);
  expect(await stepsOf(id)).toEqual([]);
  await change("lead", { action: "planComponent", componentId: id });
  expect((await stepsOf(id)).map(step => step.type)).toEqual(["design", "design-review", "procurement", "assembly"]);
  // The plan of a subsystem is changed on the page of the subsystem, so the task pages cannot delete or move it.
  const locked = refused(409, "This belongs to the plan of a subsystem. Change it on the page of the subsystem.");
  const loaded = (await tasks().load("lead")).tasks;
  const milestone = loaded.find(task => task.id === milestoneId)!;
  const [first] = await stepsOf(id);
  const step = loaded.find(task => task.id === first.id)!;
  expect(milestone.planned).toBe(true);
  expect(step.planned).toBeUndefined();
  for (const { id: target, revision } of [milestone, step]) await expect(tasks().mutate("lead", { action: "delete_task", id: target, expectedRevision: revision })).rejects.toMatchObject(locked);
  const { id: _id, season: _season, revision: _revision, createdAt: _created, updatedAt: _updated, completedAt: _completed, scheduled: _scheduled, planned: _planned, historicalEstimate: _estimate, creatorId: _creator, ...input } = step;
  await expect(tasks().mutate("lead", { action: "save_task", id: step.id, expectedRevision: step.revision, task: { ...input, projectId: otherProject } })).rejects.toMatchObject(locked);
  await expect(tasks().mutate("lead", { action: "save_task", id: step.id, expectedRevision: step.revision, task: { ...Object.fromEntries(Object.entries(input).filter(([key]) => key !== "taskType")), milestoneId: null, kind: "milestone" } as typeof input })).rejects.toMatchObject(locked);
  expect((await load("lead")).components.find(item => item.id === id)!.due).not.toBeNull();
  expect(await stepsOf(id)).toHaveLength(4);
  // Removed some other way, such as with its project, the component is left without a plan.
  await db.query("delete from project_management.tasks where milestone_id=$1", [milestoneId]);
  await db.query("delete from project_management.tasks where id=$1", [milestoneId]);
  expect((await load("lead")).components.find(item => item.id === id)!.due).toBeNull();
  // A task that leaves the milestone is no step any more, and nothing waits for it.
  const uprightsId = (await load("lead")).components.find(item => item.name === "Test uprights")!.id;
  const [, parts, mill] = await stepsOf(uprightsId);
  expect(mill.waitsFor).toEqual([parts.id]);
  const elsewhere = randomUUID();
  await db.query(`insert into project_management.tasks(id,season,creator_id,title,description,category,project_id,deadline,status,priority,kind,partner_name,blocked_reason)
    select $1,season,creator_id,'Elsewhere','',category,project_id,'2027-03-01','todo','normal','milestone','','' from project_management.tasks where id=$2`, [elsewhere, parts.id]);
  await db.query("update project_management.tasks set milestone_id=$1 where id=$2", [elsewhere, parts.id]);
  expect((await stepsOf(uprightsId))[1]).toEqual({ ...mill, waitsFor: [] });
  await change("owner", save({ ...mill, waitsFor: [] }, { days: 3 }));
});

it("removes the whole plan of a component that nobody has worked on", async () => {
  const before = (await tasks().load("lead")).tasks.length;
  const id = await component(rearHub);
  expect((await tasks().load("lead")).tasks.length).toBe(before + 1);
  await confirm(id, ["design"]);
  expect((await tasks().load("lead")).tasks.length).toBe(before + 3);
  await components("owner", { action: "deleteComponent", componentId: id, expectedRevision: 2 });
  expect((await tasks().load("lead")).tasks.length).toBe(before);
});

it("keeps the steps in line with the concepts, wherever a task is changed", async () => {
  const id = await component(rearHub), steel = randomUUID();
  const act = async (body: Record<string, unknown>) => {
    const { revision } = (await components("owner")).components.find(item => item.id === id)!;
    await components("owner", { componentId: id, expectedRevision: revision, ...body });
    return stepsOf(id);
  };
  await confirm(id, ["design"]);
  const usual = await stepsOf(id);
  expect(usual.map(step => step.type)).toEqual(["design", "design-review", "procurement", "preparation", "manufacturing", "inspection", "assembly"]);
  const exploring = await act({ action: "addConcept", conceptId: steel, name: "Steel" });
  const [first, second, choice] = exploring.slice(7);
  expect([first, second, choice].map(step => step.title)).toEqual(["Explore Concept 1", "Explore Steel", "Choose concept for Rear hub"]);
  expect(second.assigneeIds).toEqual([user("owner").userId]);
  expect(choice.waitsFor).toEqual([first.id, second.id].sort());
  expect(exploring[0].waitsFor).toEqual([choice.id]);
  const saved = (await load("owner")).components.find(item => item.id === id)!;
  expect(saved).toMatchObject({ choiceStepId: choice.id, concepts: [{ name: "Concept 1", chosen: false, stepId: first.id }, { id: steel, name: "Steel", chosen: false, stepId: second.id }] });
  expect((await act({ action: "updateComponent", conceptId: steel, name: "Welded steel", description: "", link: null }))[8].title).toBe("Explore Welded steel");

  // My tasks and the project follow the same rule as the schedule.
  const [, , order] = usual;
  await expect(change("owner", { action: "confirmStage", componentId: id, stage: "prepare" })).rejects.toMatchObject(refused(409, "Choose a concept before confirming this."));
  const inTasks = (step: Step, value: string) => tasks().mutate("lead", { action: "set_status", id: step.id, expectedRevision: step.revision, status: value, blockedReason: "" });
  await expect(change("owner", status(order, "in_progress"))).rejects.toMatchObject(refused(409, "Confirm the plan for this stage first."));
  await expect(change("owner", status(choice, "done"))).rejects.toMatchObject(refused(409, "Choose the concept on the page of the subsystem."));
  await expect(inTasks(choice, "done")).rejects.toMatchObject(refused(409, "Choose the concept on the page of the subsystem."));
  await inTasks(first, "in_progress");

  const byTitle = (steps: Step[]) => Object.fromEntries(steps.map(step => [step.title, step.status]));
  expect(byTitle(await act({ action: "chooseConcept", conceptId: steel, reason: "Light" }))).toMatchObject({ "Explore Concept 1": "cancelled", "Explore Welded steel": "done", "Choose concept for Rear hub": "done", "Design Rear hub": "todo" });
  await expect(change("owner", { action: "confirmStage", componentId: id, stage: "prepare" })).rejects.toMatchObject(refused(409, "Lock the design first."));
  const [part] = ["make"].map(source => ({ id: randomUUID(), description: "Plate", quantity: 1, unitOre: "100", source, supplier: "", link: null, extra: false }));
  await act({ action: "saveItems", conceptId: steel, items: [part] });
  await expect(components("owner", supply(id, part.id, "have"))).rejects.toMatchObject(refused(409, "Lock the design first."));
  await act({ action: "setReady", ready: true });
  await stock(id);
  await confirm(id, ["prepare"]);
  await inTasks((await stepsOf(id))[2], "in_progress");
  await act({ action: "setReady", ready: false });
  expect(byTitle(await act({ action: "reopenChoice" }))).toMatchObject({ "Explore Concept 1": "todo", "Choose concept for Rear hub": "todo", "Get parts for Rear hub": "in_progress" });
  // The rest of a confirmed stage waits for the new choice, but work that has started can still be finished.
  const prepare = (await stepsOf(id))[3];
  await expect(change("owner", status(prepare, "in_progress"))).rejects.toMatchObject(refused(409, "Choose a concept before starting this."));
  await expect(inTasks(prepare, "in_progress")).rejects.toMatchObject(refused(409, "Choose a concept before starting this."));
  await inTasks((await stepsOf(id))[2], "done");
  const left = await act({ action: "removeConcept", conceptId: (await load("owner")).components.find(item => item.id === id)!.concepts[0].id });
  expect(left).toHaveLength(8);
  expect(left[0].waitsFor).toEqual([second.id]);

  // Deleting the component leaves only what somebody has worked on.
  await act({ action: "deleteComponent" });
  const { tasks: remaining } = await tasks().load("lead");
  const milestone = remaining.find(task => task.kind === "milestone" && task.title === "Rear hub")!;
  expect(remaining.filter(task => task.milestoneId === milestone.id).map(task => task.title).sort()).toEqual(["Design Rear hub", "Explore Welded steel", "Get parts for Rear hub", "Review Rear hub design"]);
});

it("shows the whole car to season members and stops changes in a closed season", async () => {
  const seen = await load("outsider");
  expect(seen.projects).toEqual([expect.objectContaining({ id: project, access: null })]);
  expect(seen.steps.length).toBeGreaterThan(0);
  expect(JSON.stringify(seen)).not.toContain("description");
  await db.query("delete from project_management.department_members where member_id=$1", [user("outsider").userId]);
  await expect(load("outsider")).rejects.toMatchObject(refused(403));
  await db.exec("update finance.seasons set status='closed' where code='S27'");
  const [step] = (await load("owner")).steps;
  await expect(change("owner", save(step, { days: 2 }))).rejects.toMatchObject(refused(409, "This season is closed."));
  await assign(db, uprights, ["owner", "coOwner"]);
});
