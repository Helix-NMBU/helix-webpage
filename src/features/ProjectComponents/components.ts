import { currentStage, partStage, suppliedStage, type PartProgress } from "../Bom/model.js";
import type { PartStage } from "../Bom/types.js";
import { formatOreNb, parseNokToOre } from "../Finance/money.js";
import type { OrdinaryBudgetPriority } from "../Finance/project-budget-types.js";
import type { NextStep } from "./next-step.js";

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
/** Whether an item of a finished design has to be ordered. */
export const SUPPLIES = ["unchecked", "order", "ordered", "have"] as const;
export type Supply = typeof SUPPLIES[number];
export interface ItemSupply { supply: Supply; /** When an ordered item arrives. Null until the supplier has confirmed it. */ deliveryOn: string | null; extra: boolean }
export interface ProjectItem extends ComponentItem, ItemSupply {
  /** Kept after the part leaves the bill of materials, so it gets the same number back. */
  revisionId: string | null;
  part: ItemPart | null;
}
/** Somebody without a member account has only a name. */
export interface ComponentOwner { memberId: string | null; name: string }
/** One way to solve a component, with its own list of what it needs. */
export interface ComponentConcept {
  id: string;
  /** Empty while it is the only one. */
  name: string;
  description: string;
  /** The CAD link from before the list of files, which has replaced it. Changes send it back unchanged until the column is removed. */
  link: string | null;
  chosen: boolean;
  /** Why it was chosen. */
  reason: string;
  items: ProjectItem[];
}
/** A subsystem from Vehicle systems, which holds its name and owners. */
export interface ProjectComponent {
  id: string;
  subsystemId: string;
  name: string;
  owners: ComponentOwner[];
  /** From the chosen concept, like the items. */
  description: string;
  link: string | null;
  readyAt: string | null;
  revision: number;
  /** There is always one. With several, none is chosen until somebody decides. */
  concepts: ComponentConcept[];
  /** Null when it is not in the budget. */
  budget: ComponentBudgetStage | null;
  /** What the chosen concept needs. Empty until there is one. */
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
  /** Grouped by system, with the project's own vehicle system first. */
  choices: ComponentSubsystem[];
  components: ProjectComponent[];
}
export interface MemberComponent { id: string; name: string; projectId: string; projectName: string; readyAt: string | null; /** Comments that nobody has checked off. */ openFeedback: number; parts: PartProgress[]; /** Null when nothing is left, or when the member cannot change the component. */ next: NextStep | null }

export type ComponentFields = Pick<ComponentConcept, "description" | "link" | "name">;
export type ItemFields = Omit<ComponentItem, "id">;
export const COMPONENT_PRIORITIES = ["P1", "P2", "P3", "P4"] as const satisfies readonly OrdinaryBudgetPriority[];
export interface ComponentBudgetChoice {
  componentId: string; expectedRevision: number; systemId: string; priority: OrdinaryBudgetPriority;
  /** Used for the possible extras, when the component has any. */
  extraPriority: OrdinaryBudgetPriority;
}
type Target = { componentId: string; expectedRevision: number };
type ConceptTarget = Target & { conceptId: string };
export type ComponentChange =
  | { action: "createComponent"; componentId: string; subsystemId: string }
  | { action: "updateComponent" } & ConceptTarget & ComponentFields
  /** Changes the items that exist already and adds the others. */
  | { action: "saveItems"; items: ComponentItem[] } & ConceptTarget
  | { action: "removeItem"; itemId: string } & ConceptTarget
  /** The first one after the original also opens the choice between them. */
  | { action: "addConcept"; name: string } & ConceptTarget
  | { action: "removeConcept" } & ConceptTarget
  | { action: "chooseConcept"; reason: string } & ConceptTarget
  | { action: "reopenChoice" } & Target
  | { action: "setReady"; ready: boolean } & Target
  | { action: "deleteComponent" } & Target
  /** The last change counts, so it needs no revision. */
  | { action: "setStage"; componentId: string; itemId: string; stage: PartStage }
  | { action: "setSupply"; componentId: string; itemId: string; supply: Supply; deliveryOn: string | null }
  | { action: "addToBudget"; components: ComponentBudgetChoice[] };
/** Changes that the schedule follows, because its steps depend on them. */
export type PlanChange = Extract<ComponentChange, { action: "createComponent" | "setReady" | "updateComponent" | "addConcept" | "removeConcept" | "chooseConcept" | "reopenChoice" }>;
export const changesPlan = (change: ComponentChange): change is PlanChange =>
  ["createComponent", "setReady", "addConcept", "removeConcept", "chooseConcept", "reopenChoice"].includes(change.action) || change.action === "updateComponent" && change.name !== "";
export interface ComponentsRepository {
  load(projectId: string): Promise<ProjectComponents>;
  change(projectId: string, change: ComponentChange): Promise<ProjectComponents>;
  mine(): Promise<MemberComponent[]>;
}

/** A component has one page, with its design and its plan. */
export const componentPath = (id: string) => `/production/systems?component=${id}`;
/** A part in the list of the whole car. */
export const partPath = ({ buildId, placementId }: { buildId: string; placementId: string }) => `/production/systems?view=list&build=${buildId}&placement=${placementId}`;
export const CONCEPT_NAME_LIMIT = 80;
export const REASON_LIMIT = 1000;
export const MAX_CONCEPTS = 10;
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
export function componentPermissions({ access, viewerId, closed }: Pick<ProjectComponents, "access" | "viewerId" | "closed">, { owners }: Pick<ProjectComponent, "owners">) {
  const isOwner = owners.some(owner => owner.memberId === viewerId);
  return { canEdit: !closed && (access === "manage" || access === "member" && isOwner) };
}

export const COMPONENT_STAGES = {
  designing: { label: "Designing", icon: "backlog" }, ready: { label: "Design finished", icon: "todo" },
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
/** What is left before production can be planned, and when the last ordered item arrives. */
export function supplyProgress(items: ItemSupply[]) {
  // A possible extra only counts when somebody has decided to get it.
  const needed = items.filter(item => !item.extra || item.supply !== "unchecked");
  const unchecked = needed.some(item => item.supply === "unchecked"), toOrder = needed.some(item => item.supply === "order");
  const undated = needed.some(item => item.supply === "ordered" && !item.deliveryOn);
  return { unchecked, toOrder, undated, settled: !unchecked && !toOrder && !undated, lastDelivery: needed.flatMap(item => item.deliveryOn ?? []).sort().pop() ?? null };
}
/** Purchases and deliveries that cover the whole quantity count without anybody repeating them on the part. */
export function currentSupply({ source, supply, part }: Pick<ProjectItem, "source" | "supply" | "part">): Supply {
  const proven = source === "buy" && part ? suppliedStage(part) : "designed";
  return proven === "done" ? "have" : proven === "ordered" && (supply === "unchecked" || supply === "order") ? "ordered" : supply;
}
/** What belongs to the car. A possible extra joins when somebody has decided to get it. */
export const itemsToPlace = ({ items }: Pick<ProjectComponent, "items">) => items.filter(item => !item.part && (!item.extra || item.supply !== "unchecked"));
/** Several concepts, and nobody has chosen one yet. */
export const isUndecided = ({ concepts }: { concepts: Pick<ComponentConcept, "chosen">[] }) => concepts.length > 1 && !concepts.some(concept => concept.chosen);
/** The concepts that were not chosen are kept as they were. */
export const conceptIsOpen = ({ readyAt, concepts }: Pick<ProjectComponent, "readyAt" | "concepts">, concept: ComponentConcept) => !readyAt && (concept.chosen || isUndecided({ concepts }));
export const placedParts = ({ items }: Pick<ProjectComponent, "items">) => items.flatMap(item => item.part ? [item.part] : []);

export function secureLink(value: unknown): string | null {
  const text = typeof value === "string" ? value.trim() : "";
  if (!text) return null;
  let url: URL | undefined;
  try { url = new URL(text); } catch { /* Reported below. */ }
  if (url?.protocol !== "https:" || url.username || url.password || url.href.length > 2048) return refuse("Paste a link that starts with https://.");
  return url.href;
}
function conceptName(value: unknown, required = false): string {
  const name = typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
  if (required && !name || name.length > CONCEPT_NAME_LIMIT) return refuse("Give the concept a name of up to 80 characters.");
  return name;
}
export function choiceReason(value: unknown): string {
  const reason = typeof value === "string" ? value.trim() : "";
  if (!reason || reason.length > REASON_LIMIT) return refuse("Write why in up to 1,000 characters.");
  return reason;
}
export function componentFields(input: Record<string, unknown>): ComponentFields {
  const description = typeof input.description === "string" ? input.description.trim() : "";
  if (description.length > COMPONENT_DESCRIPTION_LIMIT) return refuse("Shorten the design description to 4,000 characters.");
  return { description, link: secureLink(input.link), name: conceptName(input.name) };
}
export function itemFields(input: Record<string, unknown>): ItemFields {
  const description = typeof input.description === "string" ? input.description.trim() : "";
  if (!description || description.length > ITEM_DESCRIPTION_LIMIT) return refuse("Describe what you need in up to 150 characters.");
  const { quantity, unitOre, source, extra } = input;
  if (typeof quantity !== "number" || !Number.isInteger(quantity) || quantity < 1 || quantity > MAX_ITEM_QUANTITY) return refuse("Enter a whole quantity from 1 to 9999.");
  if (unitOre !== null && (typeof unitOre !== "string" || !/^\d{1,10}$/.test(unitOre))) return refuse("Enter a price of zero or more.");
  const supplier = typeof input.supplier === "string" ? input.supplier.trim() : "";
  if (supplier.length > SUPPLIER_LIMIT) return refuse("Shorten the supplier to 120 characters.");
  if (source !== "make" && source !== "buy" || typeof extra !== "boolean") return refuse("Check the subsystem details.");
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
const isDate = (value: unknown) => typeof value === "string" && /^20\d{2}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T12:00:00Z`))
  && new Date(`${value}T12:00:00Z`).toISOString().slice(0, 10) === value;
function revision(value: unknown): number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : refuse("Check the subsystem details.");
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
      if (!isId(choice.componentId) || !isId(choice.systemId) || !priority || !extraPriority) return refuse("Choose a system and priority for each subsystem.");
      return { componentId: choice.componentId, expectedRevision: revision(choice.expectedRevision), systemId: choice.systemId, priority, extraPriority };
    });
    if (new Set(components.map(item => item.componentId)).size !== components.length) return refuse("Choose the components to add to the budget.");
    return { action, components };
  }
  if (!isId(componentId)) return refuse("Check the subsystem details.");
  if (action === "setStage" && isId(itemId)) return { action, componentId, itemId, stage: partStage(input.stage) };
  if (action === "setSupply" && isId(itemId)) {
    const supply = SUPPLIES.find(item => item === input.supply) ?? refuse("Check the subsystem details.");
    const { deliveryOn = null } = input;
    if (deliveryOn !== null && (supply !== "ordered" || !isDate(deliveryOn))) return refuse("Enter a valid date between 2000 and 2100.");
    return { action, componentId, itemId, supply, deliveryOn: deliveryOn as string | null };
  }
  if (action === "createComponent") return isId(input.subsystemId) ? { action, componentId, subsystemId: input.subsystemId } : refuse("Check the subsystem details.");
  const target = { componentId, expectedRevision: revision(input.expectedRevision) };
  if (action === "reopenChoice") return { action, ...target };
  const { conceptId } = input;
  if (action === "updateComponent" || action === "saveItems" || action === "removeItem" || action === "addConcept" || action === "removeConcept" || action === "chooseConcept") {
    // Pages from before concepts leave it out. The database then uses the chosen one.
    const legacy = conceptId === undefined && (action === "updateComponent" || action === "saveItems" || action === "removeItem");
    if (!legacy && !isId(conceptId)) return refuse("Check the subsystem details.");
  }
  const concept = { ...target, conceptId: conceptId as string };
  if (action === "updateComponent") return { action, ...concept, ...componentFields(input) };
  if (action === "addConcept") return { action, ...concept, name: conceptName(input.name, true) };
  if (action === "removeConcept") return { action, ...concept };
  if (action === "chooseConcept") return { action, ...concept, reason: choiceReason(input.reason) };
  if (action === "saveItems" && Array.isArray(items) && items.length) {
    if (items.length > MAX_COMPONENT_ITEMS) return refuse("This list is full.");
    return { action, ...concept, items: items.map((value: unknown) => {
      const item = record(value);
      return { id: isId(item.id) ? item.id : refuse("Check the subsystem details."), ...itemFields(item) };
    }) };
  }
  if (action === "removeItem" && isId(itemId)) return { action, ...concept, itemId };
  if (action === "setReady" && typeof input.ready === "boolean") return { action, ...target, ready: input.ready };
  if (action === "deleteComponent") return { action, ...target };
  return refuse("Check the subsystem details.");
}
