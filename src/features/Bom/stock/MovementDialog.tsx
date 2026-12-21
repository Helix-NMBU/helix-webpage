import { useState } from "react";
import { Button } from "@libs/components/ui/button";
import { DialogClose, DialogFooter } from "@libs/components/ui/dialog";
import { Input } from "@libs/components/ui/input";
import { Label } from "@libs/components/ui/label";
import type { SearchableOption } from "@libs/components/ui/searchable-select";
import { useMemberLanguage } from "../../MemberPlatform/MemberLanguage";
import { BomDialog, Choice } from "../BomForms";
import { useBomSave } from "../useBomSave";
import type { StockAction, StockChange, StockView } from "./model";

export const movementLabels = {
  add: "Add existing stock",
  accept: "Accept delivery",
  consume: "Consume stock",
  register: "Register serial",
  install: "Install component",
  remove: "Remove component",
  retire: "Retire component",
};

export type StockControls = {
  view: StockView;
  save: (change: StockChange, retry: () => void) => Promise<boolean>;
  reload?: () => void;
  busy: boolean;
};

type Props = StockControls & {
  draft: StockAction;
  placementId?: string;
  options?: SearchableOption[];
  description: string;
};

function MovementForm({ draft, view, options, placementId, busy, reload, save, close, setBusy }: Props & {
  close: () => void;
  setBusy: (busy: boolean) => void;
}) {
  const { t } = useMemberLanguage();
  const [id] = useState(() => crypto.randomUUID());
  const [target, setTarget] = useState(placementId ?? (options?.length === 1 ? options[0].value : ""));
  const { pending, submit, invalidate } = useBomSave(save, setBusy, close);
  const { action } = draft;
  const recorded = view.movements.some(m => m.id === id);
  // Re-select a changed design explicitly rather than applying a stale draft to it.
  const [confirmed, setConfirmed] = useState(view.version);
  const valid = !options || (confirmed === view.version && options.some(option => option.value === target));
  return <form className="grid min-w-0 gap-4" onChange={invalidate} onSubmit={event => {
    event.preventDefault();
    if (!valid || pending || busy || recorded || reload) return;
    const data = new FormData(event.currentTarget);
    const time = String(data.get("time") || "");
    const date = time ? new Date(time) : new Date();
    const at = Number.isFinite(date.getTime()) ? date.toISOString() : "";
    const quantity = Number(data.get("quantity"));
    const location = String(data.get("location") ?? "");
    const serial = String(data.get("serial") ?? "");
    const change = { ...draft, id, at, season: view.season, buildId: view.buildId, expectedCount: view.movements.length,
      expectedVersion: view.version, placementId: options ? target : placementId!, quantity, location, serial };
    void submit(change);
  }}>
    <fieldset disabled={pending || busy || recorded} className="grid min-w-0 gap-4">
      {options && <Choice label="Placement" value={confirmed === view.version ? target : ""} options={options}
        onChange={value => { invalidate(); setTarget(value); setConfirmed(view.version); }} />}
      {(action === "add" || action === "accept") && <Label className="grid gap-2">
        {t("Storage location")}<Input name="location" maxLength={80} required autoComplete="off" />
      </Label>}
      {(action === "add" || action === "consume") && <Label className="grid gap-2">
        {t("Quantity")}<Input name="quantity" type="number" min="1" required defaultValue={1} />
      </Label>}
      {action === "register" && <Label className="grid gap-2">
        {t("Serial number")}<Input name="serial" maxLength={80} required autoComplete="off" />
      </Label>}
      <Label className="grid gap-2">
        {t("Movement time (leave blank for now)")}<Input className="min-w-0" type="datetime-local" name="time" step={1} />
      </Label>
      {action === "retire" && <p className="text-sm">{t("Retired components cannot be installed again.")}</p>}
    </fieldset>
    <DialogFooter>
      <DialogClose asChild><Button type="button" variant="outline" disabled={pending}>{t(recorded ? "Close" : "Cancel")}</Button></DialogClose>
      {reload ? <Button type="button" onClick={reload} disabled={busy}>{t("Reload saved version")}</Button> :
        !recorded && <Button type="submit" variant={action === "retire" ? "destructive" : "default"}
          disabled={!valid || pending || busy}>{t(movementLabels[action])}</Button>}
    </DialogFooter>
  </form>;
}

export function MovementDialog(props: Props) {
  const title = movementLabels[props.draft.action];
  return <BomDialog title={title} description={props.description} submitLabel={title} primary={props.draft.action === "add"}>
    {(close, setBusy) => <MovementForm {...props} close={close} setBusy={setBusy} />}
  </BomDialog>;
}
