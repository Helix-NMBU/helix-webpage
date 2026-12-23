/** Notify mounted views after a successful material write, without requiring a browser. */
export function publishFinanceUpdate() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event("helix-workspace-updated"));
}

/** A different tab's UI preferences cannot change a budget. Keep refreshes for
 * session, access, local fixture and unknown keys, including storage.clear(). */
export function watchBudgetStorage(refresh: () => void) {
  const onStorage = ({ key }: StorageEvent) => {
    if (key === "helix-member-theme" || key?.startsWith("helix-member-language-v1:") ||
        key?.startsWith("helix-member-view-preferences:") || key?.startsWith("helix-profile-preferences:") ||
        key?.startsWith("helix-app-visits:")) return;
    refresh();
  };
  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
}
