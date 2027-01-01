import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { IconAdjustmentsHorizontal } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@libs/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@libs/components/ui/dropdown-menu";
import { Input } from "@libs/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@libs/components/ui/table";
import { RowsSkeleton } from "../MemberPlatform/LoadingSkeletons";
import { MemberActionsMenu, type MemberAction } from "../MemberPlatform/MemberActionsMenu";
import { MemberIconButton } from "../MemberPlatform/MemberIconButton";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { useLatestSearchParams } from "../MemberPlatform/useLatestSearchParams";
import { useSharedRecord } from "../MemberPlatform/useSharedRecord";
import { InlineField } from "../ProjectComponents/InlineField";
import { ListGroup, useListGroups } from "../ProjectManagement/ListGroup";
import { CurrentMembers } from "../Schedule/useSchedule";
import { fieldsOf, InventoryInputError, isLedgerStock, KIND_LABELS, KINDS, LOCATION_LIMIT, parseFields, readQuantity, searchItems, type Inventory, type InventoryChange, type InventoryItem, type ItemFields, type Kind } from "./inventory";
import { ItemForm, PasteItems } from "./ItemDialogs";
import { inventoryRepository } from "./repository";
import { recordTabs, StockRecords } from "./StockRecords";

const path = "/production/inventory";
const record = {
  keep: "inventory", id: "inventory-load", loadError: "Could not load the inventory", saveError: "Could not save the inventory", load: inventoryRepository.load, change: inventoryRepository.change,
  isInputError: (error: unknown) => error instanceof InventoryInputError,
};
const groupings = [{ value: "", label: "Type" }, { value: "location", label: "Location" }, { value: "season", label: "Season" }] as const;
type Open = { kind: "add" | "paste" } | { kind: "edit" | "remove"; id: string };

function InventoryView() {
  const { t, language } = useMemberLanguage();
  const navigate = useNavigate();
  const { params, latestParams, updateParams } = useLatestSearchParams();
  const { data, failed, busy, load, save } = useSharedRecord<Inventory, InventoryChange>(record);
  const disclosure = useListGroups();
  const [open, setOpen] = useState<Open>();
  const opener = useRef<HTMLElement | null>(null);
  const search = useRef<HTMLInputElement>(null);
  // The address can follow a little later than the typing.
  const [query, setQuery] = useState(params.get("q") ?? "");
  useEffect(() => setQuery(latestParams.current.get("q") ?? ""), [params, latestParams]);
  const grouping = groupings.find(item => item.value === params.get("group"))?.value ?? "";
  const locations = useMemo(() => [...new Set(data?.items.map(item => item.location).filter(Boolean))].sort((a, b) => a!.localeCompare(b!, undefined, { numeric: true })) as string[], [data]);
  if (!data) return failed ? <Button type="button" size="sm" variant="outline" onClick={() => void load()}>{t("Try again")}</Button> : <RowsSkeleton label={t("Loading inventory")} columns={4} rows={8} />;

  const setParam = (name: string, value: string) => {
    const next = new URLSearchParams(latestParams.current);
    if (name === "group") next.delete("collapsed");
    if (value) next.set(name, value); else next.delete(name);
    updateParams(next);
  };
  const found = searchItems(data.items, query, kind => t(KIND_LABELS[kind]));
  const groupOf = (item: InventoryItem) => grouping === "location" ? item.location : grouping === "season" ? item.season ?? "" : item.kind;
  const groups = new Map<string, InventoryItem[]>();
  for (const item of found) groups.set(groupOf(item), [...groups.get(groupOf(item)) ?? [], item]);
  const heading = (group: string) => grouping === "location" ? group || t("No location") : grouping === "season" ? group || t("No season") : t(KIND_LABELS[group as Kind]);
  // What has no place yet comes first, since somebody has to find it. The latest season is the first of the others.
  const sorted = [...groups].sort(([a], [b]) => grouping === "location" ? a.localeCompare(b, undefined, { numeric: true }) : grouping === "season" ? b.localeCompare(a) : KINDS.indexOf(a as Kind) - KINDS.indexOf(b as Kind));
  const number = new Intl.NumberFormat(language === "nb" ? "nb-NO" : "en-GB", { maximumFractionDigits: 3 });
  // Without a thousands separator, which would be read back as a decimal.
  const editableNumber = new Intl.NumberFormat(language === "nb" ? "nb-NO" : "en-GB", { maximumFractionDigits: 3, useGrouping: false });

  function show(next: Open, from: Element | null = document.activeElement) {
    opener.current = from instanceof HTMLElement ? from : null;
    setOpen(next);
  }
  /** Builds the change from the latest version, so one field never brings back an older value of another. */
  const change = (id: string, edit: (item: InventoryItem) => ItemFields) => save(({ items }) => {
    const item = items.find(entry => entry.id === id);
    if (!item) throw new InventoryInputError("Somebody else removed this item.");
    return { action: "saveItem", id, expectedRevision: item.revision, fields: parseFields(edit(item)) };
  });
  const add = (read: () => ItemFields[]) => save(() => ({ action: "addItems", items: read().map(fields => ({ id: crypto.randomUUID(), ...fields })) }));
  async function submit(result: Promise<boolean>) { if (await result) setOpen(undefined); }
  async function submitNew(read: () => ItemFields[]) {
    if (!await add(read)) return;
    setOpen(undefined);
    // What was added is not hidden by a search or a closed group.
    const next = new URLSearchParams(latestParams.current);
    for (const name of ["q", "collapsed"]) next.delete(name);
    updateParams(next);
  }
  const records = recordTabs.map(({ value, label }) => ({ label, onSelect: () => void navigate(`${path}?tab=${value}`) }));
  const menu: MemberAction[] = [...(data.canEdit ? [{ label: "Paste from a sheet", onSelect: (trigger: HTMLElement | null) => show({ kind: "paste" }, trigger) }] : []), ...records];
  const active = open && "id" in open ? data.items.find(item => item.id === open.id) : undefined;
  const text = "whitespace-normal [overflow-wrap:anywhere]";

  return <section aria-label={t("Inventory")} aria-busy={busy} className="flex min-w-0 flex-col gap-3">
    <h2 className="sr-only">{t("Inventory")}</h2>
    <div className="flex min-h-8 items-center gap-1.5">
      <Input ref={search} type="search" aria-label={t("Search inventory")} placeholder={t("Search inventory…")} value={query} onChange={event => { setQuery(event.target.value); setParam("q", event.target.value); }} className="mr-auto h-8 max-w-80" />
      <DropdownMenu>
        <DropdownMenuTrigger asChild><MemberIconButton label="View settings" icon={IconAdjustmentsHorizontal} /></DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuLabel>{t("Grouping")}</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={grouping} onValueChange={value => setParam("group", value)}>{groupings.map(({ value, label }) => <DropdownMenuRadioItem key={value} value={value}>{t(label)}</DropdownMenuRadioItem>)}</DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      {data.canEdit && <Button type="button" size="sm" onClick={event => show({ kind: "add" }, event.currentTarget)}>{t("Add to inventory")}</Button>}
      <MemberActionsMenu name={t("Inventory")} actions={menu} />
    </div>
    {!found.length ? <p role="status" className="py-10 text-center text-sm text-muted-foreground">{t(query ? "No results found." : "Nothing in the inventory yet")}</p>
      : <Table aria-label={t("Inventory")} className="[&_td]:h-9 [&_td]:py-0.5">
        <TableHeader><TableRow className="hover:bg-transparent">
          <TableHead className="w-full">{t("Name")}</TableHead>
          {grouping && <TableHead className="hidden min-w-36 lg:table-cell">{t("Type")}</TableHead>}
          {grouping !== "season" && <TableHead className="hidden lg:table-cell">{t("Season")}</TableHead>}
          <TableHead className="min-w-36 pl-3.5!">{t("Location")}</TableHead><TableHead className="min-w-28 pl-3.5!">{t("Quantity")}</TableHead>
          <TableHead><span className="sr-only">{t("Actions")}</span></TableHead>
        </TableRow></TableHeader>
        {sorted.map(([group, items]) => {
          // The list of closed groups is separated by commas.
          const id = encodeURIComponent(group || "none");
          return <TableBody key={id}>
            <TableRow className="hover:bg-transparent"><TableCell colSpan={6} className="p-0!"><ListGroup id={id} groups={disclosure} count={items.length}>{heading(group)}</ListGroup></TableCell></TableRow>
            {disclosure.isOpen(id) && items.map(item => {
              const { name, details, quantity, unit, location, season, fitted } = item;
              const ledger = isLedgerStock(item, data.season), editable = data.canEdit && !ledger;
              const actions: MemberAction[] = ledger ? [{ label: records[0].label, onSelect: records[0].onSelect }] : !editable ? [] : [
                { label: "Edit", onSelect: trigger => show({ kind: "edit", id: item.id }, trigger) },
                { label: "Remove", destructive: true, onSelect: trigger => show({ kind: "remove", id: item.id }, trigger) },
              ];
              const about = [details, fitted > 0 && t("{count} on the car", { count: fitted })].filter(Boolean).join(" · ");
              return <TableRow key={item.id} data-item={item.id} className={quantity ? undefined : "text-muted-foreground"}>
                <TableCell className={`min-w-40 ${text}`}><p className="font-medium">{name}</p>{about && <p className="text-xs text-muted-foreground">{about}</p>}</TableCell>
                {grouping && <TableCell className="hidden text-muted-foreground lg:table-cell">{t(KIND_LABELS[item.kind])}</TableCell>}
                {grouping !== "season" && <TableCell className="hidden text-muted-foreground lg:table-cell">{season}</TableCell>}
                <TableCell className={text}>{editable ? <InlineField label={t("Location of {name}", { name })} value={location} maxLength={LOCATION_LIMIT} placeholder={t("Add location")} onSave={value => change(item.id, current => ({ ...fieldsOf(current), location: value }))} />
                  : <span className="px-1.5">{location}</span>}</TableCell>
                <TableCell className="tabular-nums"><span className="flex items-center gap-1">{editable ? <InlineField label={t("Quantity for {name}", { name })} required inputMode="decimal" className="w-14 min-w-0 shrink-0" value={editableNumber.format(quantity)} onSave={value => change(item.id, current => ({ ...fieldsOf(current), quantity: readQuantity(value) }))} />
                  : <span className="px-1.5">{number.format(quantity)}</span>}<span className="text-muted-foreground">{t(unit)}</span></span></TableCell>
                <TableCell className="w-9">{actions.length > 0 && <MemberActionsMenu name={name} actions={actions} />}</TableCell>
              </TableRow>;
            })}
          </TableBody>;
        })}
      </Table>}
    <Dialog open={open?.kind === "add" || open?.kind === "paste" || !!active} onOpenChange={next => { if (!next && !busy) setOpen(undefined); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg" onCloseAutoFocus={event => {
        event.preventDefault();
        (opener.current?.isConnected ? opener.current : search.current)?.focus();
      }}>
        {open?.kind === "add" ? <ItemForm kind={grouping || found.length === data.items.length ? "part" : found[0]?.kind ?? "part"} season={data.season} locations={locations} busy={busy} onSave={read => void submitNew(() => [read()])} />
          : open?.kind === "paste" ? <PasteItems busy={busy} onSave={items => void submitNew(() => items)} />
          : !active ? null : open?.kind === "edit" ? <ItemForm key={active.id} item={active} kind={active.kind} season={data.season} locations={locations} busy={busy} onSave={read => void submit(change(active.id, read))} />
          : <>
            <DialogHeader><DialogTitle className="break-words">{t("Remove {name}?", { name: active.name })}</DialogTitle><DialogDescription>{t("To show that it is used up, set the quantity to 0 instead.")}</DialogDescription></DialogHeader>
            <DialogFooter>
              <DialogClose asChild><Button type="button" variant="outline" disabled={busy}>{t("Cancel")}</Button></DialogClose>
              <Button type="button" variant="destructive" disabled={busy} onClick={() => void submit(save(latest => {
                const item = latest.items.find(entry => entry.id === active.id);
                return item ? { action: "removeItem", id: item.id, expectedRevision: item.revision } : null;
              }))}>{t("Remove")}</Button>
            </DialogFooter>
          </>}
      </DialogContent>
    </Dialog>
  </section>;
}

export default function InventoryPage() {
  const { t } = useMemberLanguage();
  const [params] = useSearchParams();
  const tab = recordTabs.find(item => item.value === params.get("tab"))?.value;
  return <CurrentMembers>{() => tab ? <section aria-label={t("Inventory")} className="min-w-0"><StockRecords key={tab} tab={tab} back={path} /></section> : <InventoryView />}</CurrentMembers>;
}
