import { useCallback, useEffect, useRef, useState } from "react";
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
import type { SupplyAction, SupplyChange, SupplyView } from "./model";

type Target = { projectId: string; placementId: string };

function SupplyDetails({ projectId, placementId }: Target) {
  const { t } = useMemberLanguage();
  const notify = useNotify();
  const navigate = useNavigate();
  const [request] = useState(bomProjectRepository);
  const [view, setView] = useState<SupplyView>();
  const [pending, setPending] = useState(true);
  const [stale, setStale] = useState(false);
  const saving = useRef(false);
  const generation = useRef(0);

  const run = useCallback(async (change?: SupplyChange) => {
    if (saving.current) return;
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
      if (conflict) setStale(true);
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

  useEffect(() => {
    const load = () => void run();
    load();
    window.addEventListener("focus", load);
    return () => {
      window.removeEventListener("focus", load);
      generation.current++;
      saving.current = false;
    };
  }, [run]);

  if (!view) return pending ? <Skeleton className="h-24" /> :
    <Button variant="outline" onClick={() => void run()}>{t("Try again")}</Button>;
  const { editor, required, committed, unit } = view;
  return <>
    <dl className="grid grid-cols-2 gap-4 rounded-lg bg-muted p-3 tabular-nums">
      {[[t("Required"), required], [t("Committed"), committed]].map(([label, value]) =>
        <div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd>{value} {unit}</dd></div>)}
    </dl>
    {stale && <Button variant="outline" disabled={pending} onClick={() => void run()}>{t("Reload saved version")}</Button>}
    {editor && <fieldset disabled={pending || stale} className="min-w-0 space-y-4" aria-busy={pending}>
      <SupplyForm editor={editor} remaining={required - committed} unit={unit}
        invalidate={() => { if (!pending) generation.current++; }}
        save={action => { if (!pending && !stale) void run({ ...action, expected: editor.version }); }} />
    </fieldset>}
  </>;
}

function SupplyForm({ editor, remaining, unit, save, invalidate }: {
  editor: NonNullable<SupplyView["editor"]>; remaining: number; unit: string;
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
    !allocations.some(a => a.lineId === line.id));
  const chosen = available.find(l => l.id === lineId);
  const limit = Math.min(remaining, chosen?.available ?? 0);
  return <>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p>{usable ? entry?.label : t("This link no longer matches the placement or approved budget.")}</p>
      {!allocations.length && <Button variant="outline" size="sm" onClick={() => save({ action: "unbind" })}>
        {t("Unlink budget entry")}
      </Button>}
    </div>
    {!!allocations.length && <ul className="divide-y border-y">
      {allocations.map(a => {
        const line = lines.find(l => l.id === a.lineId);
        const name = a.valid && line ? line.label : t("Invalid allocation") + " · " + a.id.slice(0, 8);
        return <li key={a.id} className="flex flex-wrap items-center gap-3 py-2">
          <span className="min-w-0 flex-1 basis-32">{name}</span>
          <span className="tabular-nums">{a.quantity} {unit}</span>
          <Button variant="outline" size="sm" aria-label={t("Release · {name}", { name })}
            onClick={() => save({ action: "release", id: a.id })}>{t("Release")}</Button>
        </li>;
      })}
    </ul>}
    {usable && entry && remaining > 0 && (available.length ? <form className="grid min-w-0 gap-4"
      onSubmit={event => {
        event.preventDefault();
        if (chosen) save({ action: "allocate", entryId: entry.id, approval: entry.approval, lineId, quantity: Number(quantity) });
      }}>
      <Choice label="Purchase line" options={available.map(l => ({ value: l.id,
        label: l.label + " · " + t("{count} available", { count: l.available }) }))}
        value={chosen?.id ?? ""} onChange={value => { invalidate(); setLineId(value); setQuantity(""); }} />
      <div className="flex items-end gap-3">
        <Label className="grid min-w-0 flex-1 gap-2">{t("Quantity")}
          <Input type="number" min="1" required max={limit} disabled={!chosen} value={chosen ? quantity : ""}
            onChange={event => { invalidate(); setQuantity(event.target.value); }} />
        </Label>
        <Button type="submit" disabled={!chosen || !quantity}>{t("Allocate")}</Button>
      </div>
    </form> : <p className="text-muted-foreground">{t("No matching purchase lines are available.")}</p>)}
  </>;
}

export function SupplyDialog({ projectId, placementId, label, disabled }: Target & { label: string; disabled: boolean }) {
  const { t } = useMemberLanguage();
  const id = placementId.slice(0, 8);
  return <Dialog>
    <DialogTrigger asChild>
      <Button size="sm" variant="outline" disabled={disabled} aria-label={t("Supply · {name} · {id}", { name: label, id })}>
        {t("Supply")}
      </Button>
    </DialogTrigger>
    <DialogContent data-bom-dialog="" onInteractOutside={allowToastAction} closeLabel={t("Close")}
      className="max-h-[92dvh] grid-cols-1 overflow-y-auto [overflow-wrap:anywhere]">
      <DialogHeader className="pr-6">
        <DialogTitle>{t("Supply")}</DialogTitle>
        <DialogDescription>{label} · {id}</DialogDescription>
      </DialogHeader>
      <SupplyDetails projectId={projectId} placementId={placementId} />
    </DialogContent>
  </Dialog>;
}
