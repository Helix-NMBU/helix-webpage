import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@libs/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@libs/components/ui/dialog";
import { Input } from "@libs/components/ui/input";
import { Label } from "@libs/components/ui/label";
import { Skeleton } from "@libs/components/ui/skeleton";
import { useMemberLanguage } from "../../MemberPlatform/MemberLanguage";
import { useNotify } from "../../MemberPlatform/MemberNotifications";
import { ProjectRequestError } from "../../ProjectManagement/repository";
import { allowToastAction, Choice } from "../BomForms";
import { bomProjectRepository } from "../repository";
import { Deliveries } from "./Deliveries";
import type { SupplyAction, SupplyChange, SupplyView } from "./model";

type Target = {
  projectId: string; placementId: string; revisionId: string; unit: string;
  project: { pending: boolean; stale: boolean; refresh: () => void };
};

function SupplyDetails({ projectId, placementId, revisionId, unit: initialUnit, project }: Target) {
  const { t } = useMemberLanguage();
  const notify = useNotify();
  const navigate = useNavigate();
  const [request] = useState(bomProjectRepository);
  const [view, setView] = useState<SupplyView>();
  const [confirmed, setConfirmed] = useState({ revisionId, unit: initialUnit });
  const projectBlocked = useRef(false);
  // Toast callbacks can outlive the render that first presented them.
  useLayoutEffect(() => {
    projectBlocked.current = project.pending || project.stale;
  }, [project.pending, project.stale]);
  const [pending, setPending] = useState(true);
  const [stale, setStale] = useState(false);
  const saving = useRef(false);
  const generation = useRef(0);

  const run = useCallback(async (change?: SupplyChange) => {
    if (saving.current || (change && projectBlocked.current)) return;
    const current = ++generation.current;
    saving.current = !!change;
    setPending(true);
    try {
      const latest = await request.supply(projectId, placementId, change);
      if (current !== generation.current) return;
      setView(latest);
      setStale(false);
    } catch (error) {
      if (current !== generation.current) return;
      const status = error instanceof ProjectRequestError ? error.status : 0;
      const lost = [401, 403, 404].includes(status);
      const conflict = status === 409;
      if (lost) setView(undefined);
      if (status === 401) navigate("/login", { replace: true });
      if (conflict || !change) setStale(true);
      notify(t(change ? "Could not save supply" : "Could not load supply"),
        error instanceof ProjectRequestError ? t(error.message) : t("Please try again."), {
          variant: "error", href: null,
          ...(!lost && (conflict || !status || status >= 500) ? { action: {
            label: t(conflict ? "Reload saved version" : "Try again"),
            onClick: () => { if (current === generation.current) void run(conflict ? undefined : change); },
          } } : {}),
        });
    } finally {
      if (current === generation.current) {
        saving.current = false;
        setPending(false);
      }
    }
  }, [projectId, placementId, navigate, notify, request, t]);

  useEffect(() => { void run(); }, [run, revisionId, initialUnit]);

  useEffect(() => {
    const load = () => void run();
    window.addEventListener("focus", load);
    return () => {
      window.removeEventListener("focus", load);
      generation.current++;
      saving.current = false;
    };
  }, [run]);

  const heading = <DialogHeader className="pr-6">
    <DialogTitle>{t("Supply")}</DialogTitle>
    <DialogDescription>{view && view.label + " · "}{placementId.slice(0, 8)}</DialogDescription>
  </DialogHeader>;
  if (!view) return <>{heading}{pending ? <Skeleton className="h-24" /> :
    <Button variant="outline" onClick={() => void run()}>{t("Try again")}</Button>}</>;
  const { editor, required, committed, unit } = view;
  const changed = confirmed.revisionId !== view.revisionId || confirmed.unit !== unit;
  const busy = pending || project.pending;
  const blocked = busy || stale || project.stale;
  const invalidate = () => { if (!blocked) generation.current++; };
  const save = (action: SupplyAction) => {
    if (editor && !blocked && !changed) void run({ ...action, expected: editor.version });
  };
  return <>
    {heading}
    <dl className="grid grid-cols-2 gap-4 rounded-lg bg-muted p-3 tabular-nums">
      {[[t("Required"), required], [t("Committed"), committed],
        [t("Received"), view.received], [t("Outstanding"), view.outstanding]].map(([label, value]) =>
        <div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd>{value} {unit}</dd></div>)}
    </dl>
    {view.invalidated && <p className="text-sm text-muted-foreground">
      {t("The totals exclude invalid allocations and their receipts.")}
    </p>}
    {(stale || project.stale) && <Button variant="outline" disabled={busy} onClick={() => {
      if (project.stale) project.refresh();
      void run();
    }}>{t("Reload saved version")}</Button>}
    {editor && changed && <>
      <p>{t("The revision or unit changed. Check the placement before continuing.")}</p>
      <Button disabled={blocked} onClick={() => setConfirmed({ revisionId: view.revisionId, unit })}>
        {t("Confirm revision and unit")}
      </Button>
    </>}
    {editor && !changed && <fieldset disabled={blocked} className="min-w-0 space-y-4" aria-busy={busy}>
      <SupplyForm key={editor.allocations.filter(a => a.lineId).map(a => a.id + ":" + a.quantity).join("/")}
        editor={editor} remaining={required - committed} invalidate={invalidate} save={save} />
      <Deliveries editor={editor} remaining={required - committed} invalidate={invalidate} save={save} />
    </fieldset>}
  </>;
}

function SupplyForm({ editor, remaining, save, invalidate }: {
  editor: NonNullable<SupplyView["editor"]>; remaining: number;
  save: (action: SupplyAction) => void; invalidate: () => void;
}) {
  const { t } = useMemberLanguage();
  const [selected, setSelected] = useState("");
  const [lineId, setLineId] = useState("");
  const [quantity, setQuantity] = useState("");
  const { binding, entries, lines, allocations, usable } = editor;
  const entry = entries.find(e => e.id === (binding?.entryId ?? selected));
  if (!binding) return entries.length ? <>
    <Choice label="Approved budget entry" options={entries.map(e => ({ value: e.id, label: e.label }))}
      value={selected} onChange={value => { invalidate(); setSelected(value); }} />
    <Button disabled={!entry} onClick={() => entry && save({ action: "bind", entryId: entry.id, approval: entry.approval })}>
      {t("Link budget entry")}
    </Button>
  </> : <p className="text-muted-foreground">{t("No approved budget entries are available.")}</p>;
  const available = lines.filter(line => line.entryId === binding.entryId && line.available > 0 &&
    !allocations.some(a => a.lineId === line.id && !a.valid));
  const chosen = available.find(l => l.id === lineId);
  const increasing = chosen && allocations.some(a => a.lineId === chosen.id);
  const limit = Math.min(remaining, chosen?.available ?? 0);
  return <>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p>{usable ? entry?.label : t("This link no longer matches the placement or approved budget.")}</p>
      {!allocations.some(a => a.valid && a.lineId) && <Button variant="outline" size="sm" onClick={() => save({ action: "unbind" })}>
        {t("Unlink budget entry")}
      </Button>}
    </div>
    {usable && entry && remaining > 0 && (available.length ? <form className="grid min-w-0 gap-4"
      onSubmit={event => {
        event.preventDefault();
        if (chosen) save({ action: "allocate", entryId: entry.id, approval: entry.approval, lineId, quantity: Number(quantity) });
      }}>
      <Choice label="Purchase line" options={available.map(l => ({ value: l.id,
        label: l.label + " · " + t("{count} available", { count: l.available }) }))}
        value={chosen?.id ?? ""} onChange={value => { invalidate(); setLineId(value); setQuantity(""); }} />
      <div className="flex items-end gap-3">
        <Label className="grid min-w-0 flex-1 gap-2">{t(increasing ? "Additional quantity" : "Quantity")}
          <Input type="number" min="1" required max={limit} disabled={!chosen} value={chosen ? quantity : ""}
            onChange={event => { invalidate(); setQuantity(event.target.value); }} />
        </Label>
        <Button type="submit" disabled={!chosen || !quantity}>{t(increasing ? "Increase allocation" : "Allocate")}</Button>
      </div>
    </form> : <p className="text-muted-foreground">{t("No matching purchase lines are available.")}</p>)}
  </>;
}

export function SupplyDialog({ label, ...target }: Target & { label: string }) {
  const { t } = useMemberLanguage();
  const id = target.placementId.slice(0, 8);
  return <Dialog>
    <DialogTrigger asChild>
      <Button size="sm" variant="outline" disabled={target.project.pending || target.project.stale} aria-label={t("Supply · {name} · {id}", { name: label, id })}>
        {t("Supply")}
      </Button>
    </DialogTrigger>
    <DialogContent data-bom-dialog="" onInteractOutside={allowToastAction} closeLabel={t("Close")}
      className="max-h-[92dvh] grid-cols-1 overflow-y-auto [overflow-wrap:anywhere]">
      <SupplyDetails key={target.projectId + "/" + target.placementId} {...target} />
    </DialogContent>
  </Dialog>;
}
