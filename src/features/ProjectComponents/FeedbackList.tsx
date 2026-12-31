import { useId, useRef, useState } from "react";
import { IconChevronRight } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { Checkbox } from "@libs/components/ui/checkbox";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@libs/components/ui/collapsible";
import { Input } from "@libs/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@libs/components/ui/select";
import { shortDateLabel } from "../MemberPlatform/dates";
import { TextSkeleton } from "../MemberPlatform/LoadingSkeletons";
import { MemberActionsMenu, type MemberAction } from "../MemberPlatform/MemberActionsMenu";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { CommentComposer, DeleteCommentDialog } from "../PartnerDeals/CommentParts";
import { MemberAvatar } from "../ProjectManagement/TaskAssignees";
import type { ProjectMember } from "../ProjectManagement/types";
import { ANSWER_LIMIT, FEEDBACK_EVENTS, isOpen, type FeedbackChange, type FeedbackComment, type FeedbackConcept, type FeedbackEvent } from "./feedback";
import type { useFeedback } from "./useFeedback";

const WHOLE = "component", PRODUCTION = "production", ALL = "all";

function Choice({ label, value, options, onChange }: { label: string; value: string; options: { value: string; name: string }[]; onChange: (value: string) => void }) {
  return <Select value={value} onValueChange={onChange}>
    <SelectTrigger size="sm" aria-label={label} className="max-w-60 border-transparent bg-transparent shadow-none hover:bg-muted dark:bg-transparent dark:hover:bg-muted"><SelectValue /></SelectTrigger>
    <SelectContent position="popper" align="end">{options.map(option => <SelectItem key={option.value} value={option.value}>{option.name}</SelectItem>)}</SelectContent>
  </Select>;
}

function Comment({ comment, about, members, viewerId, canManage, canWrite, busy, save, onMoved, onDelete }: {
  comment: FeedbackComment; /** The concept it is about, when there are several. */ about?: string; members: ProjectMember[]; viewerId: string; canManage: boolean; canWrite: boolean; busy: boolean;
  save: (change: FeedbackChange) => Promise<boolean>; /** It moved between the open and the resolved list. */ onMoved: () => void; onDelete: (trigger: HTMLButtonElement | null) => void;
}) {
  const { t, language } = useMemberLanguage();
  const [answer, setAnswer] = useState<string>();
  const checkbox = useRef<HTMLButtonElement>(null);
  const { id, authorId, authorName, body, event, createdAt, resolved } = comment;
  const own = authorId === viewerId;
  const date = shortDateLabel(createdAt, language);
  const actions: MemberAction[] = canWrite && (canManage || own) ? [
    ...(Object.keys(FEEDBACK_EVENTS) as FeedbackEvent[]).map(key => ({ label: FEEDBACK_EVENTS[key], checked: event === key, onCheckedChange: (checked: boolean) => void save({ action: "setEvent", commentId: id, event: checked ? key : null }) })),
    ...(own && !resolved ? [{ label: "Delete", destructive: true, onSelect: onDelete }] : []),
  ] : [];
  const close = () => { setAnswer(undefined); checkbox.current?.focus(); };
  return <li className="flex items-start gap-3 py-2 text-sm">
    {canManage && canWrite && <Checkbox ref={checkbox} className="mt-1 rounded-full border-muted-foreground/60" checked={!!resolved} disabled={busy} aria-expanded={resolved ? undefined : answer !== undefined}
      aria-label={t(resolved ? "Reopen comment from {name}, {date}" : "Resolve comment from {name}, {date}", { name: authorName, date })}
      onCheckedChange={() => {
        if (resolved) void save({ action: "reopen", commentId: id }).then(saved => { if (saved) onMoved(); });
        else if (answer === undefined) setAnswer(""); else close();
      }} />}
    <MemberAvatar member={members.find(member => member.id === authorId) ?? { id: authorId, name: authorName }} />
    <div className="min-w-0 flex-1 space-y-1">
      <p className="flex min-h-6 flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
        <span className="text-sm font-medium text-foreground wrap-anywhere">{authorName}</span>
        <time dateTime={createdAt}>{date}</time>
        {event && <span>· {t(FEEDBACK_EVENTS[event])}</span>}
        {about && <span className="wrap-anywhere">· {about}</span>}
      </p>
      <p className="whitespace-pre-wrap wrap-anywhere">{body}</p>
      {resolved && <p className="whitespace-pre-wrap text-muted-foreground wrap-anywhere">{t("Resolved")}{resolved.name && ` · ${resolved.name}`} · {shortDateLabel(resolved.at, language)}{resolved.answer && <span className="block text-foreground">{resolved.answer}</span>}</p>}
      {answer !== undefined && !resolved && <form className="flex flex-wrap items-center gap-2 pt-1" onSubmit={event => {
        event.preventDefault();
        void save({ action: "resolve", commentId: id, answer }).then(saved => { if (saved) onMoved(); });
      }}>
        <Input autoFocus aria-label={t("What did you change?")} placeholder={t("What did you change? (optional)")} maxLength={ANSWER_LIMIT} value={answer} readOnly={busy} className="h-8 min-w-48 flex-1"
          onChange={event => setAnswer(event.target.value)} onKeyDown={event => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); close(); } }} />
        <Button type="submit" size="sm" disabled={busy}>{t("Resolve")}</Button>
      </form>}
    </div>
    {actions.length > 0 && <MemberActionsMenu name={t("comment from {name}, {date}", { name: authorName, date })} actions={actions} disabled={busy} />}
  </li>;
}

/** Comments on a component from presentations and other members. Its owners check them off, and the answers are kept. */
export function Feedback({ feedback, concepts, production, includes = () => true, current, members, onChanged }: {
  feedback: ReturnType<typeof useFeedback>; concepts: FeedbackConcept[]; /** "only" when every comment here is about production, and "offered" when the author can choose it. */ production?: "only" | "offered"; /** The comments that belong here. */ includes?: (comment: FeedbackComment) => boolean; /** What a new comment is about, unless the author chooses something else. */ current: string | null; members: ProjectMember[]; onChanged?: () => void;
}) {
  const { t } = useMemberLanguage();
  const { data, failed, busy, load, save } = feedback;
  const [draft, setDraft] = useState("");
  const [chosen, setChosen] = useState<{ from: string | null; about: string }>();
  const [filter, setFilter] = useState(ALL);
  const [removing, setRemoving] = useState<FeedbackComment>();
  const removeTrigger = useRef<HTMLButtonElement | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const headingId = useId();
  const several = concepts.length > 1 || production === "offered";
  const subjects = [...concepts.map(({ id, name, chosen: isChosen }) => ({ value: id, name: isChosen ? t("{name} (chosen)", { name }) : name })), { value: WHOLE, name: t("Whole subsystem") }, ...(production ? [{ value: PRODUCTION, name: t("Production") }] : [])];
  const has = (value: string) => subjects.some(subject => subject.value === value);
  const subjectOf = ({ conceptId, production: made }: FeedbackComment) => made ? PRODUCTION : conceptId && has(conceptId) ? conceptId : WHOLE;
  // Opening another concept makes the next comment about that one.
  const about = production === "only" ? PRODUCTION : chosen && chosen.from === current && has(chosen.about) ? chosen.about : current ?? WHOLE;
  // A concept can be removed while it is shown.
  const shown = several && filter !== ALL && has(filter) ? filter : ALL;
  const relevant = (data?.comments ?? []).filter(includes);
  const comments = relevant.filter(comment => shown === ALL || subjectOf(comment) === shown);
  const open = comments.filter(isOpen), resolved = comments.filter(comment => !isOpen(comment));
  const total = relevant.filter(isOpen).length;
  async function change(next: FeedbackChange) {
    const saved = await save(() => next);
    if (saved) onChanged?.();
    return saved;
  }
  async function post(body: string) {
    if (!await change({ action: "post", conceptId: about === WHOLE || about === PRODUCTION ? null : about, production: about === PRODUCTION, body })) return;
    setDraft("");
    // The new comment would be hidden behind another filter.
    if (shown !== about) setFilter(ALL);
    input.current?.focus();
  }
  const list = (items: FeedbackComment[], label: string) => <ul aria-label={label} className="divide-y">{items.map(comment => <Comment key={comment.id} comment={comment} members={members} viewerId={data!.viewerId}
    about={!several ? undefined : comment.production ? t("Production") : concepts.find(concept => concept.id === comment.conceptId)?.name} canManage={data!.access === "manage"} canWrite={data!.access !== "view"} busy={busy} save={change}
    onMoved={() => heading.current?.focus()} onDelete={trigger => { removeTrigger.current = trigger; setRemoving(comment); }} />)}</ul>;
  return <section aria-labelledby={headingId} aria-busy={busy} className="max-w-4xl space-y-2">
    <div className="flex min-h-8 items-center justify-between gap-3">
      <h3 ref={heading} tabIndex={-1} id={headingId} className="flex items-baseline gap-2 text-sm font-medium outline-none">{t(production === "only" ? "Comments" : "Feedback")}
        {total > 0 && <span className="text-xs font-normal tabular-nums text-muted-foreground">{t(total === 1 ? "1 open" : "{count} open", { count: total })}</span>}</h3>
      {several && relevant.length > 0 && <Choice label={t("Show feedback on")} value={shown} options={[{ value: ALL, name: t("All feedback") }, ...subjects]} onChange={setFilter} />}
    </div>
    {!data ? failed ? <Button type="button" size="sm" variant="outline" onClick={() => void load()}>{t("Try again")}</Button> : <TextSkeleton label="Loading feedback" /> : <>
      {open.length > 0 ? list(open, t("Open comments")) : <p className="text-sm text-muted-foreground">{t("No open comments")}</p>}
      {data.access !== "view" && <div className="space-y-1">
        {several && <div className="flex items-center gap-1 text-sm text-muted-foreground">{t("About")}<Choice label={t("What the comment is about")} value={about} options={subjects} onChange={value => setChosen({ from: current, about: value })} /></div>}
        <CommentComposer noun="comment" input={input} draft={draft} setDraft={setDraft} busy={busy} ready onPost={body => void post(body)} />
      </div>}
      {resolved.length > 0 && <Collapsible>
        <CollapsibleTrigger asChild><Button type="button" size="sm" variant="ghost" className="group -ml-2.5 text-muted-foreground">
          <IconChevronRight aria-hidden="true" className="size-4 transition-transform group-data-[state=open]:rotate-90 motion-reduce:transition-none" />{t("{count} resolved", { count: resolved.length })}</Button></CollapsibleTrigger>
        <CollapsibleContent>{list(resolved, t("Resolved comments"))}</CollapsibleContent>
      </Collapsible>}
    </>}
    <DeleteCommentDialog noun="comment" body={removing?.body} busy={busy} trigger={removeTrigger} fallback={input} onClose={() => setRemoving(undefined)}
      onDelete={() => { if (removing) void change({ action: "delete", commentId: removing.id }).then(saved => { if (saved) setRemoving(undefined); }); }} />
  </section>;
}
