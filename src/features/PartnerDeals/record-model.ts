import { agreementUrl } from "./deal-presentation";
import { sponsorship, summarize, type Entry } from "./directory-model";
import { stageLabels, type Deal, type Season } from "./types";

function activityFor(deal: Deal) {
  const events: { deal: Deal; action: string; date?: string; memberId?: string | null }[] = [];
  const kind = deal.opportunityKind === "grant" ? "grant" : "deal";
  if (deal.createdAt) events.push({ deal, action: "Created " + kind, date: deal.createdAt });
  if (deal.wonAt)
    events.push({
      deal,
      action: "Confirmed " + kind + " as won",
      date: deal.wonAt,
      memberId: deal.wonByMemberId,
    });
  if (deal.cancelledAt) events.push({ deal, action: "Cancelled agreement", date: deal.cancelledAt });
  for (const item of deal.contributions) {
    if (item.invoiceDate && !item.retiredAt)
      events.push({ deal, action: "Invoice sent", date: item.invoiceDate });
  }
  if (!events.length) events.push({ deal, action: stageLabels[deal.stage] });
  return events;
}

export function recordModel(entry: Entry, seasons: Season[]) {
  const { people, contact, deals, company } = entry;
  const team = contact ? [contact] : people;
  const active = seasons.find((s) => s.status === "active");
  const current = active && sponsorship(entry, active.id);
  // Include open proposals in current value, but only signed sponsorships in lifetime totals.
  const values = deals.flatMap((deal) =>
    deal.cancelledAt || deal.stage === "lost" || deal.opportunityKind === "grant"
      ? []
      : deal.contributions.flatMap((c) =>
          active &&
          c.seasonId === active.id &&
          !c.retiredAt &&
          c.amountOre != null &&
          (c.fundingOrganizationId ?? deal.organizationId) === company.id
            ? [BigInt(c.amountOre)]
            : [],
        ),
  );
  const tasks = deals.flatMap((deal) => deal.tasks ?? []);
  const nextTask = tasks
    .filter((t) => t.canOpen && t.deadline && !["done", "cancelled"].includes(t.status))
    .sort((a, b) => a.deadline!.localeCompare(b.deadline!))[0];
  const files = deals.flatMap((deal) => {
    const href = agreementUrl(deal.agreementLink);
    return href ? [{ deal, href }] : [];
  });
  return {
    ...summarize(entry),
    team,
    emails: team.filter((person) => person.email),
    phones: team.filter((person) => person.phone),
    active,
    current,
    value: values.length ? values.reduce((a, b) => a + b) : null,
    tasks,
    nextTask,
    files,
    notes: deals.filter((d) => d.negotiationNotes?.trim() || d.commentCount),
    activity: deals
      .flatMap(activityFor)
      .sort((a, b) => Date.parse(b.date ?? "1970-01-01") - Date.parse(a.date ?? "1970-01-01")),
  };
}
export type RecordModel = ReturnType<typeof recordModel>;
export const mailLink = (email: string) => "mailto:" + encodeURIComponent(email).replace("%40", "@");
export const callLink = (phone: string) => "tel:" + phone.replace(/[^+0-9]/g, "");
