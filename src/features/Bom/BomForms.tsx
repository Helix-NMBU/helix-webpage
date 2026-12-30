import { useId, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@libs/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@libs/components/ui/dialog";
import { Input } from "@libs/components/ui/input";
import { Label } from "@libs/components/ui/label";
import { SearchableSelect, type SearchableOption } from "@libs/components/ui/searchable-select";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@libs/components/ui/select";
import { allowToastAction } from "../MemberPlatform/allowToastAction";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { useBomSave, type SaveBom } from "./useBomSave";
import { fieldLabels, usePlacementDraft } from "./usePlacementDraft";
import { canEditSubsystem, placementBranch, revisionLabel } from "./model";
import type { OpenedDialog } from "./RecordActions";
import type { BomChange, BomPlacement, BomWorkspace } from "./types";

export { allowToastAction };

export function Choice({ label, value, options, onChange }: {
  label: string; value: string; options: SearchableOption[]; onChange: (id: string) => void;
}) {
  const { t } = useMemberLanguage();
  const id = useId();
  return <div className="grid min-w-0 gap-2">
    <Label htmlFor={id}>{t(label)}</Label>
    <SearchableSelect id={id} label={t(label)} value={value} options={options} onChange={onChange}
      placeholder={t(value ? "Unavailable" : "Choose…")} searchPlaceholder={t("Search…")} emptyLabel={t("No results found.")} />
  </div>;
}

function KindOrSource({ name, choices, label, invalidate }: { invalidate: () => void; name: string; choices: string[]; label: string }) {
  const { t } = useMemberLanguage();
  const id = useId();
  return <div className="grid gap-2">
    <Label htmlFor={id}>{t(label)}</Label>
    <Select name={name} onValueChange={invalidate} defaultValue={choices[0].toLowerCase()}>
      <SelectTrigger id={id} className="w-full"><SelectValue /></SelectTrigger>
      <SelectContent>{choices.map(choice => <SelectItem key={choice} value={choice.toLowerCase()}>{t(choice)}</SelectItem>)}</SelectContent>
    </Select>
  </div>;
}

function RevisionFields({ invalidate }: { invalidate: () => void }) {
  const { t } = useMemberLanguage();
  return <>
    <div className="grid grid-cols-2 gap-3">
      <KindOrSource invalidate={invalidate} name="kind" label="Item type" choices={["Part", "Assembly"]} />
      <KindOrSource invalidate={invalidate} name="source" label="Source" choices={["Make", "Buy"]} />
    </div>
    <Label className="grid gap-2">{t("Name")}<Input name="name" maxLength={120} required /></Label>
    <div className="grid grid-cols-[2fr_1fr] gap-3">
      <Label className="grid gap-2">{t("Part number")}<Input name="partNumber" maxLength={64} required /></Label>
      <Label className="grid gap-2">{t("Revision")}<Input name="revision" maxLength={32} required /></Label>
    </div>
    <Label className="grid gap-2">{t("Drawing link (optional)")}<Input name="drawingUrl" type="url" placeholder="https://" maxLength={2048} /></Label>
  </>;
}

export { revisionLabel };

export function BomDialog({ title, description, submitLabel, primary, disabled, children, opened }: {
  title: string; description: string; submitLabel: string; primary?: boolean; disabled?: boolean; opened?: OpenedDialog;
  children: (close: () => void, setBusy: (busy: boolean) => void, submitLabel: string) => ReactNode;
}) {
  const { t } = useMemberLanguage();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const shown = !!opened || open;
  const close = opened?.close ?? (() => setOpen(false));
  return <Dialog open={shown} onOpenChange={value => { if (!busy) { if (value) setOpen(true); else close(); } }}>
    {!opened && <DialogTrigger asChild><Button disabled={disabled} variant={primary ? "default" : "outline"} size="sm">{t(title)}</Button></DialogTrigger>}
    <DialogContent data-bom-dialog="" onInteractOutside={allowToastAction} className="max-h-[92dvh] overflow-y-auto" showCloseButton={false}
      onCloseAutoFocus={opened && (event => { event.preventDefault(); opened.restoreFocus(); })}>
      <DialogHeader><DialogTitle>{t(title)}</DialogTitle><DialogDescription>{t(description)}</DialogDescription></DialogHeader>
      {shown && children(close, setBusy, t(submitLabel))}
    </DialogContent>
  </Dialog>;
}

type Entry = "create_build" | "add_revision" | "place_revision";
type EntryProps = { action: Entry; data: BomWorkspace; buildId: string; save: SaveBom; reload?: () => void };

export function EntryForm({ action, data, buildId, save, reload, close, setBusy, submitLabel, editing }: EntryProps & {
  editing?: BomPlacement;
  close: () => void; setBusy: (value: boolean) => void; submitLabel: string;
}) {
  const { t } = useMemberLanguage();
  const editable = data.subsystems.filter(item => canEditSubsystem(data, item.id));
  const [id] = useState(() => editing?.id ?? crypto.randomUUID());
  const { pending, submit: send, invalidate } = useBomSave(save, setBusy, close);
  const { values, saved, update, conflicts } = usePlacementDraft(editing, editable.length === 1 ? editable[0].id : "", invalidate);
  const { subsystemId, parentId, revisionId, ownerId } = values;
  const selected = editable.find(item => item.id === subsystemId);
  const revisions = new Map(data.revisions.map(item => [item.id, item]));
  const excluded = editing ? placementBranch(data.placements, editing) : new Set<string>();
  const parents = data.placements.flatMap(placement => {
    if (placement.buildId !== buildId || placement.subsystemId !== subsystemId || excluded.has(placement.id)) return [];
    const revision = revisions.get(placement.revisionId);
    return revision?.kind === "assembly" ? [{ value: placement.id, label: revisionLabel(revision), detail: placement.id.slice(0, 8) }] : [];
  });
  const options = {
    subsystemId: editable.map(item => ({ value: item.id, label: item.systemName + " / " + item.name, keywords: [item.code] })),
    parentId: [{ value: "", label: t("Directly under subsystem") }, ...parents],
    revisionId: data.revisions.filter(item => excluded.size <= 1 || item.kind === "assembly")
      .map(item => ({ value: item.id, label: revisionLabel(item), detail: t(item.kind === "part" ? "Part" : "Assembly") })),
    ownerId: [{ value: "", label: t("Unassigned") }, ...data.members.map(item => ({ value: item.id, label: item.name })),
      ...(editing?.ownerId && !data.members.some(item => item.id === editing.ownerId) ? [{ value: editing.ownerId, label: t("Unknown member") }] : [])],
  };
  const stale = Object.entries(options).some(([key, choices]) => {
    const value = values[key as keyof typeof options];
    return value && !choices.some(item => item.value === value);
  });
  const priorSave = !editing && (action === "create_build" ? data.builds : action === "add_revision" ? data.revisions : data.placements)
    .some(item => item.id === id);
  const blocked = priorSave || stale || conflicts.length > 0 || (action !== "create_build" && !selected) || (action === "place_revision" && !revisionId);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || reload || blocked) return;
    const fields = new FormData(event.currentTarget);
    const read = (key: string) => String(fields.get(key) ?? "").trim();
    const base = { season: data.season, expectedVersion: data.version };
    const change: BomChange = action === "create_build"
      ? { ...base, action, build: { id, name: read("name") } }
      : action === "add_revision"
        ? { ...base, action, subsystemId, revision: {
          id, name: read("name"), partNumber: read("partNumber"), revision: read("revision"),
          source: read("source") === "buy" ? "buy" : "make", kind: read("kind") === "assembly" ? "assembly" : "part",
          drawingUrl: read("drawingUrl") || null,
        } }
        : { ...base, action: editing ? "edit_placement" : action, placement: {
          id, buildId, subsystemId, parentId: parentId || null, revisionId,
          ownerId: ownerId || null, quantity: Number(read("quantity")), unit: read("unit"),
        } };
    void send(change);
  }

  return <form onSubmit={submit} onChange={invalidate}>
    <fieldset disabled={pending} className="grid min-w-0 gap-4">
      {action === "create_build" ? <Label className="grid gap-2">{t("Build name")}<Input name="name" maxLength={120} required /></Label> :
        <div className="grid gap-1.5">
          <Choice label="Subsystem" value={subsystemId} options={options.subsystemId}
            onChange={id => { if (id !== subsystemId) update({ subsystemId: id, parentId: "" }); }} />
          {selected && <p className="text-xs text-muted-foreground">{t("Responsible")} · {selected.owners.map(item => item.name).join(", ") || t("Unassigned")}</p>}
        </div>}
      {action === "add_revision" && <RevisionFields invalidate={invalidate} />}
      {action === "place_revision" && <>
        <Choice label="Part or assembly" value={revisionId} onChange={revisionId => update({ revisionId })} options={options.revisionId} />
        {(parents.length > 0 || parentId) && <Choice label="Parent assembly" value={parentId}
          onChange={parentId => update({ parentId })} options={options.parentId} />}
        <div className="grid grid-cols-2 gap-3">
          <Label className="grid gap-2">{t("Quantity per parent")}<Input type="number" name="quantity" required min={1} max={2147483647} step={1}
            value={values.quantity} onChange={event => update({ quantity: event.target.value })} /></Label>
          <Label className="grid gap-2">{t("Unit")}<Input name="unit" required maxLength={16}
            value={values.unit} onChange={event => update({ unit: event.target.value })} /></Label>
        </div>
        <Choice label="Placement owner" value={ownerId} onChange={ownerId => update({ ownerId })} options={options.ownerId} />
      </>}
      {priorSave && <p className="text-sm">{t("An earlier version of this draft was saved. Close this draft to review the saved item.")}</p>}
      {stale && <p className="text-sm">{t("Choose a replacement or clear this selection.")}</p>}
      {conflicts.map(field => {
        const label = field === "quantity" || field === "unit" ? saved[field] :
          options[field].find(option => option.value === saved[field])?.label ?? t("Unavailable");
        return <div key={field} className="flex flex-wrap items-center gap-2 text-sm">
          <p className="w-full">{t(fieldLabels[field])} · {t("Saved value")} · {label}</p>
          <Button type="button" variant="outline" onClick={() => update({ [field]: values[field] })}>{t("Keep mine")}</Button>
          <Button type="button" variant="outline" onClick={() => update({ [field]: saved[field] })}>{t("Use saved")}</Button>
        </div>;
      })}
      <DialogFooter className="mt-2 flex-wrap">
        <DialogClose asChild><Button type="button" variant="outline">{t("Cancel")}</Button></DialogClose>
        {reload ? <Button type="button" onClick={reload}>{t("Reload saved version")}</Button> :
        <Button type="submit" disabled={pending || blocked}>
          {pending ? t("Saving…") : submitLabel}
        </Button>}
      </DialogFooter>
    </fieldset>
  </form>;
}

export const entryLabels = {
  create_build: { title: "New build", submitLabel: "Create build", description: "Start an empty bill of materials for the current season." },
  add_revision: { title: "New revision", submitLabel: "Save revision", description: "Define a new part or assembly, or enter a new revision of an existing part number. Existing placements stay unchanged." },
  place_revision: { title: "Add placement", submitLabel: "Add to build", description: "Choose the exact revision and how many are needed in each parent assembly." },
};

export function BomEntry({ opened, ...props }: EntryProps & { opened: OpenedDialog }) {
  return <BomDialog {...entryLabels[props.action]} opened={opened}>
    {(close, setBusy, submitLabel) => <EntryForm {...props} close={close} setBusy={setBusy} submitLabel={submitLabel} />}
  </BomDialog>;
}
