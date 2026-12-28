import { TextSkeleton } from "../MemberPlatform/LoadingSkeletons";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@libs/components/ui/button";
import { useWorkspace } from "../Workspace/WorkspaceContext";
import { CommentComposer, CommentItem, DeleteCommentDialog } from "./CommentParts";
import type { DealComment, PipelineRepository, CommentAction } from "./types";
import { dateTimeLabel } from "../MemberPlatform/dates";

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
          return (
            <CommentItem
              key={comment.id}
              noun="comment"
              member={member}
              time={comment.createdAt}
              date={dateTimeLabel(comment.createdAt)}
              body={comment.body}
              busy={busy}
              onRemove={
                workspace?.viewerId === comment.authorId
                  ? (trigger) => {
                      deleteTrigger.current = trigger;
                      setRemoving(comment);
                    }
                  : undefined
              }
            />
          );
        })}
      </div>
      <div className="shrink-0 border-t p-4">
        <CommentComposer
          noun="comment"
          input={input}
          draft={draft}
          setDraft={setDraft}
          busy={busy}
          ready={!!thread && !failed}
          onPost={(body) => void change({ action: "postComment", body })}
        />
      </div>
      <DeleteCommentDialog
        noun="comment"
        body={removing?.body}
        busy={busy}
        trigger={deleteTrigger}
        fallback={input}
        onClose={() => setRemoving(undefined)}
        onDelete={() => removing && void change({ action: "deleteComment", commentId: removing.id })}
      />
    </section>
  );
}
