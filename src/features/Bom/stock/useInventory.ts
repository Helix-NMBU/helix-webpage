import { useCallback, useEffect, useRef, useState } from "react";
import { useMemberLanguage } from "../../MemberPlatform/MemberLanguage";
import { useNotify } from "../../MemberPlatform/MemberNotifications";
import { ProjectRequestError } from "../../ProjectManagement/repository";
import { stockRepository } from "../repository";
import type { BomWorkspace } from "../types";
import type { StockChange, StockView } from "./model";

export type InventoryProps = {
  buildId: string;
  bom: BomWorkspace;
  reloadBom: () => void;
  onDenied: (status: number) => void;
};

export function useInventory({ buildId, bom, onDenied, reloadBom }: InventoryProps) {
  const { t } = useMemberLanguage();
  const notify = useNotify();
  const [request] = useState(stockRepository);
  const [view, setView] = useState<StockView>();
  const [busy, setBusy] = useState(true);
  const [stale, setStale] = useState(false);
  const [obsolete, setObsolete] = useState(false);
  const generation = useRef(0);
  const saving = useRef(false);
  const run = useCallback(async (change?: StockChange, retry?: () => void) => {
    if (saving.current) return false;
    const current = ++generation.current;
    saving.current = !!change;
    setBusy(true);
    let reading = !change;
    try {
      const latest = await request(buildId, change).catch(async error => {
        // A response may have been lost after commit. Only the original
        // movement UUID acknowledges this submission.
        if (change && error instanceof ProjectRequestError && error.status === 409) {
          reading = true;
          const check = await request(buildId);
          reading = false;
          if (check.movements.some(m => m.id === change.id)) return check;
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
        setView(undefined);
        onDenied(status);
      }
      const conflict = status === 409;
      // A GET conflict means the selected build is no longer in the current
      // season, including during reconciliation of a conflicted write.
      if (reading && conflict) {
        setView(undefined);
        setObsolete(true);
        return false;
      }
      if (!change || conflict || !status || status >= 500) setStale(true);
      const recover = conflict || !change ? () => void run() : !status || status >= 500 ? retry : undefined;
      notify(t(change ? "Could not save inventory" : "Could not load inventory"),
        error instanceof ProjectRequestError ? t(error.message) : t("Please try again."), {
          href: null, variant: "error",
          ...(!denied && recover ? { action: {
            label: t(conflict ? "Reload saved version" : "Try again"),
            onClick: () => { if (generation.current === current) recover(); },
          } } : {}),
        });
      return false;
    } finally {
      if (current === generation.current) {
        saving.current = false;
        setBusy(false);
      }
    }
  }, [buildId, onDenied, notify, request, t]);

  // Request one parent refresh per loss, even if a cached BOM still lists the build.
  useEffect(() => { if (obsolete) reloadBom(); }, [obsolete, reloadBom]);

  useEffect(() => {
    const reload = () => void run();
    reload();
    window.addEventListener("focus", reload);
    return () => {
      window.removeEventListener("focus", reload);
      generation.current++;
      saving.current = false;
    };
  }, [run, bom]);

  return { view, busy, stale, obsolete, run };
}
