import { canBrowseBom } from "../Bom/access";
import { loadLocalBom } from "../Bom/local-repository";
import { chosenItems, readLocalComponents, saveLocalComponents, type SavedComponent } from "../ProjectComponents/component-storage";
import { currentSupply } from "../ProjectComponents/components";
import { localOpenFeedback } from "../ProjectComponents/feedback-storage";
import { localProjectAccess, localSubsystems } from "../ProjectComponents/local-catalog";
import { localParts } from "../ProjectComponents/local-parts";
import { createLocalProjectRepository } from "../ProjectManagement/local-repository";
import { ProjectRequestError } from "../ProjectManagement/repository";
import type { Task } from "../ProjectManagement/types";
import { localConcepts, localFinishDates, localPlanned, localSteps, saveLocalPlans } from "./local-plans";
import {
  applyScheduleChange, finishDesign, followConcepts, parseScheduleChange, usualSteps, type Schedule, type ScheduleChange, type ScheduleRepository, type Step, type StepFields,
} from "./schedule";

/** Loading the workspace rechecks the dedicated loopback mode. */
async function read(): Promise<Schedule> {
  const workspace = createLocalProjectRepository().readPlanned();
  const { viewerId, season, departments, canManage } = workspace;
  if (!canBrowseBom({ viewerId, season, departments, canManageProjects: canManage })) throw new ProjectRequestError("Current season membership is required.", 403);
  const catalog = localSubsystems(workspace);
  const finish = localFinishDates(workspace);
  const partOf = localParts((await loadLocalBom()).workspace);
  const projects = new Map(workspace.projects.map(project => [project.id, project]));
  const components = readLocalComponents().filter(item => projects.has(item.projectId)).map(({ id, projectId, subsystemId, readyAt, confirmations = [], ...saved }) => ({
    id, projectId, subsystemId, readyAt, ...localConcepts({ id, projectId, subsystemId, readyAt, ...saved }), name: catalog.name(subsystemId), system: catalog.system(subsystemId), owners: catalog.owners(subsystemId),
    confirmations: confirmations.map(({ memberId, ...rest }) => ({ ...rest, name: workspace.members.find(member => member.id === memberId)?.name ?? null })),
    openFeedback: localOpenFeedback(id), due: finish.get(id)?.due ?? null, sources: [...new Set(chosenItems(saved).map(item => item.source))],
    supplies: chosenItems(saved).map(({ id, description, quantity, source, supply: noted = "unchecked", deliveryOn = null, extra, placementId }) => {
      const part = partOf(placementId), supply = currentSupply({ source, supply: noted, part });
      return { id, name: part && description, quantity, source, supply, deliveryOn: supply === "ordered" ? deliveryOn : null, extra };
    }),
  })).sort((a, b) => a.name.localeCompare(b.name));
  return {
    season, viewerId, closed: false, members: workspace.members.map(({ id, name }) => ({ id, name })), components,
    seasonEnd: workspace.seasonSchedule?.phases.find(phase => phase.id === "construction")?.endDate ?? null,
    projects: [...new Set(components.map(item => item.projectId))].map(id => {
      const project = projects.get(id)!;
      return { id, name: project.name, deadline: project.deadline, ...localProjectAccess(workspace, project) };
    }),
    steps: localSteps(workspace).map(({ due: _, ...step }) => step),
  };
}

function save(before: Schedule, change: ScheduleChange) {
  const after = applyScheduleChange(before, change);
  const now = new Date().toISOString();
  const taskIn = (projectId: string, category: Task["category"], extra: Pick<Task, "id" | "title" | "kind"> & Partial<Task>): Task => ({
    season: before.season, creatorId: before.viewerId, description: "", category, projectId, milestoneId: null, assigneeIds: [], startDate: null, deadline: null, status: "todo",
    priority: "normal", partnerName: "", blockedReason: "", revision: 1, createdAt: now, updatedAt: now, completedAt: null, ...extra,
  });
  const milestones = new Map(readLocalComponents().flatMap(({ id, milestoneId }) => milestoneId ? [[id, milestoneId]] : []));
  let added: Pick<Step, "id" | "suggested" | keyof StepFields>[] = [];
  createLocalProjectRepository().changeTasks(({ tasks, projects }) => {
    const milestoneOf = (componentId: string) => tasks.find(task => task.id === milestones.get(componentId))!;
    const stepTask = (milestone: Task, { id, title, type, assigneeIds }: Pick<Step, "id" | "title" | "type" | "assigneeIds">) =>
      taskIn(milestone.projectId!, milestone.category, { id, title, kind: "task", taskType: type, milestoneId: milestone.id, assigneeIds });
    const edit = (id: string, changes: Partial<Task>) => tasks.map(task => task.id === id ? { ...task, ...changes, revision: task.revision + 1, updatedAt: now } : task);
    switch (change.action) {
      case "planComponent": {
        const component = after.components.find(item => item.id === change.componentId)!;
        const project = before.projects.find(item => item.id === component.projectId)!;
        const used = new Set(readLocalComponents().map(item => item.milestoneId));
        // A milestone that somebody already made for this component keeps its date and tasks.
        const existing = tasks.find(task => task.projectId === project.id && task.kind === "milestone" && task.deadline && !used.has(task.id)
          && !["done", "cancelled"].includes(task.status) && task.title.toLowerCase() === component.name.toLowerCase());
        const milestone = existing ?? taskIn(project.id, projects.find(item => item.id === project.id)!.category, { id: crypto.randomUUID(), title: component.name, kind: "milestone", deadline: component.due });
        saveLocalComponents(readLocalComponents().map(item => item.id === component.id ? { ...item, milestoneId: milestone.id } : item));
        if (!tasks.some(task => task.milestoneId === milestone.id)) added = usualSteps(component, project.memberIds, () => crypto.randomUUID());
        return [...tasks, ...existing ? [] : [milestone], ...added.map(step => stepTask(milestone, step))];
      }
      case "setDue": return edit(milestoneOf(change.componentId).id, { deadline: change.due });
      case "confirmStage": {
        const { componentId, stage } = change, earlier = new Set(before.steps);
        const confirmed = new Set(after.steps.filter(step => !earlier.has(step)).map(step => step.id));
        saveLocalComponents(readLocalComponents().map(item => item.id !== componentId ? item
          : { ...item, confirmations: [...(item.confirmations ?? []).filter(old => old.stage !== stage), { stage, memberId: before.viewerId, at: now }] }));
        return tasks.map(task => confirmed.has(task.id) ? { ...task, revision: task.revision + 1, updatedAt: now } : task);
      }
      case "addStep": return [...tasks, stepTask(milestoneOf(change.componentId), { id: change.id, ...change.fields })];
      case "saveStep": return edit(change.id, { title: change.fields.title, taskType: change.fields.type, assigneeIds: change.fields.assigneeIds });
      case "setStatus": return edit(change.id, { status: change.status, blockedReason: "", completedAt: change.status === "done" ? now : null });
      case "removeStep": return tasks.filter(task => task.id !== change.id);
    }
  });
  saveLocalPlans([...after.steps, ...added]);
}

/** Saves the steps that follow from a change to the component itself. */
function saveSteps(before: Schedule, componentId: string, steps: Step[]) {
  const milestoneId = readLocalComponents().find(item => item.id === componentId)!.milestoneId!;
  const now = new Date().toISOString();
  const earlier = new Map(before.steps.map(step => [step.id, step])), kept = new Map(steps.map(step => [step.id, step]));
  createLocalProjectRepository().changeTasks(({ tasks }) => {
    const milestone = tasks.find(task => task.id === milestoneId)!;
    const changed = tasks.filter(task => kept.has(task.id) || !earlier.has(task.id)).map(task => {
      const step = kept.get(task.id);
      return !step || step === earlier.get(task.id) ? task
        : { ...task, title: step.title, status: step.status, revision: step.revision, updatedAt: now, completedAt: step.status === "done" ? task.completedAt ?? now : null };
    });
    return [...changed, ...steps.filter(step => !earlier.has(step.id)).map((step): Task => ({
      ...milestone, id: step.id, creatorId: before.viewerId, title: step.title, description: "", kind: "task", taskType: step.type, milestoneId, assigneeIds: step.assigneeIds,
      startDate: null, deadline: null, status: step.status, revision: 1, createdAt: now, updatedAt: now, completedAt: null,
    }))];
  });
  saveLocalPlans(steps);
}

/** Brings the steps in line after a component is added, its concepts change or its design is finished. */
export async function followLocalComponent(componentId: string, before?: SavedComponent) {
  const find = (schedule: Schedule) => schedule.components.find(item => item.id === componentId);
  let schedule = await read();
  const component = find(schedule);
  if (!component) return;
  if (!component.due) {
    if (!(schedule.projects.find(item => item.id === component.projectId)?.deadline ?? schedule.seasonEnd)) return;
    save(schedule, { action: "planComponent", componentId });
    schedule = await read();
  } else if (component.readyAt) saveSteps(schedule, componentId, finishDesign(schedule, componentId));
  if (find(schedule)!.readyAt) return;
  followLocalConcepts(schedule, componentId, before);
}
function followLocalConcepts(schedule: Schedule, componentId: string, before?: SavedComponent) {
  const { steps, concepts, choiceStepId } = followConcepts(schedule, componentId, before && localConcepts(before), () => crypto.randomUUID());
  saveSteps(schedule, componentId, steps);
  const stepOf = new Map(concepts.map(concept => [concept.id, concept.stepId]));
  saveLocalComponents(readLocalComponents().map(item => item.id === componentId
    ? { ...item, choiceStepId, concepts: item.concepts.map(concept => ({ ...concept, stepId: stepOf.get(concept.id) })) } : item));
}
/** Removes the steps of a deleted component, unless somebody has started or linked them. */
export function removeLocalPlan(milestoneId: string) {
  createLocalProjectRepository().changeTasks(({ tasks }) => {
    const left = tasks.filter(task => task.milestoneId !== milestoneId || task.kind !== "task" || !["backlog", "todo"].includes(task.status) || !localPlanned(task));
    return left.some(task => task.milestoneId === milestoneId) ? left : left.filter(task => task.id !== milestoneId);
  });
}

export const localSchedule: ScheduleRepository = {
  load: read,
  async change(input) {
    const change = parseScheduleChange(input);
    // Work and the bill of materials change under the same lock in every tab.
    return navigator.locks.request("helix-local-bom", async () => {
      save(await read(), change);
      if (change.action === "planComponent") followLocalConcepts(await read(), change.componentId);
      return read();
    });
  },
};
