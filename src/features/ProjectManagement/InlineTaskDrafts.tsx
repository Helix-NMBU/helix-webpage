import { createContext, useCallback, useContext, useEffect, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { canManageTask, canUpdateTaskStatus } from "./permissions";
import type { ProjectWorkspace, Task } from "./types";
import { taskControlKey, useTaskRevisionReview } from "./useTaskRevisionReview";

type Draft = { key: string; initial: number; value: string | string[] };
const DraftContext = createContext<{
  workspace: ProjectWorkspace;
  draft: Draft | null;
  setDraft: Dispatch<SetStateAction<Draft | null>>;
} | null>(null);

// A status change moves a record under a different React parent. Keep the
// active editor above groups, but never restore it outside its authorized rows.
export function InlineTaskDrafts({ workspace, tasks, canAssign, children }: {
  workspace: ProjectWorkspace; tasks: Task[]; canAssign: boolean; children: ReactNode;
}) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const task = draft && tasks.find(item => taskControlKey(item, workspace) === draft.key);
  const allowed = task && task.season === workspace.season && (typeof draft?.value === "string"
    ? canUpdateTaskStatus(task, workspace)
    : canAssign && canManageTask(task, workspace));
  useEffect(() => {
    if (draft && !allowed) setDraft(null);
  }, [draft, allowed]);
  return <DraftContext.Provider value={{ workspace, draft: allowed ? draft : null, setDraft }}>
    {children}
  </DraftContext.Provider>;
}

export function useInlineTaskDraft(task: Task, field: "reason" | "assignees", busy: boolean) {
  const shared = useContext(DraftContext);
  const [local, setLocal] = useState<Draft | null>(null);
  const key = shared ? taskControlKey(task, shared.workspace) : task.id;
  const current = shared ? shared.draft : local;
  const setDraft = shared ? shared.setDraft : setLocal;
  const matches = (draft: Draft | null) => draft?.key === key &&
    (field === "reason" ? typeof draft.value === "string" : Array.isArray(draft.value));
  const draft = matches(current) ? current : null;
  const review = useTaskRevisionReview(task.revision, busy, draft?.initial);
  function change(value: string | string[]) {
    setDraft({ key, initial: review.initial, value });
  }
  function clear() {
    setDraft(previous => matches(previous) ? null : previous);
  }
  // A competing move can put the new popover anchor in an offscreen column.
  const reviewing = !!draft && review.required;
  const revealTrigger = useCallback((node: HTMLButtonElement | null) => {
    if (reviewing) node?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [reviewing]);
  return { value: draft?.value, change, clear, review, revealTrigger };
}
