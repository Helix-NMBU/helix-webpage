import { osloDate } from "../ProjectManagement/model.js";
import { TASK_TYPES, TASK_WORKFLOW_STATUSES, type TaskStatus, type TaskType } from "../ProjectManagement/types.js";
import { supplyProgress, type ComponentAccess, type ComponentOwner, type ItemSupply } from "../ProjectComponents/components.js";
import type { PartStage } from "../Bom/types.js";
import { hasCycle, isFinished, makePlan, type PlannedStep, type StepDates } from "./plan.js";

/** An ordinary task in the component's milestone, with what it takes to schedule it. */
export interface Step extends PlannedStep {
  title: string;
  type: TaskType;
  /** A shared machine or place, where only one job can run at a time. Empty when it needs none. */
  machine: string;
  assigneeIds: string[];
  revision: number;
  /** Part of a plan that nobody has confirmed yet. It counts in the dates, but it is not a task for anybody. */
  suggested: boolean;
}
/** Who confirmed the plan for a stage, and when. The name is missing when the member was removed. */
export interface StageConfirmation { stage: Stage; name: string | null; at: string }
/** A concept that is explored for a component, with the step where that happens. */
export interface ScheduledConcept { id: string; /** Empty while it is the only one. */ name: string; chosen: boolean; stepId: string | null }
/** Everybody sees the parts of the car. The name is null until the part is in it. */
export interface ScheduledPart extends ItemSupply { id: string; name: string | null; quantity: number; source: "make" | "buy" }
export interface ScheduledComponent {
  id: string;
  subsystemId: string;
  projectId: string;
  name: string;
  system: string;
  owners: ComponentOwner[];
  readyAt: string | null;
  /** Finish date of its milestone. Null until the component is planned. */
  due: string | null;
  /** Whether its items are made, bought or both. */
  sources: ("make" | "buy")[];
  /** Whether the parts of the chosen concept are ordered, and when they arrive. */
  supplies: ScheduledPart[];
  concepts: ScheduledConcept[];
  /** The step where one of several concepts is chosen. */
  choiceStepId: string | null;
  confirmations: StageConfirmation[];
  /** Comments that nobody has checked off. */
  openFeedback: number;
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
  /** Makes the suggested steps of a stage into tasks. */
  | { action: "confirmStage"; componentId: string; stage: Stage }
  /** `last` puts it at the end of its stage, instead of beside the others. */
  | { action: "addStep"; componentId: string; id: string; fields: StepFields; last?: true }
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
/** What every component goes through on its way to the car. The type of a step decides which stage it belongs to. */
export const STAGES = ["design", "prepare", "production", "assembly"] as const;
export type Stage = typeof STAGES[number];
export const STAGE_LABELS: Record<Stage, string> = { design: "Design", prepare: "Prepare", production: "Production", assembly: "Assembly" };
const STAGE_OF: Record<TaskType, Stage> = {
  design: "design", "design-review": "design", procurement: "prepare", preparation: "prepare",
  manufacturing: "production", inspection: "production", general: "production", repair: "production", assembly: "assembly", testing: "assembly",
};
export const stageOf = ({ type }: Pick<Step, "type">): Stage => STAGE_OF[type];
/** What members see. Choosing between concepts comes before the design, but the two are confirmed as one stage. */
export const PHASES = ["concept", ...STAGES] as const;
export type Phase = typeof PHASES[number];
export const PHASE_LABELS: Record<Phase, string> = { concept: "Concept", ...STAGE_LABELS };
type Explored = Pick<ScheduledComponent, "concepts" | "choiceStepId">;
/** A component with one concept has nothing to choose, and starts with its design. */
export const hasConceptPhase = ({ concepts }: Pick<Explored, "concepts">) => concepts.length > 1;
export function phaseOf(step: Pick<Step, "id" | "type">, component: Explored | undefined): Phase {
  const explores = component && hasConceptPhase(component) && (step.id === component.choiceStepId || component.concepts.some(concept => concept.stepId === step.id));
  return explores ? "concept" : stageOf(step);
}
/** The stage that is confirmed together with a phase. */
export const stageOfPhase = (phase: Phase): Stage => phase === "concept" ? "design" : phase;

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
    case "confirmStage": return { action: input.action, componentId: id(input.componentId), stage: STAGES.find(stage => stage === input.stage) ?? refuse(INVALID) };
    case "addStep": return { action: input.action, componentId: id(input.componentId), id: id(input.id), fields: parseStepFields(input.fields), ...input.last === true ? { last: true } : {} };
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

const isStarted = (status: TaskStatus) => status === "in_progress" || status === "done";
/** Several concepts, and nobody has chosen one yet. */
export const isUndecided = ({ concepts }: Pick<ScheduledComponent, "concepts">) => concepts.length > 1 && !concepts.some(concept => concept.chosen);
/** Why a step cannot get its new status before its plan is confirmed or a concept is chosen. Migrations 127 and 128 follow the same rules. */
export function stepRefusal(component: Pick<ScheduledComponent, "concepts" | "choiceStepId">, before: Pick<Step, "type" | "status"> | undefined, after: Pick<Step, "id" | "type" | "status" | "suggested">): string | null {
  if (after.suggested && !["backlog", "todo", "cancelled"].includes(after.status)) return "Confirm the plan for this stage first.";
  if (!isStarted(after.status) || !isUndecided(component)) return null;
  if (after.id === component.choiceStepId) return after.status === "done" ? "Choose the concept on the page of the subsystem." : null;
  if (stageOf(after) === "design" || before && isStarted(before.status) && before.type === after.type) return null;
  return "Choose a concept before starting this.";
}

const inStage = (steps: Step[], componentId: string, stage: Stage) => steps.filter(step => step.componentId === componentId && step.status !== "cancelled" && stageOf(step) === stage);
/** Whether new steps in a stage are only a suggestion. A stage is confirmed as a whole, and stays confirmed. */
function isSuggested({ id, readyAt, confirmations }: Pick<ScheduledComponent, "id" | "readyAt" | "confirmations">, steps: Step[], stage: Stage): boolean {
  const own = inStage(steps, id, stage);
  return own.length ? own.some(step => step.suggested) : !confirmations.some(item => item.stage === stage) && !(stage === "design" && readyAt);
}
type Gated = Pick<ScheduledComponent, "id" | "concepts" | "readyAt"> & { supplies: ItemSupply[] };
/** Why a stage is not open yet. First the design is finished, then its parts are ordered, and then production is planned. */
function stageRefusal(component: Omit<Gated, "id">, stage: Stage): string | null {
  if (stage === "design") return null;
  if (isUndecided(component)) return "Choose a concept before confirming this.";
  if (!component.readyAt) return "Lock the design first.";
  return stage === "prepare" || supplyProgress(component.supplies).settled ? null : "Every part needs to be in stock or have a delivery date first.";
}
/** Work that somebody has agreed to is always shown, also when the design is reopened. */
const isHidden = (component: Gated, steps: Step[], stage: Stage) => !!stageRefusal(component, stage) && !inStage(steps, component.id, stage).some(step => !step.suggested);
/** The schedule without the stages that it is too early to plan. */
export function openStages(schedule: Schedule): Schedule {
  const hidden = new Set(schedule.components.flatMap(component => STAGES.filter(stage => isHidden(component, schedule.steps, stage)).map(stage => `${component.id}:${stage}`)));
  return { ...schedule, steps: schedule.steps.filter(step => !step.suggested || !hidden.has(`${step.componentId}:${stageOf(step)}`)) };
}
/** Whether there is something to order or make. The schedule has the open stages. */
export const inProduction = ({ id, readyAt }: Pick<ScheduledComponent, "id" | "readyAt">, steps: Step[]) => !!readyAt || steps.some(step => step.componentId === id && stageOf(step) !== "design");
/** Why the plan for a stage cannot be confirmed yet. */
export function confirmRefusal(component: Gated, steps: Step[], stage: Stage): string | null {
  if (!inStage(steps, component.id, stage).some(step => step.suggested)) return "This plan is already confirmed.";
  return stageRefusal(component, stage) ?? (stage === "prepare" && supplyProgress(component.supplies).unchecked ? "Check which parts to order first." : null);
}

const USUAL_DAYS = { design: 10, "design-review": 2, procurement: 10, preparation: 2, manufacturing: 5, inspection: 1, assembly: 1 } as const;
const EXPLORE_DAYS = 5;
const isMade = ({ sources }: Pick<ScheduledComponent, "sources">) => sources.includes("make") || !sources.length;
const ownersIn = (owners: ComponentOwner[], memberIds: string[]) => owners.flatMap(({ memberId }) => memberId && memberIds.includes(memberId) ? [memberId] : []);
/** The first plan of a component, from its design to the car. It is a suggestion until each stage is confirmed. */
export function usualSteps({ name, sources, owners, readyAt }: Pick<ScheduledComponent, "name" | "sources" | "owners" | "readyAt">, memberIds: string[], newId: () => string): Pick<Step, "id" | "suggested" | keyof StepFields>[] {
  const titles = [
    ...(readyAt ? [] : [["design", `Design ${name}`], ["design-review", `Review ${name} design`]] as const),
    ["procurement", `Get parts for ${name}`],
    ...(isMade({ sources }) ? [["preparation", `Prepare to make ${name}`], ["manufacturing", `Make ${name}`], ["inspection", `Inspect ${name}`]] as const : []),
    ["assembly", `Assemble ${name}`],
  ] as const;
  const assigneeIds = ownersIn(owners, memberIds);
  let before: string[] = [];
  return titles.map(([type, title]) => {
    const step = { id: newId(), type, title: title.slice(0, STEP_TITLE_LIMIT), days: USUAL_DAYS[type], machine: "", waitsFor: before, assigneeIds, suggested: true };
    before = [step.id];
    return step;
  });
}
/** What waited for a removed step waits for whatever came before it. */
function withoutStep(steps: Step[], id: string): Step[] {
  const removed = steps.find(step => step.id === id);
  return steps.filter(step => step !== removed).map(step => step.waitsFor.includes(id) ? { ...step, waitsFor: [...new Set(step.waitsFor.flatMap(item => item === id ? removed?.waitsFor ?? [] : [item]))] } : step);
}
const withStatus = (step: Step, status: TaskStatus): Step => step.status === status ? step : { ...step, status, startedOn: null, suggested: status !== "done" && step.suggested, revision: step.revision + 1 };

/** Closes the design steps when a design is finished, and drops the making of a component that turned out to be only bought. */
export function finishDesign(schedule: Schedule, componentId: string): Step[] {
  const component = schedule.components.find(item => item.id === componentId)!;
  const own = schedule.steps.filter(step => step.componentId === componentId);
  // Only steps that nobody has touched since the first plan.
  const unused = isMade(component) ? [] : own.filter(step => ["preparation", "manufacturing", "inspection"].includes(step.type) && step.status === "todo" && step.revision === 1);
  return unused.reduce((steps, { id }) => withoutStep(steps, id), schedule.steps)
    .map(step => step.componentId === componentId && stageOf(step) === "design" && step.status !== "cancelled" ? withStatus(step, "done") : step);
}

/**
 * Keeps the steps in line with the concepts: one step to explore each of them, and one to choose. The schedule has the concepts
 * after a change, and `before` is the component as it was. A component without a plan has no steps to keep.
 */
export function followConcepts(schedule: Schedule, componentId: string, before: Pick<ScheduledComponent, "concepts"> | undefined, newId: () => string): Pick<ScheduledComponent, "concepts" | "choiceStepId"> & { steps: Step[] } {
  const component = schedule.components.find(item => item.id === componentId)!;
  const { name, owners, due } = component;
  let { steps } = schedule, { concepts, choiceStepId } = component;
  if (!due) return { steps, concepts, choiceStepId };
  const memberIds = schedule.projects.find(project => project.id === component.projectId)?.memberIds ?? [];
  const suggested = isSuggested(component, steps, "design");
  const stepOf = (id: string | null) => steps.find(step => step.id === id);
  const change = (id: string | null, edit: (step: Step) => Step) => { steps = steps.map(step => step.id === id ? edit(step) : step); };
  const newStep = (title: string, days: number, waitsFor: string[], assigneeIds = ownersIn(owners, memberIds)): Step => ({
    id: newId(), componentId, title: title.slice(0, STEP_TITLE_LIMIT), type: "design", status: "todo", days, machine: "", waitsFor, assigneeIds, startedOn: null, suggested, revision: 1,
  });
  const exploring = (concept: Pick<ScheduledConcept, "name">) => `Explore ${concept.name}`.slice(0, STEP_TITLE_LIMIT);
  const known = new Map(before?.concepts.map(concept => [concept.id, concept]));

  for (const { id, stepId } of known.values()) {
    const step = concepts.some(concept => concept.id === id) ? undefined : stepOf(stepId);
    if (!step || isFinished(step.status)) continue;
    // Work that has started stays visible.
    if (step.status === "in_progress") change(step.id, item => withStatus(item, "cancelled")); else steps = withoutStep(steps, step.id);
  }
  if (concepts.length < 2) {
    if (choiceStepId) steps = withoutStep(steps, choiceStepId);
    return { steps, concepts, choiceStepId: null };
  }
  for (const concept of concepts) {
    const old = known.get(concept.id);
    if (old && old.name !== concept.name) change(concept.stepId, step => step.title === exploring(old) ? { ...step, title: exploring(concept), revision: step.revision + 1 } : step);
  }
  if (isUndecided(component)) {
    concepts = concepts.map(concept => {
      if (stepOf(concept.stepId)) return concept;
      // Whoever adds a concept is most likely to explore it.
      const own = known.size > 0 && !known.has(concept.id) && ownersIn(owners, memberIds).includes(schedule.viewerId);
      const step = newStep(exploring(concept), EXPLORE_DAYS, [], own ? [schedule.viewerId] : undefined);
      steps = [...steps, step];
      return { ...concept, stepId: step.id };
    });
    const explored = concepts.map(concept => concept.stepId!);
    if (!stepOf(choiceStepId)) {
      const choice = newStep(`Choose concept for ${name}`, 1, explored);
      const own = new Set(steps.filter(step => step.componentId === componentId).map(step => step.id));
      const first = steps.filter(step => own.has(step.id) && !explored.includes(step.id) && ["backlog", "todo"].includes(step.status) && !step.waitsFor.some(id => own.has(id)));
      steps = [...steps, choice];
      choiceStepId = choice.id;
      // The rest of the plan builds on the choice.
      for (const { id } of first) {
        const linked = steps.map(step => step.id === id ? { ...step, waitsFor: [...step.waitsFor, choice.id] } : step);
        if (!hasCycle(linked)) steps = linked;
      }
    } else {
      const linked = steps.map(step => step.id === choiceStepId ? { ...step, waitsFor: [...new Set([...step.waitsFor, ...explored])] } : step);
      if (!hasCycle(linked)) steps = linked;
      change(choiceStepId, step => step.status === "done" ? { ...withStatus(step, "todo"), suggested } : step);
      for (const id of explored) change(id, step => step.status === "cancelled" ? withStatus(step, "todo") : step);
    }
  } else {
    // Exploring that nobody agreed to leaves nothing behind.
    for (const { stepId, chosen } of concepts) if (!chosen && stepOf(stepId)?.suggested) steps = withoutStep(steps, stepId!);
    concepts = concepts.map(concept => stepOf(concept.stepId) ? concept : { ...concept, stepId: null });
    for (const { stepId, chosen } of concepts) change(stepId, step => isFinished(step.status) ? step : withStatus(step, chosen ? "done" : "cancelled"));
    change(choiceStepId, step => withStatus(step, "done"));
  }
  return { steps, concepts, choiceStepId };
}

/** The first finish date: the project's own, or else when the car has to be finished. */
export function defaultDue(schedule: Schedule, component: ScheduledComponent): string {
  return schedule.projects.find(project => project.id === component.projectId)?.deadline ?? schedule.seasonEnd
    ?? refuse("Give the project a target date before planning its subsystems.", 409);
}

/** With `last`, the step comes after everything in its stage, and whatever waited for the end of the stage waits for it. */
function withNewStep(steps: Step[], step: Step, last = false): Step[] {
  const stage = inStage(steps, step.componentId, stageOf(step)), own = new Set(stage.map(item => item.id));
  const ends = last ? stage.filter(item => !stage.some(next => next.waitsFor.includes(item.id))).map(item => item.id) : [];
  if (!ends.length) return [...steps, step];
  const after = steps.map(item => own.has(item.id) || !["backlog", "todo"].includes(item.status) || !item.waitsFor.some(id => ends.includes(id)) ? item
    : { ...item, waitsFor: [...item.waitsFor.filter(id => !ends.includes(id)), step.id] });
  return [...after, { ...step, waitsFor: ends }];
}

/** Checks a change and returns the schedule after it. A new plan also has to be stored with `usualSteps`. */
export function applyScheduleChange(schedule: Schedule, change: ScheduleChange, today = osloDate()): Schedule {
  if (schedule.closed) return refuse("This season is closed.", 409);
  const step = "id" in change && change.action !== "addStep" ? schedule.steps.find(item => item.id === change.id) ?? refuse("This step was removed. Reload the schedule.", 404) : undefined;
  const componentId = "componentId" in change ? change.componentId : step!.componentId;
  const component = schedule.components.find(item => item.id === componentId) ?? refuse("This subsystem was removed. Reload the schedule.", 404);
  if (!(change.action === "setStatus" ? canReport(schedule, step!) : canPlan(schedule, component))) return refuse("Only the owners of the subsystem and project leads can change its schedule.", 403);
  if (step && "expectedRevision" in change && step.revision !== change.expectedRevision) return refuse("Someone else changed this step. Check the latest version and try again.", 409);
  const withComponent = (changes: Partial<ScheduledComponent>) => ({ ...schedule, components: schedule.components.map(item => item === component ? { ...item, ...changes } : item) });
  const withStep = (changes: Partial<Step>) => schedule.steps.map(item => item === step ? { ...item, ...changes, revision: item.revision + 1 } : item);

  if (change.action === "planComponent") {
    if (component.due) return refuse("This subsystem is already planned.", 409);
    return withComponent({ due: defaultDue(schedule, component) });
  }
  if (!component.due) return refuse("Plan the subsystem first.", 409);
  if (change.action === "setDue") return withComponent({ due: change.due });
  if (change.action === "confirmStage") {
    const { stage } = change, refused = confirmRefusal(component, schedule.steps, stage);
    if (refused) return refuse(refused, 409);
    const name = schedule.members.find(member => member.id === schedule.viewerId)?.name ?? null;
    return { ...withComponent({ confirmations: [...component.confirmations.filter(item => item.stage !== stage), { stage, name, at: new Date().toISOString() }] }),
      steps: schedule.steps.map(item => item.componentId === component.id && item.suggested && stageOf(item) === stage ? { ...item, suggested: false, revision: item.revision + 1 } : item) };
  }
  if (change.action === "setStatus") {
    const refused = stepRefusal(component, step, { ...step!, status: change.status });
    if (refused) return refuse(refused, 409);
    const started = change.status !== "in_progress" ? null : step!.status === "in_progress" ? step!.startedOn : today;
    return { ...schedule, steps: withStep({ status: change.status, startedOn: started }) };
  }
  if (change.action === "removeStep") {
    return { ...schedule, steps: withoutStep(schedule.steps, step!.id) };
  }
  const project = schedule.projects.find(item => item.id === component.projectId)!;
  const { fields } = change;
  if (fields.assigneeIds.some(id => !project.memberIds.includes(id) && !step?.assigneeIds.includes(id))) return refuse("Choose people who work in this project.");
  if (fields.waitsFor.some(id => !schedule.steps.some(item => item.id === id))) return refuse("A step it waits for was removed. Reload the schedule.", 409);
  const refused = step && stepRefusal(component, step, { ...step, type: fields.type });
  if (refused) return refuse(refused, 409);
  // One machine keeps one spelling.
  const machine = schedule.steps.find(item => item.id !== change.id && item.machine.toLowerCase() === fields.machine.toLowerCase())?.machine ?? fields.machine;
  if (change.action === "addStep") {
    if (schedule.steps.some(item => item.id === change.id)) return refuse("Someone else changed this step. Check the latest version and try again.", 409);
    if (schedule.steps.filter(item => item.componentId === componentId).length >= MAX_COMPONENT_STEPS) return refuse("This list is full.");
  }
  const stage = stageOf(fields);
  // It would disappear from the schedule.
  if ((!step || stageOf(step) !== stage) && isHidden(component, schedule.steps, stage)) return refuse(stageRefusal(component, stage)!, 409);
  const suggested = isSuggested(component, schedule.steps.filter(item => item !== step), stage);
  const steps = change.action === "addStep" ? withNewStep(schedule.steps, { ...fields, machine, id: change.id, componentId, status: "todo", startedOn: null, suggested, revision: 1 }, change.last)
    // A step that moves to another stage follows the plan there, unless somebody already works on it.
    : withStep({ ...fields, machine, suggested: stageOf(step!) === stage ? step!.suggested : ["backlog", "todo"].includes(step!.status) && suggested });
  if (hasCycle(steps)) return refuse("These steps would wait for each other. Remove one of the links first.");
  return { ...schedule, steps };
}

export function planSchedule(schedule: Schedule, today = osloDate()) {
  const supplies = new Map(schedule.components.map(component => [component.id, { ready: !!component.readyAt, ...supplyProgress(component.supplies) }]));
  const steps = schedule.steps.map(step => {
    const { ready, settled, lastDelivery } = supplies.get(step.componentId) ?? {};
    if (!ready || !settled) return step;
    // Confirmed deliveries replace the guess for how long it takes to get the parts.
    return step.type === "procurement" ? { ...step, until: lastDelivery ?? today } : ["production", "assembly"].includes(stageOf(step)) ? { ...step, notBefore: lastDelivery } : step;
  });
  return makePlan(steps, new Map(schedule.components.flatMap(({ id, due }) => due ? [[id, due]] : [])), today);
}
export interface StageProgress {
  stage: Phase;
  steps: Step[];
  status: TaskStatus;
  /** Nobody has confirmed the plan for it yet. */
  suggested: boolean;
  done: number;
  total: number;
  /** Everything before production is in place. */
  readyForProduction: boolean;
  /** For the steps that are left: the earliest dates, the last day to finish and the least slack. */
  dates: Pick<StepDates, "start" | "finish" | "latest"> & { slack: number } | null;
}
/** How far a component has come in each phase. Phases without steps are left out, but there is always a design, and a concept while there are several. */
export function componentStages(component: Pick<ScheduledComponent, "id" | "readyAt" | "concepts" | "choiceStepId">, steps: Step[], dates: ReadonlyMap<string, StepDates>): StageProgress[] {
  const own = steps.filter(step => step.componentId === component.id);
  const undecided = isUndecided(component);
  return PHASES.flatMap(stage => {
    const steps = own.filter(step => phaseOf(step, component) === stage);
    const sum = columnStatus(steps);
    if (!sum && stage !== "design" && !(stage === "concept" && hasConceptPhase(component))) return [];
    let status = sum?.status ?? (stage === "design" && undecided ? "todo" : "in_progress");
    // Choosing is what finishes the concept.
    if (stage === "concept") status = !undecided ? "done" : status === "done" ? "in_progress" : status;
    // A design is finished when its owners say so.
    if (stage === "design") status = component.readyAt ? "done" : status === "done" ? "in_progress" : status;
    const open = steps.flatMap(step => { const planned = dates.get(step.id); return planned && planned.slack !== null ? [planned as StepDates & { slack: number }] : []; });
    const sorted = (key: "start" | "finish" | "latest") => open.map(item => item[key]).sort();
    return [{
      stage, steps, status, suggested: steps.some(step => step.suggested), done: sum?.done ?? 0, total: sum?.total ?? 0, readyForProduction: stage === "prepare" && status === "done" && !!component.readyAt,
      dates: open.length ? { start: sorted("start")[0], finish: sorted("finish").reverse()[0], latest: sorted("latest").reverse()[0], slack: Math.min(...open.map(item => item.slack)) } : null,
    }];
  });
}
/** One status for all steps of a stage. Null when there are none. */
export function columnStatus(steps: Pick<Step, "status">[]): { status: TaskStatus; done: number; total: number } | null {
  const statuses = steps.map(step => step.status).filter(status => status !== "cancelled");
  if (!statuses.length) return null;
  const done = statuses.filter(status => status === "done").length;
  const status = done === statuses.length ? "done" : statuses.includes("blocked") ? "blocked" : done || statuses.includes("in_progress") ? "in_progress" : "todo";
  return { status, done, total: statuses.length };
}

/** How far finished steps bring the parts of a component. Migration 134 follows the same rules. */
export function partStagesFrom(steps: Pick<Step, "type" | "status">[]): Partial<Record<"make" | "buy", PartStage>> {
  const of = (...types: TaskType[]) => steps.filter(step => types.includes(step.type) && step.status !== "cancelled").map(step => step.status);
  const started = (statuses: TaskStatus[]) => statuses.some(status => status === "in_progress" || status === "done");
  const finished = (statuses: TaskStatus[]) => statuses.every(status => status === "done");
  const order = of("procurement");
  return {
    // Until everything is here, each part has its own order status.
    ...(started(order) && finished(order) ? { buy: "done" } : {}),
    ...(started(of("manufacturing")) ? { make: finished(of("manufacturing", "inspection")) ? "done" : "in_production" } : {}),
  };
}
