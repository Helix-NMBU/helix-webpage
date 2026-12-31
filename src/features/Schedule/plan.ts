import type { TaskStatus } from "../ProjectManagement/types.js";

/** What the calculation needs to know about a step. Days are working days, Monday to Friday. */
export interface PlannedStep {
  id: string;
  componentId: string;
  status: TaskStatus;
  days: number;
  /** Steps that have to finish first, possibly in other components. */
  waitsFor: string[];
  /** When the work began, for a step in progress. */
  startedOn: string | null;
  /** It cannot start until the day after this one, when the last ordered part arrives. */
  notBefore?: string | null;
  /** The day it is known to finish, which replaces the working days as an estimate. */
  until?: string | null;
}
export interface StepDates {
  /** First and last day, if everything goes as early as it can. */
  start: string;
  finish: string;
  /** Last day it can finish without delaying anything. */
  latest: string;
  /** Working days it can slip. Negative when it is already too late. Null when the step is finished. */
  slack: number | null;
  /** Nothing in the component has less slack. */
  critical: boolean;
}
export interface MachineJob { stepId: string; start: string; finish: string; /** Working days the queue delays it past its latest finish. */ late: number }
export interface MachineQueue { machine: string; days: number; jobs: MachineJob[] }

const DAY = 86_400_000;
const EPOCH_WEEKDAY = 3; // 1 January 1970 was a Thursday.
/** Numbers the working days. A weekend counts as the Monday after it. */
function workday(date: string): number {
  const day = Math.round(Date.parse(`${date}T00:00:00Z`) / DAY) + EPOCH_WEEKDAY;
  const week = Math.floor(day / 7);
  return week * 5 + Math.min(day - week * 7, 5);
}
function dateOf(number: number): string {
  const week = Math.floor(number / 5);
  return new Date((week * 7 + number - week * 5 - EPOCH_WEEKDAY) * DAY).toISOString().slice(0, 10);
}
/** The first working day after a date, so work due on a Saturday has to finish on Friday. */
const after = (date: string) => workday(new Date(Date.parse(`${date}T00:00:00Z`) + DAY).toISOString().slice(0, 10));
export const isFinished = (status: TaskStatus) => status === "done" || status === "cancelled";

/** True when following "waits for" from any step leads back to it. */
export function hasCycle(steps: Pick<PlannedStep, "id" | "waitsFor">[]): boolean {
  const waitsFor = new Map(steps.map(step => [step.id, step.waitsFor]));
  const state = new Map<string, "open" | "closed">();
  const visit = (id: string): boolean => {
    if (state.get(id) === "closed") return false;
    if (state.get(id) === "open") return true;
    state.set(id, "open");
    const found = (waitsFor.get(id) ?? []).some(visit);
    state.set(id, "closed");
    return found;
  };
  return steps.some(step => visit(step.id));
}

interface Timing { start: number; end: number; limit: number }
/** Critical path method: the earliest dates forwards from today, and the latest ones backwards from each finish date. */
function timings(steps: PlannedStep[], due: ReadonlyMap<string, string>, today: string): Map<string, Timing> {
  const byId = new Map(steps.map(step => [step.id, step]));
  const next = new Map<string, PlannedStep[]>();
  for (const step of steps) for (const id of step.waitsFor) next.set(id, [...next.get(id) ?? [], step]);
  const now = workday(today);
  const early = new Map<string, { start: number; end: number }>();
  function earliest(step: PlannedStep): { start: number; end: number } {
    const known = early.get(step.id);
    if (known) return known;
    let result: { start: number; end: number };
    if (isFinished(step.status)) result = { start: now, end: now };
    else if (step.status === "in_progress") {
      const start = Math.min(step.startedOn ? workday(step.startedOn) : now, now);
      // Unfinished work takes at least the rest of today.
      result = { start, end: Math.max(step.until ? after(step.until) : start + step.days, now + 1) };
    } else {
      const start = Math.max(now, step.notBefore ? after(step.notBefore) : now, ...step.waitsFor.flatMap(id => byId.get(id) ?? []).map(before => earliest(before).end));
      result = { start, end: step.until ? Math.max(after(step.until), start + 1) : start + step.days };
    }
    early.set(step.id, result);
    return result;
  }
  const late = new Map<string, number>();
  function limit(step: PlannedStep): number {
    const known = late.get(step.id);
    if (known !== undefined) return known;
    const end = due.get(step.componentId);
    const result = Math.min(end ? after(end) : Infinity,
      ...(next.get(step.id) ?? []).filter(following => !isFinished(following.status)).map(following => limit(following) - following.days));
    late.set(step.id, result);
    return result;
  }
  return new Map(steps.filter(step => due.has(step.componentId)).map(step => [step.id, { ...earliest(step), limit: limit(step) }]));
}

export interface Plan {
  steps: Map<string, StepDates>;
  /** Working days a component can slip, by component. Finished components are left out. */
  slack: Map<string, number>;
  machines: MachineQueue[];
}
export function makePlan(steps: (PlannedStep & { machine: string })[], due: ReadonlyMap<string, string>, today: string): Plan {
  const all = timings(steps, due, today);
  const slack = new Map<string, number>();
  const open = steps.filter(step => all.has(step.id) && !isFinished(step.status));
  for (const { id, componentId } of open) {
    const { end, limit } = all.get(id)!;
    slack.set(componentId, Math.min(slack.get(componentId) ?? Infinity, limit - end));
  }
  const dates = new Map<string, StepDates>();
  for (const { id, componentId, status } of steps) {
    const timing = all.get(id);
    if (!timing) continue;
    const { start, end, limit } = timing;
    const own = isFinished(status) ? null : limit - end;
    dates.set(id, { start: dateOf(start), finish: dateOf(Math.max(end - 1, start)), latest: dateOf(limit - 1), slack: own, critical: own !== null && own === slack.get(componentId) });
  }
  return { steps: dates, slack, machines: machineQueues(open, all, today) };
}

/** One job at a time on each machine: running work first, then whatever has to start soonest. */
function machineQueues(open: (PlannedStep & { machine: string })[], all: Map<string, Timing>, today: string): MachineQueue[] {
  const queues = new Map<string, typeof open>();
  for (const step of open) if (step.machine) queues.set(step.machine, [...queues.get(step.machine) ?? [], step]);
  return [...queues].map(([machine, waiting]) => {
    const latestStart = (step: PlannedStep) => all.get(step.id)!.limit - step.days;
    waiting.sort((a, b) => Number(b.status === "in_progress") - Number(a.status === "in_progress") || latestStart(a) - latestStart(b) || a.id.localeCompare(b.id));
    let free = workday(today);
    const jobs = waiting.map(step => {
      const { start: earliest, end: earliestEnd, limit } = all.get(step.id)!;
      const running = step.status === "in_progress";
      const start = running ? earliest : Math.max(earliest, free);
      const end = running ? earliestEnd : start + step.days;
      free = Math.max(free, end);
      return { stepId: step.id, start: dateOf(start), finish: dateOf(end - 1), late: Math.max(0, end - limit) };
    });
    return { machine, days: waiting.reduce((total, step) => total + step.days, 0), jobs };
  }).sort((a, b) => Math.max(...b.jobs.map(job => job.late)) - Math.max(...a.jobs.map(job => job.late)) || b.days - a.days || a.machine.localeCompare(b.machine));
}

/** The deadline each step gets from its component's finish date and the steps that wait for it. */
export function stepDeadlines(steps: PlannedStep[], due: ReadonlyMap<string, string>, today: string): Map<string, string> {
  return new Map([...timings(steps, due, today)].map(([id, { limit }]) => [id, dateOf(limit - 1)]));
}
