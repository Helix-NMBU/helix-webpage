import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { useId, useState, type FormEvent } from "react";
import { Button } from "@libs/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@libs/components/ui/dialog";
import { Label } from "@libs/components/ui/label";
import { Textarea } from "@libs/components/ui/textarea";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import { allowToastAction } from "../MemberPlatform/allowToastAction";
import { useTaskRevisionReview } from "./useTaskRevisionReview";
import { STATUS_LABELS, type Task } from "./types";

export function BlockedTaskDropDialog({
  task,
  busy,
  onSave,
  onClose,
  onRestoreFocus,
}: {
  task: Task;
  busy: boolean;
  onSave: (reason: string) => void;
  onClose: () => void;
  onRestoreFocus: (id: string) => void;
}) {
  const [reason, setReason] = useState("");
  const id = useId();
  const review = useTaskRevisionReview(task.revision, busy);
  const notify = useNotify();
  const { t } = useMemberLanguage();
  function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || review.required) return;
    if (!reason.trim() || reason.trim().length > 500) {
      notify(
        t("Add a blocking reason"),
        t(`Describe what is blocking this ${task.kind} in up to 500 characters.`),
        { variant: "warning", href: null },
      );
      return;
    }
    onSave(reason.trim());
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent
        className="max-h-[90svh] overflow-y-auto sm:max-w-md"
        data-task-dialog=""
        onInteractOutside={allowToastAction}
        aria-busy={busy}
        onCloseAutoFocus={event => {
          event.preventDefault();
          onRestoreFocus(task.id);
        }}
        onEscapeKeyDown={(event) => {
          if (busy) event.preventDefault();
        }}
        onPointerDownOutside={(event) => {
          if (busy) event.preventDefault();
        }}
      >
        <form onSubmit={submit} className="min-w-0 space-y-5">
          <DialogHeader>
            <DialogTitle>{t(task.kind === "task" ? "Move task to Blocked" : "Move milestone to Blocked")}</DialogTitle>
            <DialogDescription className="whitespace-pre-wrap [overflow-wrap:anywhere]">
              {task.title}
              {review.control && <> · {t(STATUS_LABELS[task.status])}{task.blockedReason && " · " + task.blockedReason}</>}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor={id}>{t("Blocked reason")}</Label>
            <Textarea
              id={id}
              aria-label={t("Blocked reason")}
              autoFocus
              required
              maxLength={500}
              disabled={busy}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder={t("What needs to be resolved?")}
            />
          </div>
          {review.control}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={onClose}
            >
              {t("Cancel")}
            </Button>
            <Button type="submit" disabled={busy || review.required}>
              {busy ? t("Saving…") : t("Save status")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
