import { Link } from "react-router-dom";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@libs/components/ui/select";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { ProjectDatePicker } from "../ProjectManagement/ProjectDatePicker";
import { compactDateLabel, TaskStatusIcon } from "../ProjectManagement/ProjectIndicators";
import { SUPPLIES, type ItemSupply, type Supply } from "./components";

const icons = { unchecked: "backlog", order: "todo", ordered: "in_progress", have: "done" } as const;
type Supplied = { item: Pick<ItemSupply, "supply" | "deliveryOn"> & { id: string }; name: string; canEdit: boolean; onChange: SupplyChange };
export const SUPPLY_LABELS: Record<Supply, string> = { unchecked: "Not checked", order: "To order", ordered: "Ordered", have: "In stock" };
export type SupplyChange = (id: string, supply: Supply, deliveryOn: string | null) => void;

/** Whether an item has to be ordered. */
export function SupplySelect({ item, name, canEdit, onChange }: Supplied) {
  const { t } = useMemberLanguage();
  const { id, supply } = item;
  const shown = (value: Supply) => <span className="flex items-center gap-2 whitespace-nowrap"><TaskStatusIcon status={icons[value]} />{t(SUPPLY_LABELS[value])}</span>;
  if (!canEdit) return shown(supply);
  return <Select value={supply} onValueChange={value => onChange(id, value as Supply, null)}>
    <SelectTrigger size="sm" data-supply={supply} aria-label={t("Order status for {name}", { name })}
      className="-ml-2 w-[calc(100%+var(--spacing)*2)] gap-1 border-transparent bg-transparent px-2 shadow-none hover:bg-muted dark:bg-transparent dark:hover:bg-muted [&>svg:last-child]:hidden">
      <SelectValue>{shown(supply)}</SelectValue>
    </SelectTrigger>
    <SelectContent position="popper">{SUPPLIES.map(value => <SelectItem key={value} value={value}>{shown(value)}</SelectItem>)}</SelectContent>
  </Select>;
}

/** When an ordered item arrives, as the supplier has confirmed it. What nobody has checked may already be in the inventory. */
export function DeliveryDate({ item, name, canEdit, onChange }: Supplied) {
  const { t, language } = useMemberLanguage();
  const { id, supply, deliveryOn } = item;
  if (supply === "unchecked" && canEdit) return <Link to={`/production/inventory?q=${encodeURIComponent(name)}`} aria-label={t("Search inventory for {name}", { name })}
    className="rounded text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{t("Search inventory")}</Link>;
  if (supply !== "ordered") return null;
  if (!canEdit) return deliveryOn ? <time dateTime={deliveryOn}>{compactDateLabel(deliveryOn, language)}</time> : <span className="text-muted-foreground">–</span>;
  return <span data-delivery={deliveryOn ?? "missing"}><ProjectDatePicker id={`delivery-${id}`} label={t("Delivery date for {name}", { name })} placeholder={t("Add date")} value={deliveryOn} inline onChange={date => onChange(id, "ordered", date)} /></span>;
}
