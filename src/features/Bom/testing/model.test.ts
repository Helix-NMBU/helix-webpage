import { expect, it } from "vitest";
import type { StockMovement } from "../stock/model";
import type { BomWorkspace } from "../types";
import { checkRunHistory, testEvent, testView, type TestEvent } from "./model";

const id = (n: number) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const buildId = id(1), placementId = id(2), batchId = id(3), first = id(4), second = id(5);
const bom: BomWorkspace = {
  season: "S27", version: 1, canManage: true, viewerId: id(6), closed: false,
  builds: [{ id: buildId, name: "Track car" }], subsystems: [], members: [], placements: [], revisions: [], editableSubsystemIds: [], stages: {},
};
const at = "2026-01-01T12:00:00.000Z", swap = "2026-01-02T12:00:00.000Z";
const row = { at, placementId, revisionId: id(7), unit: "pcs", quantity: 1,
  receiptId: null, batchId: null, componentId: null, serial: null, location: null };
const stock: StockMovement[] = [
  { ...row, id: batchId, action: "add", quantity: 2, location: "Pit" },
  { ...row, id: first, action: "register", batchId, serial: "Hub A" },
  { ...row, id: second, action: "register", batchId, serial: "Hub B" },
  { ...row, id: id(8), action: "install", componentId: first },
  { ...row, at: swap, id: id(9), action: "remove", componentId: first },
  { ...row, at: swap, id: id(10), action: "install", componentId: second },
];
const base = { season: "S27", buildId, expectedVersion: 1, expectedStock: stock.length };
const record = { action: "record", at, setup: "Dry", km: 12, result: "Stopped", feedback: "Vibration" };

it("uses historical fitment even when recording after a swap and replaces usage on repeated correction", () => {
  const events: TestEvent[] = [];
  const read = () => testView(bom, buildId, stock, events, []);
  function save(n: number, draft: object) {
    events.push(testEvent(bom, read(), stock, { ...base, id: id(n), expectedCount: events.length, ...draft }));
  }
  save(11, { ...record, fitted: [second] });
  save(12, { ...record, at: swap, km: 5 });
  expect(read().components.map(c => c.metres)).toEqual([12000, 5000]);
  save(13, { action: "correct", runId: id(11), km: 10 });
  expect(read().components.map(c => c.metres)).toEqual([10000, 5000]);
  save(14, { action: "correct", runId: id(11), km: 1.001 });
  expect(read().components.map(c => c.metres)).toEqual([1001, 5000]);
  expect(events[0]).toMatchObject({ metres: 12000, fitted: [first] });
  const issue = { action: "report", runId: id(11), componentId: first, taskId: null, description: "Check bearing" };
  expect(() => save(15, { ...issue, taskId: id(86), taskRevision: 1 })).toThrow();
  save(15, issue);
  expect(read().issues[0].resolved).toBe(false);
  save(16, { action: "resolve", issueId: id(15) });
  expect(read().issues[0].resolved).toBe(true);
  expect(() => save(17, { action: "resolve", issueId: id(15) })).toThrow();
});

it("rejects invalid fields, revoked access, obsolete snapshots and changes to saved fitting history", () => {
  const view = testView(bom, buildId, stock, [], []);
  const body = { ...base, ...record, expectedCount: 0, id: id(11) };
  for (const patch of [{ km: -1 }, { km: 0.0001 }, { km: NaN }, { result: "" }, { at: "bad" },
    { at: "2025-01-01T00:00:00.000Z" }, { expectedStock: 3 }, { buildId: id(100) }, { expectedCount: 2 }]) {
    expect(() => testEvent(bom, view, stock, { ...body, ...patch })).toThrow();
  }
  expect(() => testEvent({ ...bom, closed: true }, view, stock, body)).toThrow();
  expect(() => testEvent({ ...bom, canManage: false }, view, stock, body)).toThrow();
  expect(() => checkRunHistory(stock[3], swap)).toThrow();
  expect(() => checkRunHistory(stock[4], swap)).toThrow();
  expect(() => checkRunHistory(stock[4], at)).not.toThrow();
  expect(() => checkRunHistory(stock[2], swap)).not.toThrow();
});
