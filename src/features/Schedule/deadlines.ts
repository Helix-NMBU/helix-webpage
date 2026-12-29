import { osloDate } from "../ProjectManagement/model.js";
import type { ProjectWorkspace } from "../ProjectManagement/types.js";
import { stepDeadlines, type PlannedStep } from "./plan.js";

/** Gives tasks that are steps of a component the deadline from the schedule, so it is right wherever tasks are shown. */
export function withStepDeadlines(workspace: ProjectWorkspace, steps: (PlannedStep & { due: string })[]): ProjectWorkspace {
  if (!steps.length) return workspace;
  const deadlines = stepDeadlines(steps, new Map(steps.map(step => [step.componentId, step.due])), osloDate());
  const tasks = workspace.tasks.map(task => deadlines.has(task.id) ? { ...task, deadline: deadlines.get(task.id)!, scheduled: true as const } : task);
  return { ...workspace, tasks: tasks.sort((a, b) => (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999")) };
}
