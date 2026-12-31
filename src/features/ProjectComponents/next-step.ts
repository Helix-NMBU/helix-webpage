import { confirmRefusal, STAGES, stageOf, type ScheduledComponent, type Step } from "../Schedule/schedule.js";
import { isFinished } from "../Schedule/plan.js";
import { fileRows, type ComponentFiles } from "./files.js";
import type { LastYear } from "./last-year.js";
import { isUndecided, supplyProgress, type ProjectComponent } from "./components.js";

export const NEXT_STEPS = {
  lastYear: "Write down last year's approach", describe: "Describe your concept", cost: "Add cost estimates", feedback: "Go through the open comments", choose: "Choose a concept",
  finish: "Finish design", check: "Check which parts to order", order: "Order the parts", delivery: "Add delivery dates", plan: "Confirm the plan", files: "Attach the missing files",
} as const;
/** What the owners of a component should do now. */
export type NextStep =
  | { kind: "describe" | "cost" | "files"; conceptId: string }
  | { kind: Exclude<keyof typeof NEXT_STEPS, "describe" | "cost" | "files"> }
  /** A step from the plan, which has its own name. */
  | { kind: "step"; id: string; title: string };

/** The same rule on Home and on the page of the component. It is only a guide, and never stops the owners from doing something else first. */
export function nextStep({ component, scheduled, steps, lastYear, files }: {
  component: Pick<ProjectComponent, "readyAt" | "concepts" | "items">; scheduled: Pick<ScheduledComponent, "id" | "openFeedback">; steps: Step[];
  lastYear: Pick<LastYear, "notes" | "link" | "previous">; files: ComponentFiles;
}): NextStep | null {
  const { readyAt, concepts, items } = component;
  const chosen = concepts.find(concept => concept.chosen);
  if (!readyAt) {
    if (!lastYear.notes && !lastYear.link && !lastYear.previous) return { kind: "lastYear" };
    const explored = chosen ? [chosen] : concepts;
    const vague = explored.find(concept => !concept.description);
    if (vague) return { kind: "describe", conceptId: vague.id };
    const unpriced = explored.find(concept => !concept.items.length || concept.items.some(item => item.unitOre === null));
    if (unpriced) return { kind: "cost", conceptId: unpriced.id };
    if (scheduled.openFeedback) return { kind: "feedback" };
    return { kind: isUndecided(component) ? "choose" : "finish" };
  }
  const own = steps.filter(step => step.componentId === scheduled.id);
  const { unchecked, toOrder, undated } = supplyProgress(items);
  // Components from before parts were checked can be on their way already.
  const early = !own.some(step => ["production", "assembly"].includes(stageOf(step)) && !step.suggested);
  if (early && unchecked) return { kind: "check" };
  if (STAGES.some(stage => !confirmRefusal({ id: scheduled.id, readyAt, concepts: concepts.map(concept => ({ ...concept, stepId: null })), supplies: items }, own, stage))) return { kind: "plan" };
  if (early && toOrder) return { kind: "order" };
  if (early && undated) return { kind: "delivery" };
  if (chosen && fileRows(chosen.id, items, files).some(row => !row.complete)) return { kind: "files", conceptId: chosen.id };
  if (scheduled.openFeedback) return { kind: "feedback" };
  const open = own.filter(step => !isFinished(step.status) && !step.suggested);
  const finished = new Set(steps.filter(step => isFinished(step.status)).map(step => step.id));
  const step = open.find(item => item.status === "in_progress") ?? open.find(item => item.waitsFor.every(id => finished.has(id))) ?? open[0];
  return step ? { kind: "step", id: step.id, title: step.title } : null;
}
