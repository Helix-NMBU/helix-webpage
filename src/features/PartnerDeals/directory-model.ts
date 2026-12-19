import { formatOreNb } from "../Finance/money";
import {
  sponsorLevelLabels,
  type Deal,
  type DealContact,
  type Organization,
  type PipelineData,
} from "./types";
export type Kind = "company" | "contact";
export type Entry = { company: Organization; contact?: DealContact; people: DealContact[]; deals: Deal[] };
export const displayName = (row: Entry) =>
  row.contact ? row.contact.name || row.contact.email : row.company.name;
export const recordId = (row: Entry) => row.contact?.id ?? row.company.id;
export const dealUrl = (deal: Deal) =>
  (deal.stage === "won" ? "/partner-deals" : "/sponsor-pipeline") + "?deal=" + encodeURIComponent(deal.id);
export const recordUrl = (type: Kind, id: string) =>
  (type === "contact" ? "/contacts" : "/companies") + "?record=" + encodeURIComponent(id);
export const money = (value: bigint) => "NOK " + formatOreNb(value).replace(/,00$/, "");

function groupBy<T>(items: T[], key: (item: T) => string | null | undefined) {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const id = key(item);
    if (!id) continue;
    const group = groups.get(id) ?? [];
    group.push(item);
    groups.set(id, group);
  }
  return groups;
}
// A reviewed change of company may leave earlier funding with its original sponsor.
// Link both companies to the agreement, attributing each amount only once.
function dealsByCompany(deals: Deal[]) {
  const groups = groupBy(deals, (d) => d.organizationId);
  for (const deal of deals) {
    if (deal.stage !== "won") continue;
    const funders = new Set(
      deal.contributions.filter((c) => !c.retiredAt).map((c) => c.fundingOrganizationId),
    );
    for (const id of funders) {
      if (!id || id === deal.organizationId) continue;
      const group = groups.get(id) ?? [];
      group.push(deal);
      groups.set(id, group);
    }
  }
  return groups;
}
export function entries(data: PipelineData, kind: Kind) {
  const people = groupBy(data.contacts ?? [], (c) => c.organizationId);
  const deals = kind === "company" ? dealsByCompany(data.deals) : groupBy(data.deals, (d) => d.contactId);
  const rows: Entry[] = [];
  for (const company of data.organizations) {
    const team = people.get(company.id) ?? [];
    if (kind === "company") rows.push({ company, people: team, deals: deals.get(company.id) ?? [] });
    else
      for (const contact of team)
        rows.push({ company, contact, people: [], deals: deals.get(contact.id) ?? [] });
  }
  return rows;
}

export const openDeal = (deal: Deal) => !deal.cancelledAt && deal.stage !== "lost" && deal.stage !== "won";
export function dealSeasons(deal: Deal) {
  const ids = new Set(deal.contributions.filter((c) => !c.retiredAt).map((c) => c.seasonId));
  if (!ids.size && deal.seasonId) ids.add(deal.seasonId);
  return ids;
}

// Attribute each contribution only to its own season, even on a multi-year agreement.
export function sponsorship(row: Entry, season?: string) {
  const seasons = new Set<string>(),
    levels = new Set<string>();
  let cash = 0n,
    inKind = 0n,
    unvalued = false,
    count = 0;
  for (const deal of row.deals) {
    if (deal.stage !== "won" || deal.cancelledAt || deal.opportunityKind === "grant") continue;
    const contributions = deal.contributions.filter(
      (c) => !c.retiredAt && (c.fundingOrganizationId ?? deal.organizationId) === row.company.id,
    );
    if (deal.contributions.length && !contributions.length) continue;
    const ids = dealSeasons({ ...deal, contributions });
    if (season && !ids.has(season)) continue;
    count++;
    for (const id of ids) seasons.add(id);
    if (deal.sponsorLevel) levels.add(sponsorLevelLabels[deal.sponsorLevel] ?? deal.sponsorLevel);
    for (const c of contributions) {
      if (season && c.seasonId !== season) continue;
      if (c.amountOre == null) {
        unvalued = true;
        continue;
      }
      if (c.kind === "cash") cash += BigInt(c.amountOre);
      else inKind += BigInt(c.amountOre);
    }
  }
  return { cash, inKind, total: cash + inKind, unvalued, seasons, levels, count };
}
export function summarize(entry: Entry, season?: string) {
  const sponsor = sponsorship(entry, season);
  const upcoming = entry.deals
    .filter(openDeal)
    .flatMap((d) => (d.followUpOn ? [d.followUpOn] : []))
    .sort()[0];
  const status = sponsor.count
    ? "Sponsor"
    : entry.deals.some(openDeal)
      ? "In pipeline"
      : entry.deals.length
        ? "No open deals"
        : "No deals";
  return { ...entry, sponsor, status, upcoming };
}
export type Row = ReturnType<typeof summarize>;
export const columns = {
  status: "Sponsor status",
  seasons: "Seasons sponsored",
  levels: "Sponsor tier",
  cash: "Cash",
  inKind: "In-kind value",
  total: "Total value",
  domain: "Domain",
  description: "Description",
  team: "Contacts",
  company: "Company",
  email: "Email",
  phone: "Phone",
  jobTitle: "Job title",
  deals: "Linked deals",
  upcoming: "Next follow-up",
};
export type Column = keyof typeof columns;
export const companyColumns: Column[] = [
  "status",
  "seasons",
  "team",
  "deals",
  "domain",
  "levels",
  "cash",
  "inKind",
  "total",
  "upcoming",
  "description",
];
export const contactColumns: Column[] = ["company", "jobTitle", "email", "phone", "deals", "upcoming"];
export function compareRows(a: Row, b: Row, sort: string) {
  switch (sort) {
    case "value":
      return a.sponsor.total === b.sponsor.total ? 0 : a.sponsor.total > b.sponsor.total ? -1 : 1;
    case "company":
      return a.company.name.localeCompare(b.company.name);
    case "deals":
      return b.deals.length - a.deals.length;
    case "next":
      return (a.upcoming ?? "9999").localeCompare(b.upcoming ?? "9999");
    case "reverse":
      return displayName(b).localeCompare(displayName(a));
    default:
      return displayName(a).localeCompare(displayName(b));
  }
}
export function matches(row: Row, term: string, filter: string) {
  if (
    (filter === "linked" && !row.deals.length) ||
    (filter === "unlinked" && row.deals.length) ||
    (filter === "open" && !row.deals.some(openDeal)) ||
    (filter === "follow" && !row.upcoming) ||
    (filter === "no-phone" && row.contact?.phone) ||
    (filter === "no-title" && row.contact?.jobTitle) ||
    (filter === "no-team" && row.people.length)
  )
    return false;
  return (
    !term ||
    [
      displayName(row),
      row.company.name,
      row.company.domain,
      row.company.description,
      row.contact?.email,
      row.contact?.phone,
      row.contact?.jobTitle,
      ...row.people.flatMap((c) => [c.name, c.email]),
      ...row.deals.map((d) => d.title),
    ].some((s) => s?.toLowerCase().includes(term))
  );
}
