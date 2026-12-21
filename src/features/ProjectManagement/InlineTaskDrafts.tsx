import { Button } from "@libs/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@libs/components/ui/dialog";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { createContext, useCallback, useContext, useEffect, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { canManageTask, canUpdateTaskStatus } from "./permissions";
import type { ProjectWorkspace, Task } from "./types";
import { taskControlKey, useTaskRevisionReview } from "./useTaskRevisionReview";

type Edit = { field: "reason"; value: string } | { field: "assignees"; value: string[] };
type Draft = { key: string; initial: number } & Edit;
export type DraftRecovery = { tasks: Task[]; clearFilters: () => void };
const DraftContext = createContext<{
  workspace: ProjectWorkspace;
  draft: Draft | null;
  setDraft: Dispatch<SetStateAction<Draft | null>>;
} | null>(null);

// A status change moves a record under a different React parent. Keep the
// active editor above groups, but never restore it outside its authorized rows.
export function InlineTaskDrafts({ workspace, tasks, canAssign, children, recovery }: {
  recovery?: DraftRecovery;
  workspace: ProjectWorkspace; tasks: Task[]; canAssign: boolean; children: ReactNode;
}) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const { t } = useMemberLanguage();
  const visible = draft && tasks.find(item => taskControlKey(item, workspace) === draft.key);
  const task = visible ?? (draft && recovery?.tasks.find(item => taskControlKey(item, workspace) === draft.key));
  const allowed = task && task.season === workspace.season && (draft?.field === "reason"
    ? canUpdateTaskStatus(task, workspace)
    : canAssign && canManageTask(task, workspace));
  useEffect(() => {
    if (draft && !allowed) setDraft(null);
  }, [draft, allowed]);
  return <DraftContext.Provider value={{ workspace, draft: allowed ? draft : null, setDraft }}>
    {children}
    {allowed && task && !visible && draft && recovery && <Dialog open onOpenChange={open => { if (!open) setDraft(null); }}>
      <DialogContent data-task-dialog="" showCloseButton={false}
        onEscapeKeyDown={event => event.preventDefault()} onInteractOutside={event => event.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{t("This task no longer matches your filters")}</DialogTitle>
          <DialogDescription>{task.title}</DialogDescription>
        </DialogHeader>
        <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{draft.field === "reason" ? draft.value :
          draft.value.map(id => workspace.members.find(member => member.id === id)?.name ?? t("Inactive member")).join(", ") || t("Unassigned")}</p>
        <DialogFooter>
          <Button variant="outline" onClick={() => setDraft(null)}>{t("Discard changes")}</Button>
          <Button onClick={recovery.clearFilters}>{t("Clear filters and review")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>}
  </DraftContext.Provider>;
}

export function useInlineTaskDraft(task: Task, field: "reason" | "assignees", busy: boolean) {
  const shared = useContext(DraftContext);
  const [local, setLocal] = useState<Draft | null>(null);
  const key = shared ? taskControlKey(task, shared.workspace) : task.id;
  const current = shared ? shared.draft : local;
  const setDraft = shared ? shared.setDraft : setLocal;
  const matches = (draft: Draft | null) => draft?.key === key && draft.field === field;
  const draft = matches(current) ? current : null;
  const review = useTaskRevisionReview(task.revision, busy, draft?.initial);
  function change(edit: Edit) {
    setDraft({ key, initial: review.initial, ...edit });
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
