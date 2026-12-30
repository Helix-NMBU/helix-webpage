import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useNotify } from "../../MemberPlatform/MemberNotifications";
import { ProjectRequestError } from "../../ProjectManagement/repository";
import type { BuildSummary, PlacementNode } from "../build-summary";
import type { BomWorkspace } from "../types";
import { useWeightText } from "./copy";
import { editableWeights, weightKey, type WeightChange, type Weights } from "./model";
import { weightRepository } from "./repository";
import { combine, rollup, type Total } from "./rollup";
import { WeightEditor, type Editor } from "./WeightEditor";

/** Loads and edits the weights of a build while they are shown. Everything is empty until then. */
export function useBuildWeights({ data, buildId, summary, refresh, enabled }: {
  data: BomWorkspace; buildId: string; summary: BuildSummary; refresh: () => void; enabled: boolean;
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
    const requests = generation;
    if (enabled) void run();
    return () => { requests.current++; };
  }, [run, enabled]);

  const result = useMemo(() => enabled && weights ? rollup(summary, weights.records) : null, [enabled, summary, weights]);
  const allowed = useMemo(() => editableWeights(data, buildId), [data, buildId]);
  const key = editor && weightKey({ revisionId: editor.revision.id, unit: editor.unit });
  const saved = key ? result?.byReference.get(key) : undefined;
  const stale = conflict || !!weights && weights.bomVersion !== data.version || !!editor && !!weights &&
    (editor.expectedVersion !== (saved?.version ?? 0) || editor.expectedBomVersion !== weights.bomVersion);
  return {
    enabled, pending, total: result?.total,
    placement: (id: string): Total | undefined => result?.rows.get(id),
    subsystem: (id: string): Total | undefined => result?.branches.find(branch => branch.subsystem.id === id)?.total,
    /** Every use of one part, wherever it sits. */
    uses: (nodes: PlacementNode[]): Total | undefined => result ? combine(nodes.map(node => result.rows.get(node.placement.id)!)) : undefined,
    canEdit: (item: PlacementNode["placement"]) => !!result && allowed.has(weightKey(item)),
    edit(item: Editor) {
      if (!result || !weights) return;
      const reference = weightKey({ revisionId: item.revision.id, unit: item.unit });
      setEditor({ ...item, expectedVersion: result.byReference.get(reference)?.version ?? 0, expectedBomVersion: weights.bomVersion });
    },
    dialog: result && weights && editor && key && allowed.has(key) && <WeightEditor editor={editor} saved={saved} pending={pending}
      close={() => { generation.current++; setEditor(null); }} reload={stale ? () => void run(undefined, undefined, true) : undefined}
      save={(mass, retry) => void run({ ...mass, revisionId: editor.revision.id, unit: editor.unit,
        expectedVersion: editor.expectedVersion, expectedBomVersion: editor.expectedBomVersion, season: weights.season }, retry)} />,
  };
}

export type BuildWeights = ReturnType<typeof useBuildWeights>;
