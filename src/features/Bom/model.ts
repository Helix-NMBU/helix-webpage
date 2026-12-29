import { PART_STAGES, type BomChange, type BomPlacement, type BomRevision, type BomWorkspace, type PartStage } from "./types.js";

export function revisionLabel(item: BomRevision) {
  return `${item.partNumber} · ${item.revision} · ${item.name}`;
}

export class BomError extends Error {
  constructor(message: string, public readonly status: 400 | 403 | 409 = 400) {
    super(message);
  }
}

function invalid(message = "Check the bill of materials fields and try again."): never {
  throw new BomError(message);
}

function conflict(): never {
  throw new BomError("The bill of materials changed. Reload it before saving.", 409);
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return invalid();
  return value as Record<string, unknown>;
}

export function bomId(value: unknown, message?: string): string {
  if (typeof value !== "string" || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value)) return invalid(message);
  return value.toLowerCase();
}

function field(value: unknown, name: string, limit: number): string {
  if (typeof value !== "string" || value.length > limit || !value.trim() || /\p{Cc}/u.test(value)) {
    return invalid(`Enter a valid ${name} of up to ${limit} characters.`);
  }
  return value.trim();
}

export function drawingHref(item: Pick<BomRevision, "drawingUrl">) {
  const url = item.drawingUrl && URL.canParse(item.drawingUrl) ? new URL(item.drawingUrl) : null;
  return url?.protocol === "https:" && !url.username && !url.password ? url.href : null;
}

function drawing(value: unknown): string | null {
  if (value === null) return null;
  const link = field(value, "drawing link", 2048);
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return invalid("Enter an HTTPS drawing link.");
  }
  if (url.protocol !== "https:" || url.username || url.password || url.href.length > 2048) {
    return invalid("Enter an HTTPS drawing link without credentials.");
  }
  return url.href;
}

function parseRevision(input: unknown): BomRevision {
  const item = record(input);
  if (item.kind !== "assembly" && item.kind !== "part") return invalid();
  if (item.source !== "make" && item.source !== "buy") return invalid();
  return {
    id: bomId(item.id), kind: item.kind, source: item.source,
    partNumber: field(item.partNumber, "part number", 64), revision: field(item.revision, "revision", 32),
    name: field(item.name, "name", 120), drawingUrl: drawing(item.drawingUrl),
  };
}

function parsePlacement(input: unknown): BomPlacement {
  const item = record(input);
  const quantity = item.quantity;
  if (typeof quantity !== "number" || !Number.isInteger(quantity) || quantity < 1 || quantity > 2147483647) {
    return invalid("Enter a whole quantity between 1 and 2147483647.");
  }
  return {
    id: bomId(item.id), buildId: bomId(item.buildId), subsystemId: bomId(item.subsystemId),
    parentId: item.parentId === null ? null : bomId(item.parentId), revisionId: bomId(item.revisionId),
    quantity, unit: field(item.unit, "unit", 16), ownerId: item.ownerId === null ? null : bomId(item.ownerId),
  };
}

export function partStage(value: unknown): PartStage {
  return PART_STAGES.find(stage => stage === value) ?? invalid();
}

export type PartProgress = { stage: PartStage; required: number; committed: number; received: number };
const later = (a: PartStage, b: PartStage) => PART_STAGES.indexOf(a) > PART_STAGES.indexOf(b) ? a : b;
/** The stage that purchases and deliveries already prove. */
export function suppliedStage({ required, committed, received }: Omit<PartProgress, "stage">): PartStage {
  return received >= required ? "done" : committed >= required ? "ordered" : "designed";
}
export const currentStage = (part: PartProgress) => later(part.stage, suppliedStage(part));

export function parseBomChange(value: unknown): BomChange {
  const body = record(value);
  const { expectedVersion, action } = body;
  if (typeof expectedVersion !== "number" || !Number.isInteger(expectedVersion) || expectedVersion < 0 || expectedVersion >= 2147483647) {
    return invalid();
  }
  const base = { season: field(body.season, "season", 32), expectedVersion };
  switch (action) {
    case "create_build": {
      const build = record(body.build);
      return { ...base, action, build: { id: bomId(build.id), name: field(build.name, "build name", 120) } };
    }
    case "add_revision":
      return { ...base, action, subsystemId: bomId(body.subsystemId), revision: parseRevision(body.revision) };
    case "place_revision":
    case "edit_placement":
      return { ...base, action, placement: parsePlacement(body.placement) };
    case "remove_placement":
      return { ...base, action, id: bomId(body.id) };
    case "set_stage":
      return { ...base, action, id: bomId(body.id), stage: partStage(body.stage) };
    default:
      return invalid();
  }
}

export function canEditSubsystem(workspace: BomWorkspace, subsystemId: string): boolean {
  const subsystem = workspace.subsystems.find(item => item.id === subsystemId);
  if (workspace.closed || !subsystem || subsystem.archived) return false;
  return workspace.canManage || (workspace.editableSubsystemIds.includes(subsystemId)
    && subsystem.owners.some(owner => owner.memberId === workspace.viewerId));
}

function requireEdit(workspace: BomWorkspace, subsystemId: string) {
  if (!canEditSubsystem(workspace, subsystemId)) throw new BomError("You cannot edit this subsystem.", 403);
}

function childrenByParent(placements: BomPlacement[]) {
  const children = new Map<string | null, BomPlacement[]>();
  for (const item of placements) {
    const siblings = children.get(item.parentId);
    if (siblings) siblings.push(item);
    else children.set(item.parentId, [item]);
  }
  return children;
}

/** Traverse from roots so an orphan or cycle cannot silently disappear from demand. */
export function placementQuantities(workspace: BomWorkspace, buildId: string): Map<string, number> {
  const placements = workspace.placements.filter(item => item.buildId === buildId);
  const revisions = new Map(workspace.revisions.map(item => [item.id, item]));
  const children = childrenByParent(placements);
  const quantities = new Map<string, number>();
  const totals = new Map<string, number>();
  const queue = [...(children.get(null) ?? [])];
  for (const item of queue) {
    const revision = revisions.get(item.revisionId);
    if (!revision || quantities.has(item.id)) return invalid();
    const parentQuantity = item.parentId === null ? 1 : quantities.get(item.parentId);
    if (parentQuantity === undefined) return invalid();
    const quantity = parentQuantity * item.quantity;
    const key = `${item.revisionId}:${item.unit}`;
    const total = (totals.get(key) ?? 0) + quantity;
    if (!Number.isSafeInteger(quantity) || quantity < 1 || !Number.isSafeInteger(total)) {
      return invalid("The total quantity is outside the supported range.");
    }
    totals.set(key, total);
    quantities.set(item.id, quantity);
    for (const child of children.get(item.id) ?? []) {
      if (revision.kind !== "assembly" || child.subsystemId !== item.subsystemId) {
        return invalid("Choose a parent assembly in the same subsystem.");
      }
      queue.push(child);
    }
  }
  if (quantities.size !== placements.length) return invalid("Choose a parent in the same build without creating a cycle.");
  return quantities;
}

/** Includes the root so neither a move nor its picker can target the branch itself. */
export function placementBranch(placements: BomPlacement[], root: BomPlacement) {
  const moved = new Set([root.id]);
  const children = childrenByParent(placements);
  for (const parentId of moved) {
    for (const child of children.get(parentId) ?? []) {
      if (child.subsystemId !== root.subsystemId || child.buildId !== root.buildId) return invalid();
      moved.add(child.id);
    }
  }
  return moved;
}

function editPlacement(workspace: BomWorkspace, before: BomPlacement, after: BomPlacement) {
  requireEdit(workspace, before.subsystemId);
  if (before.buildId !== after.buildId) return invalid("A placement cannot move to another build.");
  const moved = before.subsystemId !== after.subsystemId ? placementBranch(workspace.placements, before) : null;
  return workspace.placements.map(item => {
    if (item.id === before.id) return after;
    return moved?.has(item.id) ? { ...item, subsystemId: after.subsystemId } : item;
  });
}

function savePlacement(workspace: BomWorkspace, placement: BomPlacement, editing: boolean) {
  requireEdit(workspace, placement.subsystemId);
  if (!workspace.builds.some(build => build.id === placement.buildId)) return invalid("Choose a current build.");
  const existing = workspace.placements.find(item => item.id === placement.id);
  if (editing !== Boolean(existing)) return conflict();
  if (placement.ownerId !== null && placement.ownerId !== existing?.ownerId && !workspace.members.some(member => member.id === placement.ownerId)) {
    return invalid("Choose a member of the current season.");
  }
  const placements = existing ? editPlacement(workspace, existing, placement) : [...workspace.placements, placement];
  placementQuantities({ ...workspace, placements }, placement.buildId);
  return placements;
}

function addRevision(workspace: BomWorkspace, revision: BomRevision) {
  for (const prior of workspace.revisions) {
    if (prior.id === revision.id) return conflict();
    if (prior.partNumber.toLowerCase() !== revision.partNumber.toLowerCase()) continue;
    if (prior.kind !== revision.kind) return invalid("Keep the same kind for revisions of this part number.");
    if (prior.revision.toLowerCase() === revision.revision.toLowerCase()) return invalid("This revision already exists.");
  }
  return [...workspace.revisions, revision];
}

/** Call with current, server-authorized season data inside the write transaction. */
export function applyBomChange(workspace: BomWorkspace, input: BomChange): BomWorkspace {
  const change = parseBomChange(input);
  if (workspace.closed) throw new BomError("This season is closed.", 409);
  if (workspace.season !== change.season) return conflict();
  // A stage is one value outside the design, so it neither needs nor raises the version.
  if (change.action === "set_stage") {
    const placement = workspace.placements.find(item => item.id === change.id);
    if (!placement) return conflict();
    requireEdit(workspace, placement.subsystemId);
    return { ...workspace, stages: { ...workspace.stages, [change.id]: change.stage } };
  }
  if (workspace.version !== change.expectedVersion) return conflict();
  const next = { ...workspace, version: workspace.version + 1 };
  switch (change.action) {
    case "create_build": {
      if (!workspace.canManage) throw new BomError("Vehicle systems access is required to create builds.", 403);
      if (workspace.builds.some(build => build.id === change.build.id)) return conflict();
      if (workspace.builds.some(build => build.name.toLowerCase() === change.build.name.toLowerCase())) {
        return invalid("This build name is already in use.");
      }
      return { ...next, builds: [...workspace.builds, change.build] };
    }
    case "add_revision":
      requireEdit(workspace, change.subsystemId);
      return { ...next, revisions: addRevision(workspace, change.revision) };
    case "place_revision":
    case "edit_placement":
      return { ...next, placements: savePlacement(workspace, change.placement, change.action === "edit_placement") };
    case "remove_placement": {
      const existing = workspace.placements.find(item => item.id === change.id);
      if (!existing) return conflict();
      requireEdit(workspace, existing.subsystemId);
      if (workspace.placements.some(item => item.parentId === change.id)) return invalid("Move or remove the children first.");
      const { [change.id]: _, ...stages } = workspace.stages;
      return { ...next, stages, placements: workspace.placements.filter(item => item.id !== change.id) };
    }
  }
}

export function isPastTimestamp(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-/.test(value) || value < "0001-") return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && time <= Date.now() && new Date(time).toISOString() === value;
}
