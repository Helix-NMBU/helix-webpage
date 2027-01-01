import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { IconList, IconSchema } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { SystemList, type OpenSubsystems } from "../Bom/SystemList";
import { systemTabs, isSystemTab } from "../Bom/system-tabs";
import { bomRecord } from "../Bom/useBomWorkspace";
import { MemberActionsMenu, type MemberAction } from "../MemberPlatform/MemberActionsMenu";
import { RowsSkeleton } from "../MemberPlatform/LoadingSkeletons";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { keptRecord, useEarlyLoad } from "../MemberPlatform/kept-records";
import { ViewSwitch } from "../MemberPlatform/ViewSwitch";
import type { ProjectMember } from "../ProjectManagement/types";
import { canManageVehicleCatalog, vehicleCatalogPath } from "../VehicleCatalog/access";
import { useWorkspace } from "../Workspace/WorkspaceContext";
import { CarCanvas } from "./CarCanvas";
import { ComponentPage } from "./ComponentPage";
import type { CanvasView } from "./useCanvas";
import { CurrentMembers, scheduleRecord, useSchedule } from "./useSchedule";

const views = [{ value: "canvas", label: "Canvas", icon: IconSchema }, { value: "list", label: "List", icon: IconList }] as const;

const showsList = (params: URLSearchParams) => params.get("view") === "list" || isSystemTab(params.get("tab"));

/** The car of the season: its systems, their subsystems and the parts in them. A subsystem opens on its own page. */
function CarView({ members, managesCatalog }: { members: ProjectMember[]; managesCatalog: boolean }) {
  const { t } = useMemberLanguage();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { data, shown, plan, failed, busy, load, save, changes } = useSchedule();
  const heading = useRef<HTMLHeadingElement>(null);
  // A task links here with its step.
  const componentId = params.get("component") ?? data?.steps.find(step => step.id === params.get("step"))?.componentId;
  const component = data?.components.find(item => item.id === componentId);
  // Opened from another page, the heading gets the focus like it does from the car itself.
  const { state } = useLocation();
  const focused = useRef(state?.from ? undefined : componentId);
  useEffect(() => {
    if (focused.current === componentId || !data) return;
    focused.current = componentId;
    heading.current?.focus();
  }, [componentId, data]);
  // The canvas and the list stay as they were while a subsystem is open.
  const canvas = useRef<CanvasView>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [toggled, setToggled] = useState<OpenSubsystems>(new Set());
  const address = useCallback((id?: string) => {
    const next = new URLSearchParams(params);
    for (const name of ["step", "concept", "section", "placement"]) next.delete(name);
    if (id) next.set("component", id); else next.delete("component");
    return `?${next}`;
  }, [params]);
  const build = params.get("build");
  const menu = useMemo((): MemberAction[] => [
    ...systemTabs.filter(tab => managesCatalog || !tab.managed).map(({ value, label }) => ({ label, onSelect: () => void navigate(`/production/systems?view=list&tab=${value}${build ? `&build=${build}` : ""}`) })),
    ...(managesCatalog ? [{ label: "Edit systems", onSelect: () => void navigate(vehicleCatalogPath) }] : []),
  ], [build, managesCatalog, navigate]);
  if (!data || !shown || !plan) return failed ? <Button type="button" size="sm" variant="outline" onClick={() => void load()}>{t("Try again")}</Button> : <RowsSkeleton label={t("Loading schedule")} columns={6} rows={8} />;

  const list = showsList(params);
  const viewSwitch = <ViewSwitch label="View" options={views} value={list ? "list" : "canvas"} onChange={value => {
    const next = new URLSearchParams(params);
    if (value === "list") next.set("view", value); else next.delete("view");
    setParams(next, { replace: true });
  }} />;
  return <section aria-label={t("Systems")} aria-busy={busy} className="flex min-w-0 flex-1 flex-col">
    {component ? <ComponentPage key={component.id} schedule={shown} allSteps={data.steps} plan={plan} component={component} members={members} heading={heading} back={address()} busy={busy} save={save} onChanged={() => void load(true)} />
      : list ? <SystemList members={members} schedule={shown} allSteps={data.steps} plan={plan} heading={heading} address={address} toggled={toggled} onToggled={setToggled} viewSwitch={viewSwitch} menu={menu} />
        : <div className="flex flex-1 flex-col gap-3">
          <div data-tour-target="bom" className="flex min-h-8 items-center justify-between gap-3">
            <h2 ref={heading} tabIndex={-1} className="text-base font-medium outline-none">{data.season}</h2>
            <div className="flex items-center gap-1.5">{viewSwitch}<MemberActionsMenu name={t("Systems")} actions={menu} /></div>
          </div>
          {data.components.length ? <CarCanvas schedule={shown} all={data.steps} plan={plan} members={members} memory={{ view: canvas, selected, onSelect: setSelected, open, onOpen: setOpen }} address={address} busy={busy} changes={changes} />
            : <div className="py-10 text-center text-sm text-muted-foreground"><p>{t("No subsystems yet")}</p><p>{t("Subsystems are added under Design in a project.")}</p>
              {managesCatalog && <Button asChild size="sm" variant="outline" className="mt-3"><Link to={vehicleCatalogPath}>{t("Edit systems")}</Link></Button>}</div>}
        </div>}
  </section>;
}

export default function SystemsPage() {
  const [params] = useSearchParams();
  const directory = useWorkspace();
  // The list shows once the schedule is there, so both are asked for at the same time.
  useEarlyLoad(bomRecord.key, bomRecord.load, showsList(params) && !params.has("component") && !params.has("step") && (!directory?.data || !keptRecord(scheduleRecord.keep)));
  return <CurrentMembers>{directory => <CarView members={directory.members} managesCatalog={canManageVehicleCatalog(directory)} />}</CurrentMembers>;
}
