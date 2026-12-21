import { useEffect, useId, useRef, useState } from "react";
import { Label } from "@libs/components/ui/label";
import { Checkbox } from "@libs/components/ui/checkbox";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import type { ProjectWorkspace, Task } from "./types";

// A draft belongs to one authorized record. Its revision can change during review.
export function taskControlKey(task: Task, workspace: ProjectWorkspace) {
  return [workspace.viewerId, workspace.season, task.season, task.kind, task.id].join(":");
}

// With the member portal already mounted, focusing from a ref callback would
// run before the previous group's Radix outside-focus listener is removed.
function ReviewCheckbox({ id, focus, checked, busy, onChange }: {
  id: string; focus: boolean; checked: boolean; busy: boolean; onChange: (checked: boolean) => void;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (focus && !busy) ref.current?.focus();
  }, [focus, busy]);
  return <Checkbox ref={ref} id={id} checked={checked} disabled={busy} onCheckedChange={value => onChange(value === true)} />;
}

// A later reload must never inherit confirmation for a previous revision.
export function useTaskRevisionReview(revision: number, busy: boolean, draftRevision?: number) {
  const { t } = useMemberLanguage();
  const id = useId();
  const [initial, setInitial] = useState(draftRevision ?? revision);
  const [confirmed, setConfirmed] = useState<number>();
  const changed = initial !== revision;
  const required = changed && confirmed !== revision;
  const control = changed && <div className="flex items-center gap-2">
    <ReviewCheckbox id={id} focus={draftRevision !== undefined && required} checked={!required} busy={busy}
      onChange={checked => setConfirmed(checked ? revision : undefined)} />
    <Label htmlFor={id}>{t("I reviewed the updated record and my changes.")}</Label>
  </div>;
  function begin() {
    setInitial(revision);
    setConfirmed(undefined);
  }
  return { required, control, begin, initial };
}
