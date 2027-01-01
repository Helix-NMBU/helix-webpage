import { useMemo, type ReactNode, type RefObject } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { IconAdjustmentsHorizontal, IconArrowLeft, IconRefresh } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import {
  DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@libs/components/ui/dropdown-menu";
import { SearchableSelect } from "@libs/components/ui/searchable-select";
import type { MemberAction } from "../MemberPlatform/MemberActionsMenu";
import { BomSkeleton } from "../MemberPlatform/LoadingSkeletons";
import { MemberIconButton } from "../MemberPlatform/MemberIconButton";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import type { ProjectMember } from "../ProjectManagement/types";
import type { Plan } from "../Schedule/plan";
import type { Schedule, Step } from "../Schedule/schedule";
import { BomEntry, entryLabels } from "./BomForms";
import { summarizeBuild, type BuildSummary } from "./build-summary";
import { BuildTotals, Placements, RevisionName } from "./BuildTables";
import { systemTabs, isSystemTab } from "./system-tabs";
import { Costing } from "./costing/Costing";
import { bomDocument, bomFileName, downloadJson } from "./download";
import { canEditSubsystem } from "./model";
import { RecordActions, type OpenedDialog } from "./RecordActions";
import type { BomChange, BomWorkspace } from "./types";
import type { SaveBom } from "./useBomSave";
import { useBomWorkspace } from "./useBomWorkspace";
import { useBuildWeights } from "./weight/useBuildWeights";
import { BuildWeight } from "./weight/Weight";

/** The subsystems that are the other way around from what the view settings say. */
export type OpenSubsystems = ReadonlySet<string>;
interface CarProps {
  members: ProjectMember[]; schedule: Schedule; /** Also the steps that are not shown yet, for how far the car is. */ allSteps: Step[]; plan: Plan; heading: RefObject<HTMLHeadingElement | null>; address: (componentId: string) => string;
  toggled: OpenSubsystems; onToggled: (toggled: OpenSubsystems) => void; viewSwitch: ReactNode; /** What leads to the rest of the car. */ menu: MemberAction[];
}

/** The parts of the car by subsystem or summed by part, with their weight when it is chosen. */
function BuildParts({ data, buildId, summary, byPart, weight, save, reload, refresh, onDenied, ...car }: Pick<CarProps, "members" | "schedule" | "allSteps" | "plan" | "address" | "toggled" | "onToggled"> & {
  data: BomWorkspace; buildId: string; summary: BuildSummary; byPart: boolean; weight: boolean;
  save: SaveBom; reload?: () => void; refresh: () => void; onDenied: (status: number) => void;
}) {
  const { t } = useMemberLanguage();
  const weights = useBuildWeights({ data, buildId, summary, refresh, enabled: weight });
  return <>
    {weight && summary.totals.length > 0 && (weights.total || weights.pending ? <BuildWeight weights={weights} />
      : <Button variant="outline" size="sm" onClick={refresh}>{t("Try again")}</Button>)}
    {byPart ? <BuildTotals summary={summary} weights={weights} />
      : <Placements {...car} onDenied={onDenied} data={data} save={save} reload={reload} summary={summary} weights={weights} />}
    {weights.dialog}
  </>;
}

function BuildView({ data, save, refresh, loading, conflict, onDenied, heading, viewSwitch, menu, ...car }: CarProps & {
  onDenied: (status: number) => void;
  data: BomWorkspace; save: SaveBom; refresh: () => void; loading: boolean; conflict: boolean;
}) {
  const { t } = useMemberLanguage();
  const [params, setParams] = useSearchParams();
  // There is one car each season. Older seasons can have more.
  const build = data.builds.find(item => item.id === params.get("build")) ?? data.builds[0];
  const summary = useMemo(() => build && summarizeBuild(data, build.id), [data, build]);
  const requested = params.get("tab");
  const tab = isSystemTab(requested) && (requested !== "cost" || data.canManage) ? requested : null;
  const byPart = params.get("group") === "part", weight = params.get("weight") === "1", open = params.get("parts") === "1";
  /** An empty value goes back to the default. */
  const setParam = (name: string, value: string) => setParams(previous => {
    if (value) previous.set(name, value); else previous.delete(name);
    return previous;
  }, { replace: true });
  const { onToggled, toggled } = car;
  // A new part is shown where it went.
  const reveal = (subsystemId: string) => { if (toggled.has(subsystemId) === open) onToggled(new Set(open ? [...toggled].filter(id => id !== subsystemId) : [...toggled, subsystemId])); };
  if (!build || !summary) return <div className="py-10 text-center text-sm text-muted-foreground"><p>{t("This season has no car yet. Try again.")}</p>
    <Button type="button" size="sm" variant="outline" className="mt-3" onClick={refresh}>{t("Try again")}</Button></div>;
  const reload = conflict ? refresh : undefined;
  const entry = {
    data, buildId: build.id, reload,
    save: async (change: BomChange, retry: () => void) => {
      if (!await save(change, retry)) return false;
      if (change.action === "place_revision") reveal(change.placement.subsystemId);
      setParam("tab", change.action === "add_revision" ? "revisions" : "");
      return true;
    },
  };
  const editable = data.subsystems.some(item => canEditSubsystem(data, item.id));
  const entries = [...(editable && data.revisions.length ? ["place_revision" as const] : []), ...(editable ? ["add_revision" as const] : [])].map(action => ({
    // A draft placement belongs to the build it was started in.
    id: action === "place_revision" ? action + build.id : action, label: entryLabels[action].title,
    dialog: (opened: OpenedDialog) => <BomEntry {...entry} action={action} opened={opened} />,
  }));
  const download = { label: "Download bill of materials", onSelect: () => downloadJson(bomFileName(data.season, build), bomDocument(data, build, summary, new Date().toISOString())) };
  const actions = <RecordActions name={t("Systems")} actions={entries} more={[...(summary.totals.length ? [download] : []), ...menu]} />;
  const refreshing = <MemberIconButton label="Refresh parts" icon={IconRefresh} onClick={refresh} disabled={loading} />;
  const title = "text-base font-medium outline-none";

  if (tab) return <div className="min-w-0 space-y-3">
    <div>
      <Link to={"?view=list" + (params.get("build") ? "&build=" + build.id : "")} className="inline-flex items-center gap-1 rounded text-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><IconArrowLeft className="size-4" aria-hidden="true" />{t("Systems")}</Link>
      <div className="flex min-h-8 items-center gap-1.5"><h2 ref={heading} data-systems-heading="" tabIndex={-1} className={title + " mr-auto"}>{t(systemTabs.find(item => item.value === tab)!.label)}</h2>{refreshing}{tab === "revisions" && actions}</div>
    </div>
    {tab === "cost" ? <Costing key={build.id + ":" + data.viewerId} data={data} buildId={build.id} refresh={refresh} />
      : !data.revisions.length ? <p className="py-10 text-center text-sm text-muted-foreground">{t("No parts in this season yet.")}</p>
        : <ul aria-label={t("Part versions")} className="divide-y text-sm">{data.revisions.map(item => <li key={item.id} className="px-2 py-2"><RevisionName item={item} /></li>)}</ul>}
  </div>;
  return <div className="min-w-0 space-y-3">
    <header data-tour-target="bom" className="flex min-h-8 flex-wrap items-center gap-1.5">
      <h2 ref={heading} data-systems-heading="" tabIndex={-1} className={data.builds.length > 1 ? "sr-only" : title + " mr-auto"}>{data.season}</h2>
      {data.builds.length > 1 && <div className="mr-auto min-w-0"><SearchableSelect label={t("Car build · {season}", { season: data.season })} value={build.id} options={data.builds.map(item => ({ value: item.id, label: item.name }))}
        onChange={id => setParams(previous => { previous.set("build", id); previous.delete("placement"); return previous; })}
        placeholder={t("Choose…")} searchPlaceholder={t("Search…")} emptyLabel={t("No results found.")} className="min-h-8 w-auto max-w-80 py-1 font-medium" /></div>}
      {refreshing}
      <DropdownMenu>
        <DropdownMenuTrigger asChild><MemberIconButton label="View settings" icon={IconAdjustmentsHorizontal} /></DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuLabel>{t("Grouping")}</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={byPart ? "part" : ""} onValueChange={value => setParam("group", value)}>
            <DropdownMenuRadioItem value="">{t("System")}</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="part">{t("Part")}</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          {!byPart && <DropdownMenuCheckboxItem checked={open} onCheckedChange={checked => { onToggled(new Set()); setParam("parts", checked ? "1" : ""); }}>{t("Show all parts")}</DropdownMenuCheckboxItem>}
          <DropdownMenuCheckboxItem checked={weight} onCheckedChange={checked => setParam("weight", checked ? "1" : "")}>{t("Weight")}</DropdownMenuCheckboxItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {viewSwitch}{actions}
    </header>
    <BuildParts key={build.id} {...car} data={data} buildId={build.id} summary={summary} byPart={byPart} weight={weight} save={save} reload={reload} refresh={refresh} onDenied={onDenied} />
  </div>;
}

/** The list of the car. The caller lets current members in. */
export function SystemList(props: CarProps) {
  const { t } = useMemberLanguage();
  const { data, loading, conflict, run, refresh, onDenied } = useBomWorkspace();
  if (!data) return loading ? <BomSkeleton /> :
    <Button variant="outline" onClick={() => void run()}>{t("Try again")}</Button>;
  return <BuildView {...props} onDenied={onDenied} key={data.season} data={data} save={run} refresh={refresh} loading={loading} conflict={conflict} />;
}
