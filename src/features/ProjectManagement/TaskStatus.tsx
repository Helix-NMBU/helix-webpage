import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { useId, useRef, useState, type FormEvent } from "react";
import { IconCheck } from "@tabler/icons-react";
import { TaskStatusIcon, TaskStatusIndicator } from "./ProjectIndicators";
import { Button } from "@libs/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@libs/components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@libs/components/ui/dialog";
import { Label } from "@libs/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@libs/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@libs/components/ui/select";
import { Textarea } from "@libs/components/ui/textarea";
import { canChangeTaskStatus } from "./task-status-permissions";
import { allowToastAction } from "../MemberPlatform/allowToastAction";
import { useInlineTaskDraft } from "./InlineTaskDrafts";
import { taskControlKey } from "./useTaskRevisionReview";
import { useMemberViewport } from "../MemberPlatform/MemberViewport";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import {
  STATUS_LABELS,
  TASK_WORKFLOW_STATUSES,
  type ProjectWorkspace,
  type Task,
  type TaskStatus,
} from "./types";

export { TaskStatusIcon, TaskStatusIndicator };

export function TaskStatusSelect({
  id,
  value,
  onChange,
  disabled,
}: {
  id: string;
  value: TaskStatus;
  onChange: (value: TaskStatus) => void;
  disabled: boolean;
}) {
  return (
    <Select
      value={value}
      onValueChange={(value) => onChange(value as TaskStatus)}
      disabled={disabled}
    >
      <SelectTrigger id={id} aria-label="Status" className="w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {value === "cancelled" && (
          <SelectItem value="cancelled" disabled>
            <TaskStatusIndicator status="cancelled" />
          </SelectItem>
        )}
        {TASK_WORKFLOW_STATUSES.map((status) => (
          <SelectItem key={status} value={status}>
            <TaskStatusIndicator status={status} />
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
export type SaveTaskStatus = (
  task: Task,
  status: TaskStatus,
  blockedReason: string,
) => Promise<boolean>;

type StatusProps = {
  task: Task;
  workspace: ProjectWorkspace;
  busy: boolean;
  onSave: SaveTaskStatus;
  showLabel?: boolean;
};

export function TaskStatusControl(props: StatusProps) {
  const { task, workspace } = props;
  const allowed = task.season === workspace.season && (task.followUpDealId
    ? task.assigneeIds.includes(workspace.viewerId)
    : canChangeTaskStatus(task, workspace));
  return <StatusPopover key={taskControlKey(task, workspace) + ":" + allowed} {...props} allowed={allowed} />;
}

function StatusPopover({ task, busy, onSave, showLabel = false, allowed }: StatusProps & { allowed: boolean }) {
  const [pending, setPending] = useState(false);
  const saving = useRef(false);
  const id = useId();
  const notify = useNotify();
  const { t } = useMemberLanguage();
  const { compact } = useMemberViewport();
  const disabled = busy || pending || !allowed;
  const { value, change, clear, review, revealTrigger } = useInlineTaskDraft(task, "reason", disabled);
  const [open, setOpen] = useState(false);
  const [blocking, setBlocking] = useState(value !== undefined);
  const reason = typeof value === "string" ? value : task.blockedReason;
  const cannotSave = disabled || review.required;
  function close() {
    setOpen(false);
    clear();
  }
  async function save(status: TaskStatus, blockedReason = "") {
    if (cannotSave || saving.current) return;
    saving.current = true;
    setPending(true);
    try {
      if (await onSave(task, status, blockedReason)) close();
    } catch (error) {
      notify(
        t("Could not change status"),
        error instanceof Error
          ? t(error.message)
          : t("Try again. Your input has been kept."),
        { variant: "error", href: null },
      );
    } finally {
      saving.current = false;
      setPending(false);
    }
  }
  function choose(status: TaskStatus) {
    if (cannotSave) return;
    if (status === "blocked") {
      setBlocking(true);
      return;
    }
    if (status === task.status) {
      close();
      return;
    }
    void save(status);
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    if (cannotSave) return;
    if (!reason.trim() || reason.trim().length > 500) {
      notify(
        t("Add a blocking reason"),
        t("Describe what is blocking this task in up to 500 characters."),
        { variant: "warning", href: null },
      );
      return;
    }
    void save("blocked", reason.trim());
  }
  function openChange(next: boolean) {
    if (next && (disabled || saving.current)) return;
    if (!next) return close();
    setOpen(true);
    review.begin();
    setBlocking(false);
  }
  const trigger = (
        <Button
          ref={revealTrigger}
          type="button"
          variant={compact && showLabel ? "outline" : "ghost"}
          size={showLabel ? "sm" : "icon-sm"}
          disabled={disabled}
          aria-label={t("Change status for {title}", { title: task.title }) + (compact && showLabel ? `: ${t(STATUS_LABELS[task.status])}` : "")}
          aria-describedby={`${id}-current`}
          title={t(STATUS_LABELS[task.status])}
          className={
            showLabel
              ? compact ? "gap-2 px-3" : "-mx-2 h-8 justify-start px-2 font-normal"
              : "size-8 shrink-0"
          }
        >
          <TaskStatusIcon status={task.status} />
          {showLabel && t(STATUS_LABELS[task.status])}
        </Button>
  );
  const current = (
      <span id={`${id}-current`} className="sr-only">
        {t("Current status: {status}", { status: t(STATUS_LABELS[task.status]) })}
      </span>
  );
  const editor = (
    <>
        {review.control && <div className="space-y-2 border-b p-3 text-sm [overflow-wrap:anywhere]">
          <p className="font-medium">{task.title}</p>
          <p>{t("Current status: {status}", { status: t(STATUS_LABELS[task.status]) })}</p>
          {task.blockedReason && <p className="whitespace-pre-wrap">{task.blockedReason}</p>}
          {review.control}
        </div>}
        {task.followUpDealId ? (
          <div className="space-y-3 p-3">
            <p className="text-sm">{t("Completing this follow-up clears its date in Pipeline.")}</p>
            <Button type="button" size="sm" disabled={cannotSave} onClick={() => choose("done")}>
              {t("Complete follow-up")}
            </Button>
          </div>
        ) : blocking ? (
          <form onSubmit={submit} className="space-y-2 p-3">
            <div className="flex items-center gap-2 text-sm font-medium">
              <TaskStatusIcon status="blocked" />
              {t("Blocked")}
            </div>
            <Label htmlFor={`${id}-reason`}>{t("Blocked reason")}</Label>
            <Textarea
              id={`${id}-reason`}
              aria-label={t("Blocked reason")}
              autoFocus={!review.required}
              required
              maxLength={500}
              disabled={disabled}
              value={reason}
              onChange={(event) => change({ field: "reason", value: event.target.value })}
              placeholder={t("What needs to be resolved?")}
            />
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={disabled}
                onClick={() => setBlocking(false)}
              >
                {t("Back")}
              </Button>
              <Button type="submit" size="sm" disabled={cannotSave}>
                {pending ? t("Saving…") : t("Save status")}
              </Button>
            </div>
          </form>
        ) : compact ? (
          <div role="group" aria-label={t("Task status")} className="flex flex-col">
            {TASK_WORKFLOW_STATUSES.map(status => (
              <Button key={status} type="button" variant="ghost" disabled={cannotSave} aria-pressed={task.status === status}
                className="justify-start gap-3 px-3 text-base font-normal" onClick={() => choose(status)}>
                <TaskStatusIcon status={status} />
                <span className="flex-1 text-left">{t(STATUS_LABELS[status])}</span>
                {task.status === status && <IconCheck className="size-4" aria-hidden="true" />}
              </Button>
            ))}
          </div>
        ) : (
          <Command defaultValue={t(STATUS_LABELS[task.status])}>
            <CommandInput
              autoFocus
              placeholder={t("Change status…")}
              aria-label={t("Find task status")}
              className="h-8"
            />
            <CommandList aria-label={t("Task status")}>
              <CommandEmpty>{t("No matching status.")}</CommandEmpty>
              <CommandGroup>
                {TASK_WORKFLOW_STATUSES.map((status) => (
                  <CommandItem
                    key={status}
                    value={t(STATUS_LABELS[status])}
                    aria-label={t(STATUS_LABELS[status])}
                    disabled={cannotSave}
                    onSelect={() => choose(status)}
                    className="gap-2 px-2 py-1"
                  >
                    <TaskStatusIcon status={status} />
                    <span className="flex-1">{t(STATUS_LABELS[status])}</span>
                    {task.status === status && (
                      <IconCheck className="size-4" aria-hidden="true" />
                    )}
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        )}
    </>
  );
  // A menu beside the task would end up behind the on-screen keyboard.
  if (compact) return (
    <Dialog open={open || value !== undefined} onOpenChange={openChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      {current}
      <DialogContent data-task-dialog="" className="gap-2 p-3" closeLabel={t("Close")} showCloseButton={!pending} onInteractOutside={allowToastAction}>
        <DialogHeader className="px-3 pt-2">
          <DialogTitle>{t("Change status")}</DialogTitle>
          <DialogDescription className="wrap-anywhere">{task.title}</DialogDescription>
        </DialogHeader>
        {editor}
      </DialogContent>
    </Dialog>
  );
  return (
    <Popover open={open || value !== undefined} onOpenChange={openChange}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      {current}
      <PopoverContent
        align="start"
        className="max-h-[var(--radix-popover-content-available-height)] w-56 gap-0 overflow-y-auto p-0"
        onInteractOutside={allowToastAction}
        aria-label={t("Status for {title}", { title: task.title })}
      >
        {editor}
      </PopoverContent>
    </Popover>
  );
}
