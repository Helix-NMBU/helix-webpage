import { useEffect, useRef, useState } from "react";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import { MEMBER_DATA_FRESH_MS } from "../MemberPlatform/member-data-cache";

/** Load one part of Home independently. Pass a stable loader, or null when the member has no access. */
export function useHomeSource<T>(id: string, load: (() => Promise<T>) | null, errorTitle: string, initial: T | null = null) {
  const notify = useNotify();
  const { t } = useMemberLanguage();
  const [result, setResult] = useState<{ load: typeof load; data: T | null; failed: boolean }>({ load, data: initial, failed: false });
  const reload = useRef(() => {});
  const text = useRef(t);
  text.current = t;

  useEffect(() => {
    if (!load) return;
    let request = 0;
    let pending = false;
    let refreshedAt = 0;
    const run = async () => {
      if (pending) return;
      pending = true;
      const current = ++request;
      try {
        const data = await load();
        if (current === request) {
          refreshedAt = Date.now();
          setResult({ load, data, failed: false });
        }
      } catch (error) {
        if (current !== request) return;
        const status = error && typeof error === "object" && "status" in error ? error.status : 0;
        const denied = status === 401 || status === 403;
        // Keep the last answer through a network failure, but never after access ends.
        setResult(previous => ({ load, data: denied || previous.load !== load ? null : previous.data, failed: true }));
        notify(text.current(errorTitle), text.current(error instanceof Error ? error.message : "Try again."), {
          id: `home-${id}`, variant: "error", href: null,
          action: { label: text.current("Try again"), onClick: () => reload.current() },
        });
      } finally { pending = false; }
    };
    reload.current = () => void run();
    const refresh = () => { if (!document.hidden && Date.now() - refreshedAt >= MEMBER_DATA_FRESH_MS) void run(); };
    void run();
    window.addEventListener("focus", refresh);
    return () => {
      request = -1;
      reload.current = () => {};
      window.removeEventListener("focus", refresh);
    };
  }, [load, id, errorTitle, notify]);

  const current = result.load === load ? result : { data: null, failed: false };
  const data = load ? current.data : null;
  const failed = !!load && current.failed;
  return { data, failed, loading: !!load && !data && !failed, reload: () => reload.current() };
}
