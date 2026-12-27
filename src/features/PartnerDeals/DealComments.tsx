import { TextSkeleton } from "../MemberPlatform/LoadingSkeletons";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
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
import { MemberIconButton } from "../MemberPlatform/MemberIconButton";
import { MemberAvatar } from "../ProjectManagement/TaskAssignees";
import { useWorkspace } from "../Workspace/WorkspaceContext";
import type { DealComment, PipelineRepository, CommentAction } from "./types";

export function DealComments({
  dealId,
  repo,
  onChanged,
  report,
  children,
}: {
  children?: ReactNode;
  dealId: string;
  repo: PipelineRepository;
  onChanged: () => Promise<void>;
  report: (error: unknown, title: string) => void;
}) {
  const workspace = useWorkspace()?.data;
  const [thread, setThread] = useState<DealComment[]>();
  const [failed, setFailed] = useState(false);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<DealComment>();
  const deleteTrigger = useRef<HTMLButtonElement | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const version = useRef(0);
  const load = useCallback(async () => {
    const request = ++version.current;
    try {
      const rows = await repo.comments(dealId);
      if (request !== version.current) return;
      setFailed(false);
      setThread(rows);
    } catch (error) {
      if (request !== version.current) return;
      setFailed(true);
      report(error, "Could not load comments");
    }
  }, [repo, dealId, report]);
  useEffect(() => {
    void load();
    const refresh = () => void load();
    window.addEventListener("focus", refresh);
    return () => {
      version.current++;
      window.removeEventListener("focus", refresh);
    };
  }, [load]);
  const last = thread?.[thread.length - 1]?.id;
  useEffect(() => {
    if (scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight;
  }, [last]);

  async function change(action: CommentAction) {
    if (busy) return;
    setBusy(true);
    try {
      await repo.changeComment(dealId, action);
      if (action.action === "postComment") setDraft("");
      deleteTrigger.current = null;
      setRemoving(undefined);
      await Promise.all([load(), onChanged()]);
      if (action.action === "postComment") input.current?.focus();
    } catch (error) {
      report(error, action.action === "postComment" ? "Could not post comment" : "Could not delete comment");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="Comments" className="flex min-h-0 flex-1 flex-col">
      <div ref={scroll} className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
        {children}
        {failed ? (
          <Button size="sm" variant="outline" onClick={() => void load()}>
            Retry loading comments
          </Button>
        ) : !thread ? (
          <TextSkeleton label="Loading comments" />
        ) : (
          !thread.length && <p className="text-sm text-muted-foreground">No comments yet.</p>
        )}
        {thread?.map((comment) => {
          const member = workspace?.members.find((m) => m.id === comment.authorId) ?? {
            id: comment.authorId,
            name: "Inactive member",
          };
          const date = new Date(comment.createdAt).toLocaleString("en-GB", {
            dateStyle: "medium",
            timeStyle: "short",
          });
          return (
            <article key={comment.id} className="flex items-start gap-3">
              <MemberAvatar member={member} />
              <div className="min-w-0 flex-1 text-sm">
                <div className="flex min-h-6 flex-wrap items-center gap-x-2">
                  <span className="font-medium wrap-anywhere">{member.name}</span>
                  <time dateTime={comment.createdAt} className="text-xs text-muted-foreground">
                    {date}
                  </time>
                </div>
                <p className="mt-1 whitespace-pre-wrap wrap-anywhere">{comment.body}</p>
              </div>
              {workspace?.viewerId === comment.authorId && (
                <MemberIconButton
                  icon={IconTrash}
                  label="Delete comment from {date}"
                  values={{ date }}
                  size="icon-xs"
                  className="text-muted-foreground hover:text-destructive"
                  disabled={busy}
                  onClick={(event) => {
                    deleteTrigger.current = event.currentTarget;
                    setRemoving(comment);
                  }}
                />
              )}
            </article>
          );
        })}
      </div>
      <form
        className="shrink-0 border-t p-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (draft.trim()) void change({ action: "postComment", body: draft.trim() });
        }}
      >
        <div className="flex items-end gap-2 rounded-xl border bg-background p-2 focus-within:border-ring">
          <Textarea
            ref={input}
            aria-label="Add a comment"
            placeholder="Add a comment…"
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
            label="Post comment"
            variant="default"
            className="rounded-lg"
            disabled={busy || !draft.trim() || !thread || failed}
          />
        </div>
      </form>
      <Dialog
        open={!!removing}
        onOpenChange={(open) => {
          if (!open && !busy) setRemoving(undefined);
        }}
      >
        <DialogContent
          className="sm:max-w-sm"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            (deleteTrigger.current?.isConnected ? deleteTrigger.current : input.current)?.focus();
          }}
        >
          <DialogHeader>
            <DialogTitle>Delete comment?</DialogTitle>
            <DialogDescription className="line-clamp-4 whitespace-pre-wrap wrap-anywhere">
              {removing?.body}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={() => setRemoving(undefined)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={busy}
              onClick={() => removing && void change({ action: "deleteComment", commentId: removing.id })}
            >
              Delete comment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
