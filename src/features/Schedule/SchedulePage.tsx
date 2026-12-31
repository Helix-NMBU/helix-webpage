import { useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { IconAdjustmentsHorizontal, IconList, IconPackage, IconTool } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@libs/components/ui/dropdown-menu";
import { MemberIconButton } from "../MemberPlatform/MemberIconButton";
import { RowsSkeleton } from "../MemberPlatform/LoadingSkeletons";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { ViewSwitch } from "../MemberPlatform/ViewSwitch";
import { componentPath } from "../ProjectComponents/components";
import { OrderList } from "./OrderList";
import { inProduction } from "./schedule";
import { GROUPINGS, MachineQueues, ScheduleGrid } from "./ScheduleGrid";
import { CurrentMembers, useSchedule } from "./useSchedule";

const views = [{ value: "plan", label: "Plan", icon: IconList }, { value: "orders", label: "Orders", icon: IconPackage }, { value: "machines", label: "Machines", icon: IconTool }] as const;
/** The steps of a subsystem. */
const productionPath = (id: string) => `${componentPath(id)}&section=production`;

/** What to order and make for the car, and when. A subsystem comes in when its design is finished. */
function ScheduleView() {
  const { t } = useMemberLanguage();
  const [params, setParams] = useSearchParams();
  const { data, shown, plan, failed, busy, load, save, changes } = useSchedule();
  const schedule = useMemo(() => shown && { ...shown, components: shown.components.filter(component => inProduction(component, shown.steps)) }, [shown]);
  const view = views.find(item => item.value === params.get("view")) ?? views[0];
  const grouping = GROUPINGS.find(item => item.value === params.get("group"))?.value ?? "";
  const choose = (name: string, value: string) => {
    const next = new URLSearchParams(params);
    next.delete("collapsed");
    if (value) next.set(name, value); else next.delete(name);
    setParams(next, { replace: true });
  };
  if (!data || !schedule || !plan) return failed ? <Button type="button" size="sm" variant="outline" onClick={() => void load()}>{t("Try again")}</Button> : <RowsSkeleton label={t("Loading schedule")} columns={6} rows={8} />;
  return <section aria-label={t("Schedule")} aria-busy={busy} className="flex flex-1 flex-col gap-3">
    {!schedule.components.length ? <div className="py-10 text-center text-sm text-muted-foreground"><p>{t("No locked designs yet")}</p>
      <Button asChild size="sm" variant="outline" className="mt-3"><Link to="/production/systems">{t("Open systems")}</Link></Button></div> : <>
      <div className="flex min-h-8 items-center justify-between gap-3">
        <h2 className="text-base font-medium">{t(view.label)}</h2>
        <div className="flex items-center gap-1.5">
          {view.value === "plan" && <DropdownMenu>
            <DropdownMenuTrigger asChild><MemberIconButton label="View settings" icon={IconAdjustmentsHorizontal} /></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuLabel>{t("Grouping")}</DropdownMenuLabel>
              <DropdownMenuRadioGroup value={grouping} onValueChange={value => choose("group", value)}>{GROUPINGS.map(({ value, label }) => <DropdownMenuRadioItem key={value} value={value}>{t(label)}</DropdownMenuRadioItem>)}</DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>}
          <ViewSwitch label="View" options={views} value={view.value} onChange={value => choose("view", value === "plan" ? "" : value)} />
        </div>
      </div>
      {view.value === "machines" ? <MachineQueues schedule={data} plan={plan} address={productionPath} />
        : view.value === "orders" ? <OrderList schedule={schedule} plan={plan} address={componentPath}
          onChange={(component, itemId, supply, deliveryOn) => save(() => ({ projectId: component.projectId, order: { action: "setSupply", componentId: component.id, itemId, supply, deliveryOn } }))} />
        : <ScheduleGrid schedule={schedule} plan={plan} grouping={grouping} address={productionPath} onPlan={id => void changes.plan(id)} />}
    </>}
  </section>;
}

export default function SchedulePage() {
  return <CurrentMembers>{() => <ScheduleView />}</CurrentMembers>;
}
