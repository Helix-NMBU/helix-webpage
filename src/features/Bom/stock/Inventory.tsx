import { Button } from "@libs/components/ui/button";
import { Collapsible, CollapsibleContent } from "@libs/components/ui/collapsible";
import { Skeleton } from "@libs/components/ui/skeleton";
import { useMemberLanguage } from "../../MemberPlatform/MemberLanguage";
import { Count, GroupHeading } from "../GroupHeading";
import { RecordActions, type OpenedDialog, type RecordAction } from "../RecordActions";
import { canEditSubsystem, revisionLabel } from "../model";
import { MovementDialog, movementLabels, type StockControls } from "./MovementDialog";
import { stockState, type StockAction, type StockView } from "./model";
import { stockRepository } from "../repository";
import { useBuildHistory, type HistoryProps } from "../useBuildHistory";

const inventory = {
  repository: stockRepository,
  recorded: (view: StockView, id: string) => view.movements.some(m => m.id === id),
  saveError: "Could not save inventory",
  loadError: "Could not load inventory",
};

export function Inventory(props: HistoryProps) {
  const { bom, buildId, reloadBom } = props;
  const { t, language } = useMemberLanguage();
  const { view, busy, stale, obsolete, run } = useBuildHistory(props, inventory);
  const refresh = () => void run();
  if (!view) return busy ? <Skeleton className="h-32" /> :
    <Button variant="outline" onClick={obsolete ? reloadBom : refresh}>{t("Try again")}</Button>;
  const changed = view.season !== bom.season || view.version !== bom.version;
  const controls: StockControls = { view, busy, save: run, reload: changed ? reloadBom : stale ? refresh : undefined };
  const locked = busy || !!controls.reload;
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
  const move = (draft: StockAction, target: { placementId?: string; options?: typeof options; description: string }): RecordAction => ({
    id: draft.action, label: movementLabels[draft.action], destructive: draft.action === "retire",
    dialog: (opened: OpenedDialog) => <MovementDialog {...controls} {...target} draft={draft} opened={opened} />,
  });
  const serials = new Map(components.map(c => [c.id, c.serial]));

  return <section className="space-y-3 text-sm [overflow-wrap:anywhere]" aria-busy={busy} aria-label={t("Deliveries and serial numbers")}>
    <header className="flex min-h-8 flex-wrap items-center gap-2 pl-2">
      <h3 className="mr-auto flex items-baseline gap-2 font-medium">{t("Stock batches")} <Count value={batches.length} /></h3>
      {controls.reload && <Button variant="outline" size="sm" disabled={busy} onClick={controls.reload}>
        {t("Reload saved version")}
      </Button>}
      {!!options.length && <MovementDialog {...controls} options={options}
        draft={{ action: "add", quantity: 1, location: "" }} description={t("Choose a placement for stock already on hand.")} />}
    </header>
    {pending.length > 0 && <ul className="divide-y border-y">
      {pending.map(r => {
        const label = [names.get(r.revisionId), place(r.placementId), date.format(new Date(r.receivedAt)),
          r.quantity + " " + r.unit, r.id.slice(0, 8)].join(" · ");
        return <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-2 py-2">
          <span className="min-w-0 flex-1 basis-60">{label}</span>
          <MovementDialog {...controls} placementId={r.placementId} description={label}
            draft={{ action: "accept", receiptId: r.id, location: "" }} />
        </li>;
      })}
    </ul>}
    {!batches.length && <p className="py-10 text-center text-muted-foreground">{t("No stock recorded for this car.")}</p>}
    {batches.map(batch => {
      const units = components.filter(c => c.batchId === batch.id);
      const available = batch.remaining + units.filter(c => !c.placementId && !c.retired).length;
      const installed = units.filter(c => c.placementId).length;
      const name = names.get(batch.revisionId);
      const description = [name, batch.location, place(batch.placementId), batch.id.slice(0, 8),
        t("Unserialized") + " · " + batch.remaining + " " + batch.unit].join(" · ");
      const canEdit = editable.has(batch.placementId);
      const targets = options.filter(o => o.revisionId === batch.revisionId && o.unit === batch.unit);
      return <article key={batch.id} className="border-b pb-2">
        <div className="flex items-center gap-4 px-2 py-1">
          <div className="min-w-0 flex-1 space-y-0.5">
            <h4 className="font-medium">{name}</h4>
            <p className="text-xs text-muted-foreground">{batch.location} · {t("Batch {id}", { id: batch.id.slice(0, 8) })} · {place(batch.placementId)} · {date.format(new Date(batch.at))}</p>
          </div>
          <dl className="flex shrink-0 gap-5 text-right tabular-nums">
            {([["Available", available], ["Unserialized", batch.remaining], ["Installed", installed]] as const).map(([label, count]) =>
              <div key={label}><dt className="text-xs text-muted-foreground">{t(label)}</dt>
                <dd>{count} {batch.unit}</dd></div>)}
          </dl>
          {canEdit && available + installed > 0 && <RecordActions name={[name, batch.location, batch.id.slice(0, 8)].join(" · ")} disabled={locked} actions={[
            ...(batch.remaining > 0 ? [
              move({ action: "register", serial: "", batchId: batch.id }, { placementId: batch.placementId, description }),
              move({ action: "consume", quantity: 1, batchId: batch.id }, { placementId: batch.placementId, description }),
            ] : []),
            move({ action: "move", location: "", batchId: batch.id }, { placementId: batch.placementId, description }),
          ]} />}
        </div>
        {!!units.length && <Collapsible defaultOpen>
          <h5><GroupHeading title={t("Serial numbers")} count={units.length} /></h5>
          <CollapsibleContent><ul>
          {units.map(c => {
            const details = c.serial + " · " + description;
            const actions = !canEdit || c.retired ? [] : c.placementId ? !editable.has(c.placementId) ? [] : [
              move({ action: "remove", componentId: c.id }, { placementId: c.placementId,
                description: [c.serial, name, t("Installed"), place(c.placementId)].join(" · ") }),
            ] : [
              ...(targets.length ? [move({ action: "install", componentId: c.id }, { options: targets, description: details })] : []),
              move({ action: "retire", componentId: c.id }, { placementId: batch.placementId, description: details }),
            ];
            return <li key={c.id} className="flex items-center gap-2 rounded-md py-1 pr-2 pl-7 hover:bg-muted/50">
              <div className="mr-auto min-w-0">
                <p>{c.serial}</p>
                <p className="text-xs text-muted-foreground">{c.placementId ? t("Installed") + " · " + place(c.placementId)
                  : t(c.retired ? "Retired" : "Available")}</p>
              </div>
              {actions.length > 0 && <RecordActions name={c.serial} disabled={locked} actions={actions} />}
            </li>;
          })}
        </ul></CollapsibleContent>
        </Collapsible>}
      </article>;
    })}
    {!!view.movements.length && <Collapsible>
      <GroupHeading title={t("Movement history")} count={view.movements.length} />
      <CollapsibleContent>
        <ol className="divide-y pl-7">
          {[...view.movements].reverse().sort((a, b) => b.at.localeCompare(a.at)).map(m => <li key={m.id} className="space-y-0.5 py-2 pr-2">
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
