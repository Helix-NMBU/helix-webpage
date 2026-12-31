import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { MEMBER_ACCESS_CHANGED } from "../MemberPlatform/member-access-api";
import { takeEarlyLoad } from "../MemberPlatform/kept-records";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import { clearProjectWorkspaceCache, ProjectRequestError } from "../ProjectManagement/repository";
import { useWorkspace } from "../Workspace/WorkspaceContext";
import { parseBomChange } from "./model";
import { bomRepository } from "./repository";
import type { BomChange, BomWorkspace } from "./types";

function alreadyCreated(data: BomWorkspace, change: BomChange) {
  if (data.season !== change.season) return false;
  const normalized = parseBomChange(change);
  function matches<T extends { id: string }>(rows: T[], draft: T) {
    const row = rows.find(item => item.id === draft.id);
    return row && (Object.keys(draft) as (keyof T)[]).every(key => row[key] === draft[key]);
  }
  switch (normalized.action) {
    case "add_revision": return matches(data.revisions, normalized.revision);
    case "place_revision": return matches(data.placements, normalized.placement);
    default: return false;
  }
}

/** Lets a page ask for the parts before it can show them. */
export const bomRecord = { key: "bom", load: () => bomRepository()() };

/** The parts of the car, with everything that has to happen when a save is refused or access is lost. */
export function useBomWorkspace() {
  const directory = useWorkspace();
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

  const run = useCallback(async (change?: BomChange, retry?: () => void, early?: Promise<BomWorkspace>): Promise<boolean> => {
    if (saving.current) return false;
    const current = ++generation.current;
    saving.current = !!change;
    setLoading(true);
    try {
      const next = await (early ?? request(change)).catch(async error => {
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
  }, [onDenied, notify, request, t, refreshDirectory]);

  const refresh = useCallback(() => { void run(); }, [run]);

  useEffect(() => {
    const requests = generation;
    void run(undefined, undefined, takeEarlyLoad<BomWorkspace>(bomRecord.key));
    return () => { requests.current++; saving.current = false; };
  }, [run]);
  return { data, loading, conflict, run, refresh, onDenied };
}
