import { formatOreNb } from "../Finance/money";
import { confidenceLabels, dealConfidence } from "./confidence";
import type { Deal, PipelineData } from "./types";

export function cashValue(deal: Deal): bigint | null {
  return deal.contributions.reduce<bigint | null>((total, item) =>
    item.kind === "cash" && !item.retiredAt && item.amountOre != null
      ? (total ?? 0n) + BigInt(item.amountOre)
      : total, null);
}

export function dealCashOre(deal: Deal): bigint {
  return cashValue(deal) ?? 0n;
}

export function pipelineSeasonId(deal: Deal) {
  return deal.seasonId || deal.contributions.find(c => !c.retiredAt)?.seasonId;
}

export function dealPresentation(deal: Deal, data: PipelineData, members: { id: string; name: string }[]) {
  const contributions = deal.contributions.filter(item => !(item as { retiredAt?: string | null }).retiredAt);
  const cash = contributions.filter(item => item.kind === "cash" && item.amountOre !== null);
  const inKind = deal.opportunityKind === "grant" ? [] : contributions.filter(item => item.kind !== "cash");
  const valued = inKind.filter(item => item.amountOre !== null);
  const money = (items: typeof contributions) => `NOK ${formatOreNb(items.reduce((sum, item) => sum + BigInt(item.amountOre ?? "0"), 0n))}`;
  const seasons = [...new Set([deal.seasonId, ...contributions.map(item => item.seasonId)].filter(Boolean).map(id => data.seasons.find(season => season.id === id)?.code).filter(Boolean))];
  const confidence = dealConfidence(deal.probability);
  return {
    cash: cash.length ? `NOK ${formatOreNb(dealCashOre(deal))}` : null,
    inKind: valued.length ? money(valued) : null,
    unvalued: inKind.length - valued.length,
    owner: deal.ownerMemberId ? members.find(member => member.id === deal.ownerMemberId)?.name ?? "Member unavailable" : "Unassigned",
    seasons: seasons.join(", "),
    confidence: confidence ? confidenceLabels[confidence] : null,
  };
}

// Repeated companies and grant titles need distinct control names on the board.
export function dealLabel(deal: Pick<Deal, "opportunityKind" | "title" | "organizationName" | "dealNumber">) {
  const name = deal.opportunityKind === "grant" ? deal.title : deal.organizationName;
  return deal.dealNumber ? `${name} #${deal.dealNumber}` : deal.title;
}

export function agreementUrl(value: string) {
  try { const url = new URL(value); return ["https:", "http:"].includes(url.protocol) ? url.href : null; } catch { return null; }
}
