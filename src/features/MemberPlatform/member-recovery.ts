const retryKey = "helix-member-module-reload";
const entrySelector = 'script[type="module"][src^="/assets/"]';
let edited = false;

// Some drafts live outside the route (chat, mail, dialogs). Be conservative
// for the lifetime of this document. Never read or persist field values.
export function guardMemberDrafts() {
  const markEdited = () => { edited = true; };
  document.addEventListener("input", markEdited, { capture: true, once: true });
  document.addEventListener("change", markEdited, { capture: true, once: true });
}

function canReload() {
  return !edited && navigator.onLine !== false &&
    !document.querySelector('[role="dialog"], [role="alertdialog"], [aria-busy="true"][role="form"]');
}

// Run only for a committed failure. In particular, a speculative sidebar
// import can fail while the member is working on a different page.
export async function recoverMemberModule(error: unknown, signal: AbortSignal) {
  if (!(error instanceof Error) ||
    !/failed to fetch dynamically imported module|error loading dynamically imported module|importing a module script failed|unable to preload css/i.test(error.message)) return;

  const entry = document.querySelector(entrySelector)?.getAttribute("src");
  const url = window.location.href;
  if (!entry || !canReload()) return;
  try {
    // Never reload for the same stale entry twice, or bounce between builds.
    const last = sessionStorage.getItem(retryKey);
    if (last) {
      const { source, time } = JSON.parse(last);
      if (source === entry || Date.now() - time < 60_000) return;
    }
    const response = await fetch("/index.html", { cache: "no-store", redirect: "error", signal });
    if (!response.ok) return;
    const next = new DOMParser().parseFromString(await response.text(), "text/html")
      .querySelector(entrySelector)?.getAttribute("src");
    if (!next || next === entry || signal.aborted || window.location.href !== url || !canReload()) return;
    sessionStorage.setItem(retryKey, JSON.stringify({ source: entry, time: Date.now() }));
    window.location.reload();
  } catch {
    // Offline, cancelled or storage blocked. Leave manual recovery available.
  }
}
