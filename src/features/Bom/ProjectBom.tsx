import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { IconLinkOff, IconRefresh } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { Skeleton } from "@libs/components/ui/skeleton";
import { MemberIconButton } from "../MemberPlatform/MemberIconButton";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import { MEMBER_ACCESS_CHANGED } from "../MemberPlatform/member-access-api";
import { clearProjectWorkspaceCache, ProjectRequestError } from "../ProjectManagement/repository";
import { partPath } from "../ProjectComponents/components";
import { ProjectLink, useRestoreProjectFocus } from "../Workspace/ProjectLink";
import { useWorkspace } from "../Workspace/WorkspaceContext";
import { Choice, revisionLabel } from "./BomForms";
import { summarizeBuild } from "./build-summary";
import type { BomProjectScope, ProjectLinkChange } from "./project-links";
import { bomProjectRepository } from "./repository";
import { SupplyDialog } from "./supply/SupplyDialog";
import type { BomWorkspace } from "./types";

export function projectPlacementRows(bom: BomWorkspace) {
  return bom.builds.flatMap(build => {
    const summary = summarizeBuild(bom, build.id);
    return summary.totals.flatMap(total => total.uses.map(node => ({
      ...node, build, label: revisionLabel(node.revision),
      path: build.name + " / " + summary.location(node),
      href: partPath({ buildId: build.id, placementId: node.placement.id }),
    })));
  });
}

type ProjectBomProps = { projectId: string } & (
  | { taskId?: never; taskRevision?: never; onTaskUnavailable?: never; onReloadTask?: never }
  | { taskId: string; taskRevision: number; onTaskUnavailable: () => void; onReloadTask: () => void }
);

function useProjectBom({ projectId, taskId, taskRevision, onTaskUnavailable, onReloadTask }: ProjectBomProps) {
  const { t } = useMemberLanguage();
  const notify = useNotify();
  const navigate = useNavigate();
  const refreshDirectory = useWorkspace()?.refresh;
  const [request] = useState(bomProjectRepository);
  const [data, setData] = useState<BomProjectScope>();
  const [selection, setSelection] = useState("");
  const [pending, setPending] = useState(true);
  const [stale, setStale] = useState(false);
  const generation = useRef(0);
  const saving = useRef(false);

  const run = useCallback(async (change?: ProjectLinkChange) => {
    if (saving.current) return;
    const current = ++generation.current;
    saving.current = !!change;
    setPending(true);
    try {
      const latest = await request.project(projectId, change).catch(async error => {
        if (!change || !(error instanceof ProjectRequestError) || error.status !== 403 || generation.current !== current) throw error;
        // Losing edit rights need not remove read access. Only keep the page after a fresh read.
        clearProjectWorkspaceCache();
        const readable = await request.project(projectId).catch(readError => {
          throw readError instanceof ProjectRequestError && readError.status === 401 ? readError : error;
        });
        if (generation.current === current) {
          void refreshDirectory?.();
          notify(t(taskId ? "Could not update task links" : "Could not update project links"), t(error.message),
            { variant: "error", href: null });
        }
        return readable;
      });
      if (generation.current !== current) return;
      const owner = taskId ? latest.tasks.find(task => task.id === taskId) : latest;
      if (!owner) {
        setData(undefined);
        setSelection("");
        onTaskUnavailable?.();
        return;
      }
      setData(latest);
      setStale(false);
      setSelection(id => owner.canManage && latest.bom.placements.some(p => p.id === id) &&
        (!taskId || latest.placementIds.includes(id)) && !owner.placementIds.includes(id) ? id : "");
    } catch (error) {
      if (generation.current !== current) return;
      const status = error instanceof ProjectRequestError ? error.status : 0;
      const lost = [401, 403, 404].includes(status);
      if (lost) {
        setData(undefined);
        setSelection("");
        clearProjectWorkspaceCache();
        onTaskUnavailable?.();
        // Leave either detail before the directory reload can remount a denied BOM.
        navigate(status === 401 ? "/login" : "/projects", { replace: true });
        window.dispatchEvent(new Event(MEMBER_ACCESS_CHANGED));
      }
      const conflict = status === 409;
      if (conflict || !change) setStale(true);
      notify(t(taskId ? "Could not update task links" : "Could not update project links"), error instanceof ProjectRequestError ? t(error.message) : t("Please try again."), {
        variant: "error", href: null,
        ...(!lost && (conflict || !status || status >= 500) ? { action: {
          label: t(conflict ? "Reload saved version" : "Try again"),
          onClick: () => { if (current === generation.current) void run(conflict ? undefined : change); },
        } } : {}),
      });
    } finally {
      if (generation.current === current) {
        saving.current = false;
        setPending(false);
      }
    }
  }, [projectId, taskId, onTaskUnavailable, request, t, navigate, notify, refreshDirectory]);

  useEffect(() => {
    const load = () => void run();
    load();
    window.addEventListener("focus", load);
    return () => {
      window.removeEventListener("focus", load);
      generation.current++;
      saving.current = false;
    };
  }, [run, taskRevision]);

  const task = data?.tasks.find(item => item.id === taskId);
  const changed = task && task.revision !== taskRevision;

  function save(action: "link" | "unlink", placementId: string) {
    if (!data || pending || stale || changed) return;
    const base = { placementId, season: data.bom.season, expectedVersion: data.bom.version,
      expectedRevision: data.revision, expectedLinkVersion: data.linkVersion };
    if (taskId) {
      if (task?.canManage && taskRevision !== undefined) void run({ ...base, action: action === "link" ? "link_task" : "unlink_task",
        taskId, expectedTaskRevision: taskRevision });
    } else void run({ ...base, action });
  }
  function select(value: string) {
    if (pending) return;
    generation.current++;
    setSelection(value);
  }
  return { data: data?.projectId === projectId ? data : undefined, pending, stale: changed || stale, selection, select, save,
    refresh: () => changed ? onReloadTask?.() : void run() };
}

export function ProjectBom(props: ProjectBomProps) {
  const { projectId, taskId } = props;
  const { t } = useMemberLanguage();
  const { data, pending, stale, selection, select, save, refresh } = useProjectBom(props);
  const rows = useMemo(() => data ? projectPlacementRows(data.bom) : [], [data]);
  useRestoreProjectFocus(!data);
  if (!data) return pending ? <Skeleton className="h-36" /> :
    <Button variant="outline" onClick={refresh}>{t("Try again")}</Button>;
  const owner = taskId ? data.tasks.find(item => item.id === taskId) : data;
  if (!owner) return <p className="text-sm text-muted-foreground">{t("This task is no longer available in this project.")}</p>;
  const linked = new Set(owner.placementIds);
  const allowed = new Set(data.placementIds);
  const available = rows.filter(row => !linked.has(row.placement.id) && (!taskId || allowed.has(row.placement.id)));
  const editable = owner.canManage && !data.bom.closed;
  return <section className="min-w-0 space-y-4" aria-label={t("Parts")} aria-busy={pending}>
    <header className="flex flex-wrap items-center gap-2">
      <h2 className="text-base font-medium">{t("Parts")} · {data.bom.season}</h2>
      {stale ? <Button size="sm" variant="outline" onClick={refresh} disabled={pending}>{t("Reload saved version")}</Button> :
        <MemberIconButton icon={IconRefresh} label={taskId ? "Refresh task placements" : "Refresh project placements"} onClick={refresh} disabled={pending} />}
    </header>
    {editable && available.length > 0 && <fieldset disabled={pending} className="flex min-w-0 flex-wrap items-end gap-2">
      <div className="min-w-0 flex-1 basis-60">
        <Choice label="Placement" value={selection} onChange={select}
          options={available.map(row => ({ value: row.placement.id, label: row.label + " · " + row.path + " · " + row.placement.id.slice(0, 8) }))} />
      </div>
      <Button disabled={!selection || stale} onClick={() => save("link", selection)}>{t("Link placement")}</Button>
    </fieldset>}
    {!linked.size ? <p className="rounded-lg border px-4 py-10 text-center text-sm text-muted-foreground">
      {t(taskId ? "No placements linked to this task." : "No placements linked to this project.")}
    </p> : <ul className="divide-y text-sm">
      {rows.filter(row => linked.has(row.placement.id)).map(row =>
        <li key={row.placement.id} className="flex flex-wrap items-center gap-3 py-3">
          <div className="min-w-0 flex-1 basis-48 [overflow-wrap:anywhere]">
            <Link className="font-medium underline-offset-4 hover:underline" to={row.href}>
              {row.label} · {row.placement.id.slice(0, 8)}
            </Link>
            <p className="mt-1 text-xs text-muted-foreground">{row.path}</p>
            {!taskId && data.tasks.filter(item => item.placementIds.includes(row.placement.id)).map(item =>
              <ProjectLink key={item.id} to={"/tasks/" + item.id}
                className="mt-1 block w-fit text-xs underline underline-offset-2">{item.title}</ProjectLink>)}
          </div>
          <span className="tabular-nums"><span className="sr-only">{t("Build quantity")} </span>{row.quantity} {row.placement.unit}</span>
          <SupplyDialog projectId={projectId} placementId={row.placement.id} label={row.label}
            revisionId={row.placement.revisionId} unit={row.placement.unit} project={{ pending, stale, refresh }} />
          {editable && <MemberIconButton icon={IconLinkOff} label="Unlink placement · {name} · {id}"
            values={{ name: row.label, id: row.placement.id.slice(0, 8) }} disabled={pending || stale}
            onClick={() => save("unlink", row.placement.id)} />}
        </li>)}
    </ul>}
    {taskId && <Link to={"/projects/" + projectId + "?tab=bom"} className="inline-block text-sm underline underline-offset-2">
      {t("Open project parts")}
    </Link>}
    {!taskId && !rows.length && <Link to="/production/systems?view=list" className="text-sm underline">{t("Open systems")}</Link>}
  </section>;
}
