import { useRef, useState } from "react";
import { Button } from "@libs/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@libs/components/ui/dialog";
import { Label } from "@libs/components/ui/label";
import { Input } from "@libs/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@libs/components/ui/select";
import { useNotify } from "../../MemberPlatform/MemberNotifications";
import { allowToastAction, revisionLabel } from "../BomForms";
import { BomError } from "../model";
import type { BomRevision } from "../types";
import { focusSystemsHeading } from "../focus";
import { useWeightText } from "./copy";
import type { Mass, Weight } from "./model";
import { decimal, milligrams, type MassUnit } from "./rollup";

export type Editor = { trigger: HTMLButtonElement | null; revision: BomRevision; unit: string };

export function WeightEditor({ editor, saved, close, save, reload, pending }: {
  editor: Editor; saved?: Weight; close: () => void; reload?: () => void; pending: boolean;
  save: (mass: Mass, retry: () => void) => void;
}) {
  const t = useWeightText();
  const notify = useNotify();
  const [unit, setUnit] = useState<MassUnit>("g");
  const [targetEdit, setTarget] = useState<string>();
  const [measurementEdit, setMeasurement] = useState<string>();
  const target = targetEdit ?? decimal(saved?.targetMg ?? null, unit);
  const measurement = measurementEdit ?? decimal(saved?.measuredMg ?? null, unit);
  const form = useRef<HTMLFormElement>(null);
  const draft = useRef(0);
  function parse(action: (mass: Mass) => void) {
    try {
      action({ targetMg: milligrams(target, unit), measuredMg: milligrams(measurement, unit) });
    } catch (error) {
      if (!(error instanceof BomError)) throw error;
      notify(t("Check the weight fields."), t(error.message), { variant: "error", href: null });
    }
  }

  return <Dialog open onOpenChange={open => { if (!open && !pending) close(); }}>
    <DialogContent data-bom-dialog="" onInteractOutside={allowToastAction} showCloseButton={false}
      className="max-h-[92dvh] overflow-y-auto [overflow-wrap:anywhere]"
      onCloseAutoFocus={event => {
        event.preventDefault();
        if (editor.trigger?.isConnected) editor.trigger.focus();
        else focusSystemsHeading();
      }}>
      <DialogHeader>
        <DialogTitle>{t("Edit weight")}</DialogTitle>
        <DialogDescription>{revisionLabel(editor.revision)} · {t("Per {unit} for all uses of this revision in this car. Leave a field blank to clear it.", { unit: editor.unit })}</DialogDescription>
      </DialogHeader>
      <form ref={form} className="grid gap-4" onChange={() => { draft.current++; }} onSubmit={event => {
        event.preventDefault();
        if (!pending && !reload) parse(mass => {
          const submitted = ++draft.current;
          // The retry action belongs to this exact draft and version.
          const retry = () => {
            if (form.current?.isConnected && draft.current === submitted) save(mass, retry);
          };
          save(mass, retry);
        });
      }}>
        <div className="grid gap-3 sm:grid-cols-[1fr_1fr_6rem]">
          <Label className="grid gap-2">{t("Target weight")}<Input inputMode="decimal" maxLength={23} disabled={pending} value={target} onChange={event => setTarget(event.target.value)} /></Label>
          <Label className="grid gap-2">{t("Measured weight")}<Input inputMode="decimal" maxLength={23} disabled={pending} value={measurement} onChange={event => setMeasurement(event.target.value)} /></Label>
          <div className="grid gap-2">
            <Label htmlFor="mass-unit">{t("Mass unit")}</Label>
            <Select value={unit} disabled={pending} onValueChange={(next: MassUnit) => parse(mass => {
              draft.current++;
              if (targetEdit !== undefined) setTarget(decimal(mass.targetMg, next));
              if (measurementEdit !== undefined) setMeasurement(decimal(mass.measuredMg, next));
              setUnit(next);
            })}>
              <SelectTrigger id="mass-unit" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="g">g</SelectItem><SelectItem value="kg">kg</SelectItem></SelectContent>
            </Select>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          {t("Saved target")} · {saved?.targetMg == null ? t("Unknown") : decimal(saved.targetMg) + " g"}
          {" · "}{t("Saved measurement")} · {saved?.measuredMg == null ? t("Unknown") : decimal(saved.measuredMg) + " g"}
        </p>
        <DialogFooter>
          <DialogClose asChild><Button type="button" variant="outline" disabled={pending}>{t("Cancel")}</Button></DialogClose>
          {reload ? <Button type="button" disabled={pending} onClick={reload}>{t("Reload saved version")}</Button> :
            <Button type="submit" disabled={pending}>{t("Save changes")}</Button>}
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}
