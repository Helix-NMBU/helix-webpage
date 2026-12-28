import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@libs/components/ui/button";
import { dateTimeLabel } from "../MemberPlatform/dates";
import { TextSkeleton } from "../MemberPlatform/LoadingSkeletons";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import { useWorkspace } from "../Workspace/WorkspaceContext";
import { CommentComposer, CommentItem, DeleteCommentDialog } from "./CommentParts";
import type { CompanyNote, CompanyNoteAction, DirectoryRepository } from "./types";

/** Loads one company's notes. Pass no company to leave them out, as on a contact. */
export function useCompanyNotes(repo: DirectoryRepository, organizationId?: string) {
  const notify = useNotify();
  const [loaded, setLoaded] = useState<{ organizationId: string; notes: CompanyNote[] }>();
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const version = useRef(0);
  const report = useCallback(
    (error: unknown, title: string) =>
      notify(title, error instanceof Error ? error.message : "Please try again.", {
        variant: "error",
        href: null,
      }),
    [notify],
  );
  const load = useCallback(async () => {
    if (!organizationId) return;
    const request = ++version.current;
    try {
      const notes = await repo.companyNotes(organizationId);
      if (request !== version.current) return;
      setFailed(false);
      setLoaded({ organizationId, notes });
    } catch (error) {
      if (request !== version.current) return;
      setFailed(true);
      report(error, "Could not load notes");
    }
  }, [repo, organizationId, report]);
  useEffect(() => {
    const requests = version;
    void load();
    const refresh = () => void load();
    window.addEventListener("focus", refresh);
    return () => {
      requests.current++;
      window.removeEventListener("focus", refresh);
    };
  }, [load]);
  /** Returns whether the change was saved. */
  async function change(action: CompanyNoteAction) {
    if (busy || !organizationId) return false;
    setBusy(true);
    try {
      await repo.changeCompanyNote(organizationId, action);
      await load();
      return true;
    } catch (error) {
      report(error, action.action === "postCompanyNote" ? "Could not save note" : "Could not delete note");
      return false;
    } finally {
      setBusy(false);
    }
  }
  // Never show the previous company's notes while the next record loads.
  const notes = loaded && loaded.organizationId === organizationId ? loaded.notes : undefined;
  return { notes, failed, busy, load, change };
}
export type CompanyNotesState = ReturnType<typeof useCompanyNotes>;

export function useNoteAuthor() {
  const workspace = useWorkspace()?.data;
  return (note: CompanyNote) => {
    if (!note.authorId) return { id: note.id, name: note.importedAuthor || "Imported note" };
    return (
      workspace?.members.find((m) => m.id === note.authorId) ?? { id: note.authorId, name: "Inactive member" }
    );
  };
}
export const noteDate = (note: CompanyNote) =>
  note.authorId ? dateTimeLabel(note.createdAt) : (note.season ?? "Earlier season");

export function CompanyNotes({
  state,
  writing,
  onWriting,
}: {
  state: CompanyNotesState;
  /** Focus the field when the notes open, after choosing "Add a note" elsewhere. */
  writing: boolean;
  onWriting: () => void;
}) {
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!writing) return;
    input.current?.focus();
    onWriting();
  }, [writing, onWriting]);
  const viewerId = useWorkspace()?.data?.viewerId;
  const author = useNoteAuthor();
  const [draft, setDraft] = useState("");
  const [removing, setRemoving] = useState<CompanyNote>();
  const deleteTrigger = useRef<HTMLButtonElement | null>(null);
  const { notes, failed, busy, load, change } = state;
  return (
    <section aria-label="Company notes" className="space-y-5">
      <CommentComposer
        noun="note"
        input={input}
        draft={draft}
        setDraft={setDraft}
        busy={busy}
        ready={!!notes && !failed}
        onPost={async (body) => {
          if (await change({ action: "postCompanyNote", body })) setDraft("");
          input.current?.focus();
        }}
      />
      {failed ? (
        <Button size="sm" variant="outline" onClick={() => void load()}>
          Retry loading notes
        </Button>
      ) : !notes ? (
        <TextSkeleton label="Loading notes" />
      ) : (
        !notes.length && <p className="text-[13px] text-muted-foreground">No notes yet.</p>
      )}
      {notes?.map((note) => (
        <CommentItem
          key={note.id}
          noun="note"
          member={author(note)}
          time={note.authorId ? note.createdAt : undefined}
          date={noteDate(note)}
          detail={note.source && <span className="text-xs text-muted-foreground">From {note.source}</span>}
          body={note.body}
          busy={busy}
          onRemove={
            !note.authorId || note.authorId === viewerId
              ? (trigger) => {
                  deleteTrigger.current = trigger;
                  setRemoving(note);
                }
              : undefined
          }
        />
      ))}
      <DeleteCommentDialog
        noun="note"
        body={removing?.body}
        busy={busy}
        trigger={deleteTrigger}
        fallback={input}
        onClose={() => setRemoving(undefined)}
        onDelete={async () => {
          if (!removing || !(await change({ action: "deleteCompanyNote", noteId: removing.id }))) return;
          deleteTrigger.current = null;
          setRemoving(undefined);
        }}
      />
    </section>
  );
}
