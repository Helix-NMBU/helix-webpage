import { applyBomChange, BomError } from "../Bom/model.js";
import type { BomPlacement, BomRevision, BomWorkspace } from "../Bom/types.js";
import type { ProjectComponent, ProjectItem } from "./components.js";

/** The name in the bill of materials, where names are shorter and stay on one line. */
const partName = ({ description }: ProjectItem) => description.replace(/\p{Cc}+/gu, " ").slice(0, 120).trim();
const key = (value: string) => value.toLowerCase();

/** A, B … Z, AA. */
function revisionLetter(index: number): string {
  return (index >= 26 ? revisionLetter(Math.floor(index / 26) - 1) : "") + String.fromCharCode(65 + index % 26);
}

/** Numbers follow the subsystem code, such as SU-UPRIGHT-001. An item keeps its number, and gets a new revision when it has changed. */
function revisionFor(bom: BomWorkspace, item: ProjectItem, code: string, drawingUrl: string | null): BomRevision {
  const name = partName(item);
  const before = bom.revisions.find(revision => revision.id === item.revisionId);
  if (before && before.name === name && before.source === item.source && before.drawingUrl === drawingUrl) return before;
  const part = { id: crypto.randomUUID(), kind: "part" as const, name, source: item.source, drawingUrl };
  if (before) {
    const used = new Set(bom.revisions.filter(revision => key(revision.partNumber) === key(before.partNumber)).map(revision => key(revision.revision)));
    let index = used.size;
    while (used.has(key(revisionLetter(index)))) index++;
    return { ...part, partNumber: before.partNumber, revision: revisionLetter(index) };
  }
  const prefix = `${code}-`;
  const last = bom.revisions.reduce((highest, { partNumber }) => {
    const number = key(partNumber).startsWith(key(prefix)) ? partNumber.slice(prefix.length) : "";
    return /^\d{1,6}$/.test(number) ? Math.max(highest, Number(number)) : highest;
  }, 0);
  return { ...part, partNumber: prefix + String(last + 1).padStart(3, "0"), revision: "A" };
}

export interface BomTransfer {
  bom: BomWorkspace;
  revisions: BomRevision[];
  placements: BomPlacement[];
  items: { itemId: string; revisionId: string; placementId: string }[];
}
/** Whoever may finish or reopen a design also moves its parts, which is checked before this. */
export const movingParts = (bom: BomWorkspace, subsystemId: string): BomWorkspace =>
  ({ ...bom, canManage: true, subsystems: bom.subsystems.map(item => item.id === subsystemId ? { ...item, archived: false } : item) });
/** Adds items of a finished component to the car. The bill of materials checks who may do it. */
export function addItemsToBom(before: BomWorkspace, component: ProjectComponent, buildId: string, itemIds: string[]): BomTransfer {
  const subsystem = before.subsystems.find(item => item.id === component.subsystemId);
  if (!subsystem) throw new BomError("You cannot edit this subsystem.", 403);
  const result: BomTransfer = { bom: before, revisions: [], placements: [], items: [] };
  const owner = component.owners.length === 1 ? component.owners[0].memberId : null;
  const ownerId = before.members.some(member => member.id === owner) ? owner : null;
  for (const itemId of itemIds) {
    const item = component.items.find(candidate => candidate.id === itemId);
    if (!item || item.part) throw new BomError("Someone else changed this subsystem. Check the latest version and try again.", 409);
    const version = () => ({ season: before.season, expectedVersion: result.bom.version });
    const revision = revisionFor(result.bom, item, subsystem.code, item.source === "make" ? component.link : null);
    if (!result.bom.revisions.includes(revision)) {
      result.bom = applyBomChange(result.bom, { ...version(), action: "add_revision", subsystemId: subsystem.id, revision });
      result.revisions.push(revision);
    }
    const placement = { id: crypto.randomUUID(), buildId, subsystemId: subsystem.id, parentId: null, revisionId: revision.id, quantity: item.quantity, unit: "pcs", ownerId };
    result.bom = applyBomChange(result.bom, { ...version(), action: "place_revision", placement });
    result.placements.push(placement);
    result.items.push({ itemId, revisionId: revision.id, placementId: placement.id });
  }
  return { ...result, bom: { ...result.bom, version: before.version + 1 } };
}

/** Takes all parts of a component out of the bill of materials again. Their part numbers stay with the items. */
export function removeItemsFromBom(before: BomWorkspace, { items }: Pick<ProjectComponent, "items">): { bom: BomWorkspace; placementIds: string[] } {
  const placementIds = items.flatMap(item => item.part ? [item.part.placementId] : []);
  if (!placementIds.length) throw new BomError("Someone else changed this subsystem. Check the latest version and try again.", 409);
  const bom = placementIds.reduce((current, id) => applyBomChange(current, { action: "remove_placement", id, season: before.season, expectedVersion: current.version }), before);
  return { bom: { ...bom, version: before.version + 1 }, placementIds };
}
