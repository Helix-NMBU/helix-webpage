import { canonicalNokOre } from "./project-budget-diff";
import { formatOre } from "./money";
import type { IncomeCategory, IncomeReceipt } from "./income-receipts";
import type { FinancingView, FundingRecord, FundingType, WonIncomeRecord } from "./types";
export type IncomeStatus = "received" | "waiting_on_payment" | "invoice_not_sent" | "awaiting_payment" | "needs_review";
export type FinancingIncomeRow = { id: string; sourceName: string; title: string | null; amountNok: string; status: IncomeStatus; receivedDate: string | null; invoiceSentOn: string | null; plannedInvoiceDate: string | null; dealId: string | null; funding: FundingRecord | null; contribution: WonIncomeRecord | null };
export function financingIncomeRows(view: FinancingView): FinancingIncomeRow[] {
  const funding = new Map(view.funding.map(record=>[record.id,record]));
  const linked = new Set<string>();
  const rows: FinancingIncomeRow[] = [];
  for (const contribution of view.wonIncome ?? []) {
    const record = contribution.fundingId ? funding.get(contribution.fundingId) ?? null : null;
    if (record?.status === "deleted") continue;
    if (record && linked.has(record.id)) continue;
    if (record) linked.add(record.id);
    const received = record?.status === "received";
    rows.push({ id: `contribution:${contribution.contributionId}`, sourceName: contribution.sourceName, title: contribution.title, amountNok: received ? record!.amountNok : contribution.amountNok, status: received ? "received" : !record && contribution.mayBeReceived ? "needs_review" : contribution.opportunityKind === "grant" ? "awaiting_payment" : contribution.invoiceSent ? "waiting_on_payment" : "invoice_not_sent", receivedDate: received ? record!.receivedDate : null, invoiceSentOn: contribution.invoiceSent ? contribution.invoiceSentOn : null, plannedInvoiceDate: contribution.plannedInvoiceDate, dealId: contribution.dealId, funding: record, contribution });
  }
  for (const record of view.funding) if (record.status === "received" && !linked.has(record.id)) rows.push({ id: `funding:${record.id}`, sourceName: record.sourceName, title: null, amountNok: record.amountNok, status: "received", receivedDate: record.receivedDate, invoiceSentOn: null, plannedInvoiceDate: null, dealId: null, funding: record, contribution: null });
  const rank: Record<IncomeStatus,number> = { needs_review: 0, invoice_not_sent: 0, waiting_on_payment: 1, awaiting_payment: 1, received: 2 };
  return rows.sort((a,b)=>rank[a.status]-rank[b.status] || (b.receivedDate??"").localeCompare(a.receivedDate??"") || a.sourceName.localeCompare(b.sourceName));
}

/** Combines registered receipts with the deduplicated Financing table. Income that may already be received counts once Finance has reviewed it. */
export function seasonIncomeTotals(view: FinancingView) {
  let received = canonicalNokOre(view.incomeReceipts?.receivedNok ?? "0.00");
  let outstanding = 0n;
  for (const row of financingIncomeRows(view)) {
    const amount = canonicalNokOre(row.amountNok);
    if (row.status === "received") received += amount;
    else if (row.status !== "needs_review") outstanding += amount;
  }
  return {receivedNok: formatOre(received), outstandingNok: formatOre(outstanding), totalNok: formatOre(received + outstanding)};
}

export const FINANCING_SOURCES = { deals: "Deals", grants: "Grants", sales: "Sales", fees: "Member fees", other: "Other" } as const;
export type FinancingSource = keyof typeof FINANCING_SOURCES;
export type FinancingEntry = {
  id: string;
  title: string;
  sourceName: string | null;
  amountNok: string;
  status: IncomeStatus;
  receivedDate: string | null;
  dealId: string | null;
  receipt: IncomeReceipt | null;
};
export type FinancingGroup = { source: FinancingSource; entries: FinancingEntry[] };

const fundingSources: Record<FundingType, FinancingSource> = { sponsor_cash: "deals", grant: "grants", membership: "fees", other: "other" };
const receiptSources: Record<IncomeCategory, FinancingSource> = { sales: "sales", membership_dues: "fees", donations: "other", other_income: "other" };

/** Season income by where it comes from. Receipts are only included for members who may read the register. */
export function financingGroups(view: FinancingView, receipts: readonly IncomeReceipt[] = []): FinancingGroup[] {
  const entries: Record<FinancingSource, FinancingEntry[]> = { deals: [], grants: [], sales: [], fees: [], other: [] };
  for (const row of financingIncomeRows(view)) {
    const source = row.contribution ? row.contribution.opportunityKind === "grant" ? "grants" : "deals" : fundingSources[row.funding!.fundingType];
    const title = row.title || row.sourceName;
    entries[source].push({ id: row.id, title, sourceName: title === row.sourceName ? null : row.sourceName, amountNok: row.amountNok,
      status: row.status, receivedDate: row.receivedDate, dealId: row.dealId, receipt: null });
  }
  for (const receipt of [...receipts].sort((a, b) => Number(a.voidReason !== null) - Number(b.voidReason !== null))) {
    entries[receiptSources[receipt.category]].push({ id: `receipt:${receipt.id}`, title: receipt.source, sourceName: null, amountNok: receipt.amountNok,
      status: "received", receivedDate: receipt.receivedOn, dealId: null, receipt });
  }
  return (Object.keys(FINANCING_SOURCES) as FinancingSource[]).map(source => ({ source, entries: entries[source] }));
}

/** Voided payments and income that needs review stay in the list but do not count. */
export function financingEntryTotals(entries: readonly FinancingEntry[]) {
  let received = 0n, outstanding = 0n;
  for (const entry of entries) {
    if (entry.receipt && entry.receipt.voidReason !== null) continue;
    if (entry.status === "received") received += canonicalNokOre(entry.amountNok);
    else if (entry.status !== "needs_review") outstanding += canonicalNokOre(entry.amountNok);
  }
  return { receivedNok: formatOre(received), outstandingNok: formatOre(outstanding) };
}
