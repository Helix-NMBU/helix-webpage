import { useId, useMemo, type ReactNode } from "react";
import { IconChevronRight, IconExternalLink } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@libs/components/ui/collapsible";
import { cn } from "@libs/lib/utils";
import { formatNok } from "../Finance/money";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { useSharedRecord } from "../MemberPlatform/useSharedRecord";
import { driveIconKind, driveKindNames } from "../ProjectManagement/drive-files";
import { DriveFileIcon } from "../ProjectManagement/DriveFileIcon";
import { ComponentInputError, componentTotals, formatAmount, type ComponentItem } from "./components";
import { Cost } from "./Cost";
import { FEEDBACK_EVENTS } from "./feedback";
import { COMPONENT_FILE_ROWS } from "./files";
import { InlineField } from "./InlineField";
import { compareItems, NOTES_LIMIT, type LastYear, type LastYearChange, type PreviousDesign } from "./last-year";
import { lastYearRepository } from "./last-year-repository";

export function useLastYear(componentId: string) {
  return useSharedRecord<LastYear, LastYearChange>(useMemo(() => ({
    id: "last-year-load", loadError: "Could not load last year's approach", saveError: "Could not save the notes",
    load: () => lastYearRepository.load(componentId), change: change => lastYearRepository.change(componentId, change),
    isInputError: error => error instanceof ComponentInputError,
  }), [componentId]));
}

function Fold({ label, children }: { label: string; children: ReactNode }) {
  return <Collapsible>
    <CollapsibleTrigger asChild><Button type="button" size="sm" variant="ghost" className="group -ml-2.5 text-muted-foreground aria-expanded:not-hover:bg-transparent">
      <IconChevronRight aria-hidden="true" className="size-4 transition-transform group-data-[state=open]:rotate-90 motion-reduce:transition-none" />{label}</Button></CollapsibleTrigger>
    <CollapsibleContent>{children}</CollapsibleContent>
  </Collapsible>;
}
function OpenLink({ href, label, children }: { href: string; label: string; children?: ReactNode }) {
  return <a href={href} target="_blank" rel="noopener noreferrer" aria-label={label} className="inline-flex items-center gap-1 rounded p-1 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{children}<IconExternalLink className="size-4" aria-hidden="true" /></a>;
}

function Previous({ previous, current }: { previous: PreviousDesign; current?: ComponentItem[] }) {
  const { t } = useMemberLanguage();
  const { season, concept, description, reason, owners, items, files, comments } = previous;
  const { expected, unpriced } = componentTotals(items);
  const now = componentTotals(current ?? []);
  // Nothing has changed before there is something to compare with.
  const comparing = !!current?.length;
  const { kept, added } = compareItems(items, comparing ? current : []);
  const difference = now.expected - expected;
  const amount = (value: bigint) => formatNok(value).replace(/,00$/, "");
  return <div className="space-y-2 text-sm">
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
      <span className="font-medium wrap-anywhere">{season}{concept && ` · ${concept}`}</span>
      {owners.length > 0 && <span className="text-muted-foreground wrap-anywhere">{owners.join(", ")}</span>}
      {unpriced < items.length && <span className="tabular-nums">{unpriced ? t("From {amount}", { amount: amount(expected) }) : amount(expected)}</span>}
      {comparing && items.length > 0 && !unpriced && !now.unpriced && difference !== 0n && <span className="tabular-nums text-muted-foreground">{t("{amount} this year", { amount: `${difference > 0n ? "+" : "−"}${formatAmount(difference > 0n ? difference : -difference)}` })}</span>}
    </p>
    {description && <p className="whitespace-pre-wrap leading-relaxed wrap-anywhere">{description}</p>}
    {reason && <p className="whitespace-pre-wrap wrap-anywhere"><span className="text-muted-foreground">{t("Chosen because")}</span> {reason}</p>}
    {items.length > 0 && <ul aria-label={t("Parts from {season}", { season })} className="divide-y border-y">{kept.map(({ item, current: match, changed }) => <li key={item.id} className="flex items-baseline gap-3 py-2">
      <span className="min-w-0 flex-1 wrap-anywhere">{item.description}{item.supplier && <span className="text-muted-foreground"> · {item.supplier}</span>}
        {comparing && !match && <span className="block text-xs text-muted-foreground">{t("Not used this year")}</span>}
        {changed && match && <span className="block text-xs tabular-nums text-muted-foreground">{t("This year")} {match.quantity} × {match.unitOre === null ? "–" : formatAmount(BigInt(match.unitOre))}</span>}</span>
      <span className="tabular-nums text-muted-foreground">{item.quantity}</span>
      <span className="w-20 text-right tabular-nums"><Cost items={[{ ...item, extra: false }]} /></span>
    </li>)}</ul>}
    {comparing && items.length > 0 && added.length > 0 && <p className="wrap-anywhere"><span className="text-muted-foreground">{t("New this year")}</span> {added.map(item => item.description).join(", ")}</p>}
    {files.length > 0 && <Fold label={t(files.length === 1 ? "1 file" : "{count} files", { count: files.length })}>
      <ul aria-label={t("Files from {season}", { season })} className="divide-y">{files.map(file => {
        const icon = driveIconKind(file);
        return <li key={file.id} className="flex items-center gap-2 py-1.5">
          <DriveFileIcon kind={icon} label={t(driveKindNames[icon])} className="size-4 shrink-0" />
          <a href={file.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 rounded wrap-anywhere hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{file.title}</a>
          <span className="text-muted-foreground">{t(COMPONENT_FILE_ROWS.find(row => row.kind === file.kind)!.label)}</span>
        </li>;
      })}</ul>
    </Fold>}
    {comments.length > 0 && <Fold label={t(comments.length === 1 ? "1 comment" : "{count} comments", { count: comments.length })}>
      <ul aria-label={t("Feedback from {season}", { season })} className="divide-y">{comments.map(comment => <li key={comment.id} className="space-y-0.5 py-2">
        {comment.event && <p className="text-xs text-muted-foreground">{t(FEEDBACK_EVENTS[comment.event])}</p>}
        <p className="whitespace-pre-wrap wrap-anywhere">{comment.body}</p>
        {comment.answer && <p className="whitespace-pre-wrap text-muted-foreground wrap-anywhere">{comment.answer}</p>}
      </li>)}</ul>
    </Fold>}
  </div>;
}

/** Whether there is something to read or write down. */
export const hasLastYear = (data: LastYear | null | undefined) => !!data && (data.canEdit || !!data.notes || !!data.link || !!data.previous);

/** What the owners should read before they design, and write down for others. With the items of this year, it also shows what changed. */
export function LastYearSection({ record, current }: { record: ReturnType<typeof useLastYear>; current?: ComponentItem[] }) {
  const { t } = useMemberLanguage();
  const heading = useId();
  const { data, failed, busy, load, save } = record;
  if (!data) return failed && <Button type="button" size="sm" variant="outline" onClick={() => void load()}>{t("Try again")}</Button>;
  if (!hasLastYear(data)) return null;
  const { canEdit, notes, link, previous } = data;
  const update = (fields: Partial<Pick<LastYear, "notes" | "link">>) => save(latest => ({ notes: latest.notes, link: latest.link, ...fields, expectedRevision: latest.revision }));
  return <section aria-labelledby={heading} aria-busy={busy} className="min-w-0 space-y-2">
    <h3 id={heading} className="flex min-h-8 items-center text-sm font-medium">{t("Last year's approach")}</h3>
    {previous && <Previous previous={previous} current={current} />}
    {canEdit ? <InlineField label={t("Notes about last year")} multiline placeholder={t("What was done? What worked, and what should change?")} value={notes} maxLength={NOTES_LIMIT} className="-mx-1.5 w-[calc(100%+0.75rem)] leading-relaxed" onSave={value => update({ notes: value })} />
      : notes && <p className="whitespace-pre-wrap text-sm leading-relaxed wrap-anywhere">{notes}</p>}
    {(canEdit || link) && <div className="flex min-h-8 items-center text-sm">
      {canEdit && <InlineField label={t("Link to last year's files")} placeholder={t("File link…")} value={link ?? ""} maxLength={2048} className={cn("-ml-1.5", link ? "max-h-7 w-0 min-w-48 max-w-48 overflow-hidden whitespace-nowrap" : "w-28")} onSave={value => update({ link: value })} />}
      {link && <OpenLink href={link} label={t("Open last year's files")}>{!canEdit && t("Files")}</OpenLink>}
    </div>}
  </section>;
}
