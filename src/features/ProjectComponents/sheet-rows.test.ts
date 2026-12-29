import { expect, it } from "vitest";
import { readSheetRows } from "./sheet-rows";

const items = (text: string) => readSheetRows(text).map(row => "item" in row ? row.item : row.problem);
const plain = { quantity: 1, unitOre: null, source: "buy", supplier: "", link: null, extra: false };

it("reads a list with Norwegian headings, an empty first column and a sum row", () => {
  expect(items("\tHva\tEstimert pris (nok)\tEksempel\r\n\tHurtigkobling\t2 000,50 kr\thttps://example.com/a?b=c\r\n\t\t\t\r\n\tSkjerm\tkr 150\t\r\n\tSum\t2 150,50\t")).toEqual([
    { ...plain, description: "Hurtigkobling", unitOre: "200050", link: "https://example.com/a?b=c" },
    { ...plain, description: "Skjerm", unitOre: "15000" },
  ]);
});
it("finds the columns of a bill of materials by name and uses the price for one", () => {
  expect(items("Part ID\tPart name\tQty\tMake / Buy\tTotal price\tUnit price\tSupplier\nA-1\tBracket\t4\tMake\t400\t100\t\nA-2\tBolt M6\t10 stk\tBuy\t20\t2\tFastener shop")).toEqual([
    { ...plain, description: "Bracket", quantity: 4, unitOre: "10000", source: "make" },
    { ...plain, description: "Bolt M6", quantity: 10, unitOre: "200", supplier: "Fastener shop" },
  ]);
});
it("reads rows without headings in the described order, and a plain list of names", () => {
  expect(items('Tube 1/4"\t2\t89,5\tSteel shop\thttps://example.com/tube\n"Plate\n""special"""\t\t0')).toEqual([
    { ...plain, description: 'Tube 1/4"', quantity: 2, unitOre: "8950", supplier: "Steel shop", link: "https://example.com/tube" },
    { ...plain, description: 'Plate "special"', unitOre: "0" },
  ]);
  expect(items("Bearing\nSnap ring")).toEqual([{ ...plain, description: "Bearing" }, { ...plain, description: "Snap ring" }]);
  expect(items(" \n\t\n")).toEqual([]);
});
it("marks what has to be corrected instead of guessing", () => {
  expect(items("Rod\t0,35\t98\nHub\t1\t€40\nSeal\t1\tabout 50\n\t2\t10\nPump\t1\t10\t\thttp://example.com")).toEqual([
    "Enter a whole quantity from 1 to 9999.", "Enter the price in NOK.", "Enter a price of zero or more.",
    "Describe what you need in up to 150 characters.", "Paste a link that starts with https://.",
  ]);
  expect(items("Part name\tPrice (EUR)\nHub\t40\nSeal\t")).toEqual(["Enter the price in NOK.", { ...plain, description: "Seal" }]);
});
