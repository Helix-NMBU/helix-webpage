import { useState } from "react";
import { Link } from "react-router-dom";
import { Badge } from "@libs/components/ui/badge";
import { Collapsible, CollapsibleContent } from "@libs/components/ui/collapsible";
import { Input } from "@libs/components/ui/input";
import { Skeleton } from "@libs/components/ui/skeleton";
import { GroupHeading } from "../Bom/GroupHeading";
import { dateLabel } from "../MemberPlatform/dates";
import { financingEntryTotals, financingGroups, FINANCING_SOURCES, type FinancingEntry, type FinancingSource, type IncomeStatus } from "./financing-income-model";
import { INCOME_CATEGORIES, INCOME_METHODS, type IncomeReceipt } from "./income-receipts";
import { IncomeReceiptActions, incomeHeadingId } from "./IncomeReceiptActions";
import { canonicalNokOre, projectBudgetMoney } from "./project-budget-diff";
import { RegisterIncomeDialog } from "./RegisterIncomeDialog";
import type { FinancingView } from "./types";

const labels: Record<IncomeStatus, string> = {
  received: "Received",
  waiting_on_payment: "Invoice sent",
  invoice_not_sent: "Ready to invoice",
  awaiting_payment: "Awaiting payment",
  needs_review: "Needs review",
};

const statusColors: Partial<Record<IncomeStatus, string>> = {
  received: "bg-[var(--success)] text-[var(--success-foreground)]",
  waiting_on_payment: "bg-[var(--warning)] text-[var(--warning-foreground)]",
  awaiting_payment: "bg-[var(--warning)] text-[var(--warning-foreground)]",
  needs_review: "bg-[var(--warning)] text-[var(--warning-foreground)]",
};

function entryDetail({ sourceName, receipt }: FinancingEntry) {
  if (!receipt) return sourceName;
  return [
    receipt.category === "donations" ? INCOME_CATEGORIES.donations : null, INCOME_METHODS[receipt.method],
    receipt.reference && `ID ${receipt.reference}`, receipt.voidReason,
  ].filter(Boolean).join(" · ");
}

function groupDetail(entries: readonly FinancingEntry[]) {
  const { receivedNok, outstandingNok } = financingEntryTotals(entries);
  return [
    canonicalNokOre(receivedNok) > 0n && `${projectBudgetMoney(receivedNok)} received`,
    canonicalNokOre(outstandingNok) > 0n && `${projectBudgetMoney(outstandingNok)} outstanding`,
  ].filter(Boolean).join(" · ");
}

function EntryRow({ entry, seasonCode }: { entry: FinancingEntry; seasonCode?: string }) {
  const { receipt } = entry;
  const voided = receipt !== null && receipt.voidReason !== null;
  const detail = entryDetail(entry);
  return <li className="flex min-h-11 flex-wrap items-center gap-x-4 gap-y-1 px-3 py-1.5 text-sm sm:flex-nowrap">
    <div className="min-w-0 flex-1 basis-48">
      <h4 id={receipt ? incomeHeadingId(receipt) : undefined} tabIndex={receipt ? -1 : undefined} className={`break-words font-medium ${voided ? "text-muted-foreground" : ""}`}>
        {entry.dealId
          ? <Link className="hover:underline focus-visible:underline" to={`/partner-deals?deal=${encodeURIComponent(entry.dealId)}`}>{entry.title}</Link>
          : entry.title}
      </h4>
      {detail && <p className="break-words text-xs text-muted-foreground">{detail}</p>}
    </div>
    <span className="w-24 shrink-0 text-xs text-muted-foreground">{entry.receivedDate && <time dateTime={entry.receivedDate}>{dateLabel(entry.receivedDate)}</time>}</span>
    <span className="w-32 shrink-0">{voided ? <Badge variant="outline">Voided</Badge> : <Badge variant="secondary" className={statusColors[entry.status]}>{labels[entry.status]}</Badge>}</span>
    <span className={`w-32 shrink-0 text-right tabular-nums ${voided ? "text-muted-foreground line-through" : ""}`}>{projectBudgetMoney(entry.amountNok)}</span>
    <span className="flex w-8 shrink-0 justify-end">{receipt && seasonCode && !voided && <IncomeReceiptActions receipt={receipt} seasonCode={seasonCode} />}</span>
  </li>;
}

/** Everything the season earns, grouped by where the money comes from. */
export function FinancingIncome({ financing, receipts, seasonCode }: {
  financing: FinancingView | null;
  /** Registered payments and their season, only for members who may register income. */
  receipts?: IncomeReceipt[];
  seasonCode?: string;
}) {
  const [search, setSearch] = useState("");
  const [closed, setClosed] = useState<ReadonlySet<FinancingSource>>(new Set());
  const query = search.trim().toLowerCase();
  const all = financing ? financingGroups(financing, receipts) : [];
  const matches = (entry: FinancingEntry, source: FinancingSource) => [
    FINANCING_SOURCES[source], entry.title, entryDetail(entry), entry.receivedDate, labels[entry.status],
  ].some(value => value?.toLowerCase().includes(query));
  const groups = all.map(group => ({ ...group, entries: group.entries.filter(entry => matches(entry, group.source)) }))
    .filter(group => group.entries.length > 0 || (!query && group.source !== "other"));
  const registered = receipts ? null : financing?.incomeReceipts?.receivedNok;

  return <section aria-labelledby="financing-income-title" className="space-y-3">
    <div className="flex flex-wrap items-center gap-2">
      <h2 id="financing-income-title" className="mr-auto text-xl font-medium">Financing</h2>
      {all.some(group => group.entries.length > 0) && <Input type="search" aria-label="Search financing" placeholder="Search financing…" value={search}
        onChange={event => { setSearch(event.target.value); setClosed(new Set()); }} className="w-full sm:w-56" />}
      {receipts && seasonCode && <RegisterIncomeDialog seasonCode={seasonCode} />}
    </div>
    {!financing ? <Skeleton aria-label="Loading financing entries" className="h-48 rounded-xl" />
      : !groups.length ? <p className="text-sm text-muted-foreground">No income matches your search.</p>
      : <div className="overflow-hidden rounded-xl border bg-card">
        {groups.map(({ source, entries }) => <Collapsible key={source} open={!closed.has(source)} className="border-b last:border-b-0"
          onOpenChange={open => setClosed(current => { const next = new Set(current); if (open) next.delete(source); else next.add(source); return next; })}>
          <h3><GroupHeading bar title={FINANCING_SOURCES[source]} count={entries.filter(entry => !entry.receipt || entry.receipt.voidReason === null).length} detail={groupDetail(entries)} /></h3>
          <CollapsibleContent>
            {entries.length > 0 ? <ul className="divide-y" aria-label={FINANCING_SOURCES[source]}>{entries.map(entry => <EntryRow key={entry.id} entry={entry} seasonCode={seasonCode} />)}</ul>
              : <p className="px-3 py-2 text-xs text-muted-foreground">None yet</p>}
          </CollapsibleContent>
        </Collapsible>)}
        {registered && canonicalNokOre(registered) > 0n && !query && <p className="flex justify-between gap-4 border-t px-3 py-2 text-sm"><span>Other registered payments</span><span className="tabular-nums">{projectBudgetMoney(registered)}</span></p>}
      </div>}
  </section>;
}
