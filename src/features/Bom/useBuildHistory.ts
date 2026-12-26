import { useCallback, useEffect, useRef, useState } from "react";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import { ProjectRequestError } from "../ProjectManagement/repository";
import type { BomWorkspace } from "./types";

export type HistoryProps = {
  buildId: string;
  bom: BomWorkspace;
  reloadBom: () => void;
  onDenied: (status: number) => void;
};

type HistorySource<Change, View> = {
  repository: () => (buildId: string, change?: Change) => Promise<View>;
  recorded: (view: View, id: string) => boolean;
  saveError: string;
  loadError: string;
};

export function useBuildHistory<Change extends { id: string }, View>(
  { buildId, bom, onDenied, reloadBom }: HistoryProps,
  source: HistorySource<Change, View>,
  access?: unknown,
) {
  const { t } = useMemberLanguage();
  const notify = useNotify();
  const [request] = useState(source.repository);
  const [view, setView] = useState<View>();
  const [busy, setBusy] = useState(true);
  const [stale, setStale] = useState(false);
  const [obsolete, setObsolete] = useState(false);
  const generation = useRef(0);
  const saving = useRef(false);
  const afterSave = useRef<(() => void) | null>(null);
  const run = useCallback(async (change?: Change, retry?: () => void) => {
    if (saving.current) return false;
    const current = ++generation.current;
    saving.current = !!change;
    setBusy(true);
    let reading = !change;
    try {
      const latest = await request(buildId, change).catch(async error => {
        // A response may have been lost after commit. Only the original
        // event UUID acknowledges this submission.
        if (change && error instanceof ProjectRequestError && error.status === 409) {
          reading = true;
          const check = await request(buildId);
          reading = false;
          if (source.recorded(check, change.id)) return check;
        }
        throw error;
      });
      if (current !== generation.current) return false;
      setObsolete(false);
      setView(latest);
      setStale(false);
      return true;
    } catch (error) {
      if (current !== generation.current) return false;
      const status = error instanceof ProjectRequestError ? error.status : 0;
      const denied = status === 401 || status === 403;
      if (denied) {
        afterSave.current = null;
        setView(undefined);
        onDenied(status);
      }
      const conflict = status === 409;
      // A GET conflict means the selected build is no longer in the current
      // season, including during reconciliation of a conflicted write.
      if (reading && conflict) {
        afterSave.current = null;
        setView(undefined);
        setObsolete(true);
        return false;
      }
      if (!change || conflict || !status || status >= 500) setStale(true);
      const recover = conflict || !change ? () => void run() : !status || status >= 500 ? retry : undefined;
      notify(t(change ? source.saveError : source.loadError),
        error instanceof ProjectRequestError ? t(error.message) : t("Please try again."), {
          href: null, variant: "error",
          ...(!denied && !afterSave.current && recover ? { action: {
            label: t(conflict ? "Reload saved version" : "Try again"),
            onClick: () => { if (generation.current === current) recover(); },
          } } : {}),
        });
      return false;
    } finally {
      if (current === generation.current) {
        saving.current = false;
        const reload = afterSave.current;
        afterSave.current = null;
        if (reload) reload();
        else setBusy(false);
      }
    }
  }, [buildId, onDenied, notify, request, t, source]);

  // Request one parent refresh per loss, even if a cached BOM still lists the build.
  useEffect(() => { if (obsolete) reloadBom(); }, [obsolete, reloadBom]);

  // Only leaving this build or identity invalidates a pending write. A focus
  // event can also replace the directory and BOM while the same save is in flight.
  useEffect(() => () => {
    generation.current++;
    saving.current = false;
    afterSave.current = null;
  }, [buildId, bom.season, bom.viewerId]);

  useEffect(() => {
    const reload = () => {
      if (saving.current) afterSave.current = () => void run();
      else void run();
    };
    reload();
    window.addEventListener("focus", reload);
    return () => window.removeEventListener("focus", reload);
  }, [run, bom, access]);

  return { view, busy, stale, obsolete, run };
}
