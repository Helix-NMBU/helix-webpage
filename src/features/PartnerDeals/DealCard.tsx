import { dealLabel } from "./deal-presentation";
import { Link } from "react-router-dom";
import { MemberIconButton } from "../MemberPlatform/MemberIconButton";
import { recordUrl } from "./directory-model";
import { companyDomain as websiteHost } from "./directory-fields";
import { RecordIcon } from "./RecordIcon";
import { CardContent } from "@libs/components/ui/card";
import { avatarFallbackStyle } from "@libs/components/avatar-colors";
import { AssigneeAvatars } from "../ProjectManagement/TaskAssignees";
import { confidencePillColor, sponsorPillColor } from "./deal-pill-styles";
import { stages, stageLabels, type DealStage } from "./types";
import {
  IconWorld,
  IconUser,
  IconCoin,
  IconTag,
  IconCalendar,
  IconPackage,
  IconClock,
  IconFileDescription,
  IconCheckbox,
  IconMessage,
  IconUserPlus,
} from "@tabler/icons-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@libs/components/ui/select";
import type { ReactNode, Ref } from "react";
import type { Deal } from "./types";
import type { Field } from "./InlineDealFields";
import { Badge } from "@libs/components/ui/badge";
import { dateLabel } from "../MemberPlatform/dates";
export type DealView = "agreement" | "tasks" | "comments";
export const cardFields = [
  "Website",
  "Season",
  "Value",
  "In-kind value",
  "Contact",
  "Categories",
  "Follow-up",
] as const;
export type CardField = (typeof cardFields)[number];
export type CardActions = {
  fields?: readonly CardField[];
  onOpen: (view: DealView, trigger: HTMLButtonElement) => void;
  onMove: (stage: DealStage) => void;
  triggerRef: Ref<HTMLButtonElement>;
};
export function DealCard({
  deal,
  companyDomain,
  members,
  busy,
  edit,
  values,
  codes,
  fields = cardFields,
  triggerRef,
  onOpen,
  onMove,
}: CardActions & {
  deal: Deal;
  companyDomain?: string;
  members: { id: string; name: string }[];
  busy: boolean;
  edit: (name: Field, children?: ReactNode) => ReactNode;
  values: Record<Field, string>;
  codes: string[];
}) {
  const grant = deal.opportunityKind === "grant";
  const website = websiteHost(companyDomain ?? "");
  const contact = deal.contactName?.trim() || deal.contactEmail?.trim();
  const contactChip = contact ? (
    <span className="inline-flex min-w-0 items-center gap-1 rounded-full border py-0.5 pr-1.5 pl-0.5">
      <span
        className="grid size-4 shrink-0 place-items-center rounded-full text-[9px] font-medium"
        style={avatarFallbackStyle(contact)}
        aria-hidden
      >
        {contact[0]?.toUpperCase()}
      </span>
      <span className="truncate text-[11px]">{contact}</span>
    </span>
  ) : (
    <span className="min-w-8 text-left text-muted-foreground">—</span>
  );
  const createdAt = Date.parse(deal.createdAt ?? "");
  const days = Math.max(0, Math.floor((Date.now() - createdAt) / 86400000));
  const taskCount =
    deal.stage === "won"
      ? (deal.tasks?.length ?? 0)
      : deal.deliverables.filter((item) => !item.retiredAt).length;
  const review = deal.financeReviews?.length
    ? deal.financeReviews.some((r) => r.status === "stale")
      ? "Needs review"
      : deal.financeReviews.some((r) => r.status === "pending")
        ? "Pending"
        : "Resolved"
    : null;
  const assigned = deal.ownerMemberId && members.some((m) => m.id === deal.ownerMemberId);
  const pill = "max-w-full truncate rounded-full border px-1.5 py-0.5 text-[11px] leading-4";
  const action =
    "inline-flex h-6 items-center gap-1 rounded-md px-1 hover:bg-foreground/5 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring";
  const amount = (name: "Deal value" | "In-kind value") => {
    const value = values[name];
    if (!value.startsWith("NOK "))
      return (
        <span className="min-w-8 text-left text-muted-foreground">
          {value.startsWith("Set ") ? "—" : value}
        </span>
      );
    const [whole, fraction] = value.split(",");
    return (
      <span className="tabular-nums">
        {whole}
        <span className="text-muted-foreground">,{fraction}</span>
      </span>
    );
  };
  const row = (label: CardField, Icon: typeof IconUser, value: ReactNode) =>
    fields.includes(label) && (
      <div className="grid min-h-7 grid-cols-[6.6rem_minmax(0,1fr)] items-center gap-1.5">
        <dt className="flex items-center gap-1.5 text-muted-foreground">
          <Icon aria-hidden size={14} stroke={1.6} />
          {label === "Value" ? (grant ? "Grant value" : "Deal value") : label}
        </dt>
        <dd className="flex min-w-0 items-center gap-1">{value}</dd>
      </div>
    );
  return (
    <>
      <header className="flex h-12 min-w-0 items-center gap-2 px-3.5">
        <Link
          to={recordUrl("company", deal.organizationId)}
          draggable={false}
          data-board-drag-handle
          className="flex min-w-0 flex-1 items-center gap-2 rounded hover:underline focus-visible:outline-2 focus-visible:outline-ring"
        >
          <RecordIcon size="card" id={deal.organizationId} name={values.Company} domain={companyDomain} />
          <span className="line-clamp-2 break-words text-[13px] leading-4 font-semibold">
            {values.Company}
          </span>
        </Link>
        <button
          type="button"
          ref={triggerRef}
          aria-label={`Open ${grant ? "grant" : "deal"} ${dealLabel(deal)}`}
          data-board-drag-handle
          className="shrink-0 rounded px-1 py-1 text-xs tabular-nums text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          onClick={(event) => onOpen("agreement", event.currentTarget)}
        >
          #{deal.dealNumber ?? deal.id.slice(0, 8)}
        </button>
        <span className="flex shrink-0 border-l pl-2">
          {edit(
            "Assignee",
            <>
              {assigned && deal.ownerMemberId ? (
                <span className="[&_[data-slot=avatar]]:size-5 [&_[data-slot=avatar-fallback]]:text-[9px]">
                  <AssigneeAvatars assigneeIds={[deal.ownerMemberId]} members={members} />
                </span>
              ) : (
                <span className="grid size-5 place-items-center rounded-full border border-dashed border-muted-foreground/50 text-muted-foreground">
                  <IconUserPlus aria-hidden size={12} />
                </span>
              )}
            </>,
          )}
        </span>
      </header>
      {(fields.length > 0 || grant || deal.cancelledAt || review) && (
        <CardContent className="min-w-0 rounded-2xl bg-card px-3.5 py-2.5 text-xs ring-1 ring-border">
          {grant && <p className="mb-1.5 break-words font-medium">{deal.title}</p>}
          <dl>
            {row(
              "Website",
              IconWorld,
              website ? (
                <a
                  className="truncate hover:underline"
                  href={`https://${website}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {website}
                </a>
              ) : (
                <span className="text-muted-foreground">—</span>
              ),
            )}
            {row("Season", IconCalendar, edit("Season"))}
            {row("Value", IconCoin, edit("Deal value", amount("Deal value")))}
            {!grant && row("In-kind value", IconPackage, edit("In-kind value", amount("In-kind value")))}
            {row(
              "Contact",
              IconUser,
              deal.stage === "won" ? (
                deal.contactId ? (
                  <Link className="flex min-w-0 hover:underline" to={recordUrl("contact", deal.contactId)}>
                    {contactChip}
                  </Link>
                ) : (
                  contactChip
                )
              ) : (
                edit("Contact", contactChip)
              ),
            )}
            {row(
              "Categories",
              IconTag,
              <>
                {deal.opportunityKind === "grant" ? (
                  <span className={pill + " bg-muted"}>Grant</span>
                ) : (
                  edit(
                    "Sponsor level",
                    <Badge variant="outline" className={pill + " " + sponsorPillColor(deal.sponsorLevel)}>
                      {deal.sponsorLevel ? values["Sponsor level"] : "Level"}
                    </Badge>,
                  )
                )}
                {edit(
                  "Confidence",
                  <Badge variant="outline" className={pill + " " + confidencePillColor(deal.probability)}>
                    {deal.probability == null ? "Confidence" : values.Confidence}
                  </Badge>,
                )}
              </>,
            )}
            {row("Follow-up", IconCalendar, edit("Follow-up date"))}
          </dl>
          {fields.includes("Value") && codes.length > 1 && (
            <p className="mt-1.5 text-[11px] text-muted-foreground">
              {deal.stage === "won" ? "Values total across seasons" : `Values shown for ${values.Season}`}
            </p>
          )}
          {deal.cancelledAt && <p className="mt-1 font-medium text-destructive">{"Cancelled"}</p>}
          {review && (
            <p className="mt-1.5 text-muted-foreground">
              {"Finance review:"} {review}
            </p>
          )}
        </CardContent>
      )}
      <footer className="flex h-10 items-center gap-1 px-2.5 text-xs text-muted-foreground">
        <MemberIconButton
          label="Open agreement for {name}"
          values={{ name: dealLabel(deal) }}
          icon={IconFileDescription}
          size="icon-xs"
          onClick={(event) => onOpen("agreement", event.currentTarget)}
        />
        <button
          type="button"
          aria-label={`Open tasks for ${dealLabel(deal)}`}
          title="Tasks"
          onClick={(event) => onOpen("tasks", event.currentTarget)}
          className={action}
        >
          <IconCheckbox size={15} />
          {taskCount}
        </button>
        <button
          type="button"
          aria-label={`Open comments for ${dealLabel(deal)}`}
          title="Comments"
          onClick={(event) => onOpen("comments", event.currentTarget)}
          className={action}
        >
          <IconMessage size={15} />
          {deal.commentCount ?? 0}
        </button>
        {deal.stage !== "won" && (
          <Select value={deal.stage} disabled={busy} onValueChange={(value) => onMove(value as DealStage)}>
            <SelectTrigger
              aria-label={`Move card for ${dealLabel(deal)}`}
              className="ml-0.5 min-w-0 gap-1 truncate rounded-md border-transparent bg-transparent px-1.5 text-[11px] font-normal shadow-none hover:bg-foreground/5 data-[size=sm]:h-6 dark:bg-transparent [&_svg]:size-3"
              size="sm"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {stages.map((s) => (
                <SelectItem key={s} value={s}>
                  {grant && s === "won" ? "Approved" : stageLabels[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {Number.isFinite(createdAt) && (
          <time
            className="ml-auto inline-flex shrink-0 items-center gap-1 pr-1 text-[11px]"
            dateTime={deal.createdAt}
            title={`Created ${dateLabel(deal.createdAt!)}`}
            aria-label={`Created ${days} days ago`}
          >
            <IconClock size={14} stroke={1.5} aria-hidden />
            {days === 0 ? "Today" : days === 1 ? "Yesterday" : days + "d"}
          </time>
        )}
      </footer>
    </>
  );
}
