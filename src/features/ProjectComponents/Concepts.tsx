import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { IconCheck } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@libs/components/ui/dialog";
import { Textarea } from "@libs/components/ui/textarea";
import { cn } from "@libs/lib/utils";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { Cost } from "./Cost";
import { isOpen, type FeedbackComment } from "./feedback";
import { FeedbackCount, useOpenComments } from "./FeedbackCount";
import { REASON_LIMIT, type ComponentConcept } from "./components";

/** Marks the concept that was chosen. */
export function ChosenMark({ className }: { className?: string }) {
  const { t } = useMemberLanguage();
  return <span title={t("Chosen")} className={cn("inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-[var(--success)] text-[var(--success-foreground)]", className)}>
    <IconCheck aria-hidden="true" className="size-3" strokeWidth={3} /><span className="sr-only">{t("Chosen")}</span></span>;
}

/** One card for each concept, side by side. Opening a card shows that concept below. */
export function ConceptCards({ concepts, selected, comments, address, onAdd }: {
  concepts: ComponentConcept[]; selected: string; comments: FeedbackComment[]; address: (id: string) => string; onAdd?: () => void;
}) {
  const { t } = useMemberLanguage();
  const { state } = useLocation();
  const several = concepts.length > 1, decided = several && concepts.some(concept => concept.chosen);
  return <section aria-labelledby="concepts-heading" className="space-y-1">
    <h3 id="concepts-heading" className="flex min-h-8 items-center gap-2 text-sm font-medium">{t("Concepts")}<span className="text-xs font-normal tabular-nums text-muted-foreground">{concepts.length}</span></h3>
    <ul aria-label={t("Concepts")} className="grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-2">
      {concepts.map(({ id, name, description, chosen, items }) => {
        const made = items.filter(item => item.source === "make").length;
        return <li key={id} className={cn("relative flex min-h-24 min-w-0 flex-col gap-1 rounded-lg border p-3 text-sm", several && "hover:border-foreground/40",
          several && id === selected && "border-primary ring-1 ring-primary dark:border-ring dark:ring-ring", decided && !chosen && "text-muted-foreground")}>
          <div className="flex items-start gap-2">
            {/* The only concept has no name until there is another one. */}
            {several ? <Link to={address(id)} replace state={state} aria-current={id === selected || undefined} className="min-w-0 flex-1 font-medium break-words outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:ring-2 focus-visible:after:ring-ring">{name}</Link>
              : <span className="min-w-0 flex-1 font-medium break-words">{name || "Concept 1"}</span>}
            {decided && chosen && <ChosenMark className="mt-0.5" />}
          </div>
          {several && description && <p className="line-clamp-2 text-xs break-words text-muted-foreground">{description}</p>}
          <p className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-0.5 pt-1 text-xs tabular-nums text-muted-foreground">
            <span>{t(items.length === 1 ? "1 part" : "{count} parts", { count: items.length })}</span>
            {made > 0 && <span>{t("{count} made in-house", { count: made })}</span>}
            <FeedbackCount count={comments.filter(comment => isOpen(comment) && comment.conceptId === id).length} />
            <span className="ml-auto text-foreground"><Cost items={items} /></span>
          </p>
        </li>;
      })}
      {onAdd && <li className="flex min-h-24"><Button type="button" variant="outline" className="h-auto w-full border-dashed bg-transparent font-normal text-muted-foreground shadow-none" onClick={onAdd}>{t("Add concept")}</Button></li>}
    </ul>
  </section>;
}

export function ChooseConcept({ concept, openComments, busy, onChoose }: { concept: ComponentConcept; openComments: number; busy: boolean; onChoose: (reason: string) => void }) {
  const { t } = useMemberLanguage();
  const openLabel = useOpenComments()(openComments);
  const [reason, setReason] = useState(concept.reason);
  return <form className="min-w-0 space-y-4" onSubmit={event => { event.preventDefault(); if (reason.trim()) onChoose(reason); }}>
    <DialogHeader>
      <DialogTitle className="break-words">{t("Choose {name}?", { name: concept.name })}</DialogTitle>
      <DialogDescription>{t("The other concepts are kept, and their open steps are cancelled.")}</DialogDescription>
      {openComments > 0 && <p className="text-sm font-medium">{openLabel}</p>}
    </DialogHeader>
    <Textarea autoFocus aria-label={t("Why this concept?")} placeholder={t("Why this concept?")} rows={3} maxLength={REASON_LIMIT} value={reason} onChange={event => setReason(event.target.value)} />
    <DialogFooter><Button type="submit" size="sm" disabled={busy || !reason.trim()}>{t("Choose concept")}</Button></DialogFooter>
  </form>;
}
