import { canBrowseBom } from "../Bom/access";
import { localBomSeasons, readLocalBom } from "../Bom/local-storage";
import { stockState } from "../Bom/stock/model";
import { localStockMovements } from "../Bom/stock/storage";
import { createLocalProjectRepository } from "../ProjectManagement/local-repository";
import { ProjectRequestError } from "../ProjectManagement/repository";
import { departmentAccess } from "../ProjectManagement/permissions";
import { currentItem, parseInventoryChange, type Inventory, type InventoryItem, type InventoryRepository, type ItemFields } from "./inventory";

const KEY = "helix-local-inventory-v1";
type SavedItem = ItemFields & Pick<InventoryItem, "id" | "revision" | "updatedAt"> & { updatedById: string; removed?: boolean };

/** Examples to search in before anybody has added something. */
function examples(memberId: string): SavedItem[] {
  const rows: [ItemFields["kind"], string, string, number, string, string, string | null][] = [
    ["part", "Front wheel hub", "Spare, one bearing seat worn", 2, "pcs", "Shelf B2", "S26"], ["part", "Steering wheel", "", 1, "pcs", "Shelf B1", "S25"],
    ["material", "Aluminium plate 7075", "10 mm, 300 × 400 mm", 3, "pcs", "Material rack", "S26"], ["material", "Steel tube 25 × 1.5", "S355", 14.5, "m", "Material rack", null],
    ["fastener", "Bolt M6 × 20", "Grade 10.9", 180, "pcs", "Drawer 4", null], ["fastener", "Lock nut M8", "", 60, "pcs", "Drawer 5", null],
    ["tool", "Torque wrench", "5–60 Nm", 1, "pcs", "Tool wall", null], ["tool", "Cordless drill", "", 2, "pcs", "", null],
  ];
  return rows.map(([kind, name, details, quantity, unit, location, season], index) => ({
    id: `00000000-0000-4000-8000-${String(9100 + index).padStart(12, "0")}`, kind, name, details, quantity, unit, location, season, revision: 1, updatedAt: "2026-09-01T10:00:00.000Z", updatedById: memberId,
  }));
}

/** Loading the workspace rechecks the dedicated loopback mode. */
function read(): { inventory: Inventory; saved: SavedItem[]; viewerId: string } {
  const { viewerId, season, departments, canManage, members } = createLocalProjectRepository().readPlanned();
  if (!canBrowseBom({ viewerId, season, departments, canManageProjects: canManage })) throw new ProjectRequestError("Current season membership is required.", 403);
  const stored = localStorage.getItem(KEY);
  const saved: SavedItem[] = stored ? JSON.parse(stored) : examples(viewerId);
  const known = new Set(saved.map(item => item.id));
  const stock = localBomSeasons().flatMap((from): InventoryItem[] => {
    const { builds, revisions } = readLocalBom(from);
    const designs = new Map(revisions.map(revision => [revision.id, revision]));
    return builds.flatMap(build => {
      const { batches, components } = stockState(localStockMovements(from, build.id));
      return batches.flatMap(batch => {
        const kept = components.filter(unit => unit.batchId === batch.id && !unit.retired), design = designs.get(batch.revisionId);
        const quantity = batch.remaining + kept.length;
        return !quantity || !design || known.has(batch.id) ? [] : [{
          id: batch.id, kind: "part", name: design.name, details: `${design.partNumber} · ${design.revision}`, quantity, unit: batch.unit, location: batch.location, season: from,
          revision: 0, fitted: kept.filter(unit => unit.placementId).length, updatedBy: null, updatedAt: null,
        }];
      });
    });
  });
  const names = new Map(members.map(member => [member.id, member.name]));
  const items = [...saved.flatMap(({ removed, updatedById, ...item }): InventoryItem[] => removed ? [] : [{ ...item, fitted: 0, updatedBy: names.get(updatedById) ?? null }]), ...stock]
    .sort((a, b) => a.name.localeCompare(b.name) || a.details.localeCompare(b.details));
  const canEdit = canManage || departments.some(team => team.season === season && ["member", "lead"].includes(departmentAccess(team, viewerId) ?? ""));
  return { inventory: { season, canEdit, items }, saved, viewerId };
}

export const localInventory: InventoryRepository = {
  load: async () => read().inventory,
  change: async input => navigator.locks.request("helix-local-inventory", async () => {
    const change = parseInventoryChange(input);
    const { inventory, saved, viewerId } = read();
    if (!inventory.canEdit) throw new ProjectRequestError("You can only read the inventory.", 403);
    const stamp = { updatedAt: new Date().toISOString(), updatedById: viewerId };
    let next: SavedItem[];
    if (change.action === "addItems") {
      const known = new Set([...saved, ...inventory.items].map(item => item.id));
      next = [...saved, ...change.items.filter(item => !known.has(item.id)).map(item => ({ ...item, revision: 1, ...stamp }))];
    } else {
      const item = currentItem(inventory, change);
      if (typeof item === "string") throw new ProjectRequestError(item, 409);
      const { fitted: _, updatedBy: __, ...before } = item;
      next = [...saved.filter(entry => entry.id !== item.id), { ...before, ...change.action === "saveItem" ? change.fields : { removed: true }, revision: item.revision + 1, ...stamp }];
    }
    localStorage.setItem(KEY, JSON.stringify(next));
    return read().inventory;
  }),
};
