import { BomError } from "../model.js";
import { stockState, type StockMovement } from "../stock/model.js";
import type { BomWorkspace } from "../types.js";

type RunDetails = { at: string; setup: string; result: string; feedback: string };
type Report = { action: "report"; runId: string; componentId: string; description: string; taskId: string | null };
type Resolution = { action: "resolve"; issueId: string };

export type TestAction =
  | ({ action: "record"; km: number } & RunDetails)
  | { action: "correct"; runId: string; km: number }
  | (Report & { taskRevision: number | null })
  | Resolution;

export type TestChange = TestAction & {
  id: string;
  season: string;
  buildId: string;
  expectedVersion: number;
  expectedStock: number;
  expectedCount: number;
};

export type TestEvent = { id: string } & (
  | ({ action: "record"; metres: number; fitted: string[] } & RunDetails)
  | { action: "correct"; runId: string; metres: number }
  | Report
  | Resolution
);

export type FollowUp = { id: string; title: string; project: string; projectId: string; revision: number };
export type TestRun = Extract<TestEvent, { action: "record" }>;
export type TestIssue = Report & { id: string; resolved: boolean };

export function testingId(value: unknown): string {
  if (typeof value !== "string" || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(value)) {
    throw new BomError("Check the test details.");
  }
  return value;
}

function conflict(): never {
  throw new BomError("Test history or inventory changed. Reload before saving.", 409);
}

// Project access can change independently of the BOM. Expose neither an ID
// nor a placeholder for a follow-up the current viewer cannot open.
export function testView(bom: BomWorkspace, buildId: string, movements: StockMovement[], events: TestEvent[], tasks: FollowUp[]) {
  if (!bom.builds.some(build => build.id === buildId)) conflict();
  const runs = new Map<string, TestRun>();
  const issues = new Map<string, TestIssue>();
  const visible = new Set(tasks.map(t => t.id));
  const linked = new Set<string>();
  for (const event of events) {
    switch (event.action) {
      case "record":
        runs.set(event.id, { ...event });
        break;
      case "correct":
        runs.get(event.runId)!.metres = event.metres;
        break;
      case "report": {
        const taskId = event.taskId && visible.has(event.taskId) ? event.taskId : null;
        if (taskId) linked.add(taskId);
        issues.set(event.id, { ...event, taskId, resolved: false });
        break;
      }
      case "resolve":
        issues.get(event.issueId)!.resolved = true;
        break;
    }
  }
  const totals = new Map<string, number>();
  for (const run of runs.values()) {
    for (const id of run.fitted) totals.set(id, (totals.get(id) ?? 0) + run.metres);
  }
  const canEdit = bom.canManage && !bom.closed;
  return {
    season: bom.season, viewerId: bom.viewerId, version: bom.version, buildId, canEdit, stockCount: movements.length,
    eventIds: events.map(e => e.id),
    runs: [...runs.values()].sort((a, b) => b.at.localeCompare(a.at)),
    issues: [...issues.values()].reverse(),
    components: stockState(movements).components.map(({ id, serial, revisionId }) =>
      ({ id, serial, revisionId, metres: totals.get(id) ?? 0 })),
    tasks: tasks.filter(task => canEdit || linked.has(task.id)),
  };
}
export type TestView = ReturnType<typeof testView>;

function field(value: unknown, required = true) {
  if (typeof value !== "string" || value.length > 600 || (required && !value.trim()) || /\p{Cc}/u.test(value)) {
    throw new BomError("Check the test details.");
  }
  return value.trim();
}

function distance(km: number) {
  const metres = typeof km === "number" ? Math.round(km * 1000) : NaN;
  if (!Number.isSafeInteger(metres) || metres < 0 || metres / 1000 !== km) {
    throw new BomError("Enter a non-negative distance with up to three decimal places.");
  }
  return metres;
}

// Derive the snapshot under the stock lock. Never trust client-supplied serials or totals.
export function testEvent(bom: BomWorkspace, view: TestView, movements: StockMovement[], input: unknown): TestEvent {
  if (!bom.canManage) throw new BomError("Vehicle systems editing access is required.", 403);
  if (bom.closed) throw new BomError("This season is closed.", 409);
  if (!input || typeof input !== "object") throw new BomError("Check the test details.");
  const change = input as TestChange;
  const { action, id } = change;
  testingId(id);
  if (change.season !== bom.season || change.buildId !== view.buildId || change.expectedVersion !== bom.version ||
    change.expectedStock !== movements.length || change.expectedCount !== view.eventIds.length || view.eventIds.includes(id)) conflict();
  switch (action) {
    case "record": {
      const { at } = change;
      if (typeof at !== "string" || !/^\d{4}-/.test(at) || at < "0001-" || !Number.isFinite(Date.parse(at)) ||
          new Date(at).toISOString() !== at || Date.parse(at) > Date.now()) throw new BomError("Enter a valid run time in the past.");
      const fitted = stockState(movements, at).components.filter(c => c.placementId).map(c => c.id);
      if (!fitted.length) throw new BomError("No components were installed at this time. Check inventory or the run time.");
      return { id, action, at, fitted, metres: distance(change.km), setup: field(change.setup),
        result: field(change.result), feedback: field(change.feedback, false) };
    }
    case "correct":
      if (!view.runs.some(run => run.id === change.runId)) conflict();
      return { id, action, runId: change.runId, metres: distance(change.km) };
    case "report": {
      const { runId, componentId, taskId, taskRevision } = change;
      if (!view.runs.find(run => run.id === runId)?.fitted.includes(componentId)) conflict();
      if (taskId !== null && !view.tasks.some(t => t.id === taskId && t.revision === taskRevision)) conflict();
      return { id, action, runId, componentId, taskId, description: field(change.description) };
    }
    case "resolve":
      if (!view.issues.some(issue => issue.id === change.issueId && !issue.resolved)) conflict();
      return { id, action, issueId: change.issueId };
    default:
      throw new BomError("Check the test details.");
  }
}

// Stock appends transitions chronologically for each serial. Any run at or
// after a new installation or removal would gain or lose that serial.
export function checkRunHistory(row: StockMovement, lastRun: string | undefined) {
  if ((row.action === "install" || row.action === "remove") && lastRun && row.at <= lastRun) {
    throw new BomError("Choose a time after the last recorded test run.");
  }
}
