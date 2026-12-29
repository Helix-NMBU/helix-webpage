import type { ReactNode, Ref, RefObject } from "react";
import { IconArrowUp, IconTrash } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { Textarea } from "@libs/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@libs/components/ui/dialog";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { MemberIconButton } from "../MemberPlatform/MemberIconButton";
import { MemberAvatar } from "../ProjectManagement/TaskAssignees";

type Noun = "comment" | "note";
const labels = {
  comment: { add: "Add a comment", post: "Post comment", remove: "Delete comment from {date}" },
  note: { add: "Add a note", post: "Save note", remove: "Delete note from {date}" },
} as const;

export function CommentItem({
  noun,
  member,
  time,
  date,
  detail,
  body,
  busy,
  onRemove,
}: {
  noun: Noun;
  member: { id: string; name: string };
  time?: string;
  date: string;
  detail?: ReactNode;
  body: string;
  busy: boolean;
  onRemove?: (trigger: HTMLButtonElement) => void;
}) {
  return (
    <article className="flex items-start gap-3">
      <MemberAvatar member={member} />
      <div className="min-w-0 flex-1 text-sm">
        <div className="flex min-h-6 flex-wrap items-center gap-x-2">
          <span className="font-medium wrap-anywhere">{member.name}</span>
          {time ? (
            <time dateTime={time} className="text-xs text-muted-foreground">
              {date}
            </time>
          ) : (
            <span className="text-xs text-muted-foreground">{date}</span>
          )}
          {detail}
        </div>
        <p className="mt-1 whitespace-pre-wrap wrap-anywhere">{body}</p>
      </div>
      {onRemove && (
        <MemberIconButton
          icon={IconTrash}
          label={labels[noun].remove}
          values={{ date }}
          size="icon-xs"
          className="text-muted-foreground hover:text-destructive"
          disabled={busy}
          onClick={(event) => onRemove(event.currentTarget)}
        />
      )}
    </article>
  );
}

export function CommentComposer({
  noun,
  input,
  draft,
  setDraft,
  busy,
  ready,
  onPost,
}: {
  noun: Noun;
  input: Ref<HTMLTextAreaElement>;
  draft: string;
  setDraft: (value: string) => void;
  busy: boolean;
  ready: boolean;
  onPost: (body: string) => void;
}) {
  const { t } = useMemberLanguage();
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (ready && !busy && draft.trim()) onPost(draft.trim());
      }}
    >
      <div className="flex items-end gap-2 rounded-xl border bg-background p-2 focus-within:border-ring">
        <Textarea
          ref={input}
          aria-label={t(labels[noun].add)}
          placeholder={t(labels[noun].add) + "…"}
          rows={2}
          value={draft}
          maxLength={4000}
          readOnly={busy}
          onChange={(e) => setDraft(e.target.value)}
          className="max-h-40 min-h-14 resize-none border-0 px-1.5 py-1 shadow-none focus-visible:ring-0 dark:bg-transparent"
        />
        <MemberIconButton
          type="submit"
          icon={IconArrowUp}
          label={labels[noun].post}
          variant="default"
          className="rounded-lg"
          disabled={busy || !draft.trim() || !ready}
        />
      </div>
    </form>
  );
}

export function DeleteCommentDialog({
  noun,
  body,
  busy,
  trigger,
  fallback,
  onClose,
  onDelete,
}: {
  noun: Noun;
  body?: string;
  busy: boolean;
  trigger: RefObject<HTMLButtonElement | null>;
  fallback: RefObject<HTMLElement | null>;
  onClose: () => void;
  onDelete: () => void;
}) {
  const { t } = useMemberLanguage();
  return (
    <Dialog
      open={body !== undefined}
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent
        className="sm:max-w-sm"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          (trigger.current?.isConnected ? trigger.current : fallback.current)?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>{t(`Delete ${noun}?`)}</DialogTitle>
          <DialogDescription className="line-clamp-4 whitespace-pre-wrap wrap-anywhere">
            {body}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button variant="destructive" disabled={busy} onClick={onDelete}>
            {t(`Delete ${noun}`)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
