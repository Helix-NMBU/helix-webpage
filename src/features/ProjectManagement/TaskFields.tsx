import type { ReactNode } from "react";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { TASK_TYPES, TASK_TYPE_LABELS, type Task, type TaskType } from "./types";
import { Label } from "@libs/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@libs/components/ui/select";

export function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return <div className="space-y-2"><Label htmlFor={id}>{label}</Label>{children}</div>;
}

export function Choice({ id, value, onChange, options, disabled = false, ariaLabel }: { id: string; value: string; onChange: (value: string) => void; options: { value: string; label: string; icon?: ReactNode }[]; disabled?: boolean; ariaLabel?: string }) {
  return <Select value={value} onValueChange={onChange} disabled={disabled}><SelectTrigger id={id} aria-label={ariaLabel} className="w-full"><SelectValue>{options.find(option => option.value === value)?.label}</SelectValue></SelectTrigger><SelectContent>{options.map(option => <SelectItem key={option.value} value={option.value}><span className="flex items-center gap-2">{option.icon}{option.label}</span></SelectItem>)}</SelectContent></Select>;
}

export function TaskTypeField({ id, value = "general", disabled, onChange }: {
  id: string; value?: TaskType; disabled: boolean; onChange: (value: TaskType) => void;
}) {
  const { t } = useMemberLanguage();
  return <Field id={id} label={t("Task type")}>
    <Choice id={id} disabled={disabled} value={value} onChange={next => onChange(next as TaskType)}
      options={TASK_TYPES.map(type => ({ value: type, label: t(TASK_TYPE_LABELS[type]) }))} />
  </Field>;
}

export function TaskTypeLabel({ task }: { task: Task }) {
  const { t } = useMemberLanguage();
  if (task.kind !== "task" || task.followUpDealId || !task.taskType || task.taskType === "general") return null;
  return <span className="inline-flex h-6 shrink-0 items-center rounded-full border px-2 text-xs text-muted-foreground">
    {t(TASK_TYPE_LABELS[task.taskType])}
  </span>;
}
