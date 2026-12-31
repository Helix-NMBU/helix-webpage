import { useId, useMemo, useState, type ComponentProps } from "react";
import { Button } from "@libs/components/ui/button";
import { DialogClose, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@libs/components/ui/dialog";
import { Input } from "@libs/components/ui/input";
import { Label } from "@libs/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@libs/components/ui/select";
import { Textarea } from "@libs/components/ui/textarea";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { DETAILS_LIMIT, KIND_LABELS, KINDS, LOCATION_LIMIT, MAX_ADDED, NAME_LIMIT, parseFields, readQuantity, UNIT_LIMIT, type InventoryItem, type ItemFields, type Kind } from "./inventory";
import { readItemRows } from "./item-rows";

function KindSelect({ value, onChange }: { value: Kind; onChange: (kind: Kind) => void }) {
  const { t } = useMemberLanguage();
  const id = useId();
  return <div className="grid gap-2"><Label htmlFor={id}>{t("Type")}</Label>
    <Select value={value} onValueChange={next => onChange(next as Kind)}>
      <SelectTrigger id={id} className="w-full"><SelectValue /></SelectTrigger>
      <SelectContent>{KINDS.map(kind => <SelectItem key={kind} value={kind}>{t(KIND_LABELS[kind])}</SelectItem>)}</SelectContent>
    </Select></div>;
}
function Field({ label, ...props }: { label: string } & ComponentProps<typeof Input>) {
  const { t } = useMemberLanguage();
  return <Label className="grid gap-2">{t(label)}<Input autoComplete="off" {...props} /></Label>;
}

/** Adds an item, or changes one. The caller reads the fields while saving, so a mistake is reported like any refused save. */
export function ItemForm({ item, kind: suggested, season, locations, busy, onSave }: {
  item?: InventoryItem; kind: Kind; season: string; locations: string[]; busy: boolean; onSave: (read: () => ItemFields) => void;
}) {
  const { t, language } = useMemberLanguage();
  const places = useId();
  const [kind, setKind] = useState(item?.kind ?? suggested);
  const title = t(item ? "Edit {name}" : "Add to inventory", { name: item?.name ?? "" });
  const updated = item?.updatedAt && new Intl.DateTimeFormat(language === "nb" ? "nb-NO" : "en-GB", { dateStyle: "medium" }).format(new Date(item.updatedAt));
  return <form className="grid min-w-0 gap-4" noValidate onSubmit={event => {
    event.preventDefault();
    const data = new FormData(event.currentTarget), read = (name: string) => String(data.get(name) ?? "");
    onSave(() => parseFields({ kind, name: read("name"), details: read("details"), quantity: readQuantity(read("quantity")), unit: read("unit"), location: read("location"), season: read("season") || null }));
  }}>
    <DialogHeader><DialogTitle className="break-words">{title}</DialogTitle>
      <DialogDescription className={updated ? undefined : "sr-only"}>{updated ? item?.updatedBy ? t("Last changed by {name}, {date}", { name: item.updatedBy, date: updated }) : t("Last changed {date}", { date: updated }) : title}</DialogDescription></DialogHeader>
    <KindSelect value={kind} onChange={setKind} />
    <Field label="Name" name="name" defaultValue={item?.name} maxLength={NAME_LIMIT} autoFocus />
    <Field label="Details" name="details" defaultValue={item?.details} maxLength={DETAILS_LIMIT} />
    <div className="grid grid-cols-3 gap-3">
      <Field label="Quantity" name="quantity" defaultValue={item?.quantity ?? 1} inputMode="decimal" />
      <Field label="Unit" name="unit" defaultValue={t(item?.unit ?? "pcs")} maxLength={UNIT_LIMIT} />
      <Field label="Season" name="season" defaultValue={item?.season ?? ""} placeholder={season} maxLength={3} />
    </div>
    <Field label="Location" name="location" defaultValue={item?.location} maxLength={LOCATION_LIMIT} list={places} />
    <datalist id={places}>{locations.map(place => <option key={place} value={place} />)}</datalist>
    <DialogFooter>
      <DialogClose asChild><Button type="button" variant="outline" disabled={busy}>{t("Cancel")}</Button></DialogClose>
      <Button type="submit" disabled={busy}>{t(item ? "Save" : "Add")}</Button>
    </DialogFooter>
  </form>;
}

/** Adds many items at once from a sheet. */
export function PasteItems({ busy, onSave }: { busy: boolean; onSave: (items: ItemFields[]) => void }) {
  const { t } = useMemberLanguage();
  const [kind, setKind] = useState<Kind>("fastener");
  const [text, setText] = useState("");
  const rows = useMemo(() => readItemRows(text, kind), [text, kind]);
  const items = rows.flatMap(row => "item" in row ? [row.item] : []);
  const ready = items.length > 0 && items.length === rows.length && items.length <= MAX_ADDED;
  return <form className="min-w-0 space-y-4" noValidate onSubmit={event => { event.preventDefault(); if (ready) onSave(items); }}>
    <DialogHeader><DialogTitle>{t("Paste from a sheet")}</DialogTitle>
      <DialogDescription>{t("Columns: name, quantity, location, details. Headings are recognized.")}</DialogDescription></DialogHeader>
    <KindSelect value={kind} onChange={setKind} />
    <Textarea autoFocus aria-label={t("Pasted rows")} rows={6} wrap="off" spellCheck={false} className="field-sizing-fixed resize-y overflow-x-auto" value={text} onChange={event => setText(event.target.value)} />
    {rows.length > 0 && <ul aria-label={t("Rows to add")} className="max-h-60 space-y-1 overflow-y-auto text-sm">{rows.map((row, index) => <li key={index} className="flex justify-between gap-4 py-1">
      <span className="min-w-0 truncate">{row.name || t("Row {number}", { number: index + 1 })}</span>
      {"item" in row ? <span className="shrink-0 tabular-nums text-muted-foreground">{row.item.quantity} {t(row.item.unit)}{row.item.location && ` · ${row.item.location}`}</span>
        : <span className="shrink-0 text-destructive">{t(row.problem)}</span>}
    </li>)}</ul>}
    {items.length > MAX_ADDED && <p className="text-sm text-destructive">{t("Add up to 500 items at a time.")}</p>}
    <DialogFooter>
      <DialogClose asChild><Button type="button" variant="outline" disabled={busy}>{t("Cancel")}</Button></DialogClose>
      <Button type="submit" disabled={busy || !ready}>{t(items.length === 1 ? "Add 1 item" : "Add {count} items", { count: items.length })}</Button></DialogFooter>
  </form>;
}
