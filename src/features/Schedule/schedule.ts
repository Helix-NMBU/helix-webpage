import { osloDate } from "../ProjectManagement/model.js";
import { TASK_TYPES, TASK_WORKFLOW_STATUSES, type TaskStatus, type TaskType } from "../ProjectManagement/types.js";
import type { ComponentAccess, ComponentOwner } from "../ProjectComponents/components.js";
import type { PartStage } from "../Bom/types.js";
import { hasCycle, makePlan, type PlannedStep } from "./plan.js";

/** An ordinary task in the component's milestone, with what it takes to schedule it. */
export interface Step extends PlannedStep {
  title: string;
  type: TaskType;
  /** A shared machine or place, where only one job can run at a time. Empty when it needs none. */
  machine: string;
  assigneeIds: string[];
  revision: number;
}
export interface ScheduledComponent {
  id: string;
  projectId: string;
  name: string;
  system: string;
  owners: ComponentOwner[];
  readyAt: string | null;
  /** Finish date of its milestone. Null until the component is planned. */
  due: string | null;
  /** Whether its items are made, bought or both. */
  sources: ("make" | "buy")[];
}
export interface ScheduleProject { id: string; name: string; /** Null when the viewer cannot open the project. */ access: ComponentAccess | null; deadline: string | null; /** Who can be assigned. */ memberIds: string[] }
export interface Schedule {
  season: string;
  viewerId: string;
  closed: boolean;
  /** When the car has to be finished, from the season schedule. */
  seasonEnd: string | null;
  members: { id: string; name: string }[];
  projects: ScheduleProject[];
  components: ScheduledComponent[];
  steps: Step[];
}
export type StepFields = Pick<Step, "title" | "type" | "days" | "machine" | "waitsFor" | "assigneeIds">;
export type ScheduleChange =
  /** Gives the component its usual steps. */
  | { action: "planComponent"; componentId: string }
  | { action: "setDue"; componentId: string; due: string }
  | { action: "addStep"; componentId: string; id: string; fields: StepFields }
  | { action: "saveStep"; id: string; expectedRevision: number; fields: StepFields }
  | { action: "setStatus"; id: string; expectedRevision: number; status: TaskStatus }
  | { action: "removeStep"; id: string; expectedRevision: number };
export interface ScheduleRepository {
  load(): Promise<Schedule>;
  change(change: ScheduleChange): Promise<Schedule>;
}

export const MAX_STEP_DAYS = 260;
export const MAX_COMPONENT_STEPS = 50;
export const STEP_TITLE_LIMIT = 200;
export const MACHINE_LIMIT = 60;
/** Blocking a task needs a reason, which belongs on the task itself. */
export const STEP_STATUSES = TASK_WORKFLOW_STATUSES.filter(status => status !== "blocked");
/** The columns of the overview. Steps of any other type share the last one. */
export const STEP_COLUMNS = ["procurement", "manufacturing", "inspection", "assembly"] as const satisfies readonly TaskType[];

export class ScheduleError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}
const refuse = (message: string, status?: number): never => { throw new ScheduleError(message, status); };
const INVALID = "Check the step details.";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const id = (value: unknown): string => typeof value === "string" && UUID.test(value) ? value.toLowerCase() : refuse(INVALID);
const ids = (value: unknown, limit: number): string[] => Array.isArray(value) && value.length <= limit ? [...new Set(value.map(id))] : refuse(INVALID);
function revision(value: unknown): number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : refuse(INVALID);
}
function date(value: unknown): string {
  const valid = typeof value === "string" && /^20\d{2}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(`${value}T12:00:00Z`))
    && new Date(`${value}T12:00:00Z`).toISOString().slice(0, 10) === value;
  return valid ? value : refuse("Enter a valid date between 2000 and 2100.");
}
const oneLine = (value: unknown) => typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";

export function parseStepFields(value: unknown): StepFields {
  const input = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const title = oneLine(input.title), machine = oneLine(input.machine);
  if (!title || title.length > STEP_TITLE_LIMIT) return refuse("Give the step a name of up to 200 characters.");
  if (machine.length > MACHINE_LIMIT) return refuse("Shorten the machine name to 60 characters.");
  const { days } = input;
  if (typeof days !== "number" || !Number.isInteger(days) || days < 1 || days > MAX_STEP_DAYS) return refuse("Enter from 1 to 260 working days.");
  const type = TASK_TYPES.find(item => item === input.type) ?? refuse(INVALID);
  return { title, type, days, machine, waitsFor: ids(input.waitsFor, MAX_COMPONENT_STEPS), assigneeIds: ids(input.assigneeIds, 20) };
}
export function parseScheduleChange(body: unknown): ScheduleChange {
  const input = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  switch (input.action) {
    case "planComponent": return { action: input.action, componentId: id(input.componentId) };
    case "setDue": return { action: input.action, componentId: id(input.componentId), due: date(input.due) };
    case "addStep": return { action: input.action, componentId: id(input.componentId), id: id(input.id), fields: parseStepFields(input.fields) };
    case "saveStep": return { action: input.action, id: id(input.id), expectedRevision: revision(input.expectedRevision), fields: parseStepFields(input.fields) };
    case "setStatus": return { action: input.action, id: id(input.id), expectedRevision: revision(input.expectedRevision),
      status: STEP_STATUSES.find(status => status === input.status) ?? refuse(INVALID) };
    case "removeStep": return { action: input.action, id: id(input.id), expectedRevision: revision(input.expectedRevision) };
    default: return refuse(INVALID);
  }
}

/** Owners and project leads run the schedule of a component, like the component itself. */
export function canPlan(schedule: Schedule, component: ScheduledComponent): boolean {
  const access = schedule.projects.find(project => project.id === component.projectId)?.access;
  return !schedule.closed && (access === "manage" || access === "member" && component.owners.some(owner => owner.memberId === schedule.viewerId));
}
/** Somebody assigned to a step reports on it, also when others run the component. */
export function canReport(schedule: Schedule, step: Step): boolean {
  const component = schedule.components.find(item => item.id === step.componentId);
  if (!component || schedule.closed) return false;
  return canPlan(schedule, component) || step.assigneeIds.includes(schedule.viewerId)
    && schedule.projects.some(project => project.id === component.projectId && project.memberIds.includes(schedule.viewerId));
}

const USUAL_DAYS = { procurement: 10, manufacturing: 5, inspection: 1, assembly: 1 } as const;
/** The first plan of a component. Everything can be changed afterwards. */
export function usualSteps({ name, sources, owners }: Pick<ScheduledComponent, "name" | "sources" | "owners">, memberIds: string[], newId: () => string): Pick<Step, "id" | keyof StepFields>[] {
  const made = sources.includes("make") || !sources.length;
  const titles = [
    ["procurement", `Get parts for ${name}`],
    ...(made ? [["manufacturing", `Make ${name}`], ["inspection", `Inspect ${name}`]] as const : []),
    ["assembly", `Assemble ${name}`],
  ] as const;
  const assigneeIds = owners.flatMap(({ memberId }) => memberId && memberIds.includes(memberId) ? [memberId] : []);
  let before: string[] = [];
  return titles.map(([type, title]) => {
    const step = { id: newId(), type, title: title.slice(0, STEP_TITLE_LIMIT), days: USUAL_DAYS[type], machine: "", waitsFor: before, assigneeIds };
    before = [step.id];
    return step;
  });
}
/** The first finish date: the project's own, or else when the car has to be finished. */
export function defaultDue(schedule: Schedule, component: ScheduledComponent): string {
  return schedule.projects.find(project => project.id === component.projectId)?.deadline ?? schedule.seasonEnd
    ?? refuse("Give the project a target date before planning its components.", 409);
}

/** Checks a change and returns the schedule after it. A new plan also has to be stored with `usualSteps`. */
export function applyScheduleChange(schedule: Schedule, change: ScheduleChange, today = osloDate()): Schedule {
  if (schedule.closed) return refuse("This season is closed.", 409);
  const step = "id" in change && change.action !== "addStep" ? schedule.steps.find(item => item.id === change.id) ?? refuse("This step was removed. Reload the schedule.", 404) : undefined;
  const componentId = "componentId" in change ? change.componentId : step!.componentId;
  const component = schedule.components.find(item => item.id === componentId) ?? refuse("This component was removed. Reload the schedule.", 404);
  if (!(change.action === "setStatus" ? canReport(schedule, step!) : canPlan(schedule, component))) return refuse("Only the owners of the component and project leads can change its schedule.", 403);
  if (step && "expectedRevision" in change && step.revision !== change.expectedRevision) return refuse("Someone else changed this step. Check the latest version and try again.", 409);
  const withComponent = (changes: Partial<ScheduledComponent>) => ({ ...schedule, components: schedule.components.map(item => item === component ? { ...item, ...changes } : item) });
  const withStep = (changes: Partial<Step>) => schedule.steps.map(item => item === step ? { ...item, ...changes, revision: item.revision + 1 } : item);

  if (change.action === "planComponent") {
    if (component.due) return refuse("This component is already planned.", 409);
    return withComponent({ due: defaultDue(schedule, component) });
  }
  if (!component.due) return refuse("Plan the component first.", 409);
  if (change.action === "setDue") return withComponent({ due: change.due });
  if (change.action === "setStatus") {
    const started = change.status !== "in_progress" ? null : step!.status === "in_progress" ? step!.startedOn : today;
    return { ...schedule, steps: withStep({ status: change.status, startedOn: started }) };
  }
  if (change.action === "removeStep") {
    // What waited for this step now waits for whatever came before it.
    return { ...schedule, steps: schedule.steps.filter(item => item !== step).map(item => item.waitsFor.includes(step!.id)
      ? { ...item, waitsFor: [...new Set(item.waitsFor.flatMap(id => id === step!.id ? step!.waitsFor : [id]))] } : item) };
  }
  const project = schedule.projects.find(item => item.id === component.projectId)!;
  const { fields } = change;
  if (fields.assigneeIds.some(id => !project.memberIds.includes(id) && !step?.assigneeIds.includes(id))) return refuse("Choose people who work in this project.");
  if (fields.waitsFor.some(id => !schedule.steps.some(item => item.id === id))) return refuse("A step it waits for was removed. Reload the schedule.", 409);
  // One machine keeps one spelling.
  const machine = schedule.steps.find(item => item.id !== change.id && item.machine.toLowerCase() === fields.machine.toLowerCase())?.machine ?? fields.machine;
  if (change.action === "addStep") {
    if (schedule.steps.some(item => item.id === change.id)) return refuse("Someone else changed this step. Check the latest version and try again.", 409);
    if (schedule.steps.filter(item => item.componentId === componentId).length >= MAX_COMPONENT_STEPS) return refuse("This list is full.");
  }
  const steps = change.action === "addStep"
    ? [...schedule.steps, { ...fields, machine, id: change.id, componentId, status: "todo" as const, startedOn: null, revision: 1 }] : withStep({ ...fields, machine });
  if (hasCycle(steps)) return refuse("These steps would wait for each other. Remove one of the links first.");
  return { ...schedule, steps };
}

export function planSchedule(schedule: Schedule, today = osloDate()) {
  return makePlan(schedule.steps, new Map(schedule.components.flatMap(({ id, due }) => due ? [[id, due]] : [])), today);
}
/** One status for all steps of a type. Null when there are none. */
export function columnStatus(steps: Pick<Step, "status">[]): { status: TaskStatus; done: number; total: number } | null {
  const statuses = steps.map(step => step.status).filter(status => status !== "cancelled");
  if (!statuses.length) return null;
  const done = statuses.filter(status => status === "done").length;
  const status = done === statuses.length ? "done" : statuses.includes("blocked") ? "blocked" : done || statuses.includes("in_progress") ? "in_progress" : "todo";
  return { status, done, total: statuses.length };
}

/** How far finished steps bring the parts of a component. Migration 124 follows the same rules. */
export function partStagesFrom(steps: Pick<Step, "type" | "status">[]): Partial<Record<"make" | "buy", PartStage>> {
  const of = (...types: TaskType[]) => steps.filter(step => types.includes(step.type) && step.status !== "cancelled").map(step => step.status);
  const started = (statuses: TaskStatus[]) => statuses.some(status => status === "in_progress" || status === "done");
  const finished = (statuses: TaskStatus[]) => statuses.every(status => status === "done");
  const order = of("procurement");
  return {
    ...(started(order) ? { buy: finished(order) ? "done" : "ordered" } : {}),
    ...(started(of("manufacturing")) ? { make: finished(of("manufacturing", "inspection")) ? "done" : "in_production" } : {}),
  };
}
