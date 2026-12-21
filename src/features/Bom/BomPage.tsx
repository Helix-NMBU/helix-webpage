import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { IconRefresh } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { Skeleton } from "@libs/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@libs/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@libs/components/ui/tabs";
import { MemberIconButton } from "../MemberPlatform/MemberIconButton";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import { ProjectRequestError } from "../ProjectManagement/repository";
import { useWorkspace } from "../Workspace/WorkspaceContext";
import { canBrowseBom } from "./access";
import { BomEntry, Choice, revisionLabel } from "./BomForms";
import { canEditSubsystem } from "./model";
import { bomRepository } from "./repository";
import type { BomChange, BomRevision, BomWorkspace } from "./types";

function RevisionName({ item }: { item: BomRevision }) {
  const { t } = useMemberLanguage();
  const url = item.drawingUrl && URL.canParse(item.drawingUrl) ? new URL(item.drawingUrl) : null;
  return <div className="min-w-40 max-w-xs space-y-1 whitespace-normal [overflow-wrap:anywhere]">
    <p className="font-medium">{revisionLabel(item)}</p>
    <p className="text-xs text-muted-foreground">
      {t(item.kind === "assembly" ? "Assembly" : "Part")} · {t(item.source === "buy" ? "Buy" : "Make")}
      {url?.protocol === "https:" && !url.username && !url.password && <> · <a className="underline underline-offset-2"
        href={url.href} target="_blank" rel="noopener noreferrer">{t("Drawing")}</a></>}
    </p>
  </div>;
}

function Placements({ data, buildId }: { data: BomWorkspace; buildId: string }) {
  const { t } = useMemberLanguage();
  const rows = data.placements.filter(row => row.buildId === buildId);
  const placements = new Map(rows.map(row => [row.id, row]));
  const revisions = new Map(data.revisions.map(item => [item.id, item]));
  const subsystems = new Map(data.subsystems.map(item => [item.id, item]));
  const people = new Map(data.members.map(item => [item.id, item.name]));
  if (!rows.length) return <p className="py-10 text-center text-sm text-muted-foreground">{t("This build has no placements yet.")}</p>;
  return <Table aria-label={t("Placements")}>
    <TableHeader><TableRow>
      {["Part or assembly", "Subsystem", "Parent assembly", "Quantity per parent", "Placement owner"].map(title => <TableHead key={title}>{t(title)}</TableHead>)}
    </TableRow></TableHeader>
    <TableBody>{rows.map(row => {
      const parent = row.parentId && placements.get(row.parentId);
      const subsystem = subsystems.get(row.subsystemId);
      const revision = revisions.get(row.revisionId)!;
      return <TableRow key={row.id}>
        <TableCell><RevisionName item={revision} /></TableCell>
        <TableCell>{subsystem?.name}<p className="text-xs text-muted-foreground">{subsystem?.owners.map(person => person.name).join(", ") || t("Unassigned")}</p></TableCell>
        <TableCell>{parent ? revisions.get(parent.revisionId)?.name : "–"}</TableCell>
        <TableCell className="tabular-nums">{row.quantity} {row.unit}</TableCell>
        <TableCell>{row.ownerId ? people.get(row.ownerId) ?? t("Unknown member") : t("Unassigned")}</TableCell>
      </TableRow>;
    })}</TableBody>
  </Table>;
}

function BuildView({ data, save, refresh, loading, conflict }: {
  data: BomWorkspace; save: (change: BomChange) => Promise<boolean>; refresh: () => void; loading: boolean; conflict: boolean;
}) {
  const { t } = useMemberLanguage();
  const [params, setParams] = useSearchParams();
  const build = data.builds.find(item => item.id === params.get("build")) ?? data.builds[0];
  const [tab, setTab] = useState("placements");
  const editable = data.subsystems.some(item => canEditSubsystem(data, item.id));
  const select = (build: string) => {
    setParams(previous => { previous.set("build", build); return previous; });
    setTab("placements");
  };
  const props = {
    data, buildId: build?.id ?? "", reload: conflict ? refresh : undefined,
    save: async (change: BomChange) => {
      if (!await save(change)) return false;
      if (change.action === "create_build") select(change.build.id);
      else setTab(change.action === "add_revision" ? "revisions" : "placements");
      return true;
    },
  };

  return <section className="min-w-0 space-y-5" aria-label={t("Bill of materials")}>
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div className="flex min-w-0 items-end gap-2">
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
    {!build ? <p className="rounded-lg border px-4 py-12 text-center text-sm text-muted-foreground">{t("No builds in this season yet.")}</p> :
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList aria-label={t("Bill of materials")}>
          <TabsTrigger value="placements">{t("Placements")}</TabsTrigger>
          <TabsTrigger value="revisions">{t("Season revisions")}</TabsTrigger>
        </TabsList>
        <TabsContent value="placements"><Placements data={data} buildId={build.id} /></TabsContent>
        <TabsContent value="revisions">
          {!data.revisions.length ? <p className="py-10 text-center text-sm text-muted-foreground">{t("No revisions in this season yet.")}</p> :
            <ul className="divide-y text-sm">{data.revisions.map(item => <li key={item.id} className="py-3"><RevisionName item={item} /></li>)}</ul>}
        </TabsContent>
      </Tabs>}
  </section>;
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

  const run = useCallback(async (change?: BomChange): Promise<boolean> => {
    if (saving.current || !allowed) return false;
    const current = ++generation.current;
    saving.current = !!change;
    setLoading(true);
    try {
      const next = await request(change);
      if (generation.current !== current) return false;
      setConflict(false);
      setData(next);
      return true;
    } catch (error) {
      if (generation.current !== current) return false;
      const status = error instanceof ProjectRequestError ? error.status : 0;
      if (change && status === 409) setConflict(true);
      const denied = status === 401 || status === 403;
      if (denied) {
        setData(null);
        navigate(status === 401 ? "/login" : "/", { replace: true });
      }
      notify(t(change ? "Could not save the bill of materials" : "Could not load the bill of materials"),
        error instanceof ProjectRequestError ? t(error.message) : t("Try again."), {
          variant: "error", href: null,
          ...(!denied && (!change || status === 409) ? {
            action: { label: t(change ? "Reload saved version" : "Try again"), onClick: () => { if (generation.current === current) void run(); } },
          } : {}),
        });
      return false;
    } finally {
      if (generation.current === current) {
        setLoading(false);
        saving.current = false;
      }
    }
  }, [allowed, navigate, notify, request, t]);

  useEffect(() => {
    if (allowed) void run();
    return () => { generation.current++; saving.current = false; };
  }, [allowed, run]);

  if (!directory?.data) return directory?.loading ? <Skeleton className="h-40" /> :
    <Button variant="outline" onClick={() => void directory?.refresh()}>{t("Try again")}</Button>;
  if (!allowed) return <p className="text-sm text-muted-foreground">{t("Current membership is required.")}</p>;
  if (!data) return loading ? <Skeleton className="h-40" /> :
    <Button variant="outline" onClick={() => void run()}>{t("Try again")}</Button>;
  return <BuildView data={data} save={run} refresh={() => void run()} loading={loading} conflict={conflict} />;
}
