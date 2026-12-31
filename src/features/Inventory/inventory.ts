/** Everything Helix owns, across seasons. Shared by the page, the server and the local version. */
export const KINDS = ["part", "material", "fastener", "tool"] as const;
export type Kind = typeof KINDS[number];
export const KIND_LABELS: Record<Kind, string> = { part: "Car parts", material: "Materials", fastener: "Bolts and fasteners", tool: "Tools" };
export const NAME_LIMIT = 160, DETAILS_LIMIT = 300, LOCATION_LIMIT = 80, UNIT_LIMIT = 20, MAX_ADDED = 500;
const MAX_QUANTITY = 999_999;

export interface ItemFields {
  kind: Kind; name: string; details: string; quantity: number; unit: string; location: string; /** The season it was made or bought for. */ season: string | null;
}
export interface InventoryItem extends ItemFields {
  id: string;
  /** Zero for stock from the bill of materials that nobody has changed here. */
  revision: number;
  /** Units that are on the car now. Only for stock from the bill of materials. */
  fitted: number;
  updatedBy: string | null;
  updatedAt: string | null;
}
export interface Inventory { season: string; canEdit: boolean; items: InventoryItem[] }
export type InventoryChange =
  | { action: "addItems"; items: (ItemFields & { id: string })[] }
  | { action: "saveItem"; id: string; expectedRevision: number; fields: ItemFields }
  | { action: "removeItem"; id: string; expectedRevision: number };
export interface InventoryRepository { load(): Promise<Inventory>; change(change: InventoryChange): Promise<Inventory> }

export class InventoryInputError extends Error {}
function refuse(message: string): never { throw new InventoryInputError(message); }

/** The stock of this season changes with its movements. What is left from an earlier one is an ordinary item. */
export const isLedgerStock = ({ revision, season }: Pick<InventoryItem, "revision" | "season">, current: string) => revision === 0 && season === current;
export const fieldsOf = ({ kind, name, details, quantity, unit, location, season }: ItemFields): ItemFields => ({ kind, name, details, quantity, unit, location, season });

/** Reads "2.5", "2,5" and "1 200". */
export function readQuantity(value: string): number {
  const text = value.replace(/\s/g, "").replace(",", ".");
  const number = /^\d+(\.\d{1,3})?$/.test(text) ? Number(text) : NaN;
  return number <= MAX_QUANTITY ? number : refuse("Enter a quantity of zero or more.");
}
function text(value: unknown, limit: number): string {
  if (typeof value !== "string") return refuse("Check the item details.");
  const clean = value.replace(/\s+/g, " ").trim();
  return clean.length <= limit ? clean : refuse("Use fewer characters.");
}
export function parseFields(input: unknown): ItemFields {
  const value = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const kind = KINDS.find(item => item === value.kind) ?? refuse("Check the item details.");
  const { quantity } = value;
  if (typeof quantity !== "number" || !(quantity >= 0 && quantity <= MAX_QUANTITY) || Number(quantity.toFixed(3)) !== quantity) return refuse("Enter a quantity of zero or more.");
  const season = value.season === null ? null : text(value.season, 10).toUpperCase();
  if (season && !/^S\d{2}$/.test(season)) return refuse("Write the season like S27.");
  return {
    kind, name: text(value.name, NAME_LIMIT) || refuse("Enter a name."), details: text(value.details, DETAILS_LIMIT), quantity,
    unit: text(value.unit, UNIT_LIMIT).replace(/^stk\.?$/i, "pcs") || refuse("Enter a unit."), location: text(value.location, LOCATION_LIMIT), season: season || null,
  };
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const itemId = (value: unknown) => typeof value === "string" && UUID.test(value) ? value.toLowerCase() : refuse("Check the item details.");
export function parseInventoryChange(input: unknown): InventoryChange {
  const value = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  if (value.action === "addItems") {
    const { items } = value;
    if (!Array.isArray(items) || !items.length) return refuse("Check the item details.");
    if (items.length > MAX_ADDED) return refuse("Add up to 500 items at a time.");
    const parsed = items.map(item => ({ id: itemId((item as { id?: unknown } | null)?.id), ...parseFields(item) }));
    return new Set(parsed.map(item => item.id)).size === parsed.length ? { action: "addItems", items: parsed } : refuse("Check the item details.");
  }
  if (value.action !== "saveItem" && value.action !== "removeItem") return refuse("Choose a valid change.");
  const { expectedRevision } = value;
  if (typeof expectedRevision !== "number" || !Number.isSafeInteger(expectedRevision) || expectedRevision < 0) return refuse("Check the item details.");
  const target = { id: itemId(value.id), expectedRevision };
  return value.action === "saveItem" ? { action: "saveItem", ...target, fields: parseFields(value.fields) } : { action: "removeItem", ...target };
}

export const CHANGED = "Somebody else changed this item. Check the latest version.";
export const FOLLOWS_STOCK = "Change this under Deliveries and serial numbers.";
/** The saved version of the item a change is about, after checking that nobody else changed it. */
export function currentItem({ items, season }: Inventory, change: Extract<InventoryChange, { id: string }>): InventoryItem | string {
  const item = items.find(entry => entry.id === change.id);
  if (!item || item.revision !== change.expectedRevision) return CHANGED;
  return isLedgerStock(item, season) ? FOLLOWS_STOCK : item;
}

const plain = (value: string) => value.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replace(/×/g, "x");
/** Every word has to be somewhere in the item. */
export function searchItems(items: InventoryItem[], query: string, labelOf: (kind: Kind) => string): InventoryItem[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  if (!words.length) return items;
  return items.filter(item => {
    const content = plain([item.name, item.details, item.location, item.season, item.unit, labelOf(item.kind)].join(" "));
    return words.every(word => content.includes(word));
  });
}
