import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { IconList, IconSchema, IconTool } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { canBrowseBom } from "../Bom/access";
import { MemberActionsMenu } from "../MemberPlatform/MemberActionsMenu";
import { RowsSkeleton } from "../MemberPlatform/LoadingSkeletons";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { useSharedRecord } from "../MemberPlatform/useSharedRecord";
import { ViewSwitch } from "../MemberPlatform/ViewSwitch";
import { osloDate } from "../ProjectManagement/model";
import type { ProjectMember } from "../ProjectManagement/types";
import { canManageVehicleCatalog, vehicleCatalogPath } from "../VehicleCatalog/access";
import { useWorkspace } from "../Workspace/WorkspaceContext";
import { CarCanvas } from "./CarCanvas";
import { ComponentPage } from "./ComponentPage";
import { scheduleRepository } from "./repository";
import { planSchedule, type Schedule, type ScheduleChange } from "./schedule";
import { MachineQueues, ScheduleGrid } from "./ScheduleGrid";
import { stepChanges } from "./step-changes";
import type { CanvasView } from "./useCanvas";

const views = [{ value: "network", label: "Activity network", icon: IconSchema }, { value: "components", label: "Components", icon: IconList }, { value: "machines", label: "Machines", icon: IconTool }] as const;
const record = { id: "schedule-load", loadError: "Could not load the schedule", saveError: "Could not save the schedule", ...scheduleRepository };

function ScheduleView({ members, managesCatalog }: { members: ProjectMember[]; managesCatalog: boolean }) {
  const { t } = useMemberLanguage();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { data, failed, busy, load, save } = useSharedRecord<Schedule, ScheduleChange>(record);
  const heading = useRef<HTMLHeadingElement>(null);
  const today = osloDate();
  const plan = useMemo(() => data && planSchedule(data, today), [data, today]);
  // A task links here with its step.
  const componentId = params.get("component") ?? data?.steps.find(step => step.id === params.get("step"))?.componentId;
  const component = data?.components.find(item => item.id === componentId);
  // Opened from a project, the heading gets the focus like it does from the schedule itself.
  const { state } = useLocation();
  const shown = useRef(state?.from ? undefined : componentId);
  useEffect(() => {
    if (shown.current === componentId || !data) return;
    shown.current = componentId;
    heading.current?.focus();
  }, [componentId, data]);
  const view = views.find(item => item.value === params.get("view")) ?? views[0];
  // The canvas stays where it was while a component is open.
  const canvas = useRef<CanvasView>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const address = useCallback((id?: string) => {
    const next = new URLSearchParams(params);
    next.delete("step");
    next.delete("concept");
    if (id) next.set("component", id); else next.delete("component");
    return `?${next}`;
  }, [params]);
  const changes = useMemo(() => stepChanges(save), [save]);
  if (!data || !plan) return failed ? <Button type="button" size="sm" variant="outline" onClick={() => void load()}>{t("Try again")}</Button> : <RowsSkeleton label={t("Loading schedule")} columns={6} rows={8} />;
  return <section aria-label={t("Schedule")} aria-busy={busy} className="flex flex-1 flex-col">
    {component ? <ComponentPage key={component.id} schedule={data} plan={plan} component={component} members={members} heading={heading} back={address()} busy={busy} save={save} onOpen={id => void navigate(address(id))} onChanged={() => void load(true)} />
      : !data.components.length ? <div className="py-10 text-center text-sm text-muted-foreground"><p>{t("No components yet")}</p><p>{t("Components are added under Design in a project.")}</p>
        {managesCatalog && <Button asChild size="sm" variant="outline" className="mt-3"><Link to={vehicleCatalogPath}>{t("Edit vehicle systems")}</Link></Button>}</div>
        : <div className="flex flex-1 flex-col gap-3">
          <div className="flex min-h-8 items-center justify-between gap-3">
            <h2 ref={heading} tabIndex={-1} className="flex items-baseline gap-2 text-base font-medium outline-none">{t(view.label)}
              <span className="text-xs font-normal tabular-nums text-muted-foreground">{view.value === "machines" ? plan.machines.length : data.components.length}</span></h2>
            <div className="flex items-center gap-1.5"><ViewSwitch label="View" options={views} value={view.value} onChange={value => {
              const next = new URLSearchParams(params);
              if (value !== "network") next.set("view", value); else next.delete("view");
              setParams(next, { replace: true });
            }} />
            {managesCatalog && <MemberActionsMenu name={t("Schedule")} actions={[{ label: "Edit vehicle systems", onSelect: () => navigate(vehicleCatalogPath) }]} />}</div>
          </div>
          {view.value === "machines" ? <MachineQueues schedule={data} plan={plan} address={address} />
            : view.value === "network" ? <CarCanvas schedule={data} plan={plan} members={members} memory={{ view: canvas, selected, onSelect: setSelected, open, onOpen: setOpen }} address={address} busy={busy} changes={changes} />
            : <ScheduleGrid schedule={data} plan={plan} address={address} onPlan={id => void changes.plan(id)} />}
        </div>}
  </section>;
}

export default function SchedulePage() {
  const directory = useWorkspace();
  const { t } = useMemberLanguage();
  if (!directory?.data) return directory?.loading ? <RowsSkeleton label={t("Loading schedule")} columns={6} rows={8} />
    : <Button variant="outline" onClick={() => void directory?.refresh()}>{t("Try again")}</Button>;
  if (!canBrowseBom(directory.data)) return <p className="text-sm text-muted-foreground">{t("Current membership is required.")}</p>;
  return <ScheduleView members={directory.data.members} managesCatalog={canManageVehicleCatalog(directory.data)} />;
}
