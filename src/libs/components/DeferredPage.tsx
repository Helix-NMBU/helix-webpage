import { useEffect, useLayoutEffect, useState, type ComponentType, type ReactNode } from "react";
import { Button } from "@libs/components/ui/button";
import { Toaster } from "@libs/components/ui/sonner";
import { useNotify } from "@/features/MemberPlatform/MemberNotifications";

function reloadPage() {
  window.location.reload();
}

export function DeferredPage({ load, fallback, renderToaster = false, throwOnError = false, onSettled }: {
  load: () => Promise<{ default: ComponentType }>;
  fallback: ReactNode;
  renderToaster?: boolean;
  throwOnError?: boolean;
  onSettled?: (outcome: "rendered" | "failed") => (() => void) | void;
}) {
  const [page, setPage] = useState<{ Page: ComponentType } | { error: unknown } | null>(null);
  const notify = useNotify();

  // Render the entry as soon as its code arrives without a Suspense retry.
  useEffect(() => {
    let active = true;
    void load().then(
      ({ default: Component }) => { if (active) setPage({ Page: Component }); },
      (error: unknown) => { if (active) setPage({ error }); },
    );
    return () => { active = false; };
  }, [load]);

  useLayoutEffect(() => {
    if (page) return onSettled?.("error" in page ? "failed" : "rendered");
  }, [page, onSettled]);

  useEffect(() => {
    if (!page || !("error" in page)) return;
    notify("Could not load this page", "Reload the page to try again.", {
      id: "app-entry", variant: "error", href: null,
      action: { label: "Reload page", onClick: reloadPage },
    });
  }, [page, notify]);

  if (page && "error" in page) {
    if (throwOnError) throw page.error;
    return (
      <div className={renderToaster ? "grid min-h-screen place-items-center" : "p-6"}>
        <Button variant="outline" onClick={reloadPage}>Reload page</Button>
        {renderToaster && <Toaster theme="system" position="top-right" closeButton />}
      </div>
    );
  }
  const Page = page?.Page;
  return Page ? <Page /> : fallback;
}
