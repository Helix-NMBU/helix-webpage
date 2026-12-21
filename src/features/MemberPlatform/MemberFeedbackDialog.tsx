import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { IconBug } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@libs/components/ui/dialog";
import { Input } from "@libs/components/ui/input";
import { Label } from "@libs/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@libs/components/ui/select";
import { SidebarMenuButton } from "@libs/components/ui/sidebar";
import { Textarea } from "@libs/components/ui/textarea";
import { useMemberFeatureAccess } from "./MemberFeatureAccess";
import { useMemberLanguage } from "./MemberLanguage";
import { useNotify } from "./MemberNotifications";
import { FeedbackError, submitMemberFeedback, type MemberFeedback } from "./member-feedback";

function failureMessage(status: number) {
  switch (status) {
    case 400:
    case 413:
      return "Check the title and description and try again.";
    case 401:
      return "Sign in as a Helix member to submit a report.";
    case 403:
      return "Reporting is unavailable for your account.";
    case 409:
      return "The submission ID is already in use. Review your report and submit it again.";
    case 503:
      return "The feedback backlog is unavailable. Try again later or contact a platform administrator.";
    default:
      return "We couldn't confirm delivery. Retry the same report to avoid duplicates.";
  }
}

export function MemberFeedbackTrigger({ disabled }: { disabled: boolean }) {
  const { t } = useMemberLanguage();
  return (
    <DialogTrigger asChild>
      <SidebarMenuButton data-tour-target="feedback" tooltip={t("Report a bug")} disabled={disabled}>
        <IconBug aria-hidden="true" />
        <span>{t("Report a bug")}</span>
      </SidebarMenuButton>
    </DialogTrigger>
  );
}

// The sidebar replaces its children below the viewport gate. Keep the draft above that switch.
export function MemberFeedbackDialog({ children }: { children: ReactNode }) {
  const { t } = useMemberLanguage();
  const enabled = useMemberFeatureAccess().member?.featureToggles.feedback;
  const notify = useNotify();
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<MemberFeedback["type"]>("bug");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [validate, setValidate] = useState(false);
  const [sending, setSending] = useState(false);
  const [uncertain, setUncertain] = useState<MemberFeedback | null>(null);
  const submissionId = useRef<string | null>(null);
  const submitButton = useRef<HTMLButtonElement>(null);
  const inFlight = useRef(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  // Close on revocation, keeping any draft or uncertain receipt for a later retry.
  useEffect(() => {
    if (enabled === false) setOpen(false);
  }, [enabled]);

  useEffect(() => {
    if (open && uncertain && !sending) submitButton.current?.focus();
  }, [open, uncertain, sending]);

  const locked = sending || !!uncertain;
  const titleInvalid = validate && !title.trim();
  const descriptionInvalid = validate && !description.trim();
  function reset() {
    submissionId.current = null;
    setType("bug");
    setTitle("");
    setDescription("");
    setValidate(false);
    setUncertain(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!enabled || inFlight.current) return;
    setValidate(true);
    if (!title.trim() || !description.trim()) {
      event.currentTarget.querySelector<HTMLElement>(!title.trim() ? "#report-title" : "#report-description")?.focus();
      return;
    }
    submissionId.current ??= crypto.randomUUID();
    const report = uncertain ?? { submissionId: submissionId.current, type, title: title.trim(), description: description.trim() };
    inFlight.current = true;
    setSending(true);
    try {
      await submitMemberFeedback(report);
      if (!mounted.current) return;
      setOpen(false);
      reset();
    } catch (error) {
      if (!mounted.current) return;
      const status = error instanceof FeedbackError ? error.status : 0;
      // A lost receipt can follow a committed write. Keep this exact payload across dismissal and retry.
      if (status === 0) setUncertain(report);
      else if (status === 409) {
        submissionId.current = null;
        setUncertain(null);
      }
      notify(t("Could not confirm submission"), t(failureMessage(status)), {
        id: report.submissionId, variant: "error", href: null,
      });
    } finally {
      inFlight.current = false;
      if (mounted.current) setSending(false);
    }
  }

  return (
    <Dialog open={open && !!enabled} onOpenChange={next => {
      if (inFlight.current) return;
      if (!next && !uncertain) reset();
      setOpen(next);
    }}>
      {children}
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg" showCloseButton={!sending} closeLabel={t("Close")}>
        <DialogHeader>
          <DialogTitle>{t("Report a bug or request a feature")}</DialogTitle>
          <DialogDescription>
            {t("This creates a task in the Software & Autonomous backlog. Anyone with project access can see your report and your name.")}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="report-type">{t("Report type")}</Label>
            <Select value={type} disabled={locked} onValueChange={value => setType(value === "feature_request" ? value : "bug")}>
              <SelectTrigger id="report-type" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="bug">{t("Bug")}</SelectItem>
                <SelectItem value="feature_request">{t("Feature request")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="report-title">{t("Title")}</Label>
            <Input id="report-title" value={title} onChange={event => setTitle(event.target.value)}
              readOnly={locked} required maxLength={180} aria-invalid={titleInvalid}
              aria-describedby={titleInvalid ? "report-title-error" : undefined} />
            {titleInvalid && <p id="report-title-error" className="text-sm text-destructive">{t("Enter a title.")}</p>}
          </div>
          <div className="space-y-2">
            <Label htmlFor="report-description">{t("Description")}</Label>
            <p id="report-hint" className="text-sm text-muted-foreground">
              {type === "bug" ? t("What did you do, what did you expect and what happened?")
                : t("What problem are you trying to solve? What would you like to be able to do?")}
            </p>
            <Textarea id="report-description" className="min-h-28 max-h-56" value={description}
              onChange={event => setDescription(event.target.value)} readOnly={locked} required maxLength={2000}
              aria-invalid={descriptionInvalid} aria-describedby={descriptionInvalid ? "report-hint report-description-error" : "report-hint"} />
            {descriptionInvalid && <p id="report-description-error" className="text-sm text-destructive">{t("Enter a description.")}</p>}
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={sending}>{uncertain ? t("Close") : t("Cancel")}</Button>
            </DialogClose>
            <Button ref={submitButton} type="submit" disabled={sending}>
              {sending ? t("Submitting…") : uncertain ? t("Retry submission") : t("Submit report")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
