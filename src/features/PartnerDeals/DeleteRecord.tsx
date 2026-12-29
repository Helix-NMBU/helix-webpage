import { useEffect, useRef, useState } from "react";
import { IconTrash } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@libs/components/ui/dialog";
import { MemberIconButton } from "../MemberPlatform/MemberIconButton";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import { displayName, type Entry } from "./directory-model";
import { PipelineError } from "./repository";
import type { DirectoryRepository } from "./types";

type Props = {
  entry: Entry;
  repo: DirectoryRepository;
  onDeleted: () => void;
  onDenied: () => void;
  onRefresh: () => void;
};

export function DeleteRecord({ entry, repo, onDeleted, onDenied, onRefresh }: Props) {
  const { t } = useMemberLanguage();
  const notify = useNotify();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const { contact, company } = entry;
  const record = contact ?? company;
  const name = displayName(entry);
  const action = contact ? "Delete contact" : "Delete company";
  const failure = contact ? "Could not delete contact" : "Could not delete company";
  const blocked = entry.deals.length
    ? "This record is linked to a deal or grant. Review the linked records first."
    : !contact && entry.people.length
      ? "This company still has contacts. Review its contacts first."
      : null;

  async function remove() {
    if (busy || blocked) return;
    setBusy(true);
    try {
      await repo.deleteRecord({
        kind: contact ? "contact" : "company",
        organizationId: company.id,
        id: record.id,
        expectedRevision: record.revision,
      });
      if (!mounted.current) return;
      notify(t(contact ? "Contact deleted" : "Company deleted"), name, { variant: "success", href: null });
      onDeleted();
    } catch (error) {
      if (!mounted.current) return;
      const status = error instanceof PipelineError ? error.status : 0;
      const denied = status === 401 || status === 403;
      const message = denied
        ? "You need Pipeline access to delete records."
        : status === 409 && error instanceof Error
          ? error.message
          : "Could not confirm deletion. Try again or reload the directory.";
      notify(t(failure), t(message), { variant: "error", href: null });
      setBusy(false);
      if (denied) onDenied();
      else if (status === 409) {
        setOpen(false);
        onRefresh();
      }
    }
  }

  const trigger = (
    <MemberIconButton
      icon={IconTrash}
      label={action}
      className="text-muted-foreground hover:text-destructive"
      onClick={blocked ? () => notify(t(failure), t(blocked), { variant: "warning", href: null }) : undefined}
    />
  );
  if (blocked) return trigger;
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!busy) setOpen(value);
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent showCloseButton={false} className="sm:max-w-md" aria-busy={busy}>
        <DialogHeader>
          <DialogTitle className="break-words leading-snug">
            {t("Delete {entry}?", { entry: name })}
          </DialogTitle>
          <DialogDescription className="break-words">
            {contact
              ? t(
                  "This permanently removes {email} from {company}’s contacts. The company stays in the directory.",
                  { email: contact.email, company: company.name },
                )
              : t("This permanently removes the company and its notes from the directory. You can’t undo this action.")}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline" disabled={busy}>
              {t("Cancel")}
            </Button>
          </DialogClose>
          <Button variant="destructive" disabled={busy} onClick={() => void remove()}>
            {t(busy ? "Deleting…" : action)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
