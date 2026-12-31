import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@libs/components/ui/table";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { SUPPLIES, type Supply } from "../ProjectComponents/components";
import { DeliveryDate, SUPPLY_LABELS, SupplySelect } from "../ProjectComponents/SupplyFields";
import { ListGroup, useListGroups } from "../ProjectManagement/ListGroup";
import type { Plan } from "./plan";
import { canPlan, componentStages, type Schedule, type ScheduledComponent } from "./schedule";
import { useReturnState } from "./ScheduleGrid";
import { Day } from "./Slack";

/** The parts of every finished design, by order status. The ones that are needed first come first. */
export function OrderList({ schedule, plan, address, onChange }: {
  schedule: Schedule; plan: Plan; address: (componentId: string) => string; onChange: (component: ScheduledComponent, itemId: string, supply: Supply, deliveryOn: string | null) => Promise<boolean>;
}) {
  const { t } = useMemberLanguage();
  const groups = useListGroups();
  const opened = useReturnState();
  const table = useRef<HTMLTableElement>(null);
  const [moved, setMoved] = useState<string>();
  const rows = schedule.components.filter(component => component.readyAt).flatMap(component => {
    const needed = componentStages(component, schedule.steps, plan.steps).find(stage => stage.stage === "prepare")?.dates?.latest ?? null;
    // A possible extra has no name here until somebody decides to get it.
    return component.supplies.flatMap(part => part.name === null ? [] : [{ part, name: part.name, component, needed, canEdit: canPlan(schedule, component) }]);
  }).sort((a, b) => (a.needed ?? "9").localeCompare(b.needed ?? "9") || a.component.name.localeCompare(b.component.name) || a.name.localeCompare(b.name));
  // A part moves to another group with its status, and takes the focus along.
  useEffect(() => {
    if (!moved) return;
    setMoved(undefined);
    table.current?.querySelector<HTMLElement>(`[data-part="${CSS.escape(moved)}"] [role="combobox"]`)?.focus({ preventScroll: true });
  }, [moved]);
  if (!rows.length) return <p className="py-10 text-center text-sm text-muted-foreground">{t("No parts to order")}</p>;
  return <Table ref={table} aria-label={t("Orders")} className="[&_td]:h-9 [&_td]:py-0">
    <TableHeader><TableRow className="hover:bg-transparent">
      <TableHead className="w-full">{t("Part")}</TableHead><TableHead className="hidden min-w-32 lg:table-cell">{t("Subsystem")}</TableHead><TableHead className="text-right">{t("Qty")}</TableHead>
      <TableHead className="lg:min-w-32 lg:pl-6!">{t("Order status")}</TableHead><TableHead className="lg:min-w-24">{t("Delivery")}</TableHead><TableHead className="text-right lg:min-w-24">{t("Needed by")}</TableHead>
    </TableRow></TableHeader>
    {SUPPLIES.map(supply => {
      const parts = rows.filter(row => row.part.supply === supply);
      return parts.length > 0 && <TableBody key={supply}>
        <TableRow className="hover:bg-transparent"><TableCell colSpan={6} className="p-0!"><ListGroup id={supply} groups={groups} count={parts.length}>{t(SUPPLY_LABELS[supply])}</ListGroup></TableCell></TableRow>
        {groups.isOpen(supply) && parts.map(({ part, name, component, needed, canEdit }) => {
          const change = (id: string, next: Supply, deliveryOn: string | null) => void onChange(component, id, next, deliveryOn).then(saved => { if (saved && next !== supply) setMoved(id); });
          const from = <Link to={address(component.id)} state={opened} className="rounded text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{component.name}</Link>;
          return <TableRow key={part.id} data-part={part.id}>
            <TableCell className="min-w-32 whitespace-normal break-words"><p className="font-medium">{name}</p><p className="text-xs lg:hidden">{from}</p></TableCell>
            <TableCell className="hidden whitespace-normal lg:table-cell">{from}</TableCell>
            <TableCell className="text-right tabular-nums">{part.quantity}</TableCell>
            <TableCell className="lg:pl-6!"><SupplySelect item={part} name={name} canEdit={canEdit} onChange={change} /></TableCell>
            <TableCell className="tabular-nums"><DeliveryDate item={part} name={name} canEdit={canEdit} onChange={change} /></TableCell>
            <TableCell className="text-right tabular-nums">{needed && supply !== "have" && <Day date={needed} late={!!part.deliveryOn && part.deliveryOn > needed} />}</TableCell>
          </TableRow>;
        })}
      </TableBody>;
    })}
  </Table>;
}
