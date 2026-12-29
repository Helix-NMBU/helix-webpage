import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { IconPencil, IconX } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@libs/components/ui/dialog";
import { Input } from "@libs/components/ui/input";
import { Label } from "@libs/components/ui/label";
import { TextSkeleton } from "../MemberPlatform/LoadingSkeletons";
import { MemberIconButton } from "../MemberPlatform/MemberIconButton";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { useMemberViewport } from "../MemberPlatform/MemberViewport";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import {
  DRIVE_TITLE_LIMIT, driveFileTitle, driveFolderLink, driveLink,
  type DriveFile, type DriveFileAction, type DriveFiles, type DriveFilesRepository, type DriveFileTarget,
} from "./drive-files";
import { driveFiles } from "./drive-files-repository";
import { ProjectRequestError } from "./repository";
import { DriveFileIcon, type DriveIconKind } from "./DriveFileIcon";

const kindNames: Record<DriveIconKind, string> = {
  document: "Document", spreadsheet: "Spreadsheet", presentation: "Presentation", form: "Form", folder: "Folder", pdf: "PDF", file: "File",
};
/** A Drive link does not say what an uploaded file is, but its name often does. */
function kindOf({ url, title }: DriveFile): DriveIconKind {
  try {
    const { kind } = driveLink(url);
    return kind === "file" && /\.pdf$/i.test(title) ? "pdf" : kind;
  } catch { return "file"; }
}
const external = { target: "_blank", rel: "noopener noreferrer" } as const;
const linkStyle = "rounded underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** Give this a key from its project or task, so one record never shows another's files. */
export function DriveFilesSection({ target, repository = driveFiles }: { target: DriveFileTarget; repository?: DriveFilesRepository }) {
  const { t } = useMemberLanguage();
  // Phones open the files. Attaching, removing and choosing a folder stay on wider screens.
  const { compact } = useMemberViewport();
  const phoneTarget = compact ? " inline-flex min-h-11 items-center" : "";
  const notify = useNotify();
  const projectId = "projectId" in target ? target.projectId : undefined;
  const taskId = "taskId" in target ? target.taskId : undefined;
  const [data, setData] = useState<DriveFiles>();
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<"attach" | "folder" | DriveFile>();
  const version = useRef(0);
  const saving = useRef(false);
  const attachButton = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const scope = useCallback((): DriveFileTarget => projectId ? { projectId } : { taskId: taskId! }, [projectId, taskId]);

  const load = useCallback(async (quiet = false) => {
    // A refresh that overlaps a save could bring back the list from before it.
    if (saving.current) return;
    const request = ++version.current;
    try {
      const next = await repository.load(scope());
      if (request !== version.current) return;
      setData(next);
      setFailed(false);
    } catch (error) {
      if (request !== version.current) return;
      const lostAccess = error instanceof ProjectRequestError && [401, 403, 404].includes(error.status);
      // Coming back from Drive refreshes the list. Keep what is on screen if only the connection failed.
      if (quiet && !lostAccess) return;
      if (lostAccess) { setData(undefined); setDialog(undefined); }
      setFailed(true);
      notify(t("Could not load files"), t(error instanceof Error ? error.message : "Try again."), { variant: "error", href: null });
    }
  }, [repository, scope, notify, t]);
  useEffect(() => {
    const requests = version;
    void load();
    const refresh = () => void load(true);
    window.addEventListener("focus", refresh);
    return () => { requests.current++; window.removeEventListener("focus", refresh); };
  }, [load]);

  async function change(action: DriveFileAction) {
    if (saving.current) return;
    saving.current = true;
    const request = ++version.current;
    setBusy(true);
    try {
      const next = await repository.change(scope(), action);
      if (request === version.current) { setData(next); setFailed(false); }
      setDialog(undefined);
    } catch (error) {
      fail(error);
      saving.current = false;
      void load(true);
    } finally { saving.current = false; setBusy(false); }
  }
  function fail(error: unknown) {
    notify(t("Could not save files"), t(error instanceof Error ? error.message : "Try again."), { variant: "error", href: null });
  }
  function show(next: "attach" | "folder" | DriveFile) {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setDialog(next);
  }

  const folderUrl = data?.folderUrl ?? null;
  const Heading = projectId ? "h2" : "h3";
  return (
    <section aria-label={t("Files")} aria-busy={busy} className="max-w-4xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Heading className={projectId ? "text-xl font-medium" : "text-base font-medium"}>{t("Files")}</Heading>
        {!compact && <Button ref={attachButton} type="button" size="sm" variant="outline" disabled={!data || busy} onClick={() => show("attach")}>{t("Attach file")}</Button>}
      </div>
      {failed && !data ? (
        <Button type="button" size="sm" variant="outline" onClick={() => void load()}>{t("Try again")}</Button>
      ) : !data ? <TextSkeleton label="Loading files" lines={2} /> : <>
        <div className="flex min-h-11 flex-wrap items-center gap-3 rounded-lg border px-3 py-2 text-sm">
          <img src="/integrations/google-drive.svg" alt="" className="size-5 shrink-0" />
          <div className="min-w-0 flex-1 basis-32">
            {folderUrl
              ? <a href={folderUrl} {...external} className={linkStyle + phoneTarget}>{t("Open the project’s Drive folder")}</a>
              : <span className="text-muted-foreground">{t("This project has no Drive folder yet.")}</span>}
          </div>
          {compact ? null : projectId
            ? folderUrl
              ? <MemberIconButton icon={IconPencil} label="Change the project’s Drive folder" disabled={busy} onClick={() => show("folder")} />
              : <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => show("folder")}>{t("Choose folder")}</Button>
            : !folderUrl && <Link to={`/projects/${data.projectId}?tab=files`} className={linkStyle}>{t("Choose folder")}</Link>}
        </div>
        {data.files.length ? (
          <ul aria-label={t("Attached files")} className="divide-y rounded-lg border">
            {data.files.map(file => {
              const kind = kindOf(file);
              return (
                <li key={file.id} className="flex min-h-11 items-center gap-3 px-3 py-1.5 text-sm">
                  <DriveFileIcon kind={kind} label={t(kindNames[kind])} className="size-5 shrink-0" />
                  <a href={file.url} {...external} className={`min-w-0 flex-1 break-words rounded${phoneTarget} hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`}>{file.title}</a>
                  {!compact && <MemberIconButton icon={IconX} label="Remove {name}" values={{ name: file.title }} disabled={busy} onClick={() => show(file)} />}
                </li>
              );
            })}
          </ul>
        ) : <p className="text-sm text-muted-foreground">{t("No files attached.")}</p>}
      </>}
      <Dialog open={!!dialog} onOpenChange={open => { if (!open && !busy) setDialog(undefined); }}>
        <DialogContent className="sm:max-w-md" onCloseAutoFocus={event => {
          event.preventDefault();
          (opener.current?.isConnected ? opener.current : attachButton.current)?.focus();
        }}>
          {dialog === "attach" ? <AttachForm folderUrl={folderUrl} busy={busy} onAttach={change} onInvalid={fail} onCancel={() => setDialog(undefined)} />
            : dialog === "folder" ? <FolderForm current={folderUrl} busy={busy} onSave={change} onInvalid={fail} onCancel={() => setDialog(undefined)} />
            : dialog ? <>
              <DialogHeader>
                <DialogTitle>{t("Remove file?")}</DialogTitle>
                <DialogDescription className="break-words">{t("“{name}” stays in Google Drive. Only the link here is removed.", { name: dialog.title })}</DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button type="button" variant="outline" disabled={busy} onClick={() => setDialog(undefined)}>{t("Cancel")}</Button>
                <Button type="button" variant="destructive" disabled={busy} onClick={() => void change({ action: "removeFile", fileId: dialog.id })}>{t("Remove file")}</Button>
              </DialogFooter>
            </> : null}
        </DialogContent>
      </Dialog>
    </section>
  );
}

interface FormProps { busy: boolean; onInvalid: (error: unknown) => void; onCancel: () => void }

function AttachForm({ folderUrl, busy, onAttach, onInvalid, onCancel }: FormProps & { folderUrl: string | null; onAttach: (action: DriveFileAction) => Promise<void> }) {
  const { t } = useMemberLanguage();
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  function submit(event: FormEvent) {
    event.preventDefault();
    try { void onAttach({ action: "attachFile", url: driveLink(url).url, title: driveFileTitle(title) }); }
    catch (error) { onInvalid(error); }
  }
  return (
    <form className="space-y-4" onSubmit={submit}>
      <DialogHeader>
        <DialogTitle>{t("Attach file")}</DialogTitle>
        <DialogDescription>{t(folderUrl
          ? "Save the file in the project’s Drive folder first. Then copy its link in Drive and paste it here."
          : "Save the file in the right place in the season’s shared drive first. Then copy its link in Drive and paste it here.")}</DialogDescription>
      </DialogHeader>
      {folderUrl && <a href={folderUrl} {...external} className={`inline-block text-sm ${linkStyle}`}>{t("Open the project’s Drive folder")}</a>}
      <div className="space-y-2">
        <Label htmlFor="drive-file-url">{t("Google Drive link")}</Label>
        <Input id="drive-file-url" type="url" required autoFocus maxLength={2048} placeholder="https://drive.google.com/…" value={url} disabled={busy} onChange={event => setUrl(event.target.value)} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="drive-file-title">{t("Name")}</Label>
        <Input id="drive-file-title" required maxLength={DRIVE_TITLE_LIMIT} value={title} disabled={busy} onChange={event => setTitle(event.target.value)} />
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" disabled={busy} onClick={onCancel}>{t("Cancel")}</Button>
        <Button type="submit" disabled={busy || !url.trim() || !title.trim()}>{t("Attach file")}</Button>
      </DialogFooter>
    </form>
  );
}

function FolderForm({ current, busy, onSave, onInvalid, onCancel }: FormProps & { current: string | null; onSave: (action: DriveFileAction) => Promise<void> }) {
  const { t } = useMemberLanguage();
  // Compare with the folder shown when editing began, even if the list refreshes meanwhile.
  const [expectedUrl] = useState(current);
  const [url, setUrl] = useState(current ?? "");
  function submit(event: FormEvent) {
    event.preventDefault();
    try { void onSave({ action: "setFolder", url: url.trim() ? driveFolderLink(url) : null, expectedUrl }); }
    catch (error) { onInvalid(error); }
  }
  return (
    <form className="space-y-4" onSubmit={submit}>
      <DialogHeader>
        <DialogTitle>{t("Project’s Drive folder")}</DialogTitle>
        <DialogDescription>{t("Everyone sees this folder on the project and its tasks. Choose the folder in the season’s shared drive where the project’s files belong.")}</DialogDescription>
      </DialogHeader>
      <div className="space-y-2">
        <Label htmlFor="drive-folder-url">{t("Google Drive folder link")}</Label>
        <Input id="drive-folder-url" type="url" autoFocus maxLength={2048} placeholder="https://drive.google.com/drive/folders/…" value={url} disabled={busy} onChange={event => setUrl(event.target.value)} />
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" disabled={busy} onClick={onCancel}>{t("Cancel")}</Button>
        <Button type="submit" disabled={busy || url.trim() === (expectedUrl ?? "")}>{t("Save")}</Button>
      </DialogFooter>
    </form>
  );
}
