import { describe, expect, it } from "vitest";
import { exportPipeline, importLeads } from "./pipeline-csv";
import { orderPipeline } from "./pipeline-order";
import type { Deal, PipelineData } from "./types";

const data: PipelineData = {
  canManage: true,
  deals: [],
  organizations: [{ id: "org", name: "Summit", revision: 0 }],
  seasons: [
    {
      id: "s27",
      code: "S27",
      name: "2027",
      startDate: "2026-08-01",
      endDate: "2027-07-31",
      status: "active",
    },
  ],
};
const header = "Company,Season,Value (NOK)\n";
const source = header + 'Summit,S27,"125,25"';
const base: Deal = {
  ...importLeads(source, "deal", data)[0].input,
  id: "1",
  revision: 1,
  organizationName: "Summit",
};

describe("pipeline controls", () => {
  it("keeps ties stable, ignores retired values and puts blanks last in either direction", () => {
    const deals = [
      {
        ...base,
        id: "empty",
        contributions: base.contributions.map((c) => ({ ...c, retiredAt: "2026-01-01" })),
      },
      base,
      { ...base, id: "2", organizationName: "Alpha" },
      { ...base, id: "3", organizationName: "Alpha" },
      { ...base, id: "4", contributions: base.contributions.map((c) => ({ ...c, amountOre: "1" })) },
    ];
    for (const descending of [true, false]) {
      const ordered = orderPipeline(
        deals,
        [
          { field: "value", descending },
          { field: "name", descending: false },
        ],
        [],
      );
      expect(ordered.map((d) => d.id)).toEqual(
        descending ? ["2", "3", "1", "4", "empty"] : ["4", "2", "3", "1", "empty"],
      );
    }
    expect(orderPipeline(deals, [], [])[0].id).toBe("empty");
  });
  it("imports only new leads linked to existing records and does not take a stage from CSV", () => {
    const [record] = importLeads("Company,Season,Value (NOK),Stage\nSummit,S27,125.25,Won", "deal", data);
    expect(record.input).toMatchObject({
      organizationId: "org",
      seasonId: "s27",
      stage: "lead",
      contributions: [{ amountOre: "12525", invoiceDate: null }],
    });
    expect(() => importLeads(source, "deal", { ...data, deals: [base] })).toThrow(/Duplicate/);
    expect(() => importLeads(source + "\nSummit,S27,1", "deal", data)).toThrow(/Duplicate/);
    expect(() => importLeads(header + "Unknown,S27,10", "deal", data)).toThrow(/company/);
    expect(() => importLeads(header + "Summit,S28,10", "deal", data)).toThrow(/season/);
    expect(() => importLeads(header + "Summit,S27,-1", "deal", data)).toThrow(/positive/);
  });
  it("escapes spreadsheet formulas and exports in view order", () => {
    const csv = exportPipeline([{ ...base, organizationName: "=1+2" }, base], "deal", data.seasons);
    expect(csv.split("\r\n")[1]).toContain("'=1+2");
    expect(csv.split("\r\n")[2]).toContain("125.25");
  });
});
