import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { useEffect, useRef, useState } from "react";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import type { SaveTaskStatus } from "./TaskStatus";
import { canChangeTaskStatus } from "./task-status-permissions";
import type { ProjectWorkspace, Task, TaskStatus } from "./types";

export function useTaskBoardMove(
  currentTasks: ReadonlyMap<string, Task>,
  workspace: ProjectWorkspace,
  busy: boolean,
  onSave: SaveTaskStatus,
  scope?: Task[],
) {
  const [blocked, setBlockedTask] = useState<{ id: string; viewerId: string; season: string } | null>(null);
  const candidate = blocked && blocked.viewerId === workspace.viewerId && blocked.season === workspace.season
    ? currentTasks.get(blocked.id) ?? scope?.find(task =>
        task.id === blocked.id && task.season === workspace.season && task.kind === "task") : null;
  // An authorized task may leave the filter while its conflict dialog is open.
  // The dialog requires explicit review for every newly loaded revision.
  const blockedTask = candidate && canChangeTaskStatus(candidate, workspace) ? candidate : null;
  useEffect(() => {
    if (blocked && !blockedTask) setBlockedTask(null);
  }, [blocked, blockedTask]);
  const [pending, setPending] = useState(false);
  const saving = useRef(false);
  const notify = useNotify();
  const { t } = useMemberLanguage();
  const locked = busy || pending || !!blockedTask;
  function allowed(task: Task) {
    const current = currentTasks.get(task.id);
    return !!current && current.revision === task.revision && canChangeTaskStatus(current, workspace);
  }
  function canMove(task: Task) {
    return !locked && !saving.current && allowed(task);
  }
  async function save(task: Task, status: TaskStatus, reason = "") {
    if (busy || saving.current) return;
    if (!allowed(task) && !(task === blockedTask && status === "blocked")) {
      notify(
        t("Task unavailable"),
        t("Your access or the visible task list changed. Reload the board before trying again."),
        { variant: "warning", href: null },
      );
      return;
    }
    saving.current = true;
    setPending(true);
    try {
      if (await onSave(task, status, reason)) setBlockedTask(null);
    } catch (error) {
      notify(
        t("Could not change status"),
        error instanceof Error ? t(error.message) : t("Try moving the task again."),
        { variant: "error", href: null },
      );
    } finally {
      saving.current = false;
      setPending(false);
    }
  }
  function move(task: Task, status: TaskStatus) {
    if (!canMove(task) || task.status === status) return;
    if (status === "blocked") setBlockedTask({ id: task.id, viewerId: workspace.viewerId, season: workspace.season });
    else void save(task, status);
  }
  return {
    locked,
    pending,
    blockedTask,
    canMove,
    move,
    closeBlocked: () => {
      if (!saving.current) setBlockedTask(null);
    },
    saveBlocked: (reason: string) => {
      if (blockedTask) void save(blockedTask, "blocked", reason);
    },
  };
}
