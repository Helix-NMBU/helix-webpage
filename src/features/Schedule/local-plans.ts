import { readLocalBom, readLocalProjectLinks, saveLocalBom } from "../Bom/local-storage";
import { PART_STAGES } from "../Bom/types";
import { chosenItems, readLocalComponents, type SavedComponent } from "../ProjectComponents/component-storage";
import { osloDate } from "../ProjectManagement/model";
import type { ProjectWorkspace, Task } from "../ProjectManagement/types";
import { withStepDeadlines } from "./deadlines";
import { partStagesFrom, stepRefusal, type ScheduledComponent, type Step } from "./schedule";

const key = "helix-member-local-schedule-v1";
type PlanFields = "days" | "machine" | "waitsFor" | "suggested";
type SavedPlan = Pick<Step, Exclude<PlanFields, "suggested">> & Partial<Pick<Step, "suggested">>;

const readPlans = () => JSON.parse(localStorage.getItem(key) ?? "{}") as Record<string, SavedPlan>;
export function saveLocalPlans(steps: Pick<Step, "id" | PlanFields>[]) {
  localStorage.setItem(key, JSON.stringify(Object.fromEntries(steps.map(({ id, days, machine, waitsFor, suggested }) => [id, { days, machine, waitsFor, suggested }]))));
}

/** Whether a task got its time from a schedule, and has no placements linked to it. */
export const localPlanned = ({ id, projectId, season }: Task) => id in readPlans() && !(projectId && readLocalProjectLinks(season)[projectId]?.byTask?.[id]?.length);

type Work = Pick<ProjectWorkspace, "tasks" | "progressEvents">;
/** The finish date of each planned component. Its milestone can be deleted, which removes the plan. */
export function localFinishDates({ tasks }: Pick<Work, "tasks">): Map<string, { milestoneId: string; due: string }> {
  const milestones = new Map(tasks.filter(task => task.kind === "milestone").map(task => [task.id, task.deadline]));
  return new Map(readLocalComponents().flatMap(({ id, milestoneId }) => {
    const due = milestoneId && milestones.get(milestoneId);
    return due ? [[id, { milestoneId, due }] as const] : [];
  }));
}
export function localSteps(work: Work): (Step & { due: string })[] {
  const components = new Map([...localFinishDates(work)].map(([componentId, { milestoneId, due }]) => [milestoneId, { componentId, due }]));
  if (!components.size) return [];
  const plans = readPlans();
  const tasks = work.tasks.flatMap(task => {
    const planned = task.kind === "task" && task.milestoneId ? components.get(task.milestoneId) : undefined;
    return planned ? [{ task, planned }] : [];
  });
  const known = new Set(tasks.map(({ task }) => task.id));
  const started = (id: string) => osloDate(new Date(work.progressEvents.filter(event => event.taskId === id && event.status === "in_progress").reduce((last, { recordedAt }) => recordedAt > last ? recordedAt : last, "2000-01-01")));
  return tasks.map(({ task, planned }) => {
    const { days, machine, waitsFor, suggested = false } = plans[task.id] ?? { days: 1, machine: "", waitsFor: [] };
    return {
      ...planned, id: task.id, title: task.title, type: task.taskType ?? "general", status: task.status, assigneeIds: task.assigneeIds, revision: task.revision,
      days, machine, suggested, waitsFor: waitsFor.filter(id => known.has(id)), startedOn: task.status === "in_progress" ? started(task.id) : null,
    };
  });
}
export const withLocalStepDeadlines = (workspace: ProjectWorkspace) => withStepDeadlines(workspace, localSteps(workspace));

export const localConcepts = ({ concepts, choiceStepId = null }: SavedComponent): Pick<ScheduledComponent, "concepts" | "choiceStepId"> =>
  ({ choiceStepId, concepts: concepts.map(({ id, name, chosen, stepId = null }) => ({ id, name, chosen, stepId })) });
/** Why a task cannot be saved like this before its plan is confirmed or a concept is chosen for its component. */
export function localStepRefusal(before: Task | undefined, after: Task): string | null {
  const component = after.kind === "task" && after.milestoneId && readLocalComponents().find(item => item.milestoneId === after.milestoneId);
  if (!component) return null;
  const step = (task: Task) => ({ id: task.id, type: task.taskType ?? "general", status: task.status, suggested: !!readPlans()[task.id]?.suggested });
  return stepRefusal(localConcepts(component), before?.milestoneId === after.milestoneId ? step(before) : undefined, step(after));
}

/** Moves the parts of a component on when a step of it gets a new status, never back. */
export function advanceLocalParts(tasks: Task[], { season, milestoneId, taskType }: Task) {
  const component = milestoneId && readLocalComponents().find(item => item.milestoneId === milestoneId);
  if (!component || !taskType || !["procurement", "manufacturing", "inspection"].includes(taskType)) return;
  const reached = partStagesFrom(tasks.filter(task => task.kind === "task" && task.milestoneId === milestoneId).map(task => ({ type: task.taskType ?? "general", status: task.status })));
  const bom = readLocalBom(season);
  const known = new Set(bom.placements.map(item => item.id));
  const stages = { ...bom.stages };
  for (const { placementId, source } of chosenItems(component)) {
    const stage = reached[source];
    if (!placementId || !known.has(placementId) || !stage) continue;
    if (PART_STAGES.indexOf(stages[placementId] ?? "designed") < PART_STAGES.indexOf(stage)) stages[placementId] = stage;
  }
  saveLocalBom({ season, ...bom, stages });
}
