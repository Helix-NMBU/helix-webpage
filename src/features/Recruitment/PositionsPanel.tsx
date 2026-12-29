import { useEffect, useRef, useState, type FormEvent } from "react";
import { IconBuilding, IconEye, IconPencil, IconTrash } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@libs/components/ui/dialog";
import { Input } from "@libs/components/ui/input";
import { Label } from "@libs/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@libs/components/ui/select";
import { TableCell, TableHead, TableHeader, TableRow } from "@libs/components/ui/table";
import { MemberIconButton } from "../MemberPlatform/MemberIconButton";
import { MemberAvatar } from "../ProjectManagement/TaskAssignees";
import { NoResults } from "../Workspace/DirectoryComponents";
import { useRecruitmentDialogFocus } from "./use-recruitment-dialog-focus";
import { RecordDirectory } from "../Workspace/RecordDirectory";
import { Switch } from "@libs/components/ui/switch";
import { Textarea } from "@libs/components/ui/textarea";
import type { RecruitmentPosition } from "./positions";
import { memberContact, type PositionContactMember } from "./position-contact";
import { PositionContactPicker } from "./PositionContactPicker";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { useNotify } from "../MemberPlatform/MemberNotifications";

type PositionInput = Omit<RecruitmentPosition, "id"> & { id?: string };
type Props = {
  positions: RecruitmentPosition[];
  loading: boolean;
  onSave: (position: PositionInput) => Promise<void>;
  onVisibilityChange: (id: string, visible: boolean) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  loadContactMembers: () => Promise<PositionContactMember[]>;
};
type Draft = Omit<PositionInput, "tasks" | "achieve"> & { tasks: string; achieve: string };
const DEPARTMENTS = ["Finance", "Mechanical & Production", "Electrical", "Software & Autonomous", "Business & Marketing", "Logistics", "Open"];
const emptyDraft = (): Draft => ({
  title: "", department: "Software & Autonomous", applyUrl: "", contact: { name: "", email: "", linkedin: "" },
  about: "", tasks: "", achieve: "", visible: false,
});
const lines = (value: string) => value.split("\n").map(line => line.trim()).filter(Boolean);

export function PositionsPanel({ positions, loading, onSave, onDelete, onVisibilityChange, loadContactMembers }: Props) {
  const { t } = useMemberLanguage();
  const { heading, opener, restoreFocus } = useRecruitmentDialogFocus();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [deleting, setDeleting] = useState<RecruitmentPosition | null>(null);
  const [busy, setBusy] = useState(false);
  const [contacts, setContacts] = useState<PositionContactMember[] | null>(null);
  const [contactsLoading, setContactsLoading] = useState(false);
  const [contactRefresh, setContactRefresh] = useState(0);
  const notify = useNotify();
  const editorOpen = draft !== null;
  useEffect(() => {
    if (!editorOpen) return;
    let active = true;
    setContacts(null); setContactsLoading(true);
    void loadContactMembers().then(members => {
      if (!active) return;
      setContacts(members);
      if (!members.length) notify("No Management contacts available", "Add a member to Management in Workspace, then try again.", {
        variant: "warning", href: "/members", action: { label: "Retry", onClick: () => setContactRefresh(value => value + 1) },
      });
    }).catch(error => {
      if (active) notify("Could not load Management members", error instanceof Error ? error.message : "Please try again.", {
        variant: "error", href: null, action: { label: "Retry", onClick: () => setContactRefresh(value => value + 1) },
      });
    }).finally(() => { if (active) setContactsLoading(false); });
    return () => { active = false; };
  }, [editorOpen, loadContactMembers, notify, contactRefresh]);
  const selectedContact = contacts?.find(member => draft?.contactMemberId ? member.id === draft.contactMemberId : member.email.toLowerCase() === draft?.contact.email.toLowerCase());
  const pending = useRef(false);
  const departments = [...new Set([...DEPARTMENTS, ...positions.map(position => position.department)])];
  const update = (change: Partial<Draft>) => setDraft(current => current ? { ...current, ...change } : null);
  const edit = (position: RecruitmentPosition) => setDraft({
    ...position, contact: { ...position.contact }, tasks: position.tasks.join("\n"), achieve: position.achieve.join("\n"),
  });
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!draft || pending.current || contactsLoading || !selectedContact) return;
    pending.current = true; setBusy(true);
    try {
      await onSave({
        ...draft, title: draft.title.trim(), applyUrl: "", about: draft.about.trim(),
        contactMemberId: selectedContact.id, contact: memberContact(selectedContact),
        tasks: lines(draft.tasks), achieve: lines(draft.achieve),
      });
      setDraft(null);
    } catch { /* The caller reports the failure; keep the draft for retry. */ }
    finally { pending.current = false; setBusy(false); }
  };
  const setVisibility = async (position: RecruitmentPosition, visible: boolean) => {
    if (pending.current) return;
    pending.current = true; setBusy(true);
    try { await onVisibilityChange(position.id, visible); }
    catch { /* The caller reports the failure; retain the saved visibility. */ }
    finally { pending.current = false; setBusy(false); }
  };
  const remove = async () => {
    if (!deleting || pending.current) return;
    pending.current = true; setBusy(true);
    try { await onDelete(deleting.id); setDeleting(null); }
    catch { /* The caller reports the failure; keep the selection for retry. */ }
    finally { pending.current = false; setBusy(false); }
  };
  const availableDepartments = [...new Set(positions.map(position => position.department))].sort();
  return <RecordDirectory
    headingRef={heading}
    title="Positions"
    labels={{ all: "All positions", search: "Search positions", filter: "Filter positions", display: "Position display settings" }}
    rows={positions}
    action={
      <Button size="sm" variant="ghost" className="ml-auto text-muted-foreground" disabled={loading || busy} onClick={event => { opener.current = event.currentTarget; setDraft(emptyDraft()); }}>
        {t("Create position")}
      </Button>
    }
    filters={[
      {
        key: "department", label: t("Department"), icon: IconBuilding, value: position => position.department,
        choices: [{ value: "all", label: t("All departments") }, ...availableDepartments.map(name => ({ value: name, label: name }))],
      },
      {
        key: "visibility", label: t("Visibility"), icon: IconEye, value: position => position.visible ? "visible" : "hidden",
        choices: [
          { value: "all", label: t("All positions") },
          { value: "visible", label: t("Visible on website") },
          { value: "hidden", label: t("Hidden from website") },
        ],
      },
    ]}
    matches={(position, query) => [position.title, position.department, position.contact.name].some(value => value.toLowerCase().includes(query))}
    columns={
      <TableHeader>
        <TableRow>
          <TableHead className="@2xl:w-[38%]!">{t("Position")}</TableHead>
          <TableHead className="hidden w-[26%] @2xl:table-cell">{t("Department")}</TableHead>
          <TableHead className="hidden @4xl:table-cell">{t("Contact")}</TableHead>
          <TableHead className="text-center">{t("Visible on website")}</TableHead>
          <TableHead><span className="sr-only">{t("Actions")}</span></TableHead>
        </TableRow>
      </TableHeader>
    }
    renderRow={position => (
          <TableRow key={position.id} className="focus-within:bg-muted/50">
            <TableCell className="wrap-anywhere whitespace-normal font-medium">
              {position.title}
              <span className="mt-0.5 block text-xs font-normal text-muted-foreground @2xl:hidden">{position.department}</span>
            </TableCell>
            <TableCell className="hidden wrap-anywhere whitespace-normal text-muted-foreground @2xl:table-cell">{position.department}</TableCell>
            <TableCell className="hidden whitespace-normal text-muted-foreground @4xl:table-cell">
              <span className="flex items-center gap-2">
                <span aria-hidden="true"><MemberAvatar member={{ id: position.contactMemberId ?? position.contact.email, name: position.contact.name }} /></span>
                <span className="wrap-anywhere">{position.contact.name}</span>
              </span>
            </TableCell>
            <TableCell className="text-center">
              <Switch id={`position-${position.id}-visible`} checked={position.visible} disabled={busy || loading}
                aria-label={t("Show {name} on the website", { name: position.title })}
                onCheckedChange={visible => void setVisibility(position, visible)} />
            </TableCell>
            <TableCell className="px-3!">
              <div className="flex justify-end gap-1 text-muted-foreground">
                <MemberIconButton icon={IconPencil} label="Edit {name}" values={{ name: position.title }} disabled={busy} onClick={event => { opener.current = event.currentTarget; edit(position); }} />
                <MemberIconButton icon={IconTrash} label="Delete {name}" values={{ name: position.title }} disabled={busy} onClick={event => { opener.current = event.currentTarget; setDeleting(position); }} />
              </div>
            </TableCell>
          </TableRow>
    )}
    empty={
          <NoResults columns={5}>
            {t(positions.length ? "No positions match your filters or search." : "No positions yet. Create a position to start recruiting.")}
          </NoResults>
    }
  >
    <Dialog open={draft !== null} onOpenChange={open => { if (!open && !pending.current) setDraft(null); }}>
      <DialogContent onCloseAutoFocus={restoreFocus} className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl" showCloseButton={!busy} onEscapeKeyDown={event => { if (pending.current) event.preventDefault(); }} onPointerDownOutside={event => { if (pending.current) event.preventDefault(); }}>
        <DialogHeader><DialogTitle>{t(draft?.id ? "Edit position" : "Create position")}</DialogTitle><DialogDescription>{t("Hidden positions are saved for recruiters. Turn on website visibility when the position is ready for applicants.")}</DialogDescription></DialogHeader>
        {draft && <form onSubmit={event => void save(event)} className="space-y-5">
          <fieldset disabled={busy} className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2"><Label htmlFor="position-title">{t("Title")}</Label><Input id="position-title" value={draft.title} required maxLength={160} onChange={event => update({ title: event.target.value })} /></div>
            <div className="space-y-2 sm:col-span-2"><Label htmlFor="position-department">{t("Department")}</Label><Select value={draft.department} onValueChange={department => update({ department })} disabled={busy}><SelectTrigger id="position-department" className="w-full"><SelectValue /></SelectTrigger><SelectContent>{departments.map(department => <SelectItem key={department} value={department}>{department === "Open" ? t("Open application") : department}</SelectItem>)}</SelectContent></Select></div>
            <div className="space-y-2 sm:col-span-2"><Label htmlFor="position-contact">{t("Contact member")}</Label><PositionContactPicker members={contacts ?? []} value={selectedContact?.id ?? ""} onChange={contactMemberId => update({ contactMemberId })} disabled={busy || contactsLoading || contacts === null} /></div>
            <div className="space-y-2 sm:col-span-2"><Label htmlFor="position-about">{t("Description")}</Label><Textarea id="position-about" value={draft.about} required maxLength={5000} rows={4} onChange={event => update({ about: event.target.value })} /></div>
            <div className="space-y-2 sm:col-span-2"><Label htmlFor="position-tasks">{t("Tasks")}</Label><Textarea id="position-tasks" value={draft.tasks} maxLength={20000} rows={4} placeholder={t("One task per line")} onChange={event => update({ tasks: event.target.value })} /></div>
            <div className="space-y-2 sm:col-span-2"><Label htmlFor="position-outcomes">{t("Outcomes")}</Label><Textarea id="position-outcomes" value={draft.achieve} maxLength={20000} rows={4} placeholder={t("One outcome per line")} onChange={event => update({ achieve: event.target.value })} /></div>
            <div className="flex items-center gap-3 sm:col-span-2"><Switch id="position-visible" checked={draft.visible} disabled={busy} onCheckedChange={visible => update({ visible })} /><Label htmlFor="position-visible">{t("Visible on the website")}</Label></div>
          </fieldset>
          <DialogFooter><Button type="button" variant="outline" disabled={busy} onClick={() => setDraft(null)}>{t("Cancel")}</Button><Button type="submit" disabled={busy || contactsLoading || !selectedContact}>{t(busy ? "Saving…" : "Save position")}</Button></DialogFooter>
        </form>}
      </DialogContent>
    </Dialog>
    <Dialog open={deleting !== null} onOpenChange={open => { if (!open && !pending.current) setDeleting(null); }}>
      <DialogContent onCloseAutoFocus={restoreFocus} showCloseButton={!busy} onEscapeKeyDown={event => { if (pending.current) event.preventDefault(); }} onPointerDownOutside={event => { if (pending.current) event.preventDefault(); }}>
        <DialogHeader><DialogTitle>{t("Delete {name}?", { name: deleting?.title ?? "" })}</DialogTitle><DialogDescription>{t("This permanently removes the position from the website and recruiting list. Existing applications keep their saved position details.")}</DialogDescription></DialogHeader>
        <DialogFooter><Button variant="outline" disabled={busy} onClick={() => setDeleting(null)}>{t("Cancel")}</Button><Button variant="destructive" className="text-[color:color-mix(in_srgb,var(--destructive)_68%,var(--foreground))]" disabled={busy} onClick={() => void remove()}>{t(busy ? "Deleting…" : "Delete position")}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </RecordDirectory>;
}
