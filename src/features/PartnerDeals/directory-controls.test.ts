import { describe, it, expect } from "vitest";
import { summarize } from "./directory-model";
import {
  activeRules,
  compareRows,
  matchesRules,
  parseConditions,
  readSort,
  writeSort,
} from "./directory-filters";
import { exportView, importRecords } from "./directory-csv";

const company = { name: "Nordic, AS", id: "org", revision: 0, description: "=1+1" };
const data = { canManage: true, organizations: [company], contacts: [], seasons: [], deals: [] };
const row = summarize({ company, deals: [], people: [] });
describe("directory controls", () => {
  it("combines nested OR and AND and ignores unfinished values", () => {
    const conditions = [
      {
        group: [
          { field: "domain", operator: "is not empty", value: "" },
          { field: "name", operator: "contains", value: "Nordic" },
        ],
        any: true,
      },
      { field: "deals", operator: "is empty", value: "" },
      { field: "total", operator: "is greater than", value: "" },
    ];
    const parsed = activeRules(parseConditions(JSON.stringify(conditions), "company"));
    expect(parsed).toHaveLength(2);
    expect(matchesRules(row, parsed, false)).toBe(true);
    expect(matchesRules({ ...row, company: { ...company, name: "Other" } }, parsed, false)).toBe(false);
    expect(matchesRules({ ...row, company: { ...company, name: "Other" } }, parsed, true)).toBe(true);
  });
  it("keeps bookmarked sorts and applies secondary sorts to ties", () => {
    expect(readSort("value", "company")).toEqual([{ field: "total", descending: true }]);
    const sorts = readSort("+company,-name,+company,+total", "contact");
    expect(sorts).toEqual([
      { field: "company", descending: false },
      { field: "name", descending: true },
    ]);
    expect(readSort(writeSort(sorts), "contact")).toEqual(sorts);
    const people = ["Anna", "Ben"].map((name) => ({
      ...row,
      contact: { name, id: name, email: "", organizationId: company.id, revision: 0 },
    }));
    expect(people.sort((a, b) => compareRows(a, b, sorts))[0].contact.name).toBe("Ben");
  });
  it("exports only visible attributes and protects spreadsheet formulas", () => {
    expect(exportView([row], ["description"], [])).toBe('Name,Description\r\n"Nordic, AS",\'=1+1');
  });
  it("validates all rows and links contacts only to unambiguous companies", () => {
    const source = 'Name,Email,Company,Phone\r\nSam,s@example.test,"Nordic, AS",+4798765432';
    expect(importRecords(source, "contact", data)).toMatchObject([
      { name: "Sam", organizationId: "org", phone: "+4798765432" },
    ]);
    expect(() => importRecords(source, "contact", { ...data, organizations: [] })).toThrow(
      /existing company/,
    );
    expect(() => importRecords(source, "contact", { ...data, organizations: [company, company] })).toThrow(
      /existing company/,
    );
    expect(() => importRecords("Name\nAlpha\nalpha", "company", data)).toThrow(/already exists/);
    expect(
      importRecords(
        'Name;Domain;Description\n"Alpha";https://example.org/path;"Line 1\nLine 2"',
        "company",
        data,
      ),
    ).toEqual([{ name: "Alpha", domain: "example.org", description: "Line 1\nLine 2" }]);
  });
});
