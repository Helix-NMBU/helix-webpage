import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { IconCheck } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@libs/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@libs/components/ui/table";
import { Textarea } from "@libs/components/ui/textarea";
import { cn } from "@libs/lib/utils";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { Cost } from "./Cost";
import { useOpenComments } from "./FeedbackCount";
import { REASON_LIMIT, type ComponentConcept } from "./components";

/** The concepts side by side. Choosing a row shows that concept below. */
export function ConceptTable({ concepts, selected, address, onAdd }: { concepts: ComponentConcept[]; selected: string; address: (id: string) => string; onAdd?: () => void }) {
  const { t } = useMemberLanguage();
  const { state } = useLocation();
  const decided = concepts.some(concept => concept.chosen);
  return <section aria-labelledby="concepts-heading" className="space-y-1">
    <div className="flex min-h-8 items-center justify-between gap-3">
      <h3 id="concepts-heading" className="flex items-baseline gap-2 text-sm font-medium">{t("Concepts")}<span className="text-xs font-normal tabular-nums text-muted-foreground">{concepts.length}</span></h3>
      {onAdd && <Button type="button" size="sm" variant="outline" onClick={onAdd}>{t("Add concept")}</Button>}
    </div>
    <Table aria-labelledby="concepts-heading" className="[&_td]:h-9 [&_td]:py-0">
      <TableHeader><TableRow className="hover:bg-transparent">
        <TableHead className="w-full">{t("Name")}</TableHead>
        <TableHead className="text-right">{t("Parts")}</TableHead><TableHead className="text-right">{t("Made in-house")}</TableHead><TableHead className="text-right">{t("Cost")}</TableHead>
      </TableRow></TableHeader>
      <TableBody>{concepts.map(({ id, name, chosen, items }) => <TableRow key={id} className={cn("relative", id === selected && "bg-muted", decided && !chosen && "text-muted-foreground")}>
        <TableCell className="min-w-32 whitespace-normal break-words font-medium"><span className="flex items-center gap-2">
          <Link to={address(id)} replace state={state} aria-current={id === selected || undefined} className="min-w-0 outline-none after:absolute after:inset-0 after:rounded-md focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring">{name}</Link>
          {chosen && <span className="flex shrink-0 items-center gap-1 text-xs font-normal text-success"><IconCheck className="size-4" aria-hidden="true" />{t("Chosen")}</span>}
        </span></TableCell>
        <TableCell className="text-right tabular-nums">{items.length}</TableCell>
        <TableCell className="text-right tabular-nums">{items.filter(item => item.source === "make").length}</TableCell>
        <TableCell className="text-right tabular-nums"><Cost items={items} /></TableCell>
      </TableRow>)}</TableBody>
    </Table>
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
