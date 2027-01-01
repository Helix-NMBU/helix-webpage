import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Button } from "@libs/components/ui/button";
import { Checkbox } from "@libs/components/ui/checkbox";
import { DialogFooter } from "@libs/components/ui/dialog";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import { dealBudgetLinksRepository } from "./deal-budget-links-repository";
import type { DealBudgetLinks, DealBudgetLinksRepository } from "./deal-budget-links-types";
import type { Deal } from "./types";

export function WonBudgetReview({
  deal, isNew, busy, onConfirm, onCancel, onReviewLatest, children, repository: provided,
}: {
  deal: Deal;
  isNew: boolean;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  onReviewLatest: () => void;
  children: ReactNode;
  repository?: DealBudgetLinksRepository;
}) {
  const repository = useMemo(() => provided ?? dealBudgetLinksRepository(), [provided]);
  const [review, setReview] = useState<DealBudgetLinks | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [reload, setReload] = useState(0);
  const notify = useNotify();
  const reviewLatest = useRef(onReviewLatest);
  reviewLatest.current = onReviewLatest;
  useEffect(() => {
    let active = true;
    setReview(null);
    setAcknowledged(false);
    if (isNew) return;
    void repository.load(deal.id).then((next) => {
      if (!active) return;
      if (next.dealId !== deal.id || next.dealRevision !== deal.revision) {
        notify("Card changed", "Review the latest card and budget links before confirming.", {
          variant: "warning", href: null,
          action: { label: "Review latest", onClick: () => reviewLatest.current() },
        });
        return;
      }
      setReview(next);
    }).catch((error: unknown) => {
      if (!active) return;
      notify("Could not review budget links", error instanceof Error ? error.message : "Please try again.", {
        variant: "error", href: null,
        action: { label: "Retry", onClick: () => setReload((value) => value + 1) },
      });
    });
    const stop = repository.watchSession?.(() => {
      active = false;
      setReview(null);
      setAcknowledged(false);
    });
    return () => { active = false; stop?.(); };
  }, [repository, deal.id, deal.revision, isNew, reload, notify]);
  const entries = review?.entries.filter((entry) => entry.selected) ?? [];
  const ready = isNew || review?.dealRevision === deal.revision;
  const grant = deal.opportunityKind === "grant";
  return <>
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
      {children}
      {entries.length > 0 && <section aria-label="Budget priority lock">
        <h3 className="text-sm font-medium">Lock {entries.length} linked budget {entries.length === 1 ? "entry" : "entries"} at P0</h3>
        <p className="mt-0.5 text-xs text-muted-foreground">Their links cannot be removed afterward.{!review?.locked && " Cancel to change them first."}</p>
        <div className="mt-2 rounded-lg border">
          <ul className="max-h-40 divide-y overflow-y-auto">
            {entries.map((entry) => <li key={entry.entryId} className="flex items-center justify-between gap-4 px-3 py-1.5">
              <span className="min-w-0">{entry.description}<span className="block truncate text-xs text-muted-foreground">{entry.projectName} · {entry.departmentName}</span></span>
              <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{entry.priority === "P0" ? "P0" : `${entry.priority} → P0`}</span>
            </li>)}
          </ul>
          <label className="flex cursor-pointer items-center gap-2.5 border-t bg-muted/50 px-3 py-2">
            <Checkbox checked={acknowledged} disabled={busy} onCheckedChange={(value) => setAcknowledged(value === true)} />
            <span>Lock these entries at P0</span>
          </label>
        </div>
      </section>}
    </div>
    <DialogFooter className="border-t px-5 py-3">
      <Button variant="outline" disabled={busy} onClick={onCancel}>Cancel</Button>
      <Button disabled={busy || !ready || (entries.length > 0 && !acknowledged)} onClick={() => { if (ready && (!entries.length || acknowledged)) onConfirm(); }}>
        {grant ? "Confirm approved" : "Confirm won"}
      </Button>
    </DialogFooter>
  </>;
}
