import { CardContent } from "@libs/components/ui/card";
import { avatarFallbackStyle } from "@libs/components/avatar-colors";
import { AssigneeAvatars } from "../ProjectManagement/TaskAssignees";
import { confidencePillColor, sponsorPillColor } from "./deal-pill-styles";
import { stages, stageLabels, type DealStage } from "./types";
import {
  IconBuilding,
  IconUser,
  IconCoin,
  IconTag,
  IconCalendar,
  IconPackage,
  IconClock,
  IconFileDescription,
  IconCheckbox,
  IconMessage,
  IconHash,
  IconUserPlus,
} from "@tabler/icons-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@libs/components/ui/select";
import type { ReactNode, Ref } from "react";
import type { Deal } from "./types";
import type { Field } from "./InlineDealFields";
import { Badge } from "@libs/components/ui/badge";
export type CardActions = {
  onOpen: () => void;
  onMove: (stage: DealStage) => void;
  triggerRef: Ref<HTMLButtonElement>;
};
export function DealCard({
  deal,
  members,
  busy,
  edit,
  values,
  codes,
  triggerRef,
  onOpen,
  onMove,
}: CardActions & {
  deal: Deal;
  members: { id: string; name: string }[];
  busy: boolean;
  edit: (name: Field, children?: ReactNode) => ReactNode;
  values: Record<Field, string>;
  codes: string[];
}) {
  const grant = deal.opportunityKind === "grant";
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
  const deliverables = deal.deliverables.filter((item) => !item.retiredAt).length;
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
  const row = (label: string, Icon: typeof IconUser, value: ReactNode) => (
    <div className="grid min-h-7 grid-cols-[6.6rem_minmax(0,1fr)] items-center gap-1.5">
      <dt className="flex items-center gap-1.5 text-muted-foreground">
        <Icon aria-hidden size={14} stroke={1.6} />
        {label}
      </dt>
      <dd className="flex min-w-0 items-center gap-1">{value}</dd>
    </div>
  );
  return (
    <>
      <header className="flex h-12 min-w-0 items-center gap-2 px-3.5">
        <span
          aria-hidden
          className="grid size-6 shrink-0 place-items-center rounded-[7px] text-xs font-semibold ring-1 ring-foreground/10"
          style={avatarFallbackStyle(deal.organizationId)}
        >
          {deal.organizationName.trim().charAt(0).toUpperCase()}
        </span>
        <button
          type="button"
          ref={triggerRef}
          aria-label={`Open ${grant ? "grant" : "deal"} ${deal.title}`}
          data-board-drag-handle
          className="min-w-0 flex-1 line-clamp-2 break-words rounded text-left text-[13px] leading-4 font-semibold hover:underline focus-visible:outline-2 focus-visible:outline-ring"
          title={deal.title}
          onClick={onOpen}
        >
          {deal.title}
        </button>
        <div className="flex min-w-0 max-w-[34%] items-center gap-1 text-xs text-muted-foreground">
          <IconHash size={13} aria-hidden className="shrink-0" />
          {edit("Season", <span className="truncate">{codes.length ? values.Season : "Season"}</span>)}
        </div>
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
      <CardContent className="min-w-0 rounded-2xl bg-card px-3.5 py-2.5 text-xs ring-1 ring-border">
        <dl>
          {row("Company", IconBuilding, edit("Company", <span className={pill}>{values.Company}</span>))}
          {row(grant ? "Grant value" : "Deal value", IconCoin, edit("Deal value", amount("Deal value")))}
          {!grant && row("In-kind value", IconPackage, edit("In-kind value", amount("In-kind value")))}
          {row(
            "Contact",
            IconUser,
            deal.stage !== "won" ? (
              edit("Contact", contactChip)
            ) : (
              <button
                type="button"
                aria-label={`Open contact for ${deal.title}`}
                title={contact || "View agreement"}
                onClick={onOpen}
                className="flex min-w-0 max-w-full items-center rounded-full hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
              >
                {contactChip}
              </button>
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
        {codes.length > 1 && (
          <p className="mt-1.5 text-[11px] text-muted-foreground">{"Values total across seasons"}</p>
        )}
        {deal.cancelledAt && <p className="mt-1 font-medium text-destructive">{"Cancelled"}</p>}
        {review && (
          <p className="mt-1.5 text-muted-foreground">
            {"Finance review:"} {review}
          </p>
        )}
      </CardContent>
      <footer className="flex h-10 items-center gap-1 px-2.5 text-xs text-muted-foreground">
        {deal.agreementLink && /^https?:\/\//i.test(deal.agreementLink) ? (
          <a
            href={deal.agreementLink}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open agreement for ${deal.title}`}
            title="Open agreement"
            className={action}
          >
            <IconFileDescription size={15} />
          </a>
        ) : (
          <button
            type="button"
            aria-label={`Edit agreement for ${deal.title}`}
            title="Agreement"
            onClick={onOpen}
            className={action}
          >
            <IconFileDescription size={15} />
          </button>
        )}
        <button
          type="button"
          aria-label={`Open deliverables for ${deal.title}`}
          title="Deliverables"
          onClick={onOpen}
          className={action}
        >
          <IconCheckbox size={15} />
          {deliverables}
        </button>
        <button
          type="button"
          aria-label={`Open deal notes for ${deal.title}`}
          title="Notes"
          onClick={onOpen}
          className={action}
        >
          <IconMessage size={15} />
          {[deal.negotiationNotes, deal.partnerNotes].filter((note) => note?.trim()).length}
        </button>
        {deal.stage !== "won" && (
          <Select value={deal.stage} disabled={busy} onValueChange={(value) => onMove(value as DealStage)}>
            <SelectTrigger
              aria-label={`Move card for ${deal.title}`}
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
            title={`Created ${new Date(createdAt).toLocaleDateString()}`}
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
