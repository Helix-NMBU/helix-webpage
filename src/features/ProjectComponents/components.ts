import { currentStage, partStage, type PartProgress } from "../Bom/model.js";
import type { PartStage } from "../Bom/types.js";
import { formatOreNb, parseNokToOre } from "../Finance/money.js";
import type { OrdinaryBudgetPriority } from "../Finance/project-budget-types.js";

/** Where a component stands in the project's budget. */
export type ComponentBudgetStage = "draft" | "review" | "approved";
export interface ComponentItem {
  id: string;
  description: string;
  quantity: number;
  /** Price for one, in øre. Null until somebody knows it, and "0" when Helix gets it for free. */
  unitOre: string | null;
  source: "make" | "buy";
  supplier: string;
  link: string | null;
  /** Only bought if there is money left, so it gets its own entry and priority in the budget. */
  extra: boolean;
}
/** Where an item stands in the bill of materials. */
export interface ItemPart extends PartProgress { placementId: string; buildId: string; number: string; revision: string }
export interface ProjectItem extends ComponentItem {
  /** Kept after the part leaves the bill of materials, so it gets the same number back. */
  revisionId: string | null;
  part: ItemPart | null;
}
/** Somebody without a member account has only a name. */
export interface ComponentOwner { memberId: string | null; name: string }
/** A subsystem from Vehicle systems, which holds its name and owners. */
export interface ProjectComponent {
  id: string;
  subsystemId: string;
  name: string;
  owners: ComponentOwner[];
  description: string;
  link: string | null;
  readyAt: string | null;
  revision: number;
  /** Null when it is not in the budget. */
  budget: ComponentBudgetStage | null;
  items: ProjectItem[];
}
/** A subsystem the viewer can add to the project. */
export interface ComponentSubsystem { id: string; name: string; system: string }
export type ComponentAccess = "manage" | "member" | "view";
export interface ProjectComponents {
  projectId: string;
  viewerId: string;
  access: ComponentAccess;
  closed: boolean;
  managesCatalog: boolean;
  /** Car builds of the season. */
  builds: { id: string; name: string }[];
  /** Grouped by system, with the project's own vehicle system first. */
  choices: ComponentSubsystem[];
  components: ProjectComponent[];
}
export interface MemberComponent { id: string; name: string; projectId: string; projectName: string; readyAt: string | null; parts: PartProgress[] }

export type ComponentFields = Pick<ProjectComponent, "description" | "link">;
export type ItemFields = Omit<ComponentItem, "id">;
export const COMPONENT_PRIORITIES = ["P1", "P2", "P3", "P4"] as const satisfies readonly OrdinaryBudgetPriority[];
export interface ComponentBudgetChoice {
  componentId: string; expectedRevision: number; systemId: string; priority: OrdinaryBudgetPriority;
  /** Used for the possible extras, when the component has any. */
  extraPriority: OrdinaryBudgetPriority;
}
type Target = { componentId: string; expectedRevision: number };
export type ComponentChange =
  | { action: "createComponent"; componentId: string; subsystemId: string }
  | { action: "updateComponent" } & Target & ComponentFields
  /** Changes the items that exist already and adds the others. */
  | { action: "saveItems"; items: ComponentItem[] } & Target
  | { action: "removeItem"; itemId: string } & Target
  | { action: "setReady"; ready: boolean } & Target
  | { action: "deleteComponent" } & Target
  | { action: "addToBom"; buildId: string; itemIds: string[] } & Target
  | { action: "removeFromBom" } & Target
  /** The last change counts, so it needs no revision. */
  | { action: "setStage"; componentId: string; itemId: string; stage: PartStage }
  | { action: "addToBudget"; components: ComponentBudgetChoice[] };
export interface ComponentsRepository {
  load(projectId: string): Promise<ProjectComponents>;
  change(projectId: string, change: ComponentChange): Promise<ProjectComponents>;
  mine(): Promise<MemberComponent[]>;
}

export const COMPONENT_DESCRIPTION_LIMIT = 4000;
export const ITEM_DESCRIPTION_LIMIT = 150;
export const SUPPLIER_LIMIT = 120;
export const MAX_ITEM_QUANTITY = 9999;
export const MAX_COMPONENT_ITEMS = 100;
const MAX_UNIT_ORE = 9_999_999_999n;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export class ComponentInputError extends Error {}
const refuse = (message: string): never => { throw new ComponentInputError(message); };

type Priced = Pick<ComponentItem, "unitOre" | "quantity" | "extra">;
export const itemTotal = ({ unitOre, quantity }: Pick<Priced, "unitOre" | "quantity">) => BigInt(unitOre ?? 0) * BigInt(quantity);
/** An amount inside a table, where the total carries the currency. */
export const formatAmount = (ore: bigint) => formatOreNb(ore).replace(/,00$/, "");
/** The expected cost, the possible extras beside it, and how many items still have no price. */
export function componentTotals(items: Priced[]) {
  const sum = (extra: boolean) => items.filter(item => item.extra === extra).reduce((total, item) => total + itemTotal(item), 0n);
  return { expected: sum(false), extra: sum(true), hasExtra: items.some(item => item.extra), unpriced: items.filter(item => item.unitOre === null).length };
}
/** Components a project Lead can add to the budget now. */
export const componentsToBudget = (components: ProjectComponent[]) => components.filter(component => component.readyAt && component.budget === null);

/** What the viewer may do with a component. The database checks the same rules. */
export function componentPermissions({ access, viewerId, closed, managesCatalog }: Pick<ProjectComponents, "access" | "viewerId" | "closed" | "managesCatalog">, { owners }: Pick<ProjectComponent, "owners">) {
  const isOwner = owners.some(owner => owner.memberId === viewerId);
  return {
    canEdit: !closed && (access === "manage" || access === "member" && isOwner),
    // The bill of materials is edited by those who own the subsystem or manage the vehicle systems.
    canBuild: !closed && access !== "view" && (managesCatalog || isOwner),
  };
}

export const COMPONENT_STAGES = {
  designing: { label: "Designing", icon: "backlog" }, ready: { label: "Ready", icon: "todo" },
  in_production: { label: "In production", icon: "in_progress" }, done: { label: "Done", icon: "done" },
} as const;
export type ComponentStage = keyof typeof COMPONENT_STAGES;
/** How far a component has come, and how many of its parts in the bill of materials are done. */
export function componentProgress(readyAt: string | null, parts: PartProgress[]): { stage: ComponentStage; done: number; total: number } {
  const current = parts.map(currentStage);
  const done = current.filter(stage => stage === "done").length;
  const started = current.some(stage => stage !== "designed");
  return { stage: !readyAt ? "designing" : !started ? "ready" : done === parts.length ? "done" : "in_production", done, total: parts.length };
}
export const placedParts = ({ items }: Pick<ProjectComponent, "items">) => items.flatMap(item => item.part ? [item.part] : []);

export function secureLink(value: unknown): string | null {
  const text = typeof value === "string" ? value.trim() : "";
  if (!text) return null;
  let url: URL | undefined;
  try { url = new URL(text); } catch { /* Reported below. */ }
  if (url?.protocol !== "https:" || url.username || url.password || url.href.length > 2048) return refuse("Paste a link that starts with https://.");
  return url.href;
}
export function componentFields(input: Record<string, unknown>): ComponentFields {
  const description = typeof input.description === "string" ? input.description.trim() : "";
  if (description.length > COMPONENT_DESCRIPTION_LIMIT) return refuse("Shorten the design description to 4,000 characters.");
  return { description, link: secureLink(input.link) };
}
export function itemFields(input: Record<string, unknown>): ItemFields {
  const description = typeof input.description === "string" ? input.description.trim() : "";
  if (!description || description.length > ITEM_DESCRIPTION_LIMIT) return refuse("Describe what you need in up to 150 characters.");
  const { quantity, unitOre, source, extra } = input;
  if (typeof quantity !== "number" || !Number.isInteger(quantity) || quantity < 1 || quantity > MAX_ITEM_QUANTITY) return refuse("Enter a whole quantity from 1 to 9999.");
  if (unitOre !== null && (typeof unitOre !== "string" || !/^\d{1,10}$/.test(unitOre))) return refuse("Enter a price of zero or more.");
  const supplier = typeof input.supplier === "string" ? input.supplier.trim() : "";
  if (supplier.length > SUPPLIER_LIMIT) return refuse("Shorten the supplier to 120 characters.");
  if (source !== "make" && source !== "buy" || typeof extra !== "boolean") return refuse("Check the component details.");
  return { description, quantity, unitOre: unitOre === null ? null : BigInt(unitOre).toString(), source, supplier, link: secureLink(input.link), extra };
}
/** Reads the one field for where an item comes from. A pasted address becomes a link named after its site. */
export function supplierFields(value: string, before?: Pick<ComponentItem, "supplier" | "link">): Pick<ComponentItem, "supplier" | "link"> {
  const text = value.trim();
  if (before && text === before.supplier) return before;
  if (!/^https?:\/\//i.test(text)) return { supplier: text, link: null };
  const link = secureLink(text)!;
  return { supplier: new URL(link).hostname.replace(/^www\./, ""), link };
}
/** Reads a typed price in kroner. Empty means that the price is not known yet. */
export function priceToOre(value: string): string | null {
  if (!value.trim()) return null;
  let ore: bigint | null = null;
  try { ore = parseNokToOre(value); } catch { /* Reported below. */ }
  if (ore === null || ore < 0n || ore > MAX_UNIT_ORE) return refuse("Enter a price of zero or more.");
  return ore.toString();
}

function isId(value: unknown): value is string { return typeof value === "string" && UUID.test(value); }
function revision(value: unknown): number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : refuse("Check the component details.");
}
const record = (value: unknown) => (value && typeof value === "object" ? value : {}) as Record<string, unknown>;

export function parseComponentChange(body: unknown): ComponentChange {
  const input = record(body);
  const { action, componentId, itemId, items } = input;
  if (action === "addToBudget") {
    if (!Array.isArray(input.components) || !input.components.length || input.components.length > 50) return refuse("Choose the components to add to the budget.");
    const components = input.components.map((value: unknown): ComponentBudgetChoice => {
      const choice = record(value);
      const priority = COMPONENT_PRIORITIES.find(item => item === choice.priority);
      const extraPriority = COMPONENT_PRIORITIES.find(item => item === choice.extraPriority);
      if (!isId(choice.componentId) || !isId(choice.systemId) || !priority || !extraPriority) return refuse("Choose a system and priority for each component.");
      return { componentId: choice.componentId, expectedRevision: revision(choice.expectedRevision), systemId: choice.systemId, priority, extraPriority };
    });
    if (new Set(components.map(item => item.componentId)).size !== components.length) return refuse("Choose the components to add to the budget.");
    return { action, components };
  }
  if (!isId(componentId)) return refuse("Check the component details.");
  if (action === "setStage" && isId(itemId)) return { action, componentId, itemId, stage: partStage(input.stage) };
  if (action === "createComponent") return isId(input.subsystemId) ? { action, componentId, subsystemId: input.subsystemId } : refuse("Check the component details.");
  const target = { componentId, expectedRevision: revision(input.expectedRevision) };
  if (action === "updateComponent") return { action, ...target, ...componentFields(input) };
  if (action === "saveItems" && Array.isArray(items) && items.length) {
    if (items.length > MAX_COMPONENT_ITEMS) return refuse("This list is full.");
    return { action, ...target, items: items.map((value: unknown) => {
      const item = record(value);
      return { id: isId(item.id) ? item.id : refuse("Check the component details."), ...itemFields(item) };
    }) };
  }
  if (action === "removeItem" && isId(itemId)) return { action, ...target, itemId };
  if (action === "setReady" && typeof input.ready === "boolean") return { action, ...target, ready: input.ready };
  if (action === "addToBom" && isId(input.buildId)) {
    const { buildId, itemIds } = input;
    if (!Array.isArray(itemIds) || !itemIds.length || itemIds.length > MAX_COMPONENT_ITEMS || !itemIds.every(isId) || new Set(itemIds).size !== itemIds.length)
      return refuse("Choose the parts to add.");
    return { action, ...target, buildId, itemIds };
  }
  if (action === "removeFromBom") return { action, ...target };
  if (action === "deleteComponent") return { action, ...target };
  return refuse("Check the component details.");
}
