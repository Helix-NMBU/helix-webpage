import type { ReactNode } from "react";
import { IconChevronRight, IconRefresh } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@libs/components/ui/collapsible";
import { Skeleton } from "@libs/components/ui/skeleton";
import { MemberIconButton } from "../../MemberPlatform/MemberIconButton";
import { useMemberLanguage } from "../../MemberPlatform/MemberLanguage";
import { canEditSubsystem, revisionLabel } from "../model";
import { MovementDialog, movementLabels, type StockControls } from "./MovementDialog";
import { stockState, type StockView } from "./model";
import { stockRepository } from "../repository";
import { useBuildHistory, type HistoryProps } from "../useBuildHistory";

const inventory = {
  repository: stockRepository,
  recorded: (view: StockView, id: string) => view.movements.some(m => m.id === id),
  saveError: "Could not save inventory",
  loadError: "Could not load inventory",
};

function SerialGroup({ count, children }: { count: number; children: ReactNode }) {
  const { t } = useMemberLanguage();
  return <Collapsible defaultOpen className="border-t pt-2">
    <h5>
      <CollapsibleTrigger asChild>
        <Button variant="ghost" size="sm" className="group w-full justify-start">
          <IconChevronRight aria-hidden="true" className="size-4 transition-transform group-aria-expanded:rotate-90" />
          {t("Serial numbers ({count})", { count })}
        </Button>
      </CollapsibleTrigger>
    </h5>
    <CollapsibleContent><ul className="divide-y">{children}</ul></CollapsibleContent>
  </Collapsible>;
}

export function Inventory(props: HistoryProps) {
  const { bom, buildId, reloadBom } = props;
  const { t, language } = useMemberLanguage();
  const { view, busy, stale, obsolete, run } = useBuildHistory(props, inventory);
  const refresh = () => void run();
  if (!view) return busy ? <Skeleton className="h-32" /> :
    <Button variant="outline" onClick={obsolete ? reloadBom : refresh}>{t("Try again")}</Button>;
  const changed = view.season !== bom.season || view.version !== bom.version;
  const controls: StockControls = { view, busy, save: run, reload: changed ? reloadBom : stale ? refresh : undefined };
  const { batches, components } = stockState(view.movements);
  const placements = bom.placements.filter(p => p.buildId === buildId);
  // The BOM and inventory reload independently. Either can revoke access
  // before the other responds, even without a design version change.
  const allowed = new Set(view.editableIds);
  const editable = new Set(placements.filter(p => allowed.has(p.id) && canEditSubsystem(bom, p.subsystemId)).map(p => p.id));
  const pending = changed ? [] : view.pending.filter(r => editable.has(r.placementId));
  const date = new Intl.DateTimeFormat(language === "nb" ? "nb-NO" : "en-GB", { dateStyle: "medium", timeStyle: "medium" });
  const names = new Map(bom.revisions.map(r => [r.id, revisionLabel(r)]));
  const placementIndex = new Map(placements.map(p => [p.id, p]));
  const place = (id: string) => {
    const placement = placementIndex.get(id);
    const subsystem = bom.subsystems.find(s => s.id === placement?.subsystemId);
    return [subsystem?.name, id.slice(0, 8)].filter(Boolean).join(" · ");
  };
  const options = placements.filter(p => editable.has(p.id)).map(p => ({
    value: p.id, revisionId: p.revisionId, unit: p.unit, label: [names.get(p.revisionId), p.unit, place(p.id)].join(" · "),
  }));
  const serials = new Map(components.map(c => [c.id, c.serial]));

  return <section className="space-y-4 pt-3 [overflow-wrap:anywhere]" aria-label={t("Inventory")}>
    <header className="flex flex-wrap items-center gap-2">
      <h3 className="mr-auto font-medium">{t("Stock batches ({count})", { count: batches.length })}</h3>
      {controls.reload && <Button variant="outline" size="sm" disabled={busy} onClick={controls.reload}>
        {t("Reload saved version")}
      </Button>}
      <MemberIconButton label="Refresh inventory" icon={IconRefresh} disabled={busy} onClick={refresh} />
      {!!options.length && <MovementDialog {...controls} options={options}
        draft={{ action: "add", quantity: 1, location: "" }} description={t("Choose a placement for stock already on hand.")} />}
    </header>
    {pending.length > 0 && <ul className="divide-y rounded-lg border px-4">
      {pending.map(r => {
        const label = [names.get(r.revisionId), place(r.placementId), date.format(new Date(r.receivedAt)),
          r.quantity + " " + r.unit, r.id.slice(0, 8)].join(" · ");
        return <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <span className="min-w-0 flex-1 basis-60">{label}</span>
          <MovementDialog {...controls} placementId={r.placementId} description={label}
            draft={{ action: "accept", receiptId: r.id, location: "" }} />
        </li>;
      })}
    </ul>}
    {!batches.length && <p className="py-6 text-center text-muted-foreground">{t("No stock recorded for this build.")}</p>}
    {batches.map(batch => {
      const units = components.filter(c => c.batchId === batch.id);
      const available = batch.remaining + units.filter(c => !c.placementId && !c.retired).length;
      const installed = units.filter(c => c.placementId).length;
      const name = names.get(batch.revisionId);
      const description = [name, batch.location, place(batch.placementId), batch.id.slice(0, 8),
        t("Unserialized") + " · " + batch.remaining + " " + batch.unit].join(" · ");
      const canEdit = editable.has(batch.placementId);
      const targets = options.filter(o => o.revisionId === batch.revisionId && o.unit === batch.unit);
      return <article key={batch.id} className="space-y-3 rounded-lg border p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h4 className="font-medium">{name}</h4>
            <p>{batch.location} · {t("Batch {id}", { id: batch.id.slice(0, 8) })}</p>
            <p className="text-xs text-muted-foreground">{place(batch.placementId)} · {date.format(new Date(batch.at))}</p>
          </div>
          <dl className="flex flex-wrap gap-5 tabular-nums">
            {([["Available", available], ["Unserialized", batch.remaining], ["Installed", installed]] as const).map(([label, count]) =>
              <div key={label}><dt className="text-xs text-muted-foreground">{t(label)}</dt>
                <dd className="font-medium">{count} {batch.unit}</dd></div>)}
          </dl>
        </div>
        {canEdit && batch.remaining > 0 && <div className="flex flex-wrap gap-2">
          <MovementDialog {...controls} placementId={batch.placementId} description={description}
            draft={{ action: "register", serial: "", batchId: batch.id }} />
          <MovementDialog {...controls} placementId={batch.placementId} description={description}
            draft={{ action: "consume", quantity: 1, batchId: batch.id }} />
        </div>}
        {!!units.length && <SerialGroup count={units.length}>
          {units.map(c => {
            const details = c.serial + " · " + description;
            return <li key={c.id} className="flex flex-wrap items-center gap-2 pt-3 pb-2 last:pb-0">
              <div className="mr-auto min-w-0">
                <p className="font-medium">{c.serial}</p>
                <p className="text-xs text-muted-foreground">{c.placementId ? t("Installed") + " · " + place(c.placementId)
                  : t(c.retired ? "Retired" : "Available")}</p>
              </div>
              {canEdit && !c.retired && (c.placementId ? editable.has(c.placementId) &&
                <MovementDialog {...controls} description={[c.serial, name, t("Installed"), place(c.placementId)].join(" · ")}
                  placementId={c.placementId}
                  draft={{ action: "remove", componentId: c.id }} /> : <>
                {!!targets.length && <MovementDialog {...controls} description={details} options={targets}
                  draft={{ action: "install", componentId: c.id }} />}
                <MovementDialog {...controls} description={details} placementId={batch.placementId}
                  draft={{ action: "retire", componentId: c.id }} />
              </>)}
            </li>;
          })}
        </SerialGroup>}
      </article>;
    })}
    {!!view.movements.length && <Collapsible>
      <CollapsibleTrigger asChild><Button size="sm" variant="outline">
        {t("Movement history ({count})", { count: view.movements.length })}
      </Button></CollapsibleTrigger>
      <CollapsibleContent>
        <ol className="divide-y py-2">
          {[...view.movements].reverse().sort((a, b) => b.at.localeCompare(a.at)).map(m => <li key={m.id} className="space-y-1 py-3">
            <time dateTime={m.at} className="text-xs text-muted-foreground">{date.format(new Date(m.at))}</time>
            <p>{[t(movementLabels[m.action]), names.get(m.revisionId), m.serial ?? serials.get(m.componentId ?? ""),
              m.quantity + " " + m.unit, m.location,
              m.subsystemName ?? t("Subsystem not recorded"), m.placementId.slice(0, 8),
              m.receiptId && t("Receipt {id}", { id: m.receiptId.slice(0, 8) }),
              !m.componentId && t("Batch {id}", { id: (m.batchId ?? m.id).slice(0, 8) })].filter(Boolean).join(" · ")}</p>
          </li>)}
        </ol>
      </CollapsibleContent>
    </Collapsible>}
  </section>;
}
