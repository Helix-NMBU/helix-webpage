import { useState } from "react";
import { IconPencil } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { DialogClose, DialogFooter } from "@libs/components/ui/dialog";
import { Input } from "@libs/components/ui/input";
import { Label } from "@libs/components/ui/label";
import { MemberIconButton } from "../../MemberPlatform/MemberIconButton";
import { useMemberLanguage } from "../../MemberPlatform/MemberLanguage";
import { BomDialog, Choice } from "../BomForms";
import { useBomSave } from "../useBomSave";
import type { TestAction, TestChange, TestRun, TestView } from "./model";

const labels = {
  record: "Record run",
  correct: "Correct distance",
  report: "Report issue",
  resolve: "Resolve issue",
};

type Props = {
  view: TestView;
  busy: boolean;
  save: (change: TestChange, retry: () => void) => Promise<boolean>;
  reload?: () => void;
  description: string;
} & (
  | { action: "record" }
  | { action: "correct"; run: TestRun }
  | { action: "report"; run: TestRun }
  | { action: "resolve"; issueId: string }
);

function TestForm(props: Props & { close: () => void; setBusy: (busy: boolean) => void }) {
  const { action, view, save, close, setBusy, reload, busy } = props;
  const { t } = useMemberLanguage();
  const { pending, submit, invalidate } = useBomSave(save, setBusy, close);
  // Retries reuse the submitted change. A new submission must never match
  // a late acknowledgement for an earlier version of this draft.
  const [submittedId, setSubmittedId] = useState<string>();
  const fitted = action === "report" ? props.run.fitted : [];
  const [componentId, setComponent] = useState(fitted.length === 1 ? fitted[0] : "");
  const [selection, setSelection] = useState<{ id: string; revision: number }>();
  const task = selection && view.tasks.find(item => item.id === selection.id && item.revision === selection.revision);
  const current = { expectedVersion: view.version, expectedCount: view.eventIds.length, expectedStock: view.stockCount };
  const [reviewed, setReviewed] = useState(current);
  const changed = reviewed.expectedVersion !== current.expectedVersion || reviewed.expectedCount !== current.expectedCount ||
    reviewed.expectedStock !== current.expectedStock;
  const recorded = submittedId !== undefined && view.eventIds.includes(submittedId);
  const valid = action !== "report" || (fitted.includes(componentId) && (!selection || !!task));
  return <form className="grid min-w-0 gap-4" onChange={invalidate} onSubmit={event => {
    event.preventDefault();
    if (!valid || recorded || changed || pending || busy || reload) return;
    const data = new FormData(event.currentTarget);
    const km = Number(data.get("km"));
    const field = (name: string) => String(data.get(name) ?? "");
    let draft: TestAction;
    if (action === "record") {
      const time = new Date(field("time"));
      draft = { action, at: Number.isFinite(time.getTime()) ? time.toISOString() : "", km,
        setup: field("setup"), result: field("result"), feedback: field("feedback") };
    } else if (action === "correct") draft = { action, runId: props.run.id, km };
    else if (action === "report") draft = { action, runId: props.run.id, componentId, description: field("description"),
      taskId: task?.id ?? null, taskRevision: task?.revision ?? null };
    else draft = { action, issueId: props.issueId };
    const id = crypto.randomUUID();
    setSubmittedId(id);
    void submit({ ...draft, id, season: view.season, buildId: view.buildId, ...reviewed });
  }}>
    <fieldset disabled={pending || busy || recorded || changed || !!reload} className="grid min-w-0 gap-4">
      {action === "record" && <>
        <Label className="grid gap-2">{t("Run time")}<Input name="time" type="datetime-local" step={1} required /></Label>
        <Label className="grid gap-2">{t("Setup")}<Input name="setup" maxLength={600} required /></Label>
      </>}
      {(action === "record" || action === "correct") && <Label className="grid gap-2">
        {t("Distance (km)")}<Input name="km" type="number" step="0.001" min="0" required
          defaultValue={action === "correct" ? props.run.metres / 1000 : undefined} />
      </Label>}
      {action === "record" && <>
        <Label className="grid gap-2">{t("Result")}<Input name="result" maxLength={600} required /></Label>
        <Label className="grid gap-2">{t("Feedback (optional)")}<Input name="feedback" maxLength={600} /></Label>
      </>}
      {action === "report" && <>
        <Choice label="Fitted component" value={componentId} onChange={value => { invalidate(); setComponent(value); }}
          options={view.components.filter(c => fitted.includes(c.id)).map(c => ({ value: c.id, label: c.serial }))} />
        <Label className="grid gap-2">{t("Blocking issue")}<Input name="description" maxLength={600} required /></Label>
        <Choice label="Follow-up task (optional)" value={task?.id ?? (selection ? "unavailable" : "")} onChange={value => {
          invalidate();
          const chosen = view.tasks.find(item => item.id === value);
          setSelection(chosen && { id: chosen.id, revision: chosen.revision });
        }}
          options={[{ value: "", label: t("No follow-up task") },
            ...view.tasks.map(item => ({ value: item.id, label: item.title, detail: item.project }))]} />
      </>}
      {action === "resolve" && <p className="text-sm">{t("Resolve this issue? The linked task will not change.")}</p>}
    </fieldset>
    {changed && !reload && !recorded && <p className="text-sm">{t("Test history or inventory changed. Review the current details.")}</p>}
    <DialogFooter>
      <DialogClose asChild><Button type="button" variant="outline" disabled={pending}>{t(recorded ? "Close" : "Cancel")}</Button></DialogClose>
      {reload ? <Button key="reload" type="button" disabled={busy} onClick={reload}>{t("Reload saved version")}</Button> :
        !recorded && changed ? <Button key="review" type="button" disabled={pending || busy}
          onClick={() => { invalidate(); setReviewed(current); }}>{t("Use current details")}</Button> :
        !recorded && <Button key="save" type="submit" disabled={!valid || pending || busy}>{t(labels[action])}</Button>}
    </DialogFooter>
  </form>;
}

export function TestDialog(props: Props) {
  const title = labels[props.action];
  const disabled = props.busy || !!props.reload;
  return <BomDialog title={title} submitLabel={title} primary={props.action === "record"} disabled={disabled}
    description={props.description} trigger={props.action === "correct" ?
      <MemberIconButton icon={IconPencil} label="Correct distance · {run}" values={{ run: props.description }} disabled={disabled} /> : undefined}>
    {(close, setBusy) => <TestForm {...props} close={close} setBusy={setBusy} />}
  </BomDialog>;
}
