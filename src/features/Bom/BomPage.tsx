import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Costing } from "./costing/Costing";
import { useNavigate, useSearchParams } from "react-router-dom";
import { IconRefresh } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { Skeleton } from "@libs/components/ui/skeleton";
import { WeightTab } from "./weight/WeightTab";
import { useWeightText } from "./weight/copy";
import { summarizeBuild } from "./build-summary";
import { BuildTotals, Placements, RevisionName } from "./BuildTables";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@libs/components/ui/tabs";
import { MemberIconButton } from "../MemberPlatform/MemberIconButton";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { MEMBER_ACCESS_CHANGED } from "../MemberPlatform/member-access-api";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import { clearProjectWorkspaceCache, ProjectRequestError } from "../ProjectManagement/repository";
import { useWorkspace } from "../Workspace/WorkspaceContext";
import { canBrowseBom } from "./access";
import { BomEntry, Choice } from "./BomForms";
import { canEditSubsystem, parseBomChange } from "./model";
import { Testing } from "./testing/Testing";
import { Inventory } from "./stock/Inventory";
import { bomRepository } from "./repository";
import type { SaveBom } from "./useBomSave";
import type { BomChange, BomWorkspace } from "./types";

function BuildView({ data, save, refresh, loading, conflict, onDenied }: {
  onDenied: (status: number) => void;
  data: BomWorkspace; save: SaveBom; refresh: () => void; loading: boolean; conflict: boolean;
}) {
  const { t } = useMemberLanguage();
  const weightText = useWeightText();
  const [params, setParams] = useSearchParams();
  const build = data.builds.find(item => item.id === params.get("build")) ?? data.builds[0];
  useEffect(() => {
    if (!build || params.get("build") === build.id) return;
    const pinned = new URLSearchParams(params);
    pinned.set("build", build.id);
    setParams(pinned, { replace: true });
  }, [build, params, setParams]);
  const summary = useMemo(() => build && summarizeBuild(data, build.id), [data, build]);
  const [otherTab, setOtherTab] = useState("placements");
  const tab = params.get("tab") === "testing" ? "testing" : otherTab;
  const setTab = (value: string) => {
    if (value !== "testing") setOtherTab(value);
    if (value === "testing" || tab === "testing") {
      setParams(previous => {
        if (value === "testing") previous.set("tab", value);
        else previous.delete("tab");
        return previous;
      }, { replace: true });
    }
  };
  const editable = data.subsystems.some(item => canEditSubsystem(data, item.id));
  const select = (build: string) => {
    setParams(previous => { previous.set("build", build); previous.delete("placement"); previous.delete("tab"); return previous; });
    setOtherTab("placements");
  };
  const props = {
    data, buildId: build?.id ?? "", reload: conflict ? refresh : undefined,
    save: async (change: BomChange, retry: () => void) => {
      if (!await save(change, retry)) return false;
      if (change.action === "create_build") select(change.build.id);
      else setTab(change.action === "add_revision" ? "revisions" : "placements");
      return true;
    },
  };

  return <section className="min-w-0 space-y-5" aria-label={t("Bill of materials")}>
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div data-tour-target="bom" className="flex min-w-0 items-end gap-2">
        {build ? <div className="w-72 min-w-0"><Choice label={t("Car build · {season}", { season: data.season })}
          value={build.id} onChange={select} options={data.builds.map(item => ({ value: item.id, label: item.name }))} /></div>
          : <p className="py-2 text-sm font-medium">{t("Car build · {season}", { season: data.season })}</p>}
        <MemberIconButton label="Refresh bill of materials" icon={IconRefresh} onClick={refresh} disabled={loading} size="icon" />
      </div>
      <div className="flex flex-wrap gap-2">
        {data.canManage && !data.closed && <BomEntry {...props} action="create_build" />}
        {build && editable && <BomEntry {...props} action="add_revision" />}
        {build && editable && data.revisions.length > 0 && <BomEntry key={build.id} {...props} action="place_revision" />}
      </div>
    </header>
    {!summary ? <p className="rounded-lg border px-4 py-12 text-center text-sm text-muted-foreground">{t("No builds in this season yet.")}</p> :
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="group-data-horizontal/tabs:h-auto max-w-full flex-wrap justify-start" aria-label={t("Bill of materials")}>
          <TabsTrigger data-bom-placements-tab="" value="placements">{t("Placements")}</TabsTrigger>
          <TabsTrigger value="totals">{t("Totals")}</TabsTrigger>
          <TabsTrigger data-weight-tab="" value="weight">{weightText("Weight")}</TabsTrigger>
          <TabsTrigger value="revisions">{t("Season revisions")}</TabsTrigger>
          <TabsTrigger value="inventory">{t("Inventory")}</TabsTrigger>
          <TabsTrigger value="testing">{t("Testing")}</TabsTrigger>
          {data.canManage && <TabsTrigger value="costing">{t("Costing")}</TabsTrigger>}
        </TabsList>
        <TabsContent value="placements"><Placements onDenied={onDenied} key={build.id} data={data} save={save} reload={props.reload} summary={summary} /></TabsContent>
        <TabsContent value="inventory" className="min-w-0">
          <Inventory key={build.id} bom={data} buildId={build.id} onDenied={onDenied} reloadBom={refresh} />
        </TabsContent>
        <TabsContent value="testing" className="min-w-0">
          <Testing key={build.id} bom={data} buildId={build.id} onDenied={onDenied} reloadBom={refresh} />
        </TabsContent>
        <TabsContent value="totals"><BuildTotals summary={summary} /></TabsContent>
        <TabsContent value="weight"><WeightTab key={build.id} data={data} buildId={build.id} summary={summary} refresh={refresh} /></TabsContent>
        <TabsContent value="revisions">
          {!data.revisions.length ? <p className="py-10 text-center text-sm text-muted-foreground">{t("No revisions in this season yet.")}</p> :
            <ul className="divide-y text-sm">{data.revisions.map(item => <li key={item.id} className="py-3"><RevisionName item={item} /></li>)}</ul>}
        </TabsContent>
        {data.canManage && <TabsContent value="costing">
          <Costing key={build.id + ":" + data.viewerId} data={data} buildId={build.id} refresh={refresh} />
        </TabsContent>}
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

  if (!directory?.data) return directory?.loading ? <Skeleton className="h-40" /> :
    <Button variant="outline" onClick={() => void directory?.refresh()}>{t("Try again")}</Button>;
  if (!allowed) return <p className="text-sm text-muted-foreground">{t("Current membership is required.")}</p>;
  if (!data) return loading ? <Skeleton className="h-40" /> :
    <Button variant="outline" onClick={() => void run()}>{t("Try again")}</Button>;
  return <BuildView onDenied={onDenied} key={data.season} data={data} save={run} refresh={refresh} loading={loading} conflict={conflict} />;
}
