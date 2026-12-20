import { useMemo, useSyncExternalStore } from "react";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import type { WorkspaceDirectory } from "./types";

type Preference = "favorite";
type Preferences = Record<string, Partial<Record<Preference, boolean>>>;
const changed = "helix-profile-preferences";
function subscribe(refresh: () => void) {
  window.addEventListener(changed, refresh);
  window.addEventListener("storage", refresh);
  return () => {
    window.removeEventListener(changed, refresh);
    window.removeEventListener("storage", refresh);
  };
}
export function useProfilePreferences(viewerId?: string) {
  const notify = useNotify();
  const key = "helix-profile-preferences:" + viewerId;
  const raw = useSyncExternalStore(
    subscribe,
    () => {
      try {
        return localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    () => null,
  );
  const preferences = useMemo<Preferences>(() => {
    try {
      return JSON.parse(raw || "{}") ?? {};
    } catch {
      return {};
    }
  }, [raw]);
  function toggle(id: string, name: Preference) {
    const row = preferences[id];
    try {
      localStorage.setItem(key, JSON.stringify({ ...preferences, [id]: { ...row, [name]: !row?.[name] } }));
      window.dispatchEvent(new Event(changed));
    } catch {
      notify("Could not save preferences", "Allow browser storage and try again.", {
        variant: "error",
        href: null,
      });
    }
  }
  return { preferences, toggle };
}

export function useProfileFavorites(data?: WorkspaceDirectory | null) {
  const { preferences } = useProfilePreferences(data?.viewerId);
  return data?.members.filter((member) => preferences[member.id]?.favorite) ?? [];
}
