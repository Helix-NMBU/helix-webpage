import type { TaskStatus } from "../ProjectManagement/types";
import type { Schedule, ScheduleChange, Stage, Step, StepFields } from "./schedule";

const fieldsOf = ({ title, type, days, machine, waitsFor, assigneeIds }: Step): StepFields => ({ title, type, days, machine, waitsFor, assigneeIds });

export type StepChanges = ReturnType<typeof stepChanges>;
/** What members change on a schedule, the same on the canvas and on the page of a component. */
export function stepChanges(save: (create: (latest: Schedule) => ScheduleChange | null) => Promise<boolean>) {
  /** Uses the latest version of the step, so one field never brings back an older value of another. */
  const withStep = (step: Step, create: (step: Step) => ScheduleChange) => save(latest => create(latest.steps.find(item => item.id === step.id) ?? step));
  return {
    plan: (componentId: string) => save(() => ({ action: "planComponent", componentId })),
    confirm: (componentId: string, stage: Stage) => save(() => ({ action: "confirmStage", componentId, stage })),
    edit: (step: Step, edit: (step: Step) => Partial<StepFields>) => withStep(step, latest => ({ action: "saveStep", id: latest.id, expectedRevision: latest.revision, fields: { ...fieldsOf(latest), ...edit(latest) } })),
    status: (step: Step, status: TaskStatus) => withStep(step, latest => ({ action: "setStatus", id: latest.id, expectedRevision: latest.revision, status })),
    add: (componentId: string, fields: Pick<StepFields, "title" | "type">, last?: true) => save(() => ({
      action: "addStep", componentId, id: crypto.randomUUID(), fields: { days: 1, machine: "", waitsFor: [], assigneeIds: [], ...fields }, ...last && { last },
    })),
    remove: ({ id }: Step) => save(latest => {
      const step = latest.steps.find(item => item.id === id);
      return step ? { action: "removeStep", id, expectedRevision: step.revision } : null;
    }),
  };
}
