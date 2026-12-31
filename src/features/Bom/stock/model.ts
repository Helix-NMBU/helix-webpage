import { bomId, isPastTimestamp, BomError, canEditSubsystem, placementQuantities } from "../model.js";
import type { Receipt } from "../supply/model.js";
import type { BomWorkspace } from "../types.js";

export type StockReceipt = Receipt & { placementId: string; revisionId: string; unit: string };

export type StockAction =
  | { action: "add"; location: string; quantity: number }
  | { action: "accept"; location: string; receiptId: string }
  | { action: "move"; batchId: string; location: string }
  | { action: "consume"; batchId: string; quantity: number }
  | { action: "register"; batchId: string; serial: string }
  | { action: "install" | "remove" | "retire"; componentId: string };

export type StockChange = StockAction & {
  id: string;
  season: string;
  buildId: string;
  expectedVersion: number;
  placementId: string;
  expectedCount: number;
  at: string;
};

export type StockMovement = {
  subsystemId?: string | null;
  subsystemName?: string | null;
  id: string;
  action: StockAction["action"];
  at: string;
  placementId: string;
  revisionId: string;
  unit: string;
  quantity: number;
  receiptId: string | null;
  batchId: string | null;
  componentId: string | null;
  serial: string | null;
  location: string | null;
};

type Batch = Pick<StockMovement, "id" | "revisionId" | "placementId" | "unit" | "at"> & {
  location: string;
  remaining: number;
};
type Component = Pick<StockMovement, "id" | "revisionId" | "unit"> & {
  batchId: string;
  serial: string;
  placementId: string | null;
  retired: boolean;
};

export function stockState(movements: StockMovement[], at?: string) {
  const batches = new Map<string, Batch>();
  const components = new Map<string, Component>();
  for (const row of movements) {
    if (at && Date.parse(row.at) > Date.parse(at)) continue;
    const { id, action, revisionId, unit, placementId } = row;
    if (action === "add" || action === "accept") {
      batches.set(id, { id, revisionId, unit, placementId, at: row.at, location: row.location!, remaining: row.quantity });
    } else if (action === "move") {
      batches.get(row.batchId!)!.location = row.location!;
    } else if (action === "consume" || action === "register") {
      batches.get(row.batchId!)!.remaining -= row.quantity;
      if (action === "register") {
        components.set(id, { id, revisionId, unit, batchId: row.batchId!, serial: row.serial!, placementId: null, retired: false });
      }
    } else {
      const component = components.get(row.componentId!)!;
      component.placementId = action === "install" ? placementId : null;
      component.retired = action === "retire";
    }
  }
  return { batches: [...batches.values()], components: [...components.values()] };
}

export function stockView(bom: BomWorkspace, buildId: string, movements: StockMovement[], receipts: StockReceipt[]) {
  if (!bom.builds.some(build => build.id === buildId)) stale();
  const placements = bom.placements.filter(p => p.buildId === buildId);
  const accepted = new Set(movements.map(row => row.receiptId));
  const pending = receipts.filter(r => !accepted.has(r.id) && placements.some(p =>
    p.id === r.placementId && p.revisionId === r.revisionId && p.unit === r.unit && canEditSubsystem(bom, p.subsystemId)));
  const editableIds = placements.filter(p => canEditSubsystem(bom, p.subsystemId)).map(p => p.id);
  return { season: bom.season, buildId, version: bom.version, movements, pending, editableIds };
}

export type StockView = ReturnType<typeof stockView>;

function stale(): never {
  throw new BomError("Inventory or placement changed. Reload before saving.", 409);
}

function invalid(): never {
  throw new BomError("Check the stock movement details.");
}

export function stockId(value: unknown): string {
  return bomId(value, "Check the stock movement details.");
}

function field(value: unknown) {
  if (typeof value !== "string" || !value.trim() || value.length > 80 || /\p{Cc}/u.test(value)) invalid();
  return value.trim();
}

function quantity(value: number) {
  if (!Number.isSafeInteger(value) || value < 1) throw new BomError("Enter a positive whole quantity.");
  return value;
}

function requirePlacement(bom: BomWorkspace, buildId: string, id: string) {
  const placement = bom.placements.find(p => p.id === id && p.buildId === buildId);
  if (!placement) stale();
  if (!canEditSubsystem(bom, placement.subsystemId)) throw new BomError("You cannot edit this subsystem.", 403);
  return placement;
}

// The caller serializes writes and reloads both the BOM and the ledger under that lock.
// A batch keeps its original revision even if the design later changes.
export function stockMovement(bom: BomWorkspace, view: StockView, input: unknown): StockMovement {
  const change = input as StockChange;
  if (!change || typeof change !== "object") invalid();
  const { action, at } = change;
  const buildId = stockId(change.buildId);
  const placementId = stockId(change.placementId);
  const id = stockId(change.id);
  if (bom.closed) throw new BomError("This season is closed.", 409);
  if (buildId !== view.buildId || change.season !== bom.season || change.expectedVersion !== bom.version ||
      change.expectedCount !== view.movements.length || view.movements.some(row => row.id === id)) stale();
  const placement = requirePlacement(bom, buildId, placementId);
  const subsystem = bom.subsystems.find(item => item.id === placement.subsystemId);
  if (!subsystem) stale();
  if (!isPastTimestamp(at)) {
    throw new BomError("Enter a valid movement time in the past.");
  }
  const row: StockMovement = {
    subsystemId: subsystem.id, subsystemName: subsystem.name,
    id, action, at, placementId, revisionId: placement.revisionId, unit: placement.unit,
    quantity: 1, location: null, serial: null, batchId: null, componentId: null, receiptId: null,
  };
  const { batches, components } = stockState(view.movements);
  switch (action) {
    case "add":
      return { ...row, quantity: quantity(change.quantity), location: field(change.location) };
    case "accept": {
      const receipt = view.pending.find(r => r.id === stockId(change.receiptId) && r.placementId === placementId);
      if (!receipt) stale();
      if (Date.parse(at) < Date.parse(receipt.receivedAt)) throw new BomError("Choose a time on or after delivery.");
      return { ...row, receiptId: receipt.id, quantity: quantity(receipt.quantity), location: field(change.location) };
    }
    case "move":
    case "consume":
    case "register": {
      const batch = batches.find(b => b.id === stockId(change.batchId) && b.placementId === placementId);
      if (!batch) stale();
      const count = action === "consume" ? quantity(change.quantity) : 1;
      if (action !== "move" && count > batch.remaining) throw new BomError("This batch has too few units left.");
      if (at < batch.at) throw new BomError("Choose a time after the previous movement.");
      const serial = action === "register" ? field(change.serial) : null;
      if (serial && components.some(c => c.serial.toLowerCase() === serial.toLowerCase())) {
        throw new BomError("This serial number is already in use.");
      }
      return { ...row, batchId: batch.id, serial, location: action === "move" ? field(change.location) : null, quantity: count, revisionId: batch.revisionId, unit: batch.unit };
    }
    case "install":
    case "remove":
    case "retire": {
      const component = components.find(c => c.id === stockId(change.componentId));
      if (!component || component.retired) stale();
      const source = batches.find(b => b.id === component.batchId)!;
      requirePlacement(bom, buildId, source.placementId);
      // Append chronologically for both unit and destination to prevent backdated overlaps.
      if (view.movements.some(m => m.at > at && (m.id === component.id || m.componentId === component.id ||
        (action !== "retire" && m.placementId === placementId && (m.action === "install" || m.action === "remove"))))) {
        throw new BomError("Choose a time after the previous movement.");
      }
      if (action === "remove" ? component.placementId !== placementId : component.placementId !== null) stale();
      if (action === "retire" && source.placementId !== placementId) stale();
      if (action === "install") {
        if (component.revisionId !== placement.revisionId || component.unit !== placement.unit) {
          throw new BomError("Choose a placement with the same revision and unit.");
        }
        const capacity = placementQuantities(bom, buildId).get(placementId)!;
        if (components.filter(c => c.placementId === placementId).length >= capacity) {
          throw new BomError("Remove a component from this placement first.");
        }
      }
      return { ...row, componentId: component.id, revisionId: component.revisionId, unit: component.unit };
    }
    default: return invalid();
  }
}

export function checkInstalledComponents(bom: BomWorkspace, buildId: string, movements: StockMovement[]) {
  if (!movements.length) return;
  const remaining = placementQuantities(bom, buildId);
  const placements = new Map(bom.placements.map(p => [p.id, p]));
  for (const component of stockState(movements).components) {
    if (!component.placementId) continue;
    const p = placements.get(component.placementId);
    if (!p || p.revisionId !== component.revisionId || p.unit !== component.unit || !remaining.get(p.id)) {
      throw new BomError("Remove installed components before changing this placement.", 409);
    }
    remaining.set(p.id, remaining.get(p.id)! - 1);
  }
}
