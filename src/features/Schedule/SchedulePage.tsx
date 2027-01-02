import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { IconAdjustmentsHorizontal, IconList, IconPackage, IconSchema, IconTool } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@libs/components/ui/dropdown-menu";
import { MemberIconButton } from "../MemberPlatform/MemberIconButton";
import { RowsSkeleton } from "../MemberPlatform/LoadingSkeletons";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { ViewSwitch } from "../MemberPlatform/ViewSwitch";
import { componentPath } from "../ProjectComponents/components";
import type { ProjectMember } from "../ProjectManagement/types";
import { canManageVehicleCatalog, vehicleCatalogPath } from "../VehicleCatalog/access";
import { CarCanvas, type CanvasMemory } from "./CarCanvas";
import { OrderList } from "./OrderList";
import { inProduction } from "./schedule";
import { GROUPINGS, MachineQueues, ScheduleGrid } from "./ScheduleGrid";
import type { CanvasView } from "./useCanvas";
import { CurrentMembers, useSchedule } from "./useSchedule";

const views = [{ value: "canvas", label: "Canvas", icon: IconSchema }, { value: "plan", label: "Plan", icon: IconList }, { value: "orders", label: "Orders", icon: IconPackage }, { value: "machines", label: "Machines", icon: IconTool }] as const;

// A subsystem opens on its own page. The canvas keeps its place, its selection and its open cards until the member leaves Engineering.
const kept = { view: { current: null as CanvasView | null }, selected: null as string | null, open: new Set<string>() as ReadonlySet<string> };
function useCanvasMemory(): CanvasMemory {
  const [selected, setSelected] = useState(kept.selected);
  const [open, setOpen] = useState(kept.open);
  return useMemo(() => ({
    view: kept.view, selected, open,
    onSelect: id => { kept.selected = id; setSelected(id); },
    onOpen: next => { kept.open = next; setOpen(next); },
  }), [selected, open]);
}

/** The steps of a subsystem. */
const productionPath = (id: string) => `${componentPath(id)}&section=production`;

/** The car on its way to the finish, what to order and make, and when. */
function ScheduleView({ members, managesCatalog }: { members: ProjectMember[]; managesCatalog: boolean }) {
  const { t } = useMemberLanguage();
  const [params, setParams] = useSearchParams();
  const { data, shown, plan, failed, busy, load, save, changes } = useSchedule();
  const memory = useCanvasMemory();
  // A subsystem comes in when its design is locked.
  const schedule = useMemo(() => shown && { ...shown, components: shown.components.filter(component => inProduction(component, shown.steps)) }, [shown]);
  const view = views.find(item => item.value === params.get("view")) ?? views[0];
  const grouping = GROUPINGS.find(item => item.value === params.get("group"))?.value ?? "";
  const choose = (name: string, value: string) => {
    const next = new URLSearchParams(params);
    next.delete("collapsed");
    if (value) next.set(name, value); else next.delete(name);
    setParams(next, { replace: true });
  };
  if (!data || !shown || !schedule || !plan) return failed ? <Button type="button" size="sm" variant="outline" onClick={() => void load()}>{t("Try again")}</Button> : <RowsSkeleton label={t("Loading schedule")} columns={6} rows={8} />;
  return <section aria-label={t("Schedule")} aria-busy={busy} className="flex min-w-0 flex-1 flex-col gap-3">
    <div className="flex min-h-8 items-center justify-between gap-3">
      {/* The canvas needs no title, since the breadcrumb already shows where the member is. */}
      <h2 className={view.value === "canvas" ? "sr-only" : "text-base font-medium"}>{t(view.label)}</h2>
      <div className="ml-auto flex items-center gap-1.5">
        {view.value === "plan" && <DropdownMenu>
          <DropdownMenuTrigger asChild><MemberIconButton label="View settings" icon={IconAdjustmentsHorizontal} /></DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuLabel>{t("Grouping")}</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={grouping} onValueChange={value => choose("group", value)}>{GROUPINGS.map(({ value, label }) => <DropdownMenuRadioItem key={value} value={value}>{t(label)}</DropdownMenuRadioItem>)}</DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>}
        <ViewSwitch label="View" options={views} value={view.value} onChange={value => choose("view", value === "canvas" ? "" : value)} />
      </div>
    </div>
    {view.value === "canvas" ? data.components.length
      ? <CarCanvas schedule={shown} all={data.steps} plan={plan} members={members} memory={memory} address={componentPath} busy={busy} changes={changes} />
      : <div className="py-10 text-center text-sm text-muted-foreground"><p>{t("No subsystems yet")}</p><p>{t("Subsystems are added under Design in a project.")}</p>
        {managesCatalog && <Button asChild size="sm" variant="outline" className="mt-3"><Link to={vehicleCatalogPath}>{t("Edit systems")}</Link></Button>}</div>
    : view.value === "machines" ? <MachineQueues schedule={data} plan={plan} address={productionPath} />
      : !schedule.components.length ? <div className="py-10 text-center text-sm text-muted-foreground"><p>{t("No locked designs yet")}</p>
        <Button asChild size="sm" variant="outline" className="mt-3"><Link to="/production/systems">{t("Open systems")}</Link></Button></div>
        : view.value === "orders" ? <OrderList schedule={schedule} plan={plan} address={componentPath}
          onChange={(component, itemId, supply, deliveryOn) => save(() => ({ projectId: component.projectId, order: { action: "setSupply", componentId: component.id, itemId, supply, deliveryOn } }))} />
          : <ScheduleGrid schedule={schedule} plan={plan} grouping={grouping} address={productionPath} onPlan={id => void changes.plan(id)} />}
  </section>;
}

export default function SchedulePage() {
  return <CurrentMembers>{directory => <ScheduleView members={directory.members} managesCatalog={canManageVehicleCatalog(directory)} />}</CurrentMembers>;
}
