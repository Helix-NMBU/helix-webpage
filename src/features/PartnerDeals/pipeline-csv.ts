import { parseCsvRecords } from "../Finance/budget-import";
import { csvLine } from "../Finance/export-text";
import { formatNok, formatOre, parseNokToOre } from "../Finance/money";
import { cashValue, pipelineSeasonId } from "./deal-presentation";
import {
  stageLabels,
  type Deal,
  type DealInput,
  type OpportunityKind,
  type PipelineData,
  type Season,
} from "./types";

export function pipelineTemplate(kind: OpportunityKind) {
  return ["Company", ...(kind === "grant" ? ["Grant name"] : []), "Season", "Value (NOK)"];
}

export function exportPipeline(deals: Deal[], kind: OpportunityKind, seasons: Season[]) {
  const codes = new Map(seasons.map((s) => [s.id, s.code]));
  return [
    csvLine([...pipelineTemplate(kind), "Stage", "Number", "Follow-up date"]),
    ...deals.map((deal) => {
      const cash = cashValue(deal);
      return csvLine([
        deal.organizationName,
        ...(kind === "grant" ? [deal.title] : []),
        codes.get(pipelineSeasonId(deal) ?? "") ?? "",
        cash === null ? "" : formatOre(cash),
        kind === "grant" && deal.stage === "won" ? "Approved" : stageLabels[deal.stage],
        deal.dealNumber?.toString() ?? "",
        deal.followUpOn ?? "",
      ]);
    }),
  ].join("\r\n");
}

// Imports create leads only. Existing agreements and their workflows stay untouched.
export function importLeads(source: string, kind: OpportunityKind, data: PipelineData) {
  const { records, errors } = parseCsvRecords(source);
  if (errors.length) throw new Error(errors[0].message);
  const [header, ...rows] = records;
  if (!rows.length) throw new Error("Add at least one data row.");
  const columns = header.cells.map((s) => s.trim().toLowerCase());
  if (
    new Set(columns).size !== columns.length ||
    !pipelineTemplate(kind).every((c) => columns.includes(c.toLowerCase()))
  )
    throw new Error("Use the column names in the CSV template.");
  const key = (id: string, season: string, title: string) =>
    JSON.stringify([id, season, kind === "grant" ? title.trim().toLowerCase() : ""]);
  const existing = new Set(
    data.deals
      .filter((d) => (d.opportunityKind ?? "deal") === kind)
      .map((d) => key(d.organizationId, pipelineSeasonId(d) ?? "", d.title)),
  );
  return rows.map(({ cells, line }) => {
    if (cells.length !== columns.length) throw new Error(`Check the column count on line ${line}.`);
    const get = (column: string) => cells[columns.indexOf(column)].trim();
    const companies = data.organizations.filter(
      (c) => c.name.trim().toLowerCase() === get("company").toLowerCase(),
    );
    if (companies.length !== 1) throw new Error(`Choose a unique existing company on line ${line}.`);
    const company = companies[0];
    const season = data.seasons.find((s) => s.code.toLowerCase() === get("season").toLowerCase());
    if (!season) throw new Error(`Check the season on line ${line}.`);
    const title = kind === "deal" ? company.name : get("grant name");
    if (!title) throw new Error(`Enter a grant name on line ${line}.`);
    const identity = key(company.id, season.id, title);
    if (existing.has(identity))
      throw new Error(`Duplicate ${kind} for ${company.name} in ${season.code} on line ${line}.`);
    existing.add(identity);
    const value = parseNokToOre(get("value (nok)"));
    if (value !== null && value <= 0n)
      throw new Error(`Enter a positive value or leave it empty on line ${line}.`);
    const input: DealInput = {
      opportunityKind: kind,
      organizationId: company.id,
      title,
      stage: "lead",
      seasonId: season.id,
      ownerMemberId: null,
      sponsorLevel: null,
      probability: null,
      contactId: null,
      contactName: "",
      contactEmail: "",
      startsOn: null,
      endsOn: null,
      agreementLink: "",
      negotiationNotes: "",
      partnerNotes: "",
      contributions:
        value === null
          ? []
          : [
              {
                kind: "cash",
                seasonId: season.id,
                description: "",
                amountOre: value.toString(),
                invoiceDate: null,
              },
            ],
      deliverables: [],
    };
    return {
      input,
      summary: [company.name, season.code, value !== null ? formatNok(value) : ""]
        .filter(Boolean)
        .join(" · "),
    };
  });
}
