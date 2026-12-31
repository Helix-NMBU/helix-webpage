import { useState } from "react";
import { HistoryForm } from "../HistoryForm";
import { Input } from "@libs/components/ui/input";
import { Label } from "@libs/components/ui/label";
import type { SearchableOption } from "@libs/components/ui/searchable-select";
import { useMemberLanguage } from "../../MemberPlatform/MemberLanguage";
import { BomDialog, Choice } from "../BomForms";
import type { OpenedDialog } from "../RecordActions";
import { useBomSave } from "../useBomSave";
import type { StockAction, StockChange, StockView } from "./model";

export const movementLabels = {
  add: "Add existing stock",
  accept: "Accept delivery",
  move: "Move stock",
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
  opened?: OpenedDialog;
};

function MovementForm({ draft, view, options, placementId, busy, reload, save, close, setBusy }: Props & {
  close: () => void;
  setBusy: (busy: boolean) => void;
}) {
  const { t } = useMemberLanguage();
  const [id] = useState(() => crypto.randomUUID());
  const [target, setTarget] = useState(options?.length === 1 ? options[0].value : "");
  // Refreshes can move a serial to another placement, even while its dialog
  // remains mounted. Only advance this snapshot after explicit review.
  const current = {
    season: view.season, buildId: view.buildId, placementId,
    expectedVersion: view.version, expectedCount: view.movements.length,
  };
  const [reviewed, setReviewed] = useState(current);
  const { pending, submit, invalidate } = useBomSave(save, setBusy, close);
  const { action } = draft;
  const recorded = view.movements.some(m => m.id === id);
  const designChanged = reviewed.expectedVersion !== current.expectedVersion;
  const moved = reviewed.placementId !== current.placementId;
  const changed = designChanged || moved || reviewed.expectedCount !== current.expectedCount;
  const valid = !options || options.some(option => option.value === target);
  function saveDraft(data: FormData) {
    const time = String(data.get("time") || "");
    const date = time ? new Date(time) : new Date();
    const at = Number.isFinite(date.getTime()) ? date.toISOString() : "";
    const quantity = Number(data.get("quantity"));
    const location = String(data.get("location") ?? "");
    const serial = String(data.get("serial") ?? "");
    const change = { ...draft, ...reviewed, id, at, placementId: options ? target : reviewed.placementId!, quantity, location, serial };
    void submit(change);
  }
  return <HistoryForm busy={busy} pending={pending} recorded={recorded} valid={valid} changed={changed}
    reload={reload} onChange={invalidate} onSubmit={saveDraft}
    saveLabel={movementLabels[action]} destructive={action === "retire"}
    reviewLabel={moved ? "Use new placement" : "Use current details"}
    reviewMessage={moved && reviewed.placementId && placementId ? t("This component moved from {from} to {to}. Check the new placement before removing it.", {
      from: reviewed.placementId.slice(0, 8), to: placementId.slice(0, 8),
    }) : designChanged && options ? t("The design changed. Choose the placement again after reviewing.") :
      t("Inventory changed. Check the current details before continuing.")}
    review={() => {
      invalidate();
      if (designChanged) setTarget("");
      setReviewed(current);
    }}>
    {options && <Choice label="Placement" value={designChanged || reload ? "" : target} options={reload ? [] : options}
      onChange={value => { invalidate(); setTarget(value); }} />}
    {(action === "add" || action === "accept" || action === "move") && <Label className="grid gap-2">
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
  </HistoryForm>;
}

export function MovementDialog(props: Props) {
  const title = movementLabels[props.draft.action];
  return <BomDialog disabled={props.busy || !!props.reload} title={title} description={props.description} submitLabel={title} opened={props.opened} primary={props.draft.action === "add"}>
    {(close, setBusy) => <MovementForm {...props} close={close} setBusy={setBusy} />}
  </BomDialog>;
}
