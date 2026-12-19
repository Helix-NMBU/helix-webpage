import { useEffect, useMemo, useSyncExternalStore } from "react";
import { projectRepository } from "../ProjectManagement/repository";
import type { ProjectWorkspace } from "../ProjectManagement/types";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import type { WorkspaceDirectory } from "./types";

type Preference = "favorite" | "assigned" | "completed";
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

export function profileChanges(previous: ProjectWorkspace, next: ProjectWorkspace, preferences: Preferences) {
  if (previous.viewerId !== next.viewerId || previous.season !== next.season) return [];
  const before = new Map(previous.tasks.map((task) => [task.id, task]));
  return next.tasks.flatMap((task) => {
    if (task.kind !== "task") return [];
    const old = before.get(task.id);
    return task.assigneeIds.flatMap((id) => {
      const settings = preferences[id];
      if (settings?.assigned && !old?.assigneeIds.includes(id)) return [{ task, id, action: "was assigned" }];
      if (
        settings?.completed &&
        old?.assigneeIds.includes(id) &&
        old.status !== task.status &&
        ["done", "cancelled"].includes(task.status)
      )
        return [{ task, id, action: task.status === "done" ? "completed" : "cancelled" }];
      return [];
    });
  });
}

export function useProfileFavorites(data?: WorkspaceDirectory | null) {
  const { preferences } = useProfilePreferences(data?.viewerId);
  const notify = useNotify();
  const watch =
    data?.projectAccess &&
    data.members.some((m) => preferences[m.id]?.assigned || preferences[m.id]?.completed);
  useEffect(() => {
    if (!watch || !data) return;
    let previous: ProjectWorkspace | undefined;
    let disposed = false,
      pending = false;
    async function check() {
      if (pending || document.hidden) return;
      pending = true;
      try {
        const next = await (await projectRepository()).load();
        if (disposed || next.viewerId !== data?.viewerId) return;
        if (previous)
          for (const { task, id, action } of profileChanges(previous, next, preferences)) {
            const member = data.members.find((m) => m.id === id);
            if (member)
              notify(
                action === "was assigned"
                  ? member.name + " was assigned a task"
                  : "Task " + action + " · " + member.name,
                task.title,
                { variant: "info", href: "/tasks/" + task.id },
              );
          }
        previous = next;
      } catch {
        /* Retry on the next refresh. */
      } finally {
        pending = false;
      }
    }
    void check();
    const timer = window.setInterval(check, 60000);
    document.addEventListener("visibilitychange", check);
    return () => {
      disposed = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [watch, data?.viewerId, data?.projectAccess, preferences, notify]);
  return data?.members.filter((member) => preferences[member.id]?.favorite) ?? [];
}
