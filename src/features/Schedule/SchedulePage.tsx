import { useEffect, useMemo, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { IconList, IconTool } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { canBrowseBom } from "../Bom/access";
import { RowsSkeleton } from "../MemberPlatform/LoadingSkeletons";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { useSharedRecord } from "../MemberPlatform/useSharedRecord";
import { ViewSwitch } from "../MemberPlatform/ViewSwitch";
import { osloDate } from "../ProjectManagement/model";
import type { ProjectMember } from "../ProjectManagement/types";
import { useWorkspace } from "../Workspace/WorkspaceContext";
import { ComponentSchedule } from "./ComponentSchedule";
import { scheduleRepository } from "./repository";
import { planSchedule, type Schedule, type ScheduleChange } from "./schedule";
import { MachineQueues, ScheduleGrid } from "./ScheduleGrid";

const views = [{ value: "components", label: "Components", icon: IconList }, { value: "machines", label: "Machines", icon: IconTool }] as const;
const record = { id: "schedule-load", loadError: "Could not load the schedule", saveError: "Could not save the schedule", ...scheduleRepository };

function ScheduleView({ members }: { members: ProjectMember[] }) {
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
  const shown = useRef(componentId);
  useEffect(() => {
    if (shown.current === componentId || !data) return;
    shown.current = componentId;
    heading.current?.focus();
  }, [componentId, data]);
  const machines = params.get("view") === "machines";
  const address = (id?: string) => {
    const next = new URLSearchParams(params);
    next.delete("step");
    if (id) next.set("component", id); else next.delete("component");
    return `?${next}`;
  };
  if (!data || !plan) return failed ? <Button type="button" size="sm" variant="outline" onClick={() => void load()}>{t("Try again")}</Button> : <RowsSkeleton label={t("Loading schedule")} columns={6} rows={8} />;
  return <section aria-label={t("Schedule")} aria-busy={busy}>
    {component ? <ComponentSchedule key={component.id} schedule={data} plan={plan} component={component} members={members} heading={heading} back={address()} busy={busy} save={save} onOpen={id => void navigate(address(id))} />
      : !data.components.length ? <div className="py-10 text-center text-sm text-muted-foreground"><p>{t("No components yet")}</p><p>{t("Components are added under Design in a project.")}</p></div>
        : <div className="space-y-3">
          <div className="flex min-h-8 items-center justify-between gap-3">
            <h2 ref={heading} tabIndex={-1} className="flex items-baseline gap-2 text-base font-medium outline-none">{t(machines ? "Machines" : "Components")}
              <span className="text-xs font-normal tabular-nums text-muted-foreground">{machines ? plan.machines.length : data.components.length}</span></h2>
            <ViewSwitch label="View" options={views} value={machines ? "machines" : "components"} onChange={view => {
              const next = new URLSearchParams(params);
              if (view === "machines") next.set("view", view); else next.delete("view");
              setParams(next, { replace: true });
            }} />
          </div>
          {machines ? <MachineQueues schedule={data} plan={plan} address={address} />
            : <ScheduleGrid schedule={data} plan={plan} address={address} onPlan={id => void save(() => ({ action: "planComponent", componentId: id }))} />}
        </div>}
  </section>;
}

export default function SchedulePage() {
  const directory = useWorkspace();
  const { t } = useMemberLanguage();
  if (!directory?.data) return directory?.loading ? <RowsSkeleton label={t("Loading schedule")} columns={6} rows={8} />
    : <Button variant="outline" onClick={() => void directory?.refresh()}>{t("Try again")}</Button>;
  if (!canBrowseBom(directory.data)) return <p className="text-sm text-muted-foreground">{t("Current membership is required.")}</p>;
  return <ScheduleView members={directory.data.members} />;
}
