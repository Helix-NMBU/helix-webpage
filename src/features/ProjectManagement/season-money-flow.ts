import { formatOre } from "../Finance/money.js";
import type { SeasonMoneyFlow } from "./season-financials-types.js";

export type MoneyFlowRow = { end_year: number; agreed_ore: string; month: string | null; direction: string | null; amount_ore: string | null };

export function presentSeasonMoneyFlow(rows: MoneyFlowRow[]): SeasonMoneyFlow {
  try {
    const first = rows[0];
    if (!first || !Number.isInteger(first.end_year) || !/^\d+$/.test(first.agreed_ore)) return { status: "unavailable" };
    const endYear = first.end_year;
    const months = Array.from({ length: 11 }, (_, index) => {
      const month = (index + 8) % 12 + 1;
      const year = index < 4 ? endYear - 1 : endYear;
      return { month: `${year}-${String(month).padStart(2, "0")}`, moneyInNok: "0.00", moneyOutNok: "0.00" };
    });
    const values = new Map(months.map(item => [item.month, { input: 0n, output: 0n }]));
    let input = 0n, output = 0n, otherIn = 0n, otherOut = 0n;
    for (const row of rows) {
      if (row.direction === null) continue;
      if (!row.amount_ore || !/^\d+$/.test(row.amount_ore) || (row.direction !== "in" && row.direction !== "out")) return { status: "unavailable" };
      const amount = BigInt(row.amount_ore);
      const bucket = row.month ? values.get(row.month) : undefined;
      if (row.direction === "in") { input += amount; if (bucket) bucket.input += amount; else otherIn += amount; }
      else { output += amount; if (bucket) bucket.output += amount; else otherOut += amount; }
    }
    for (const item of months) { const bucket = values.get(item.month)!; item.moneyInNok = formatOre(bucket.input); item.moneyOutNok = formatOre(bucket.output); }
    return { status: "available", agreedSponsorCashNok: formatOre(BigInt(first.agreed_ore)), moneyInNok: formatOre(input), moneyOutNok: formatOre(output), months, otherInNok: formatOre(otherIn), otherOutNok: formatOre(otherOut) };
  } catch {
    return { status: "unavailable" };
  }
}
