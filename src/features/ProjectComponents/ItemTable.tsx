import { useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import { Link } from "react-router-dom";
import { IconExternalLink } from "@tabler/icons-react";
import { Badge } from "@libs/components/ui/badge";
import { Input } from "@libs/components/ui/input";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@libs/components/ui/table";
import { cn } from "@libs/lib/utils";
import { PartStageSelect } from "../Bom/PartStage";
import type { PartStage } from "../Bom/types";
import { formatNok } from "../Finance/money";
import { MemberActionsMenu } from "../MemberPlatform/MemberActionsMenu";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import {
  partPath, componentTotals, formatAmount, ITEM_DESCRIPTION_LIMIT, itemTotal, priceToOre, supplierFields, type ComponentItem, type ItemFields, type ProjectItem,
} from "./components";
import { InlineField, inlineStyle } from "./InlineField";
import { readSheetRows } from "./sheet-rows";
import { DeliveryDate, SupplySelect, type SupplyChange } from "./SupplyFields";

const EMPTY = { description: "", supplier: "", quantity: "", price: "" };
/** Runs while saving, so an invalid value is reported like any other refused save. */
export type ItemChange = (item: ComponentItem) => ComponentItem;
const numeric = "text-right tabular-nums";
// The supplier is the first column to go when the space is narrow.
const supplierColumn = "hidden @lg:table-cell";
const toQuantity = (value: string) => value.trim() ? Number(value) : NaN;

export function ItemTable({ items, editing, ordering, canEdit, onStage, onSupply, onChange, onAdd, onRemove, onPasteProblem }: {
  items: ProjectItem[]; editing: boolean; /** The design is finished, and its items are ordered. */ ordering: boolean; canEdit: boolean;
  onSupply: SupplyChange;
  onStage: (id: string, stage: PartStage) => void;
  onChange: (id: string, change: ItemChange) => Promise<boolean>;
  onAdd: (create: () => ItemFields[]) => Promise<boolean>;
  onRemove: (id: string) => Promise<boolean>;
  onPasteProblem: (text: string) => void;
}) {
  const { t } = useMemberLanguage();
  const { expected, extra, hasExtra } = componentTotals(items);
  // A bought part only needs its order status.
  const placed = items.some(item => item.part && item.source === "make");
  const [draft, setDraft] = useState(EMPTY);
  const adding = useRef<HTMLInputElement>(null);
  const names = useRef(new Map<string, HTMLTextAreaElement>());

  async function add() {
    if (!draft.description.trim()) return;
    const typed = draft;
    // The row is free for the next item at once. Refused text comes back unless something new was typed.
    setDraft(EMPTY);
    adding.current?.focus();
    const saved = await onAdd(() => [{
      description: typed.description, quantity: typed.quantity.trim() ? toQuantity(typed.quantity) : 1, unitOre: priceToOre(typed.price), source: "buy", extra: false, ...supplierFields(typed.supplier),
    }]);
    if (!saved) setDraft(current => current === EMPTY ? typed : current);
  }
  function paste(event: ClipboardEvent) {
    const text = event.clipboardData.getData("text/plain");
    if (!/[\t\n]/.test(text.trim())) return;
    event.preventDefault();
    const rows = readSheetRows(text);
    const ready = rows.flatMap(row => "item" in row ? [row.item] : []);
    if (ready.length < rows.length) onPasteProblem(text);
    else if (ready.length) void onAdd(() => ready);
  }
  const cell = (field: keyof typeof EMPTY, label: string, className?: string) => <Input aria-label={t(label)} value={draft[field]}
    // The other cells appear once there is something to add.
    className={cn(inlineStyle, "h-auto", className, field !== "description" && !draft.description.trim() && "invisible")}
    placeholder={field === "description" ? t("Add or paste items…") : field === "quantity" ? "1" : undefined} inputMode={field === "price" || field === "quantity" ? "decimal" : undefined}
    maxLength={field === "description" ? ITEM_DESCRIPTION_LIMIT : 2048} ref={field === "description" ? adding : undefined} onPaste={field === "description" ? paste : undefined}
    onChange={event => { const { value } = event.target; setDraft(current => ({ ...current, [field]: value })); }}
    onKeyDown={(event: KeyboardEvent) => { if (event.key === "Enter" && !event.nativeEvent.isComposing) { event.preventDefault(); void add(); } }} />;

  if (!items.length && !editing) return <p className="text-sm text-muted-foreground">{t("No items")}</p>;
  return <div className="@container">
    <Table aria-label={t("Parts and materials")} className="[&_td]:px-0.5 [&_td]:py-0.5">
      <TableHeader><TableRow className="hover:bg-transparent">
        <TableHead className="w-full">{t("Item")}</TableHead>
        <TableHead className={supplierColumn}>{t("Supplier")}</TableHead>
        <TableHead className={numeric}>{t("Qty")}</TableHead>
        <TableHead className={numeric}>{t("Price")}</TableHead>
        <TableHead className={numeric}>{t("Total")}</TableHead>
        {ordering && <><TableHead className="pl-6!">{t("Order status")}</TableHead><TableHead>{t("Delivery")}</TableHead></>}
        {placed && <TableHead className="pl-6!">{t("Status")}</TableHead>}
        {editing && <TableHead><span className="sr-only">{t("Actions")}</span></TableHead>}
      </TableRow></TableHeader>
      <TableBody className="[&_tr:last-child]:border-b">
        {items.map(item => {
          const { id, description: name, quantity, unitOre, supplier, link, source, part } = item;
          const price = unitOre === null ? "" : formatAmount(BigInt(unitOre));
          const tags = [source === "make" && "Made in-house", item.extra && "Possible extra"].filter(tag => tag !== false);
          const site = link && <a href={link} target="_blank" rel="noopener noreferrer" aria-label={t("Open {name}", { name: supplier || name })}
            className="shrink-0 rounded p-1 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><IconExternalLink className="size-4" aria-hidden="true" /></a>;
          return <TableRow key={id} className="hover:bg-transparent">
            <TableCell className="min-w-32 whitespace-normal">
              <div className={cn("flex items-center gap-2", tags.length > 0 && "flex-wrap @lg:flex-nowrap")}>
                {editing ? <InlineField label={t("Item name")} required className={tags.length ? "w-auto" : undefined} value={name} maxLength={ITEM_DESCRIPTION_LIMIT} onSave={value => onChange(id, current => ({ ...current, description: value }))}
                  inputRef={node => { if (node) names.current.set(id, node); else names.current.delete(id); }} /> : <span className="min-w-0 px-1.5 py-1.5 break-words">{name}
                  {part && <Link to={partPath(part)}
                    className="block w-fit rounded text-xs text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{part.number} {part.revision}</Link>}</span>}
                {tags.map(tag => <Badge key={tag} variant="outline" className="shrink-0 font-normal text-muted-foreground">{t(tag)}</Badge>)}
              </div>
            </TableCell>
            <TableCell className={supplierColumn}><div className="flex w-40 items-center">
              {editing ? <InlineField label={t("Supplier for {name}", { name })} value={supplier} maxLength={2048} onSave={value => onChange(id, current => ({ ...current, ...supplierFields(value, current) }))} />
                : <span className="truncate px-1.5">{supplier}</span>}{site}</div></TableCell>
            <TableCell className={numeric}>{editing ? <InlineField label={t("Quantity for {name}", { name })} required inputMode="numeric" className="min-w-12 text-right" value={String(quantity)}
              onSave={value => onChange(id, current => ({ ...current, quantity: toQuantity(value) }))} /> : <span className="px-1.5">{quantity}</span>}</TableCell>
            <TableCell className={numeric}>{editing ? <InlineField label={t("Price for {name}", { name })} inputMode="decimal" placeholder="–" className="min-w-20 text-right" value={price}
              onSave={value => onChange(id, current => ({ ...current, unitOre: priceToOre(value) }))} /> : <span className="px-1.5">{price || "–"}</span>}</TableCell>
            <TableCell className={cn(numeric, "px-2!")}>{unitOre === null ? <span className="text-muted-foreground">–</span> : formatAmount(itemTotal(item))}</TableCell>
            {ordering && <><TableCell className="pl-6!"><SupplySelect item={item} name={name} canEdit={canEdit} onChange={onSupply} /></TableCell>
              <TableCell className="min-w-24 px-2! tabular-nums"><DeliveryDate item={item} name={name} canEdit={canEdit} onChange={onSupply} /></TableCell></>}
            {placed && <TableCell className="pl-6!">{part && source === "make" && <PartStageSelect name={name} part={part} canEdit={canEdit} onChange={stage => onStage(id, stage)} />}</TableCell>}
            {editing && <TableCell className="w-9"><MemberActionsMenu name={name} actions={[
              { label: "Edit", onSelect: () => names.current.get(id)?.focus() },
              { label: "Made in-house", checked: source === "make", onCheckedChange: checked => void onChange(id, current => ({ ...current, source: checked ? "make" : "buy" })) },
              { label: "Possible extra", checked: item.extra, onCheckedChange: checked => void onChange(id, current => ({ ...current, extra: checked })) },
              { label: "Remove", destructive: true, onSelect: () => { adding.current?.focus(); void onRemove(id); } },
            ]} /></TableCell>}
          </TableRow>;
        })}
        {editing && <TableRow className="hover:bg-transparent">
          <TableCell>{cell("description", "New item")}</TableCell>
          <TableCell className={supplierColumn}>{cell("supplier", "Supplier")}</TableCell>
          <TableCell>{cell("quantity", "Quantity", "w-16 text-right")}</TableCell>
          <TableCell>{cell("price", "Price", "w-24 text-right")}</TableCell>
          <TableCell /><TableCell />
        </TableRow>}
      </TableBody>
      {items.length > 0 && <TableFooter className="border-0 bg-transparent [&_td]:pt-2 [&_tr]:border-0">
        <Sum label="Total" amount={expected} trailing={Number(editing || placed) + (ordering ? 2 : 0)} />
        {hasExtra && <Sum label="Possible extra" amount={extra} trailing={Number(editing || placed) + (ordering ? 2 : 0)} className="font-normal text-muted-foreground [&_td]:pt-0" />}
      </TableFooter>}
    </Table>
  </div>;
}

function Sum({ label, amount, trailing, className }: { label: string; amount: bigint; /** Columns after the total. */ trailing: number; className?: string }) {
  const { t } = useMemberLanguage();
  return <TableRow className={cn("hover:bg-transparent", className)}>
    <TableCell className="px-2!">{t(label)}</TableCell><TableCell className={supplierColumn} />
    <TableCell colSpan={3} className={cn(numeric, "px-2!")}>{formatNok(amount).replace(/,00$/, "")}</TableCell>{trailing > 0 && <TableCell colSpan={trailing} />}
  </TableRow>;
}
