import { useState, type FormEvent } from "react";
import { Button } from "@libs/components/ui/button";
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter,
  DialogHeader, DialogTitle, DialogTrigger,
} from "@libs/components/ui/dialog";
import { Input } from "@libs/components/ui/input";
import { Label } from "@libs/components/ui/label";
import { Textarea } from "@libs/components/ui/textarea";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import { emailTaskDraft } from "./email-task-draft";
import type { TaskInput } from "./types";

type DraftText = Pick<TaskInput, "title" | "description">;

export function EmailTaskDraft({ draft, disabled, onApply }: {
  draft: DraftText;
  disabled: boolean;
  onApply: (text: DraftText) => void;
}) {
  const [open, setOpen] = useState(false);
  const { t } = useMemberLanguage();
  const notify = useNotify();

  function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) return;
    const data = new FormData(event.currentTarget);
    try {
      const text = emailTaskDraft(draft, String(data.get("message")), String(data.get("sender")), String(data.get("source")));
      onApply(text);
      setOpen(false);
    } catch (error) {
      notify("Could not prepare task", error instanceof Error ? error.message : "Check the email excerpt.", {
        variant: "error", href: null,
      });
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant="outline" className="ml-auto" disabled={disabled}>
          {t("From email")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Draft a task from email</DialogTitle>
          <DialogDescription>
            Paste only what you can share with everyone who can see this task.
            Review the title and description before creating it.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={prepare} autoComplete="off" className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email-excerpt">Email excerpt</Label>
            <Textarea id="email-excerpt" name="message" rows={5} required className="min-h-32"
              placeholder="Please call me about the delivery…" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="email-sender">Sender name (optional)</Label>
            <Input id="email-sender" name="sender" maxLength={120} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="email-source">Gmail message link (optional)</Label>
            <Input id="email-source" name="source" inputMode="url" maxLength={500}
              aria-describedby="email-source-help" placeholder="https://mail.google.com/…" />
            <p id="email-source-help" className="text-sm text-muted-foreground">
              The link will be visible in the description. Gmail still controls access to the message.
            </p>
          </div>
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="outline">Cancel</Button></DialogClose>
            <Button type="submit" disabled={disabled}>Use in draft</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
