import { cells } from "../ProjectComponents/sheet-rows";
import { InventoryInputError, parseFields, readQuantity, type ItemFields, type Kind } from "./inventory";

/** One pasted row: either an item to add, or what to correct first. */
export type ItemRow = { name: string } & ({ item: ItemFields } | { problem: string });
type Column = "name" | "quantity" | "unit" | "location" | "details" | "season";
const headings: [Column, RegExp][] = [
  ["quantity", /^(qty|quantity|antall|amount|mengde)\b/], ["unit", /^(unit|enhet)\b/], ["location", /location|place|shelf|storage|sted|plass|hylle|skuff|lager/],
  ["season", /season|sesong/], ["details", /detail|detalj|description|beskrivelse|comment|kommentar|note|size|størrelse|dimension/], ["name", /item|name|navn|part|del|what|hva|tool|verktøy|material|type|bolt/],
];

/** Reads rows copied from a sheet. Without headings the order is name, quantity, location, details. */
export function readItemRows(text: string, kind: Kind): ItemRow[] {
  const table = cells(text), found = new Map<Column, number>();
  table[0]?.forEach((cell, index) => {
    const column = headings.find(([name, pattern]) => !found.has(name) && pattern.test(cell.toLowerCase()))?.[0];
    if (column) found.set(column, index);
  });
  const titled = found.has("name") && (found.has("quantity") || found.has("location"));
  const order = titled ? found : new Map<Column, number>([["name", 0], ["quantity", 1], ["location", 2], ["details", 3]]);
  return table.slice(titled ? 1 : 0).map((row): ItemRow => {
    const cell = (column: Column) => row[order.get(column) ?? -1] ?? "";
    const name = cell("name");
    try {
      // The unit often follows the number, as in "2.5 m".
      const [, number, unit] = /^([\d.,\s]*)(.*)$/.exec(cell("quantity"))!;
      return { name, item: parseFields({ kind, name, details: cell("details"), quantity: number.trim() || unit ? readQuantity(number) : 1, unit: cell("unit") || unit || "pcs", location: cell("location"), season: cell("season") || null }) };
    } catch (error) {
      if (!(error instanceof InventoryInputError)) throw error;
      return { name, problem: error.message };
    }
  });
}
