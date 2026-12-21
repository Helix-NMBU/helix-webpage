import { useRef, useState, type FormEvent } from "react";
import { IconX } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@libs/components/ui/dialog";
import { Input } from "@libs/components/ui/input";
import { Label } from "@libs/components/ui/label";
import { Switch } from "@libs/components/ui/switch";
import { MemberIconButton } from "../../MemberPlatform/MemberIconButton";
import { useMemberLanguage } from "../../MemberPlatform/MemberLanguage";
import { allowToastAction, Choice, revisionLabel } from "../BomForms";
import type { CostRow, InputLine, Operation, Report } from "./model";

export type Editor = { action: "create"; id: string; bomVersion: number } | { action: "freeze"; report: Report } | { action: "map"; report: Report; row: CostRow; path: string };

function Field({ name, label, value, numeric, limit = 120 }: {
  name: string; label: string; value?: string; numeric?: boolean; limit?: number;
}) {
  const { t } = useMemberLanguage();
  return <Label className="grid min-w-0 gap-1.5">{t(label)}
    <Input required name={name} defaultValue={value} maxLength={numeric ? 19 : limit}
      inputMode={numeric ? "decimal" : undefined} />
  </Label>;
}

function Line({ id, number, line, currency, remove }: {
  id: number; number: number; currency: string; line?: InputLine; remove?: () => void;
}) {
  const { t } = useMemberLanguage();
  return <fieldset className="grid min-w-0 gap-3 rounded-md border p-3">
    <div className="flex items-center justify-between">
      <span className="font-medium">{t("Input {number}", { number })}</span>
      {remove && <MemberIconButton label="Remove input {number}" values={{ number }} icon={IconX} onClick={remove} />}
    </div>
    <Field name={id + "-description"} label="Material, process or other input" value={line?.description} />
    <div className="grid grid-cols-2 gap-3">
      <Field name={id + "-amount"} label="Amount per item" numeric value={line?.amount} />
      <Field name={id + "-unit"} label="Input unit" limit={24} value={line?.unit} />
      <Field name={id + "-rate"} label="Cost per input unit" numeric value={line?.rate} />
      <Field name={id + "-currency"} label="Source currency" limit={3} value={line?.currency ?? currency} />
      <Field name={id + "-conversion"} label={t("{currency} per source currency unit", { currency })} numeric value={line?.conversion} />
      <Field name={id + "-factor"} label="kg CO₂e per input unit" numeric value={line?.factor} />
    </div>
    <Field name={id + "-evidence"} label="Evidence for rates, conversion and emissions" limit={500} value={line?.evidence} />
  </fieldset>;
}

export function ReportEditor({ editor, busy, close, save, conflict, reload, invalidate }: {
  editor: Editor; busy: boolean; close: () => void; save: (operation: Operation) => void; conflict?: "reload" | "discard"; reload: () => void; invalidate: () => void;
}) {
  const [trigger] = useState(() => document.activeElement);
  const { t } = useMemberLanguage();
  const entry = editor.action === "map" ? editor.row.mapping : null;
  const [included, setIncluded] = useState(entry?.included ?? true);
  const [classification, setClassification] = useState(entry?.included ? entry.classification : "");
  const [lines, setLines] = useState(() => entry?.included ? entry.lines.map((_, i) => i) : [0]);
  const nextLine = useRef(lines.length);
  const addInput = useRef<HTMLButtonElement>(null);
  function removeLine(id: number) {
    invalidate();
    setLines(lines.filter(n => n !== id));
    requestAnimationFrame(() => addInput.current?.focus());
  }
  const title = editor.action === "create" ? "New report" : editor.action === "map" ? "Review placement" : "Freeze report";
  const submitLabel = editor.action === "create" ? "Create report" : editor.action === "map" ? "Save placement" : "Confirm freeze";

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || conflict) return;
    const values = new FormData(event.currentTarget);
    const read = (key: string) => String(values.get(key) ?? "").trim();
    const amount = (key: string) => read(key).replace(",", ".");
    if (editor.action === "create") return save({ action: "create", settings: {
      event: read("event"), rules: read("rules"), currency: read("currency"), scope: read("scope"),
    } });
    if (editor.action === "freeze") return save({ action: "freeze", expectedCatalogVersion: editor.report.catalogVersion });
    save({ action: "map", expectedCatalogVersion: editor.report.catalogVersion, placementId: editor.row.placement.id, mapping: included ? {
      included, system: read("system"), assembly: read("assembly"), classification: classification === "make" ? "make" : "buy",
      lines: lines.map(id => ({
        description: read(id + "-description"), amount: amount(id + "-amount"), unit: read(id + "-unit"),
        rate: amount(id + "-rate"), currency: read(id + "-currency"), conversion: amount(id + "-conversion"),
        factor: amount(id + "-factor"), evidence: read(id + "-evidence"),
      })),
    } : { included, reason: read("reason") } });
  }

  return <Dialog open onOpenChange={value => { if (!value && !busy) close(); }}>
    <DialogContent data-bom-dialog="" showCloseButton={false} onInteractOutside={allowToastAction}
      onCloseAutoFocus={event => {
        event.preventDefault();
        const target = trigger instanceof HTMLElement && trigger.isConnected ? trigger : document.querySelector<HTMLButtonElement>("[data-export-costing]");
        target?.focus();
      }}
      className="max-h-[92dvh] overflow-y-auto [overflow-wrap:anywhere] sm:max-w-xl">
      <DialogHeader>
        <DialogTitle>{t(title)}</DialogTitle>
        <DialogDescription>
          {editor.action === "create" ? t("Specify the event rules and scope for this internal report.") :
            editor.action === "map" ? revisionLabel(editor.row.design) + " · " + editor.path + " · " + editor.row.quantity + " " + editor.row.placement.unit :
            t("Freeze {event} under {rules}? This permanently locks the report and its calculation inputs.", { event: editor.report.event, rules: editor.report.rules })}
        </DialogDescription>
      </DialogHeader>
      <form onSubmit={submit} onChange={invalidate}>
        <fieldset disabled={busy} className="grid min-w-0 gap-4">
          {editor.action === "create" && <>
            <Field name="event" label="Competition event" />
            <Field name="rules" label="Rule version" />
            <Field name="currency" label="Report currency (3 letters)" limit={3} />
            <Field name="scope" label="Reporting scope" limit={500} />
          </>}
          {editor.action === "freeze" && <p>{editor.report.cost} {editor.report.currency} · {editor.report.kgCO2e} kg CO₂e</p>}
          {editor.action === "map" && <>
            <Label className="flex justify-between">{t("Include in report")}<Switch checked={included} onCheckedChange={value => { invalidate(); setIncluded(value); }} /></Label>
            <fieldset hidden={included} disabled={included}>
              <Field name="reason" label="Reason for exclusion" limit={500} value={entry && !entry.included ? entry.reason : ""} />
            </fieldset>
            <fieldset disabled={!included} className={included ? "grid min-w-0 gap-4" : "hidden"}>
              <div className="grid grid-cols-2 gap-3">
                <Field name="system" label="Event system" value={entry?.included ? entry.system : ""} />
                <Field name="assembly" label="Event assembly" value={entry?.included ? entry.assembly : ""} />
              </div>
              <Choice label="Event classification" value={classification} onChange={value => { invalidate(); setClassification(value); }}
                options={[{ value: "make", label: t("Make") }, { value: "buy", label: t("Buy") }]} />
              <p className="text-xs text-muted-foreground">{t("Use up to six decimal places. Enter 1 for conversion when currencies match. Count each input once across assemblies and parts.")}</p>
              {lines.map((id, i) => <Line key={id} id={id} number={i + 1} currency={editor.report.currency}
                line={entry?.included ? entry.lines[id] : undefined}
                remove={lines.length > 1 ? () => removeLine(id) : undefined} />)}
              <Button ref={addInput} type="button" variant="outline" disabled={lines.length >= 50}
                onClick={() => { invalidate(); setLines([...lines, nextLine.current++]); }}>{t("Add input")}</Button>
            </fieldset>
          </>}
          {conflict === "discard" && <p className="text-sm">{t("This draft no longer matches the saved report. Copy any edits you need before discarding it.")}</p>}
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="outline">{t("Cancel")}</Button></DialogClose>
            {conflict ? <Button type="button" onClick={reload}>{t(conflict === "discard" ? "Discard edits and reload" : "Reload saved version")}</Button> :
              <Button type="submit" disabled={busy || (editor.action === "map" && included && !classification)}>{t(submitLabel)}</Button>}
          </DialogFooter>
        </fieldset>
      </form>
    </DialogContent>
  </Dialog>;
}
