import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@libs/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@libs/components/ui/command";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@libs/components/ui/dialog";
import { Checkbox } from "@libs/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@libs/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@libs/components/ui/select";
import { Textarea } from "@libs/components/ui/textarea";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { vehicleCatalogPath } from "../VehicleCatalog/access";
import { formatAmount, itemTotal, type ComponentSubsystem, type ItemFields, type ProjectComponents, type ProjectItem } from "./components";
import { readSheetRows } from "./sheet-rows";

/** Lists the subsystems that the viewer can add, grouped by vehicle system. Choosing one adds it. */
export function AddComponent({ choices, managesCatalog, onAdd }: { choices: ComponentSubsystem[]; managesCatalog: boolean; onAdd: (subsystemId: string) => void }) {
  const { t } = useMemberLanguage();
  const [open, setOpen] = useState(false);
  const systems = [...new Set(choices.map(choice => choice.system))];
  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverTrigger asChild><Button type="button" size="sm" variant="outline">{t("Add component")}</Button></PopoverTrigger>
    <PopoverContent align="end" aria-label={t("Add component")} className="w-72 p-0">
      <Command label={t("Add component")}>
        <CommandInput placeholder={t("Search components…")} aria-label={t("Search components…")} />
        <CommandList className="max-h-72 overscroll-contain">
          <CommandEmpty>{t("No components found.")}</CommandEmpty>
          {systems.map(system => <CommandGroup key={system} heading={system}>
            {choices.filter(choice => choice.system === system).map(choice =>
              <CommandItem key={choice.id} value={choice.id} keywords={[choice.name, system]} onSelect={() => { setOpen(false); onAdd(choice.id); }}>{choice.name}</CommandItem>)}
          </CommandGroup>)}
        </CommandList>
      </Command>
      {managesCatalog && <div className="border-t p-1"><Link to={vehicleCatalogPath}
        className="block rounded-dropdown-item px-2 py-1.5 text-sm text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:bg-accent focus-visible:text-foreground">{t("Edit vehicle systems")}</Link></div>}
    </PopoverContent>
  </Popover>;
}

/** Opens only when pasted rows need a correction before they can be added. */
export function PastedRows({ initial, busy, onSave }: { initial: string; busy: boolean; onSave: (items: ItemFields[]) => void }) {
  const { t } = useMemberLanguage();
  const [text, setText] = useState(initial);
  const rows = useMemo(() => readSheetRows(text), [text]);
  const items = rows.flatMap(row => "item" in row ? [row.item] : []);
  const ready = items.length > 0 && items.length === rows.length;
  return <form className="min-w-0 space-y-4" noValidate onSubmit={event => { event.preventDefault(); if (ready) onSave(items); }}>
    <DialogHeader>
      <DialogTitle>{t("Fix pasted rows")}</DialogTitle>
      <DialogDescription className="sr-only">{t("Fix pasted rows")}</DialogDescription>
    </DialogHeader>
    <Textarea autoFocus aria-label={t("Pasted rows")} rows={6} wrap="off" spellCheck={false} className="field-sizing-fixed resize-y overflow-x-auto" value={text} onChange={event => setText(event.target.value)} />
    <ul aria-label={t("Rows to add")} className="max-h-60 space-y-1 overflow-y-auto text-sm">{rows.map((row, index) => <li key={index} className="flex justify-between gap-4 py-1">
      <span className="min-w-0 truncate">{row.name || t("Row {number}", { number: index + 1 })}</span>
      {"item" in row ? <span className="shrink-0 tabular-nums text-muted-foreground">{row.item.unitOre === null ? "–" : formatAmount(itemTotal(row.item))}</span>
        : <span className="shrink-0 text-destructive">{t(row.problem)}</span>}
    </li>)}</ul>
    <DialogFooter><Button type="submit" size="sm" disabled={busy || !ready}>{t(items.length === 1 ? "Add item" : "Add {count} items", { count: items.length })}</Button></DialogFooter>
  </form>;
}

/** Lets the owners choose what becomes parts on the car. Possible extras start unchecked, because nobody has bought them yet. */
export function AddToBom({ items, builds, busy, onAdd }: { items: ProjectItem[]; builds: ProjectComponents["builds"]; busy: boolean; onAdd: (buildId: string, itemIds: string[]) => void }) {
  const { t } = useMemberLanguage();
  const [buildId, setBuildId] = useState(builds[0]?.id ?? "");
  const [chosen, setChosen] = useState(() => new Set(items.filter(item => !item.extra).map(item => item.id)));
  const choose = (id: string, checked: boolean) => setChosen(previous => {
    const next = new Set(previous);
    if (checked) next.add(id); else next.delete(id);
    return next;
  });
  return <form className="min-w-0 space-y-4" onSubmit={event => { event.preventDefault(); onAdd(buildId, items.filter(item => chosen.has(item.id)).map(item => item.id)); }}>
    <DialogHeader>
      <DialogTitle>{t("Add to bill of materials")}</DialogTitle>
      <DialogDescription>{t("Leave out raw materials and processes.")}</DialogDescription>
    </DialogHeader>
    {builds.length > 1 && <Select value={buildId} disabled={busy} onValueChange={setBuildId}>
      <SelectTrigger size="sm" aria-label={t("Car build")}><SelectValue /></SelectTrigger>
      <SelectContent>{builds.map(build => <SelectItem key={build.id} value={build.id}>{build.name}</SelectItem>)}</SelectContent>
    </Select>}
    <ul aria-label={t("Parts")} className="max-h-80 overflow-y-auto text-sm">{items.map(item => <li key={item.id}>
      <label className="flex cursor-pointer items-center gap-3 py-1.5">
        <Checkbox checked={chosen.has(item.id)} disabled={busy} onCheckedChange={checked => choose(item.id, checked === true)} />
        <span className="min-w-0 flex-1 break-words">{item.description}</span>
        {item.extra && <span className="shrink-0 text-muted-foreground">{t("Possible extra")}</span>}
        <span className="shrink-0 tabular-nums text-muted-foreground">{item.quantity}</span>
      </label>
    </li>)}</ul>
    <DialogFooter><Button type="submit" size="sm" disabled={busy || !chosen.size}>{t("Add")}</Button></DialogFooter>
  </form>;
}
