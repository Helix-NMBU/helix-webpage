import { canBrowseBom } from "../Bom/access";
import { readLocalComponents, saveLocalComponents } from "../ProjectComponents/component-storage";
import { localProjectAccess, localSubsystems } from "../ProjectComponents/local-catalog";
import { createLocalProjectRepository } from "../ProjectManagement/local-repository";
import { ProjectRequestError } from "../ProjectManagement/repository";
import type { Task } from "../ProjectManagement/types";
import { localFinishDates, localSteps, saveLocalPlans } from "./local-plans";
import {
  applyScheduleChange, parseScheduleChange, usualSteps, type Schedule, type ScheduleChange, type ScheduleRepository, type Step, type StepFields,
} from "./schedule";

/** Loading the workspace rechecks the dedicated loopback mode. */
async function read(): Promise<Schedule> {
  const workspace = await createLocalProjectRepository().load();
  const { viewerId, season, departments, canManage } = workspace;
  if (!canBrowseBom({ viewerId, season, departments, canManageProjects: canManage })) throw new ProjectRequestError("Current season membership is required.", 403);
  const catalog = localSubsystems(workspace);
  const finish = localFinishDates(workspace);
  const projects = new Map(workspace.projects.map(project => [project.id, project]));
  const components = readLocalComponents().filter(item => projects.has(item.projectId)).map(({ id, projectId, subsystemId, readyAt, items }) => ({
    id, projectId, readyAt, name: catalog.name(subsystemId), system: catalog.system(subsystemId), owners: catalog.owners(subsystemId),
    due: finish.get(id)?.due ?? null, sources: [...new Set(items.map(item => item.source))],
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
  let added: ({ id: string } & StepFields)[] = [];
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
      case "addStep": return [...tasks, stepTask(milestoneOf(change.componentId), { id: change.id, ...change.fields })];
      case "saveStep": return edit(change.id, { title: change.fields.title, taskType: change.fields.type, assigneeIds: change.fields.assigneeIds });
      case "setStatus": return edit(change.id, { status: change.status, blockedReason: "", completedAt: change.status === "done" ? now : null });
      case "removeStep": return tasks.filter(task => task.id !== change.id);
    }
  });
  saveLocalPlans([...after.steps, ...added]);
}

/** Gives a component its usual steps as soon as it is ready for production, unless it is planned or has no finish date to aim for. */
export async function planLocalComponent(componentId: string) {
  const schedule = await read();
  const component = schedule.components.find(item => item.id === componentId);
  const project = schedule.projects.find(item => item.id === component?.projectId);
  if (component && !component.due && (project?.deadline ?? schedule.seasonEnd)) save(schedule, { action: "planComponent", componentId });
}

export const localSchedule: ScheduleRepository = {
  load: read,
  async change(input) {
    const change = parseScheduleChange(input);
    // Work and the bill of materials change under the same lock in every tab.
    return navigator.locks.request("helix-local-bom", async () => {
      save(await read(), change);
      return read();
    });
  },
};
