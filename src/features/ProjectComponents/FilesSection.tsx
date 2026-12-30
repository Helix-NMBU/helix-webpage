import { useMemo, useRef, useState } from "react";
import { Button } from "@libs/components/ui/button";
import { Dialog, DialogContent } from "@libs/components/ui/dialog";
import { TextSkeleton } from "../MemberPlatform/LoadingSkeletons";
import { MemberActionsMenu, type MemberAction } from "../MemberPlatform/MemberActionsMenu";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import { useSharedRecord } from "../MemberPlatform/useSharedRecord";
import { driveIconKind, driveKindNames } from "../ProjectManagement/drive-files";
import { DriveFileIcon } from "../ProjectManagement/DriveFileIcon";
import { AttachForm, RemoveFile } from "../ProjectManagement/DriveFilesSection";
import type { ProjectItem } from "./components";
import { fileRows, type ComponentFile, type ComponentFiles, type ComponentFilesChange } from "./files";
import { filesRepository } from "./files-repository";

type Row = ReturnType<typeof fileRows>[number];

/** Give the caller a key from its component, so one component never shows another's files. */
export function useComponentFiles(componentId: string) {
  return useSharedRecord<ComponentFiles, ComponentFilesChange>(useMemo(() => ({
    id: "component-files-load", loadError: "Could not load files", saveError: "Could not save files",
    load: () => filesRepository.load(componentId), change: change => filesRepository.change(componentId, change),
  }), [componentId]));
}

/** The files of one concept. */
export function FilesSection({ record, conceptId, items, canEdit }: { record: ReturnType<typeof useComponentFiles>; conceptId: string; items: ProjectItem[]; canEdit: boolean }) {
  const { t } = useMemberLanguage();
  const notify = useNotify();
  const { data, failed, busy, load, save } = record;
  // The concept is kept with the dialog, so a file never lands on another one.
  const [dialog, setDialog] = useState<{ conceptId: string } & ({ attach: Row } | { remove: ComponentFile })>();
  const opener = useRef<HTMLElement | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const rows = data && fileRows(conceptId, items, data);

  function show(next: NonNullable<typeof dialog>, from: HTMLElement | null) {
    opener.current = from;
    setDialog(next);
  }
  async function submit(change: ComponentFilesChange) {
    if (await save(() => change)) setDialog(undefined);
  }
  const attach = (row: Row, from: HTMLElement | null) => show({ conceptId, attach: row }, from);
  const actions = (row: Row): MemberAction[] => [
    // An empty row has its own button for this.
    ...(row.complete ? [{ label: "Attach file", onSelect: (trigger: HTMLButtonElement | null) => attach(row, trigger) }] : []),
    ...(row.files.length ? [] : [{ label: "Not needed", checked: row.notNeeded, onCheckedChange: (checked: boolean) => void submit({ action: "setNeeded", conceptId, kind: row.kind, needed: !checked }) }]),
  ];

  return <section aria-labelledby="component-files-heading" aria-busy={busy} className="space-y-1">
    <h3 ref={heading} id="component-files-heading" tabIndex={-1} className="flex min-h-8 items-center gap-2 text-sm font-medium outline-none">{t("Files")}
      {rows && <span className="text-xs font-normal tabular-nums text-muted-foreground">{rows.filter(row => row.complete).length}/{rows.length}</span>}</h3>
    {!rows ? failed
      ? <Button type="button" size="sm" variant="outline" onClick={() => void load()}>{t("Try again")}</Button>
      : <TextSkeleton label="Loading files" lines={4} />
      : <ul aria-labelledby="component-files-heading" className="divide-y border-y text-sm">
        {rows.map(row => <li key={row.kind} aria-label={t(row.label)} className="flex min-h-10 items-start gap-2 px-2 py-1">
          <span className="w-36 shrink-0 py-1.5">{t(row.label)}{"hint" in row && <span className="block text-xs text-muted-foreground">{row.hint}</span>}</span>
          <div className="min-w-0 flex-1">
            {row.files.map(file => {
              const icon = driveIconKind(file);
              return <div key={file.id} className="flex min-h-8 items-center gap-2">
                <DriveFileIcon kind={icon} label={t(driveKindNames[icon])} className="size-4 shrink-0" />
                <a href={file.url} target="_blank" rel="noopener noreferrer" className="min-w-0 break-words rounded hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{file.title}</a>
                {canEdit && <MemberActionsMenu name={file.title} disabled={busy} actions={[{ label: "Remove", destructive: true, onSelect: trigger => show({ conceptId, remove: file }, trigger) }]} />}
              </div>;
            })}
            {!row.files.length && <span className="flex min-h-8 items-center text-muted-foreground">{t(row.notNeeded ? "Not needed" : "Missing")}</span>}
          </div>
          {canEdit && !row.complete && <Button type="button" variant="outline" size="sm" disabled={busy} aria-label={t("Attach file to {name}", { name: t(row.label) })}
            onClick={event => attach(row, event.currentTarget)}>{t("Attach file")}</Button>}
          {canEdit && <MemberActionsMenu name={t(row.label)} disabled={busy} actions={actions(row)} />}
        </li>)}
      </ul>}
    <Dialog open={!!dialog && !!data} onOpenChange={open => { if (!open && !busy) setDialog(undefined); }}>
      <DialogContent className="sm:max-w-md" onCloseAutoFocus={event => {
        event.preventDefault();
        (opener.current?.isConnected ? opener.current : heading.current)?.focus();
      }}>
        {!dialog ? null : "attach" in dialog
          ? <AttachForm heading={dialog.attach.label} folderUrl={null} busy={busy} onCancel={() => setDialog(undefined)}
            onInvalid={error => notify(t("Could not save files"), t(error instanceof Error ? error.message : "Try again."), { variant: "error", href: null })}
            onAttach={({ title, url }) => submit({ action: "attachFile", conceptId: dialog.conceptId, kind: dialog.attach.kind, title, url })} />
          : <RemoveFile name={dialog.remove.title} busy={busy} onCancel={() => setDialog(undefined)}
            onRemove={() => void submit({ action: "removeFile", conceptId: dialog.conceptId, fileId: dialog.remove.id })} />}
      </DialogContent>
    </Dialog>
  </section>;
}
