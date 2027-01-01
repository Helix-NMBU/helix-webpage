import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@libs/components/ui/button";
import { SystemList, type OpenSubsystems } from "../Bom/SystemList";
import { systemTabs } from "../Bom/system-tabs";
import { bomRecord } from "../Bom/useBomWorkspace";
import type { MemberAction } from "../MemberPlatform/MemberActionsMenu";
import { RowsSkeleton } from "../MemberPlatform/LoadingSkeletons";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { keptRecord, useEarlyLoad } from "../MemberPlatform/kept-records";
import type { ProjectMember } from "../ProjectManagement/types";
import { canManageVehicleCatalog, vehicleCatalogPath } from "../VehicleCatalog/access";
import { useWorkspace } from "../Workspace/WorkspaceContext";
import { ComponentPage } from "./ComponentPage";
import { CurrentMembers, scheduleRecord, useSchedule } from "./useSchedule";

/** The subsystems of the car and the parts in them. A subsystem opens on its own page. */
function CarView({ members, managesCatalog }: { members: ProjectMember[]; managesCatalog: boolean }) {
  const { t } = useMemberLanguage();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { data, shown, plan, failed, busy, load, save } = useSchedule();
  const heading = useRef<HTMLHeadingElement>(null);
  // A task links here with its step.
  const componentId = params.get("component") ?? data?.steps.find(step => step.id === params.get("step"))?.componentId;
  const component = data?.components.find(item => item.id === componentId);
  // Opened from another page, the heading gets the focus like it does from the list.
  const { state } = useLocation();
  const focused = useRef(state?.from ? undefined : componentId);
  useEffect(() => {
    if (focused.current === componentId || !data) return;
    focused.current = componentId;
    heading.current?.focus();
  }, [componentId, data]);
  // The list stays as it was while a subsystem is open.
  const [toggled, setToggled] = useState<OpenSubsystems>(new Set());
  const address = useCallback((id?: string) => {
    const next = new URLSearchParams(params);
    for (const name of ["step", "concept", "section", "placement"]) next.delete(name);
    if (id) next.set("component", id); else next.delete("component");
    return `?${next}`;
  }, [params]);
  const build = params.get("build");
  const menu = useMemo((): MemberAction[] => [
    ...systemTabs.filter(tab => managesCatalog || !tab.managed).map(({ value, label }) => ({ label, onSelect: () => void navigate(`/production/systems?tab=${value}${build ? `&build=${build}` : ""}`) })),
    ...(managesCatalog ? [{ label: "Edit systems", onSelect: () => void navigate(vehicleCatalogPath) }] : []),
  ], [build, managesCatalog, navigate]);
  if (!data || !shown || !plan) return failed ? <Button type="button" size="sm" variant="outline" onClick={() => void load()}>{t("Try again")}</Button> : <RowsSkeleton label={t("Loading schedule")} columns={6} rows={8} />;

  return <section aria-label={t("Systems")} aria-busy={busy} className="flex min-w-0 flex-1 flex-col">
    {component ? <ComponentPage key={component.id} schedule={shown} allSteps={data.steps} plan={plan} component={component} members={members} heading={heading} back={address()} busy={busy} save={save} onChanged={() => void load(true)} />
      : <SystemList members={members} schedule={shown} allSteps={data.steps} plan={plan} heading={heading} address={address} toggled={toggled} onToggled={setToggled} menu={menu} />}
  </section>;
}

export default function SystemsPage() {
  const [params] = useSearchParams();
  const directory = useWorkspace();
  // The list shows once the schedule is there, so both are asked for at the same time.
  useEarlyLoad(bomRecord.key, bomRecord.load, !params.has("component") && !params.has("step") && (!directory?.data || !keptRecord(scheduleRecord.keep)));
  return <CurrentMembers>{directory => <CarView members={directory.members} managesCatalog={canManageVehicleCatalog(directory)} />}</CurrentMembers>;
}
