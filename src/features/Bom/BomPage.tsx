import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Costing } from "./costing/Costing";
import { useNavigate, useSearchParams } from "react-router-dom";
import { IconAdjustmentsHorizontal, IconDownload, IconRefresh } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import {
  DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@libs/components/ui/dropdown-menu";
import { BomSkeleton } from "../MemberPlatform/LoadingSkeletons";
import { BuildWeight } from "./weight/Weight";
import { useBuildWeights } from "./weight/useBuildWeights";
import { summarizeBuild, type BuildSummary } from "./build-summary";
import { bomDocument, bomFileName, downloadJson } from "./download";
import { BuildTotals, Placements, RevisionName } from "./BuildTables";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@libs/components/ui/tabs";
import { MemberIconButton } from "../MemberPlatform/MemberIconButton";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { MEMBER_ACCESS_CHANGED } from "../MemberPlatform/member-access-api";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import { clearProjectWorkspaceCache, ProjectRequestError } from "../ProjectManagement/repository";
import { useWorkspace } from "../Workspace/WorkspaceContext";
import { canBrowseBom } from "./access";
import { BomEntry, entryLabels } from "./BomForms";
import { RecordActions, type OpenedDialog } from "./RecordActions";
import { SearchableSelect } from "@libs/components/ui/searchable-select";
import { canEditSubsystem, parseBomChange } from "./model";
import { Testing } from "./testing/Testing";
import { Inventory } from "./stock/Inventory";
import { bomRepository } from "./repository";
import type { SaveBom } from "./useBomSave";
import type { BomChange, BomWorkspace } from "./types";

const iconButton = { variant: "outline", className: "rounded-full" } as const;

/** The parts of the build by vehicle system or summed by part, with their weight when it is chosen. */
function BuildParts({ data, buildId, summary, byPart, weight, save, reload, refresh, onDenied }: {
  data: BomWorkspace; buildId: string; summary: BuildSummary; byPart: boolean; weight: boolean;
  save: SaveBom; reload?: () => void; refresh: () => void; onDenied: (status: number) => void;
}) {
  const { t } = useMemberLanguage();
  const weights = useBuildWeights({ data, buildId, summary, refresh, enabled: weight });
  return <>
    {weight && summary.totals.length > 0 && (weights.total || weights.pending ? <BuildWeight weights={weights} />
      : <Button variant="outline" size="sm" onClick={refresh}>{t("Try again")}</Button>)}
    {byPart ? <BuildTotals summary={summary} weights={weights} />
      : <Placements onDenied={onDenied} data={data} save={save} reload={reload} summary={summary} weights={weights} />}
    {weights.dialog}
  </>;
}

function BuildView({ data, save, refresh, loading, conflict, onDenied }: {
  onDenied: (status: number) => void;
  data: BomWorkspace; save: SaveBom; refresh: () => void; loading: boolean; conflict: boolean;
}) {
  const { t } = useMemberLanguage();
  const [params, setParams] = useSearchParams();
  const build = data.builds.find(item => item.id === params.get("build")) ?? data.builds[0];
  useEffect(() => {
    if (!build || params.get("build") === build.id) return;
    const pinned = new URLSearchParams(params);
    pinned.set("build", build.id);
    setParams(pinned, { replace: true });
  }, [build, params, setParams]);
  const summary = useMemo(() => build && summarizeBuild(data, build.id), [data, build]);
  const requestedTab = params.get("tab");
  const tab = requestedTab && (["revisions", "inventory", "testing"].includes(requestedTab)
    || requestedTab === "cost" && data.canManage) ? requestedTab : "build";
  const byPart = params.get("group") === "part";
  const weight = params.get("weight") === "1";
  /** An empty value goes back to the default. */
  const setParam = (name: string, value: string) => {
    setParams(previous => {
      if (value) previous.set(name, value);
      else previous.delete(name);
      return previous;
    }, { replace: true });
  };
  const setTab = (value: string) => setParam("tab", value === "build" ? "" : value);
  const editable = data.subsystems.some(item => canEditSubsystem(data, item.id));
  const select = (build: string) => {
    setParams(previous => { previous.set("build", build); previous.delete("placement"); previous.delete("tab"); return previous; });
  };
  const props = {
    data, buildId: build?.id ?? "", reload: conflict ? refresh : undefined,
    save: async (change: BomChange, retry: () => void) => {
      if (!await save(change, retry)) return false;
      if (change.action === "create_build") select(change.build.id);
      else setTab(change.action === "add_revision" ? "revisions" : "build");
      return true;
    },
  };

  const entries = [
    ...(build && editable && data.revisions.length ? ["place_revision" as const] : []),
    ...(build && editable ? ["add_revision" as const] : []),
    ...(data.canManage && !data.closed ? ["create_build" as const] : []),
  ].map(action => ({
    // A draft placement belongs to the build it was started in.
    id: action === "place_revision" ? action + build.id : action, label: entryLabels[action].title,
    dialog: (opened: OpenedDialog) => <BomEntry {...props} action={action} opened={opened} />,
  }));
  const label = t("Car build · {season}", { season: data.season });

  return <section className="min-w-0 space-y-3" aria-label={t("Parts")}>
    <header className="flex flex-wrap items-center gap-1.5">
      <div data-tour-target="bom" className="mr-auto min-w-0">
        {build ? <SearchableSelect label={label} value={build.id} onChange={select} options={data.builds.map(item => ({ value: item.id, label: item.name }))}
          placeholder={t("Choose…")} searchPlaceholder={t("Search…")} emptyLabel={t("No results found.")} className="min-h-8 w-auto max-w-80 py-1 font-medium" />
          : <p className="text-sm font-medium">{label}</p>}
      </div>
      <MemberIconButton {...iconButton} label="Refresh parts" icon={IconRefresh} onClick={refresh} disabled={loading} />
      {summary && tab === "build" && <DropdownMenu>
        <DropdownMenuTrigger asChild><MemberIconButton {...iconButton} label="View settings" icon={IconAdjustmentsHorizontal} /></DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuLabel>{t("Grouping")}</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={byPart ? "part" : ""} onValueChange={value => setParam("group", value)}>
            <DropdownMenuRadioItem value="">{t("Vehicle system")}</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="part">{t("Part")}</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <DropdownMenuCheckboxItem checked={weight} onCheckedChange={checked => setParam("weight", checked ? "1" : "")}>{t("Weight")}</DropdownMenuCheckboxItem>
        </DropdownMenuContent>
      </DropdownMenu>}
      {build && summary && summary.totals.length > 0 && <MemberIconButton {...iconButton} label="Download bill of materials" icon={IconDownload}
        onClick={() => downloadJson(bomFileName(data.season, build), bomDocument(data, build, summary, new Date().toISOString()))} />}
      {/* The other tabs have their own main action. */}
      {["build", "revisions"].includes(tab) && <RecordActions name={t("Parts")} label="New" actions={entries} />}
    </header>
    {!summary ? <p className="py-10 text-center text-sm text-muted-foreground">{t("No builds in this season yet.")}</p> :
      <Tabs value={tab} onValueChange={setTab} className="gap-3">
        <TabsList data-bom-tabs="" className="group-data-horizontal/tabs:h-auto max-w-full flex-wrap justify-start gap-1 rounded-none bg-transparent p-0" aria-label={t("Parts")}>
          {[
            ["build", "Build"],
            ...(data.canManage ? [["cost", "Cost & CO₂e"]] : []),
            ["revisions", "Season revisions"], ["inventory", "Inventory"], ["testing", "Testing"],
          ].map(([value, title]) => <TabsTrigger key={value} value={value}
            className="h-8 flex-none rounded-full border-border bg-transparent px-3 py-0 text-muted-foreground data-[state=active]:bg-muted data-[state=active]:text-foreground">{t(title)}</TabsTrigger>)}
        </TabsList>
        <TabsContent value="build" className="min-w-0">
          <BuildParts key={build.id} data={data} buildId={build.id} summary={summary} byPart={byPart} weight={weight}
            save={save} reload={props.reload} refresh={refresh} onDenied={onDenied} />
        </TabsContent>
        {data.canManage && <TabsContent value="cost">
          <Costing key={build.id + ":" + data.viewerId} data={data} buildId={build.id} refresh={refresh} />
        </TabsContent>}
        <TabsContent value="inventory" className="min-w-0">
          <Inventory key={build.id} bom={data} buildId={build.id} onDenied={onDenied} reloadBom={refresh} />
        </TabsContent>
        <TabsContent value="testing" className="min-w-0">
          <Testing key={build.id} bom={data} buildId={build.id} onDenied={onDenied} reloadBom={refresh} />
        </TabsContent>
        <TabsContent value="revisions">
          {!data.revisions.length ? <p className="py-10 text-center text-sm text-muted-foreground">{t("No revisions in this season yet.")}</p> :
            <ul className="divide-y text-sm">{data.revisions.map(item => <li key={item.id} className="px-2 py-2"><RevisionName item={item} /></li>)}</ul>}
        </TabsContent>
      </Tabs>}
  </section>;
}

function alreadyCreated(data: BomWorkspace, change: BomChange) {
  if (data.season !== change.season) return false;
  const normalized = parseBomChange(change);
  function matches<T extends { id: string }>(rows: T[], draft: T) {
    const row = rows.find(item => item.id === draft.id);
    return row && (Object.keys(draft) as (keyof T)[]).every(key => row[key] === draft[key]);
  }
  switch (normalized.action) {
    case "create_build": return matches(data.builds, normalized.build);
    case "add_revision": return matches(data.revisions, normalized.revision);
    case "place_revision": return matches(data.placements, normalized.placement);
    default: return false;
  }
}

export default function BomPage() {
  const directory = useWorkspace();
  const allowed = canBrowseBom(directory?.data);
  const { t } = useMemberLanguage();
  const navigate = useNavigate();
  const notify = useNotify();
  const [request] = useState(bomRepository);
  const [data, setData] = useState<BomWorkspace | null>(null);
  const [loading, setLoading] = useState(true);
  const [conflict, setConflict] = useState(false);
  const generation = useRef(0);
  const saving = useRef(false);

  const refreshDirectory = directory?.refresh;
  const onDenied = useCallback((status: number) => {
    // Either the engineering read or its linked work index can observe revoked membership first.
    generation.current++;
    clearProjectWorkspaceCache();
    setData(null);
    navigate(status === 401 ? "/login" : "/", { replace: true });
    window.dispatchEvent(new Event(MEMBER_ACCESS_CHANGED));
  }, [navigate]);

  const run = useCallback(async (change?: BomChange, retry?: () => void): Promise<boolean> => {
    if (saving.current || !allowed) return false;
    const current = ++generation.current;
    saving.current = !!change;
    setLoading(true);
    try {
      const next = await request(change).catch(async error => {
        if (change && error instanceof ProjectRequestError && error.status === 403 && generation.current === current) {
          // A former editor may still be a reader. Never treat this recheck as a successful write.
          clearProjectWorkspaceCache();
          const readable = await request().catch(readError => {
            throw readError instanceof ProjectRequestError && readError.status === 401 ? readError : error;
          });
          if (generation.current === current) {
            setData(readable);
            void refreshDirectory?.();
            notify(t("Could not save the bill of materials"), t(error.message), { variant: "error", href: null });
          }
          return null;
        }
        // The previous response may have been lost after a successful insert.
        if (change && error instanceof ProjectRequestError && error.status === 409 &&
            !["edit_placement", "remove_placement"].includes(change.action)) {
          const latest = await request();
          if (alreadyCreated(latest, change)) return latest;
        }
        throw error;
      });
      if (!next || generation.current !== current) return false;
      setConflict(false);
      setData(next);
      return true;
    } catch (error) {
      if (generation.current !== current) return false;
      const status = error instanceof ProjectRequestError ? error.status : 0;
      if (change && status === 409) setConflict(true);
      const denied = status === 401 || status === 403;
      if (denied) onDenied(status);
      const recover = change && (!status || status >= 500) ? retry :
        !change || status === 409 ? () => void run() : undefined;
      notify(t(change ? "Could not save the bill of materials" : "Could not load the bill of materials"),
        error instanceof ProjectRequestError ? t(error.message) : t("Try again."), {
          variant: "error", href: null,
          ...(!denied && recover ? {
            action: { label: t(change && status === 409 ? "Reload saved version" : "Try again"), onClick: () => { if (generation.current === current) recover(); } },
          } : {}),
        });
      return false;
    } finally {
      if (generation.current === current) {
        setLoading(false);
        saving.current = false;
      }
    }
  }, [allowed, onDenied, notify, request, t, refreshDirectory]);

  const refresh = useCallback(() => { void run(); }, [run]);

  useEffect(() => {
    if (allowed) void run();
    return () => { generation.current++; saving.current = false; };
  }, [allowed, run]);

  if (!directory?.data) return directory?.loading ? <BomSkeleton /> :
    <Button variant="outline" onClick={() => void directory?.refresh()}>{t("Try again")}</Button>;
  if (!allowed) return <p className="text-sm text-muted-foreground">{t("Current membership is required.")}</p>;
  if (!data) return loading ? <BomSkeleton /> :
    <Button variant="outline" onClick={() => void run()}>{t("Try again")}</Button>;
  return <BuildView onDenied={onDenied} key={data.season} data={data} save={run} refresh={refresh} loading={loading} conflict={conflict} />;
}
