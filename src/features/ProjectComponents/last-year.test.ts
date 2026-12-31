import { expect, it } from "vitest";
import { compareItems } from "./last-year";

const item = (description: string, quantity = 1, unitOre: string | null = "100") => ({ description, quantity, unitOre });

it("finds what was kept, changed, dropped and added", () => {
  const { kept, added } = compareItems([item("Bearing", 4), item("Billet"), item("Bolt  M6")], [item("Steel plate"), item("bearing ", 2), item("bolt m6")]);
  expect(kept.map(({ item: { description }, current, changed }) => [description, current?.quantity, changed])).toEqual([["Bearing", 2, true], ["Billet", undefined, false], ["Bolt  M6", 1, false]]);
  expect(added.map(({ description }) => description)).toEqual(["Steel plate"]);
});

it("matches repeated names one by one, and notices a price that is gone", () => {
  const { kept, added } = compareItems([item("Bolt")], [item("Bolt", 1, null), item("Bolt", 9)]);
  expect(kept[0]).toMatchObject({ current: { unitOre: null }, changed: true });
  expect(added).toMatchObject([{ quantity: 9 }]);
});
