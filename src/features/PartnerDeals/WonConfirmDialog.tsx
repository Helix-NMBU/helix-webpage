import type { ReactNode } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@libs/components/ui/dialog";
import { formatNok } from "../Finance/money";
import { dateLabel } from "../MemberPlatform/dates";
import { RecordIcon } from "./RecordIcon";
import { WonBudgetReview } from "./WonBudgetReview";
import { dealCashOre } from "./deal-presentation";
import { sponsorLevelLabels, type Deal, type PipelineData } from "./types";

function Amount({ ore }: { ore: bigint }) {
  const [whole, fraction] = formatNok(ore).split(",");
  return <span className="tabular-nums">{whole}<span className="text-muted-foreground">,{fraction}</span></span>;
}

function Section({ title, count, children }: { title: string; count?: number; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <h3 className="mb-1.5 text-xs text-muted-foreground">
        {title}
        {count ? <span className="ml-1.5 tabular-nums">{count}</span> : null}
      </h3>
      <ul className="divide-y rounded-lg border">{children}</ul>
    </section>
  );
}

const rowClass = "flex min-h-9 items-center justify-between gap-4 px-3 py-1.5";

/** What confirming starts. A grant is paid out without an invoice. */
function outcome(deal: Deal, hasCash: boolean, hasDeliverables: boolean) {
  if (deal.opportunityKind === "grant") return "Finance follows up the payment. You can't move it back.";
  const next = hasCash && hasDeliverables ? "Finance handles the invoice and Marketing gets the deliverables."
    : hasCash ? "Finance handles the invoice."
      : hasDeliverables ? "Marketing gets the deliverables."
        : "";
  return `${next} You can't move it back.`.trim();
}

export function WonConfirmDialog({ deal, data, members, isNew, busy, onConfirm, onCancel, onReviewLatest, onReturnFocus }: {
  deal: Deal;
  data: PipelineData;
  members: { id: string; name: string }[];
  isNew: boolean;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  onReviewLatest: () => void;
  onReturnFocus: () => void;
}) {
  const grant = deal.opportunityKind === "grant";
  const contributions = deal.contributions.filter((item) => !item.retiredAt);
  const cash = contributions.filter((item) => item.kind === "cash");
  const inKind = contributions.filter((item) => item.kind !== "cash");
  const deliverables = deal.deliverables.filter((item) => !item.retiredAt);
  const season = (id: string | null | undefined) => data.seasons.find((item) => item.id === id)?.code;
  const seasons = [...new Set((contributions.length ? contributions.map((item) => item.seasonId) : [deal.seasonId]).map(season))].filter(Boolean);
  const details = [
    grant ? deal.organizationName : null,
    seasons.join(", "),
    !grant && deal.sponsorLevel ? sponsorLevelLabels[deal.sponsorLevel] : null,
  ].filter(Boolean).join(" · ");
  const owner = (id: string) => members.find((item) => item.id === id)?.name ?? "Member not available";
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onCancel(); }}>
      <DialogContent
        className="flex max-h-[85vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg"
        onCloseAutoFocus={(event) => { event.preventDefault(); onReturnFocus(); }}
      >
        <DialogHeader className="gap-1.5 px-5 pt-5 pr-12">
          <DialogTitle>{grant ? "Confirm grant as approved" : "Confirm deal as won"}</DialogTitle>
          <DialogDescription>{outcome(deal, cash.length > 0, deliverables.length > 0)}</DialogDescription>
        </DialogHeader>
        <WonBudgetReview
          key={`${deal.id}:${deal.revision}`}
          deal={deal}
          isNew={isNew}
          busy={busy}
          onConfirm={onConfirm}
          onCancel={onCancel}
          onReviewLatest={onReviewLatest}
        >
          <div className="flex items-center gap-3 rounded-lg bg-muted/50 p-3">
            <RecordIcon
              size="card"
              id={deal.organizationId}
              name={deal.organizationName}
              domain={data.organizations.find((item) => item.id === deal.organizationId)?.domain}
            />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">
                {grant ? deal.title : deal.organizationName}
                {deal.dealNumber ? <span className="ml-1.5 font-normal text-muted-foreground tabular-nums">#{deal.dealNumber}</span> : null}
              </p>
              {details && <p className="truncate text-xs text-muted-foreground">{details}</p>}
            </div>
            <p className="shrink-0 text-lg font-medium">
              {cash.length ? <Amount ore={dealCashOre(deal)} /> : <span className="text-sm font-normal text-muted-foreground">No cash</span>}
            </p>
          </div>
          {cash.length > 1 && (
            <Section title="Cash by season">
              {cash.map((item, index) => (
                <li key={item.id ?? index} className={rowClass}>
                  <span>{season(item.seasonId) ?? "No season"}</span>
                  {item.amountOre ? <Amount ore={BigInt(item.amountOre)} /> : <span className="text-muted-foreground">No amount</span>}
                </li>
              ))}
            </Section>
          )}
          {inKind.length > 0 && (
            <Section title="Products and services" count={inKind.length}>
              {inKind.map((item, index) => (
                <li key={item.id ?? index} className={rowClass}>
                  <span className="min-w-0 break-words">{item.description || (item.kind === "product" ? "Product" : "Service")}</span>
                  <span className="shrink-0 text-muted-foreground">
                    {seasons.length > 1 && season(item.seasonId)}
                    {seasons.length > 1 && item.amountOre ? " · " : ""}
                    {item.amountOre ? formatNok(BigInt(item.amountOre)) : ""}
                  </span>
                </li>
              ))}
            </Section>
          )}
          {deliverables.length > 0 && (
            <Section title="Deliverables" count={deliverables.length}>
              {deliverables.map((item, index) => (
                <li key={item.id ?? index} className={rowClass}>
                  <span className="min-w-0 break-words">{item.title}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {[item.ownerMemberId ? owner(item.ownerMemberId) : "", item.dueDate ? dateLabel(item.dueDate) : ""].filter(Boolean).join(" · ")}
                  </span>
                </li>
              ))}
            </Section>
          )}
        </WonBudgetReview>
      </DialogContent>
    </Dialog>
  );
}
