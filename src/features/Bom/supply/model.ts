import { BomError, placementQuantities } from "../model.js";
import type { BomProjectScope } from "../project-links.js";

export type Entry = { id: string; label: string; approval: string | null };
export type Line = { id: string; label: string; entryId: string; available: number };
export type Binding = { entryId: string; revisionId: string; unit: string };
export type Allocation = { id: string; lineId: string; quantity: number; valid: boolean };
export type SupplyData = {
  canManage: boolean;
  version: number;
  binding: Binding | null;
  entries: Entry[];
  lines: Line[];
  allocations: Allocation[];
  otherCommitted: number;
};
export type SupplyAction =
  | { action: "bind"; entryId: string; approval: string | null }
  | { action: "unbind" }
  | { action: "allocate"; entryId: string; approval: string | null; lineId: string; quantity: number }
  | { action: "release"; id: string };
export type SupplyChange = SupplyAction & { expected: string };

export function demand(scope: BomProjectScope, id: string) {
  const placement = scope.bom.placements.find((row) => row.id === id);
  if (!placement || !scope.placementIds.includes(id)) throw new BomError("Project or vehicle access is required.", 403);
  return { ...placement, required: placementQuantities(scope.bom, placement.buildId).get(id)! };
}

export function supplyView(scope: BomProjectScope, id: string, data: SupplyData) {
  const { revisionId, unit, required } = demand(scope, id);
  const committed = data.allocations.reduce((n, row) => n + (row.valid ? row.quantity : 0), data.otherCommitted);
  const version = [
    scope.bom.season,
    scope.bom.version,
    scope.projectId,
    scope.revision,
    scope.linkVersion,
    id,
    data.version,
  ].join("/");
  const { binding, entries, lines, allocations } = data;
  const entry = entries.find((e) => e.id === binding?.entryId);
  const usable = !!entry && binding?.unit === unit && binding.revisionId === revisionId;
  const editor = data.canManage && !scope.bom.closed ? { version, binding, usable, entries, lines, allocations } : null;
  return { required, unit, committed, editor };
}
export type SupplyView = ReturnType<typeof supplyView>;

function stale(): never {
  throw new BomError("Supply or approval changed. Reload before saving.", 409);
}

export function validateChange(view: SupplyView, change: SupplyChange): SupplyAction {
  const editor = view.editor;
  if (!editor) throw new BomError("Project purchase access is required.", 403);
  if (!change || typeof change !== "object") throw new BomError("Check the supply details.");
  if (change.expected !== editor.version) stale();
  const { action } = change;
  if (action === "release") {
    if (!editor.allocations.some((item) => item.id === change.id)) stale();
    return { action, id: change.id };
  }
  if (action === "unbind") {
    if (!editor.binding || editor.allocations.length) stale();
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
  if (
    !editor.usable ||
    entry.id !== editor.binding?.entryId ||
    !line ||
    editor.allocations.some((a) => a.lineId === lineId)
  )
    stale();
  if (!Number.isSafeInteger(quantity) || quantity <= 0) throw new BomError("Enter a positive whole quantity.");
  if (quantity > line.available || quantity > view.required - view.committed) stale();
  return { action, ...target, lineId, quantity };
}
