import { useState } from "react";

export type SidebarModule = "production" | "business" | "partnerships" | "marketing" | "finance" | "recruiting";

function read(key: string | null) {
  try {
    return key && localStorage.getItem(key);
  } catch {
    return null;
  }
}

// An incoming destination reveals its ancestors for this visit only. A deliberate
// click always wins until the next destination, including on the active branch.
function useSavedChoice(key: string | null, visit: string | null, revealed: string, fallback: string) {
  const [state, setState] = useState(() => ({ key, saved: read(key), visit, reveal: !!visit }));
  if (key !== state.key || visit !== state.visit) {
    setState({ key, saved: key === state.key ? state.saved : read(key), visit, reveal: !!visit });
  }
  function choose(saved: string) {
    setState({ key, saved, visit, reveal: false });
    try {
      if (key) localStorage.setItem(key, saved);
    } catch {
      // Keep the current choice in memory when browser storage is unavailable.
    }
  }
  return {
    choice: state.reveal ? revealed : state.saved ?? fallback,
    choose,
    reveal: () => setState(previous => ({ ...previous, reveal: true })),
  };
}

export function useSidebarExpansion(owner: string | null, id: "chats", activePath: string | null, defaultOpen: boolean) {
  const key = owner ? `helix-member-navigation-v1:${encodeURIComponent(owner)}:${id}` : null;
  const { choice, choose, reveal } = useSavedChoice(key, activePath, "open", defaultOpen ? "open" : "closed");
  return { open: choice === "open", toggle: (open: boolean) => choose(open ? "open" : "closed"), reveal };
}

/** Sibling groups share one saved choice, so at most one is open at each level. */
export function useSidebarAccordion(
  owner: string | null,
  level: "modules" | SidebarModule,
  active: SidebarModule | null,
  pathname: string,
  defaultOpen?: SidebarModule,
) {
  const key = owner ? `helix-member-navigation-v2:${encodeURIComponent(owner)}:${level}` : null;
  const visit = active && `${active}:${pathname}`;
  const { choice, choose } = useSavedChoice(key, visit, active ?? "closed", defaultOpen ?? "closed");
  return { openId: choice, toggle: (id: SidebarModule, open: boolean) => choose(open ? id : "closed") };
}
