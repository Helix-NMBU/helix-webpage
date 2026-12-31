import { parseImportAmount } from "../Finance/budget-import";
import { ComponentInputError, itemFields, priceToOre, type ItemFields } from "./components";

/** One pasted row: either an item to add, or what to correct first. */
export type SheetRow = { name: string } & ({ item: ItemFields } | { problem: string });
type Column = "description" | "quantity" | "price" | "source" | "supplier" | "link";

/** Splits cells copied from a sheet. A cell is quoted only when it holds a tab or a line break, so 1/4" is ordinary text. */
export function cells(text: string): string[][] {
  const rows: string[][] = [[]];
  for (const [, quoted, plain, end] of text.replace(/\r\n?/g, "\n").matchAll(/(?:"((?:[^"]|"")*)"|([^\t\n]*))(\t|\n|$)/g)) {
    rows[rows.length - 1].push((quoted?.replace(/""/g, '"') ?? plain).replace(/\s+/g, " ").trim());
    if (end === "") break;
    if (end === "\n") rows.push([]);
  }
  const filled = rows.filter(row => row.some(Boolean));
  // Sheets often start with an empty column.
  const first = Math.min(...filled.map(row => row.findIndex(Boolean)));
  return filled.map(row => row.slice(first));
}

// The headings the team uses in its own templates, in Norwegian and English.
const headings: [Column, RegExp][] = [
  ["source", /make.*buy|kjøp.*lag|^source$/],
  ["link", /link|lenke|url|nettside|eksempel|example/],
  ["supplier", /supplier|leverandør|where|hvor|butikk|store/],
  ["quantity", /^(qty|quantity|antall|stk|pcs)\b/],
  ["price", /^(?!.*(total|sum)).*(price|pris|cost|kostnad)/],
  ["description", /^(?!.*\b(id|no|number|nummer)\b)(what|hva|item|part|del|name|navn|description|beskrivelse|material|component|komponent)/],
];
function columnsFrom(row: string[]): Map<Column, number> | null {
  const found = new Map<Column, number>();
  row.forEach((cell, index) => {
    const column = headings.find(([name, pattern]) => !found.has(name) && pattern.test(cell.toLowerCase()))?.[0];
    if (column) found.set(column, index);
  });
  return found.has("description") && (found.has("quantity") || found.has("price")) ? found : null;
}

/** Reads rows copied from a sheet. Without headings the order is item, quantity, price, supplier, link. */
export function readSheetRows(text: string): SheetRow[] {
  const table = cells(text);
  const columns = table.length ? columnsFrom(table[0]) : null;
  const order = columns ?? new Map<Column, number>([["description", 0], ["quantity", 1], ["price", 2], ["supplier", 3], ["link", 4]]);
  const foreign = columns?.has("price") && /€|\b(eur|usd|gbp|sek)\b/i.test(table[0][columns.get("price")!]);
  return table.slice(columns ? 1 : 0).flatMap((row): SheetRow[] => {
    const cell = (column: Column) => row[order.get(column) ?? -1] ?? "";
    const name = cell("description");
    if (/^(sum|total|totalt|totalsum)\b[: ]*$/i.test(name)) return [];
    try {
      const links = [cell("supplier"), cell("link")].filter(value => /^https?:\/\//i.test(value));
      const price = cell("price").replace(/(,-|\.-)$/, "");
      if (price && (foreign || /€|\b(eur|usd|gbp|sek)\b|[$£]/i.test(price))) throw new ComponentInputError("Enter the price in NOK.");
      return [{ name, item: itemFields({
        description: name, quantity: cell("quantity") ? Number(cell("quantity").replace(/\s*(stk|pcs)\.?$/i, "")) : 1, unitOre: readPrice(price),
        source: /^(make|m|lages?|egenprodu\w*|in-?house.*)$/i.test(cell("source")) ? "make" : "buy",
        supplier: links.includes(cell("supplier")) ? "" : cell("supplier"), link: links[links.length - 1] ?? null, extra: false,
      }) }];
    } catch (error) {
      if (!(error instanceof ComponentInputError)) throw error;
      return [{ name, problem: error.message }];
    }
  });
}

function readPrice(value: string): string | null {
  let ore: bigint | null = null;
  try { ore = parseImportAmount(value); } catch { /* The ordinary reader reports it. */ }
  return ore === null ? priceToOre(value) : priceToOre(`${ore / 100n},${String(ore % 100n).padStart(2, "0")}`);
}
