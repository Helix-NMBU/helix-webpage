import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { IconChevronRight, IconPencil } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@libs/components/ui/collapsible";
import { Skeleton } from "@libs/components/ui/skeleton";
import { MemberIconButton } from "../../MemberPlatform/MemberIconButton";
import { useNotify } from "../../MemberPlatform/MemberNotifications";
import { ProjectRequestError } from "../../ProjectManagement/repository";
import { revisionLabel } from "../BomForms";
import { RevisionName } from "../BuildTables";
import type { BuildSummary, PlacementNode } from "../build-summary";
import type { BomWorkspace } from "../types";
import { useWeightText } from "./copy";
import { editableWeights, weightKey, type WeightChange, type Weights } from "./model";
import { weightRepository } from "./repository";
import { decimal, rollup, type Total } from "./rollup";
import { WeightEditor, type Editor } from "./WeightEditor";

function Metrics({ total }: { total: Total }) {
  const t = useWeightText();
  const { current, target, measured, leaves } = total;
  const difference = current !== null && target !== null ? current - target : null;
  const format = (value: bigint | null) => value === null ? t("Unknown") : decimal(value) + " g";
  const values = [
    [t("Target"), format(target)],
    [t(current === null ? "Current" : measured < leaves ? "Estimated" : "Measured"), format(current)],
    [t("Variance"), (difference !== null && difference > 0n ? "+" : "") + format(difference)],
    [t("Coverage"), measured + "/" + leaves],
  ];
  return <dl className="grid grid-cols-4 gap-2 text-sm tabular-nums [overflow-wrap:anywhere]">
    {values.map(([label, value]) => <div key={label}>
      <dt className="text-xs font-normal text-muted-foreground">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>)}
  </dl>;
}

function Placement({ node, result, allowed, edit }: {
  node: PlacementNode; result: ReturnType<typeof rollup>; allowed: Set<string>; edit: (item: Editor) => void;
}) {
  const t = useWeightText();
  const { placement, revision, quantity, children } = node;
  const row = <div className="grid grid-cols-[1fr_auto] items-center gap-2 border-t px-3 py-2 @3xl:grid-cols-[2fr_3fr_2rem]">
    <div className="min-w-0">
      <RevisionName item={revision} count={children.length} />
      <div className="text-xs text-muted-foreground">{quantity} {placement.unit}</div>
    </div>
    <div className="col-span-2 row-start-2 @3xl:col-span-1 @3xl:col-start-2 @3xl:row-start-1">
      <Metrics total={result.rows.get(placement.id)!} />
    </div>
    {allowed.has(weightKey(placement)) &&
      <MemberIconButton icon={IconPencil} label={t("Edit weight · {name} · {id}", { name: revisionLabel(revision), id: placement.id.slice(0, 8) })}
        onClick={event => edit({ trigger: event.currentTarget, revision, unit: placement.unit })} />}
  </div>;
  if (!children.length) return row;
  return <Collapsible defaultOpen>
    {row}
    <CollapsibleContent className="ml-2 border-l">
      {children.map(child => <Placement key={child.placement.id} node={child} result={result} allowed={allowed} edit={edit} />)}
    </CollapsibleContent>
  </Collapsible>;
}

export function WeightTab({ data, buildId, summary, refresh }: {
  data: BomWorkspace; buildId: string; summary: BuildSummary; refresh: () => void;
}) {
  const t = useWeightText();
  const notify = useNotify();
  const navigate = useNavigate();
  const [request] = useState(weightRepository);
  const [weights, setWeights] = useState<Weights | null>(null);
  const [pending, setPending] = useState(true);
  const [conflict, setConflict] = useState(false);
  const [editor, setEditor] = useState<(Editor & { expectedVersion: number; expectedBomVersion: number }) | null>(null);
  const generation = useRef(0);
  const reload = useRef(refresh);
  useEffect(() => { reload.current = refresh; }, [refresh]);
  const run = useCallback(async (change?: WeightChange, retry?: () => void, reloadDraft = false) => {
    const current = ++generation.current;
    setPending(true);
    try {
      const next = await request(buildId, change);
      if (current !== generation.current) return;
      if (next.viewerId !== data.viewerId) throw new ProjectRequestError("Current membership is required.", 403);
      if (next.season !== data.season || (!reloadDraft && next.bomVersion !== data.version)) {
        throw new ProjectRequestError("The build or its weights changed. Reload before saving.", 409);
      }
      setWeights(next);
      setConflict(false);
      if (change) setEditor(null);
      // Only an explicit reload may advance the version behind unsaved inputs.
      if (reloadDraft) {
        setEditor(open => {
          if (!open) return null;
          const saved = next.records.find(row => row.revisionId === open.revision.id && row.unit === open.unit);
          return { ...open, expectedVersion: saved?.version ?? 0, expectedBomVersion: next.bomVersion };
        });
        if (next.bomVersion !== data.version) reload.current();
      }
    } catch (error) {
      if (current !== generation.current) return;
      const status = error instanceof ProjectRequestError ? error.status : 0;
      const denied = status === 401 || status === 403;
      if (denied) {
        setWeights(null);
        setEditor(null);
        navigate(status === 401 ? "/login" : "/", { replace: true });
      }
      if (status === 409) setConflict(true);
      const recover = status === 409 && change ? () => void run(undefined, undefined, true) :
        !change ? reload.current : (!status || status >= 500) ? retry : undefined;
      notify(t(change ? "Could not save weights" : "Could not load weights"),
        error instanceof ProjectRequestError ? t(error.message) : t("Try again."), {
          variant: "error", href: null,
          ...(!denied && recover ? { action: { label: t(status === 409 ? "Reload saved version" : "Try again"),
            onClick: () => { if (generation.current === current) recover(); } } } : {}),
        });
    } finally {
      if (current === generation.current) setPending(false);
    }
  }, [request, buildId, data, navigate, notify, t]);

  useEffect(() => {
    void run();
    return () => { generation.current++; };
  }, [run]);

  const result = useMemo(() => weights && rollup(summary, weights.records), [summary, weights]);
  const allowed = useMemo(() => editableWeights(data, buildId), [data, buildId]);
  if (!result || !weights) return pending ? <Skeleton className="h-36" /> :
    <Button variant="outline" onClick={refresh}>{t("Try again")}</Button>;
  if (!result.branches.length) return <p className="py-10 text-center text-sm text-muted-foreground">{t("This build has no placements yet.")}</p>;
  const key = editor && weightKey({ revisionId: editor.revision.id, unit: editor.unit });
  const saved = key ? result.byReference.get(key) : undefined;
  const stale = conflict || weights.bomVersion !== data.version || (editor &&
    (editor.expectedVersion !== (saved?.version ?? 0) || editor.expectedBomVersion !== weights.bomVersion));
  const edit = (item: Editor) => {
    const reference = weightKey({ revisionId: item.revision.id, unit: item.unit });
    setEditor({ ...item, expectedVersion: result.byReference.get(reference)?.version ?? 0, expectedBomVersion: weights.bomVersion });
  };
  return <div className="@container space-y-4 text-sm">
    <section aria-label={t("Build weight")} className="rounded-lg border p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-1">
        <h3 className="font-semibold">{t("Build weight")}</h3>
        <span className="text-xs text-muted-foreground">{t("{count} unmeasured", { count: result.total.leaves - result.total.measured })}</span>
      </div>
      <Metrics total={result.total} />
      <p className="mt-3 text-xs text-muted-foreground">{t("Coverage counts placements with no children. A measured assembly covers its contents. Estimates use target weights where measurements are missing.")}</p>
    </section>
    {result.branches.map(({ subsystem, count, total, roots }) => <Collapsible key={subsystem.id} defaultOpen className="rounded-lg border">
      <div className="grid items-center gap-2 rounded-lg bg-muted/40 px-3 py-2 @3xl:grid-cols-[2fr_3fr_2rem]">
        <CollapsibleTrigger asChild>
          <Button variant="ghost" className="group h-auto justify-start px-0 text-left whitespace-normal [overflow-wrap:anywhere]">
            <IconChevronRight aria-hidden="true" className="size-4 shrink-0 group-aria-expanded:rotate-90" />
            {subsystem.systemName} / {subsystem.name} ({count})
          </Button>
        </CollapsibleTrigger>
        <Metrics total={total} />
      </div>
      <CollapsibleContent>{roots.map(node => <Placement key={node.placement.id} node={node} result={result} allowed={allowed} edit={edit} />)}</CollapsibleContent>
    </Collapsible>)}
    {editor && key && allowed.has(key) && <WeightEditor editor={editor} saved={saved} pending={pending}
      close={() => { generation.current++; setEditor(null); }} reload={stale ? () => void run(undefined, undefined, true) : undefined}
      save={(mass, retry) => void run({ ...mass, revisionId: editor.revision.id, unit: editor.unit,
        expectedVersion: editor.expectedVersion, expectedBomVersion: editor.expectedBomVersion, season: weights.season }, retry)} />}
  </div>;
}
