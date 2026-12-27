import { describe, expect, it } from "vitest";
import { searchItems, type SearchItem } from "./member-search";

const item = (group: SearchItem["group"], title: string, extra: Partial<SearchItem> = {}): SearchItem =>
  ({ id: title, group, title, url: `/${title}`, ...extra });
const titles = (items: SearchItem[], query: string) =>
  searchItems(items, query).map(({ group, items: found }) => [group, found.map(row => row.title)]);

describe("member search", () => {
  it("lists only pages, in sidebar order, before anything is typed", () => {
    expect(titles([item("Pages", "Tasks"), item("Members", "Ada"), item("Pages", "Budgets")], "  ")).toEqual([["Pages", ["Tasks", "Budgets"]]]);
  });

  it("requires every word but searches the detail and hidden keywords too", () => {
    const rows = [
      item("Tasks", "Weld frame", { detail: "Chassis & assembly" }),
      item("Tasks", "Weld exhaust", { detail: "Powertrain" }),
      item("Contacts", "Kari", { keywords: ["kari@example.test"] }),
    ];
    expect(titles(rows, "chassis weld")).toEqual([["Tasks", ["Weld frame"]]]);
    expect(titles(rows, "example.test")).toEqual([["Contacts", ["Kari"]]]);
    expect(titles(rows, "weld brakes")).toEqual([]);
  });

  it("ignores case and accents and accepts plain letters for æ, ø and å", () => {
    const rows = [item("Members", "Åse Sørli"), item("Members", "Pål Næss"), item("Members", "André")];
    expect(titles(rows, "ase sor")).toEqual([["Members", ["Åse Sørli"]]]);
    expect(titles(rows, "NÆSS")).toEqual([["Members", ["Pål Næss"]]]);
    expect(titles(rows, "andre")).toEqual([["Members", ["André"]]]);
  });

  it("puts the closest titles first and finished tasks last", () => {
    const rows = [
      item("Tasks", "Rewire brake light"), item("Tasks", "Brake", { closed: true }),
      item("Tasks", "Handbrake"), item("Tasks", "Brake pads"), item("Tasks", "Order pads", { detail: "Brake system" }),
    ];
    expect(titles(rows, "brake")).toEqual([["Tasks", ["Brake pads", "Rewire brake light", "Handbrake", "Order pads", "Brake"]]]);
  });

  it("limits each group", () => {
    const rows = Array.from({ length: 9 }, (_, index) => item("Projects", `Wing ${index}`));
    expect(searchItems(rows, "wing")[0].items).toHaveLength(6);
  });
});
