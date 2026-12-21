import { useCallback, useId, useState } from "react";
import { Label } from "@libs/components/ui/label";
import { Checkbox } from "@libs/components/ui/checkbox";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import type { ProjectWorkspace, Task } from "./types";

// A draft belongs to one authorized record. Its revision can change during review.
export function taskControlKey(task: Task, workspace: ProjectWorkspace) {
  return [workspace.viewerId, workspace.season, task.season, task.kind, task.id].join(":");
}

// A later reload must never inherit confirmation for a previous revision.
export function useTaskRevisionReview(revision: number, busy: boolean, draftRevision?: number) {
  const { t } = useMemberLanguage();
  const id = useId();
  const [initial, setInitial] = useState(draftRevision ?? revision);
  const [confirmed, setConfirmed] = useState<number>();
  const changed = initial !== revision;
  const required = changed && confirmed !== revision;
  const focusReview = useCallback((node: HTMLButtonElement | null) => {
    if (draftRevision !== undefined && required && !busy) node?.focus();
  }, [draftRevision, required, busy]);
  const control = changed && <div className="flex items-center gap-2">
    <Checkbox ref={focusReview} id={id} checked={!required} disabled={busy} onCheckedChange={checked => setConfirmed(checked === true ? revision : undefined)} />
    <Label htmlFor={id}>{t("I reviewed the updated record and my changes.")}</Label>
  </div>;
  function begin() {
    setInitial(revision);
    setConfirmed(undefined);
  }
  return { required, control, begin, initial };
}
