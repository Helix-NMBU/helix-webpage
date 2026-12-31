import { useCallback, useEffect, useRef, useState } from "react";
import { ProjectRequestError } from "../ProjectManagement/repository";
import { currentAccess, keepRecord, keptRecord } from "./kept-records";
import { useMemberLanguage } from "./MemberLanguage";
import { useNotify } from "./MemberNotifications";

/** The caller keeps this object the same between renders. */
export interface SharedRecord<Data, Change> {
  /** Names the load error, so a repeated one replaces it. */
  id: string;
  loadError: string;
  saveError: string;
  load: () => Promise<Data>;
  change: (change: Change) => Promise<Data>;
  /** Tells what a member typed wrong from a bug, for errors while a change is created. */
  isInputError?: (error: unknown) => boolean;
  /** Names the record in memory. The page then opens with the latest answer while it loads again. */
  keep?: string;
}

/** A record that several people edit field by field. It refreshes when the window gets the focus, and a refused save shows the latest version. */
export function useSharedRecord<Data, Change>({ id, loadError, saveError, load: read, change: write, isInputError, keep }: SharedRecord<Data, Change>) {
  const notify = useNotify();
  const { t } = useMemberLanguage();
  const [data, setData] = useState(() => keep === undefined ? undefined : keptRecord<Data>(keep));
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const version = useRef(0);
  const saving = useRef(false);
  const latest = useRef(data);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const show = useCallback((next: Data | undefined, readWith = currentAccess()) => {
    latest.current = next;
    if (keep !== undefined) keepRecord(keep, next, readWith);
    setData(next);
    setFailed(!next);
  }, [keep]);

  const load = useCallback(async (quiet = false) => {
    // A refresh that overlaps a save could bring back the version from before it.
    if (saving.current) return;
    const request = ++version.current, readWith = currentAccess();
    try {
      const next = await read();
      if (request !== version.current) return;
      show(next, readWith);
    } catch (error) {
      if (request !== version.current) return;
      const lostAccess = error instanceof ProjectRequestError && [401, 403, 404].includes(error.status);
      if (quiet && !lostAccess) return;
      if (lostAccess) show(undefined);
      setFailed(true);
      notify(t(loadError), t(error instanceof Error ? error.message : "Try again."), { id, variant: "error", href: null });
    }
  }, [id, loadError, read, notify, t, show]);
  useEffect(() => {
    const requests = version;
    void load();
    const refresh = () => void load(true);
    window.addEventListener("focus", refresh);
    // Other parts of the platform change the same work.
    window.addEventListener("helix-workspace-updated", refresh);
    return () => {
      requests.current++;
      window.removeEventListener("focus", refresh);
      window.removeEventListener("helix-workspace-updated", refresh);
    };
  }, [load]);

  const perform = useCallback(async (create: (latest: Data) => Change | null): Promise<boolean> => {
    const reject = (error: unknown) => notify(t(saveError), t(error instanceof Error ? error.message : "Try again."), { variant: "error", href: null });
    if (!latest.current) return false;
    let change: Change | null;
    try { change = create(latest.current); } catch (error) {
      if (!isInputError?.(error)) throw error;
      reject(error);
      return false;
    }
    if (!change) return true;
    saving.current = true;
    const request = ++version.current, readWith = currentAccess();
    setBusy(true);
    try {
      const next = await write(change);
      if (request === version.current) show(next, readWith);
      return true;
    } catch (error) {
      reject(error);
      saving.current = false;
      await load(true);
      return false;
    } finally { saving.current = false; setBusy(false); }
  }, [saveError, write, isInputError, load, notify, t, show]);
  /**
   * Fields save when the focus leaves them, so changes wait for each other. `create` gets the latest version when its
   * turn comes, and returns null when nothing has to change any more.
   */
  const save = useCallback((create: (latest: Data) => Change | null): Promise<boolean> => {
    const result = queue.current.then(() => perform(create));
    queue.current = result.catch(() => {});
    return result;
  }, [perform]);
  return { data, failed, busy, load, save };
}
