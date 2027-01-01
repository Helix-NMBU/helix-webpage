import { osloDate } from "../ProjectManagement/model.js";
import type { ProjectWorkspace } from "../ProjectManagement/types.js";
import { stepDeadlines, type PlannedStep } from "./plan.js";

/**
 * Gives tasks that are steps of a component the deadline from the schedule, so it is right wherever tasks are shown.
 * Steps in a plan that is not confirmed are left out, because they are not tasks yet.
 */
export function withStepDeadlines(workspace: ProjectWorkspace, steps: (PlannedStep & { due: string; suggested: boolean })[]): ProjectWorkspace {
  if (!steps.length) return workspace;
  const deadlines = stepDeadlines(steps, new Map(steps.map(step => [step.componentId, step.due])), osloDate());
  const suggested = new Set(steps.filter(step => step.suggested).map(step => step.id));
  // The milestone of every planned component, also while its plan is only suggested.
  const byId = new Map(workspace.tasks.map(task => [task.id, task]));
  const planned = new Set(steps.map(step => byId.get(step.id)?.milestoneId));
  const tasks = workspace.tasks.filter(task => !suggested.has(task.id)).map(task => deadlines.has(task.id) ? { ...task, deadline: deadlines.get(task.id)!, scheduled: true as const }
    : planned.has(task.id) ? { ...task, planned: true as const } : task);
  return { ...workspace, progressEvents: suggested.size ? workspace.progressEvents.filter(event => !suggested.has(event.taskId)) : workspace.progressEvents, tasks: tasks.sort((a, b) => (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999")) };
}
