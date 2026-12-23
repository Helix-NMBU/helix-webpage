import { useState } from "react";

export type SidebarSection = "production" | "business" | "partnerships" | "marketing" | "finance" | "recruiting" | "chats";

function read(key: string | null, fallback: boolean) {
  try {
    const value = key && localStorage.getItem(key);
    return value === "open" || (value !== "closed" && fallback);
  } catch {
    return fallback;
  }
}

// An incoming destination reveals its ancestors for this visit only. A deliberate
// click always wins until the next destination, including on the active branch.
export function useSidebarExpansion(owner: string | null, id: SidebarSection, activePath: string | null, defaultOpen: boolean) {
  const key = owner ? `helix-member-navigation-v1:${encodeURIComponent(owner)}:${id}` : null;
  const [state, setState] = useState(() => ({ key, saved: read(key, defaultOpen), activePath, reveal: !!activePath }));
  if (key !== state.key || activePath !== state.activePath) {
    const saved = key === state.key ? state.saved : read(key, defaultOpen);
    setState({ key, saved, activePath, reveal: !!activePath });
  }
  function toggle(open: boolean) {
    setState({ key, saved: open, activePath, reveal: false });
    try {
      if (key) localStorage.setItem(key, open ? "open" : "closed");
    } catch {
      // Keep the current choice in memory when browser storage is unavailable.
    }
  }
  return {
    open: state.reveal || state.saved,
    toggle,
    reveal: () => setState(previous => ({ ...previous, reveal: true })),
  };
}
