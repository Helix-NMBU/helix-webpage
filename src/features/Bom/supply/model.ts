import { BomError, bomId, placementQuantities, revisionLabel } from "../model.js";
import type { BomProjectScope } from "../project-links.js";

export type Entry = { id: string; label: string; approval: string | null };
export type Line = { id: string; label: string; entryId: string; available: number };
export type Binding = { entryId: string; revisionId: string; unit: string };
export type Receipt = { id: string; quantity: number; receivedAt: string };
export type Allocation = {
  id: string;
  lineId: string | null;
  quantity: number;
  valid: boolean;
  revisionId: string;
  unit: string;
  receipts: Receipt[];
};
export function outstandingQuantity(required: number, received: number) {
  return Math.max(0, required - received);
}
export function delivered(allocation: Pick<Allocation, "receipts">) {
  return allocation.receipts.reduce((total, receipt) => total + receipt.quantity, 0);
}
export function hasOpenPurchase(a: Allocation) {
  return !!a.lineId && delivered(a) < a.quantity;
}
export type SupplyData = {
  canManage: boolean;
  version: number;
  binding: Binding | null;
  entries: Entry[];
  lines: Line[];
  allocations: Allocation[];
  otherCommitted: number;
  otherReceived: number;
  invalidated: boolean;
};
export type SupplyAction =
  | { action: "bind"; entryId: string; approval: string | null }
  | { action: "unbind" }
  | { action: "allocate"; entryId: string; approval: string | null; lineId: string; quantity: number }
  | { action: "sponsor"; quantity: number }
  | { action: "receive"; id: string; receiptId: string; quantity: number }
  | { action: "release_remaining"; id: string }
  | { action: "release"; id: string };
// Only validation can select an existing allocation for an in-place increase.
export type SupplyMutation = Exclude<SupplyAction, { action: "release_remaining" | "sponsor" | "allocate" }>
  | { action: "reserve"; quantity: number; lineId: string | null; entryId: string | null }
  | { action: "increase" | "settle"; id: string; quantity: number };
export type SupplyChange = SupplyAction & { expected: string };

export function demand(scope: BomProjectScope, id: string) {
  const placement = scope.bom.placements.find((row) => row.id === id);
  if (!placement || !scope.placementIds.includes(id)) throw new BomError("Project or vehicle access is required.", 403);
  return { ...placement, required: placementQuantities(scope.bom, placement.buildId).get(id)! };
}

export function supplyView(scope: BomProjectScope, id: string, data: SupplyData) {
  const { revisionId, unit, required } = demand(scope, id);
  const revision = scope.bom.revisions.find(item => item.id === revisionId);
  if (!revision) stale();
  const { binding, entries, lines, allocations } = data;
  const entry = entries.find((e) => e.id === binding?.entryId);
  const committed = data.allocations.reduce((n, row) => n + (row.valid ? row.quantity : 0), data.otherCommitted);
  const received = data.allocations.reduce((n, row) => n + (row.valid ? delivered(row) : 0), data.otherReceived);
  const version = [
    scope.bom.season,
    scope.bom.version,
    scope.projectId,
    scope.revision,
    scope.linkVersion,
    id,
    data.version,
    entry?.approval,
    revisionId,
    unit,
  ].join("/");
  const usable = !!entry && binding?.unit === unit && binding.revisionId === revisionId;
  const editor = data.canManage && !scope.bom.closed ? { version, binding, usable, entries, lines, allocations } : null;
  return {
    revisionId,
    label: revisionLabel(revision),
    required,
    unit,
    committed,
    received,
    outstanding: outstandingQuantity(required, received),
    invalidated: data.invalidated,
    editor,
  };
}
export type SupplyView = ReturnType<typeof supplyView>;

function stale(): never {
  throw new BomError("Supply or approval changed. Reload before saving.", 409);
}

function checkQuantity(quantity: number) {
  if (!Number.isSafeInteger(quantity) || quantity <= 0) throw new BomError("Enter a positive whole quantity.");
}

// A null action means this delivery was already saved. Retry responses return
// the current projection so a lost response cannot overwrite later progress.
export function validateChange(view: SupplyView, change: SupplyChange): SupplyMutation | null {
  const editor = view.editor;
  if (!editor) throw new BomError("Project purchase access is required.", 403);
  if (!change || typeof change !== "object") throw new BomError("Check the supply details.");
  const { action } = change;
  if (action === "receive") {
    checkQuantity(change.quantity);
    const receiptId = bomId(change.receiptId, "Check the supply details.");
    const allocation = editor.allocations.find((a) => a.id === change.id);
    if (!allocation) stale();
    const prior = allocation.receipts.find((r) => r.id === receiptId);
    if (prior && prior.quantity === change.quantity) return null;
    if (prior || change.expected !== editor.version || !allocation.valid) stale();
    if (change.quantity > allocation.quantity - delivered(allocation))
      throw new BomError("The delivery exceeds the remaining allocation.");
    return { action, id: allocation.id, receiptId, quantity: change.quantity };
  }
  if (change.expected !== editor.version) stale();
  if (action === "sponsor") {
    checkQuantity(change.quantity);
    if (change.quantity > view.required - view.committed) stale();
    return { action: "reserve", quantity: change.quantity, lineId: null, entryId: null };
  }
  if (action === "release_remaining") {
    const allocation = editor.allocations.find(a => a.id === change.id);
    if (!allocation) stale();
    const quantity = delivered(allocation);
    if (!quantity || quantity >= allocation.quantity) stale();
    return { action: "settle", id: allocation.id, quantity };
  }
  if (action === "release") {
    if (!editor.allocations.some((item) => item.id === change.id && !item.receipts.length)) stale();
    return { action, id: change.id };
  }
  if (action === "unbind") {
    if (!editor.binding || editor.allocations.some(hasOpenPurchase)) stale();
    return { action };
  }
  if (action !== "bind" && action !== "allocate") throw new BomError("Check the supply details.");
  const entry = editor.entries.find((e) => e.id === change.entryId);
  if (!entry || entry.approval !== change.approval) stale();
  const target = { entryId: entry.id, approval: entry.approval };
  if (action === "bind") {
    if (editor.binding) stale();
    return { action, ...target };
  }
  const { quantity, lineId } = change;
  const line = editor.lines.find((l) => l.id === lineId && l.entryId === entry.id);
  const existing = editor.allocations.find(a => a.lineId === lineId);
  if (!editor.usable || entry.id !== editor.binding?.entryId || !line || (existing && !existing.valid)) stale();
  checkQuantity(quantity);
  if (quantity > line.available || quantity > view.required - view.committed) stale();
  if (existing) return { action: "increase", id: existing.id, quantity };
  return { action: "reserve", entryId: entry.id, lineId, quantity };
}
