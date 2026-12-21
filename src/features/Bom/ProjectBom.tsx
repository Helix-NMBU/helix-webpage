import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { IconLinkOff, IconRefresh } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { Skeleton } from "@libs/components/ui/skeleton";
import { MemberIconButton } from "../MemberPlatform/MemberIconButton";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import { ProjectRequestError } from "../ProjectManagement/repository";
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
      href: "/production/bom?build=" + build.id + "&placement=" + node.placement.id,
    })));
  });
}

function useProjectBom(projectId: string) {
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
      const latest = await request.project(projectId, change);
      if (generation.current !== current) return;
      setData(latest);
      setStale(false);
      setSelection(id => latest.canManage && latest.bom.placements.some(p => p.id === id) && !latest.placementIds.includes(id) ? id : "");
    } catch (error) {
      if (generation.current !== current) return;
      const status = error instanceof ProjectRequestError ? error.status : 0;
      const lost = [401, 403, 404].includes(status);
      if (lost || !change) setData(undefined);
      if (lost) {
        setSelection("");
        if (status === 401) navigate("/login", { replace: true });
        else void refreshDirectory?.();
      }
      const conflict = status === 409;
      if (conflict) setStale(true);
      notify(t("Could not update project links"), error instanceof ProjectRequestError ? t(error.message) : t("Please try again."), {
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
  }, [projectId, request, t, navigate, notify, refreshDirectory]);

  useEffect(() => {
    const load = () => void run();
    load();
    window.addEventListener("focus", load);
    return () => {
      window.removeEventListener("focus", load);
      generation.current++;
      saving.current = false;
    };
  }, [run]);

  function save(action: ProjectLinkChange["action"], placementId: string) {
    if (!data || pending || stale) return;
    void run({ action, placementId, season: data.bom.season, expectedVersion: data.bom.version,
      expectedRevision: data.revision, expectedLinkVersion: data.linkVersion });
  }
  function select(value: string) {
    if (pending) return;
    generation.current++;
    setSelection(value);
  }
  return { data, pending, stale, selection, select, save, refresh: () => void run() };
}

export function ProjectBom({ projectId }: { projectId: string }) {
  const { t } = useMemberLanguage();
  const { data, pending, stale, selection, select, save, refresh } = useProjectBom(projectId);
  const rows = useMemo(() => data ? projectPlacementRows(data.bom) : [], [data]);
  if (!data) return pending ? <Skeleton className="h-36" /> :
    <Button variant="outline" onClick={refresh}>{t("Try again")}</Button>;
  const linked = new Set(data.placementIds);
  const available = rows.filter(row => !linked.has(row.placement.id));
  const editable = data.canManage && !data.bom.closed;
  return <section className="min-w-0 space-y-4" aria-label={t("Bill of materials")} aria-busy={pending}>
    <header className="flex flex-wrap items-center gap-2">
      <h2 className="text-base font-medium">{t("Bill of materials")} · {data.bom.season}</h2>
      {stale ? <Button size="sm" variant="outline" onClick={refresh} disabled={pending}>{t("Reload saved version")}</Button> :
        <MemberIconButton icon={IconRefresh} label="Refresh project placements" onClick={refresh} disabled={pending} />}
    </header>
    {editable && available.length > 0 && <fieldset disabled={pending} className="flex min-w-0 flex-wrap items-end gap-2">
      <div className="min-w-0 flex-1 basis-60">
        <Choice label="Placement" value={selection} onChange={select}
          options={available.map(row => ({ value: row.placement.id, label: row.label + " · " + row.path + " · " + row.placement.id.slice(0, 8) }))} />
      </div>
      <Button disabled={!selection || stale} onClick={() => save("link", selection)}>{t("Link placement")}</Button>
    </fieldset>}
    {!linked.size ? <p className="rounded-lg border px-4 py-10 text-center text-sm text-muted-foreground">
      {t("No placements linked to this project.")}
    </p> : <ul className="divide-y text-sm">
      {rows.filter(row => linked.has(row.placement.id)).map(row =>
        <li key={row.placement.id} className="flex flex-wrap items-center gap-3 py-3">
          <div className="min-w-0 flex-1 basis-48 [overflow-wrap:anywhere]">
            <Link className="font-medium underline-offset-4 hover:underline" to={row.href}>
              {row.label} · {row.placement.id.slice(0, 8)}
            </Link>
            <p className="mt-1 text-xs text-muted-foreground">{row.path}</p>
          </div>
          <span className="tabular-nums"><span className="sr-only">{t("Build quantity")} </span>{row.quantity} {row.placement.unit}</span>
          <SupplyDialog projectId={projectId} placementId={row.placement.id} label={row.label} disabled={pending || stale} />
          {editable && <MemberIconButton icon={IconLinkOff} label="Unlink placement · {name} · {id}"
            values={{ name: row.label, id: row.placement.id.slice(0, 8) }} disabled={pending || stale}
            onClick={() => save("unlink", row.placement.id)} />}
        </li>)}
    </ul>}
    {!rows.length && <Link to="/production/bom" className="text-sm underline">{t("Open bill of materials")}</Link>}
  </section>;
}
