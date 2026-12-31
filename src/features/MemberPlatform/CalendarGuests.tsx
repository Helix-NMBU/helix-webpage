import { useState } from "react";
import { IconCheck, IconQuestionMark, IconX } from "@tabler/icons-react";
import { AvatarBadge } from "@libs/components/ui/avatar";
import { AvatarStack, AvatarStackCount } from "@libs/components/avatar-stack";
import { Button } from "@libs/components/ui/button";
import { cn } from "@libs/lib/utils";
import { MemberAvatar } from "../ProjectManagement/TaskAssignees";
import {
  ownResponse,
  type CalendarEvent,
  type CalendarGuest,
  type CalendarResponse,
} from "./calendar-api";
import type { CalendarPerson } from "./calendar-person";
import { MemberIconButton } from "./MemberIconButton";
import { useMemberLanguage } from "./MemberLanguage";

export type CalendarPeople = Record<string, CalendarPerson>;

const choices: Record<CalendarResponse, string> = { accepted: "Accept", tentative: "Maybe", declined: "Decline" };
const statuses = [
  { key: "accepted", label: "Accepted", count: "{count} accepted", icon: IconCheck, badge: "bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-700 dark:hover:bg-emerald-800" },
  { key: "tentative", label: "Maybe", count: "{count} maybe", icon: IconQuestionMark, badge: "bg-amber-700 hover:bg-amber-800 dark:bg-amber-700 dark:hover:bg-amber-800" },
  { key: "declined", label: "Declined", count: "{count} declined", icon: IconX, badge: "bg-red-700 hover:bg-red-800 dark:bg-red-700 dark:hover:bg-red-800" },
  { key: "needsAction", label: "No reply", count: "{count} not replied", icon: null, badge: "" },
] as const;
const VISIBLE_GUESTS = 5;

const statusOf = (guest: CalendarGuest) =>
  statuses.find(({ key }) => key === guest.responseStatus) ?? statuses[3];

export function guestPerson(guest: { email?: string; displayName?: string }, people: CalendarPeople): CalendarPerson {
  const email = guest.email?.toLowerCase() ?? "";
  return people[email] ?? { id: email || guest.displayName || "guest", name: guest.displayName || email || "—" };
}
/** Organizer and the member first; replies order everyone else. */
export function visibleGuests(event: CalendarEvent) {
  if (event.attendeesOmitted || (event.guestsCanSeeOtherGuests === false && !event.organizer?.self)) return [];
  return (event.attendees ?? [])
    .filter((guest) => !guest.resource)
    .sort(
      (a, b) =>
        Number(!!b.organizer) - Number(!!a.organizer) ||
        Number(!!b.self) - Number(!!a.self) ||
        statuses.indexOf(statusOf(a)) - statuses.indexOf(statusOf(b)),
    );
}

export function CalendarGuestStack({ event, people }: { event: CalendarEvent; people: CalendarPeople }) {
  const { t } = useMemberLanguage();
  const guests = visibleGuests(event);
  if (guests.length < 2) return null;
  return (
    <span className="flex pt-1">
      <span className="sr-only">{t("{count} guests", { count: guests.length })}</span>
      <AvatarStack aria-hidden="true">
        {guests.slice(0, 4).map((guest, index) => (
          <MemberAvatar key={guest.email ?? index} member={guestPerson(guest, people)} />
        ))}
        {guests.length > 4 && <AvatarStackCount>+{guests.length - 4}</AvatarStackCount>}
      </AvatarStack>
    </span>
  );
}

export function CalendarResponseBar({
  event,
  sending,
  onRespond,
}: {
  event: CalendarEvent;
  sending: boolean;
  onRespond: (response: CalendarResponse) => void;
}) {
  const { t } = useMemberLanguage();
  const current = ownResponse(event);
  if (!current) return null;
  return (
    <div className="sticky bottom-0 -mx-3 -mb-3! flex items-center justify-between gap-3 border-t bg-popover px-4 py-2.5 leading-5">
      <div>
        <p id="calendar-response" className="font-medium">
          {t("Are you going?")}
        </p>
        <p className="text-xs text-muted-foreground">
          {[
            t((statuses.find(({ key }) => key === current) ?? statuses[3]).label),
            event.recurringEventId && t("This occurrence only"),
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
      <div role="group" aria-labelledby="calendar-response" className="flex gap-1.5">
        {statuses.map(({ key, icon, badge }) => {
          if (key === "needsAction") return null;
          const selected = current === key;
          return (
            <MemberIconButton
              key={key}
              icon={icon}
              label={choices[key]}
              size="icon-sm"
              variant="outline"
              className={
                selected
                  ? cn("border-transparent text-white hover:text-white dark:border-transparent", badge)
                  : "aria-disabled:opacity-50"
              }
              aria-pressed={selected}
              // Keep keyboard focus here while the answer is sent.
              aria-disabled={sending}
              onClick={() => {
                if (!sending && !selected) onRespond(key);
              }}
            />
          );
        })}
      </div>
    </div>
  );
}

export function CalendarGuests({ event, people }: { event: CalendarEvent; people: CalendarPeople }) {
  const { t } = useMemberLanguage();
  const [expanded, setExpanded] = useState(false);
  const guests = visibleGuests(event);
  if (!guests.length)
    return event.attendees?.length ? (
      <p className="text-muted-foreground">
        {t(
          event.attendeesOmitted
            ? "The full guest list is available in Google Calendar."
            : "The organizer has hidden the guest list.",
        )}
      </p>
    ) : null;
  const summary = statuses
    .map(({ key, count }) => ({ count, total: guests.filter((guest) => statusOf(guest).key === key).length }))
    .filter(({ total }) => total)
    .map(({ count, total }) => t(count, { count: total }))
    .join(" · ");
  // Hiding a single row would cost as much space as showing it.
  const collapsible = guests.length > VISIBLE_GUESTS + 1;
  const shown = collapsible && !expanded ? guests.slice(0, VISIBLE_GUESTS) : guests;
  return (
    <section aria-labelledby="calendar-guests" className="py-1 leading-5">
      <h3 id="calendar-guests" className="font-medium">
        {guests.length === 1 ? t("1 guest") : t("{count} guests", { count: guests.length })}
      </h3>
      <p className="text-xs text-muted-foreground">{summary}</p>
      <ul id="calendar-guest-list" aria-label={t("Guests")} className="mt-1.5">
        {shown.map((guest, index) => {
          const person = guestPerson(guest, people);
          const { label, icon: Icon, badge } = statusOf(guest);
          const notes = [guest.organizer && t("Organizer"), guest.optional && t("Optional"), person.helixRole];
          const detail =
            notes.filter(Boolean).join(" · ") || (person.name === guest.email?.toLowerCase() ? "" : guest.email);
          return (
            <li key={guest.email ?? index} className="flex items-center gap-2.5 py-1">
              <span aria-hidden="true">
                <MemberAvatar member={person} size="default">
                  {Icon && (
                    <AvatarBadge className={cn("-right-1 -bottom-1 size-3.5! text-white [&>svg]:size-2.5!", badge)}>
                      <Icon stroke={3} />
                    </AvatarBadge>
                  )}
                </MemberAvatar>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium" title={guest.email}>
                  {person.name}
                  {guest.self && <span className="font-normal text-muted-foreground"> ({t("You")})</span>}
                </span>
                {detail && <span className="block truncate text-xs text-muted-foreground">{detail}</span>}
              </span>
              <span className="shrink-0 text-xs text-muted-foreground">{t(label)}</span>
            </li>
          );
        })}
      </ul>
      {collapsible && (
        <Button
          type="button"
          variant="ghost"
          size="xs"
          className="mt-1 -ml-2"
          aria-expanded={expanded}
          aria-controls="calendar-guest-list"
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? t("Show fewer guests") : t("Show all {count} guests", { count: guests.length })}
        </Button>
      )}
    </section>
  );
}
