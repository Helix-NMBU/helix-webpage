import { useEffect, useRef, useState, type RefObject } from "react";
import { IconCheck, IconCopy, IconX } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { Checkbox } from "@libs/components/ui/checkbox";
import { Input } from "@libs/components/ui/input";
import { Popover, PopoverAnchor, PopoverContent } from "@libs/components/ui/popover";
import { Switch } from "@libs/components/ui/switch";
import { Textarea } from "@libs/components/ui/textarea";
import { useMemberLanguage } from "./MemberLanguage";
import { MemberIconButton } from "./MemberIconButton";
import { useNotify } from "./MemberNotifications";
import type { NewEventAt } from "./CalendarWeek";
import {
  defaultStart,
  guestsOf,
  localDate,
  meetPending,
  offsetDay,
  readGuests,
  videoCall,
  type CalendarChange,
  type CalendarEvent,
  type CalendarGuest,
} from "./calendar-api";

const answers: Record<string, string> = { accepted: "Accepted", declined: "Declined", tentative: "Maybe" };
const plainText = (html: string) =>
  new DOMParser().parseFromString(html.replace(/<br\s*\/?>|<\/p>/gi, "\n"), "text/html").body.textContent?.trim();

type Times = { startDate: string; startTime: string; endDate: string; endTime: string };
function initialTimes({ day, time }: NewEventAt, event?: CalendarEvent): Times {
  const start = event?.start.dateTime
    ? localDate(new Date(event.start.dateTime))
    : event?.start.date ? event.start.date + "T09:00" : time ? `${day}T${time}` : defaultStart(day);
  const end = event?.end.dateTime
    ? localDate(new Date(event.end.dateTime))
    : event?.end.date ? offsetDay(event.end.date, -1) + "T10:00"
      : localDate(new Date(Date.parse(start) + 3_600_000));
  return { startDate: start.slice(0, 10), startTime: start.slice(11), endDate: end.slice(0, 10), endTime: end.slice(11) };
}
/** Moving the start keeps the event's length. */
function moveStart(times: Times, change: Partial<Times>): Times {
  const next = { ...times, ...change };
  const at = (date: string, time: string) => Date.parse(`${date}T${time}`);
  const end = at(next.startDate, next.startTime) + at(times.endDate, times.endTime) - at(times.startDate, times.startTime);
  // A half-typed date has no time to move to yet.
  if (!Number.isFinite(end) || Number.isNaN(new Date(end).getTime()) || next.startDate < "1900") return next;
  const value = localDate(new Date(end));
  return { ...next, endDate: value.slice(0, 10), endTime: value.slice(11) };
}

export function CalendarEventPopover({
  at,
  event,
  anchor,
  returnFocus,
  dirty,
  knownGuests,
  onSave,
  onClose,
}: {
  /** Where a new event starts. */
  at: NewEventAt;
  event?: CalendarEvent;
  anchor: HTMLElement;
  /** Takes focus on closing, when the anchor cannot. */
  returnFocus?: HTMLElement | null;
  /** Tells the page that closing would lose typed changes. */
  dirty: RefObject<boolean>;
  knownGuests: string[];
  onSave: (change: CalendarChange) => Promise<void>;
  onClose: () => void;
}) {
  const { t, language } = useMemberLanguage();
  const notify = useNotify();
  const [busy, setBusy] = useState(false);
  // A refresh or another month can replace the element. Then the popover stays where it was.
  const [virtual] = useState(() => {
    let last = anchor.getBoundingClientRect();
    return { current: { getBoundingClientRect: () => anchor.isConnected ? (last = anchor.getBoundingClientRect()) : last } };
  });
  useEffect(() => {
    dirty.current = false;
    return () => { dirty.current = false; };
  }, [dirty]);
  const readOnly =
    !!event && (!event.organizer?.self || event.locked || (!!event.eventType && event.eventType !== "default"));
  const heading = readOnly ? "Event details" : event ? "Edit event" : "New event";

  async function save(change: CalendarChange) {
    if (busy || readOnly) return;
    setBusy(true);
    try {
      await onSave({ ...change, id: event?.id, etag: event?.etag });
      onClose();
    } catch (error) {
      notify(t("Could not change event"), t(error instanceof Error ? error.message : "Try again."), { variant: "error" });
      setBusy(false);
    }
  }

  return (
    <Popover open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <PopoverAnchor virtualRef={virtual} />
      <PopoverContent
        aria-label={t(heading)}
        side="right"
        align="start"
        collisionPadding={12}
        className="max-h-(--radix-popover-content-available-height) w-88 max-w-[calc(100vw-1.5rem)] gap-3 overflow-y-auto"
        onKeyDown={(e) => {
          // Search must not open over an event the member is typing.
          if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") e.preventDefault();
        }}
        onInteractOutside={(e) => { if (dirty.current || busy) e.preventDefault(); }}
        onOpenAutoFocus={(e) => {
          if (!readOnly) return;
          // Start on the details, not on a button whose tooltip would cover them.
          e.preventDefault();
          (e.currentTarget as HTMLElement).focus();
        }}
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          if (document.activeElement !== document.body) return;
          const origin = returnFocus ?? anchor;
          const target = origin.isConnected ? origin
            : document.querySelector<HTMLElement>('[aria-label="' + CSS.escape(t("Calendar")) + '"] [role="gridcell"][tabindex="0"]');
          target?.focus();
        }}
      >
        {readOnly
          ? <EventDetails event={event} language={language} />
          : <EventForm at={at} event={event} busy={busy} knownGuests={knownGuests} onSave={save} onClose={onClose}
              onDirty={() => { dirty.current = true; }} />}
      </PopoverContent>
    </Popover>
  );
}

function CallLink({ event }: { event: CalendarEvent }) {
  const { t } = useMemberLanguage();
  const notify = useNotify();
  const [copied, setCopied] = useState(false);
  const call = videoCall(event);
  if (!call) return meetPending(event)
    ? <p className="text-xs text-muted-foreground">{t("Google is creating the Meet link.")}</p> : null;
  return (
    <div className="flex items-center gap-1">
      <Button asChild size="sm" className="min-w-0 flex-1">
        <a href={call.url} target="_blank" rel="noreferrer"><span className="truncate">{t("Join {service}", { service: t(call.name) })}</span></a>
      </Button>
      <MemberIconButton
        icon={copied ? IconCheck : IconCopy}
        label={copied ? "Copied" : "Copy meeting link"}
        onClick={() => {
          navigator.clipboard.writeText(call.url).then(() => setCopied(true), () =>
            notify(t("Could not copy the link"), t("Try again."), { variant: "error" }));
        }}
      />
    </div>
  );
}

function GoogleLink({ event }: { event?: CalendarEvent }) {
  const { t } = useMemberLanguage();
  if (!event?.htmlLink?.startsWith("https://")) return null;
  return (
    <a href={event.htmlLink} target="_blank" rel="noreferrer" className="self-start text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground">
      {t("Open in Google Calendar")}
    </a>
  );
}

const guestLabel = (guest: CalendarGuest) => guest.displayName || guest.email;

function EventDetails({ event, language }: { event: CalendarEvent; language: "en" | "nb" }) {
  const { t } = useMemberLanguage();
  const locale = language === "nb" ? "nb-NO" : "en-GB";
  const date = (value: Date) => value.toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" });
  const time = (value: Date) => value.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
  const start = new Date(event.start.dateTime ?? event.start.date + "T12:00");
  const end = new Date(event.end.dateTime ?? offsetDay(event.end.date!, -1) + "T12:00");
  const sameDay = date(start) === date(end);
  const when = event.start.dateTime
    ? `${date(start)}, ${time(start)} – ${sameDay ? "" : date(end) + ", "}${time(end)}`
    : sameDay ? date(start) : `${date(start)} – ${date(end)}`;
  const organizer = event.organizer?.displayName || event.organizer?.email;
  const guests = guestsOf(event);
  const description = event.description && plainText(event.description);
  return (
    <>
      <div className="space-y-1">
        <h2 className="text-base font-medium wrap-anywhere">{event.summary || t("Untitled")}</h2>
        <p className="text-muted-foreground">{when}</p>
        {event.location && <p className="wrap-anywhere">{event.location}</p>}
      </div>
      <CallLink event={event} />
      {organizer && !event.organizer?.self && <p className="text-xs text-muted-foreground">{t("Organized by {name}", { name: organizer })}</p>}
      {guests.length > 0 && (
        <ul aria-label={t("Guests")} className="max-h-32 space-y-1 overflow-y-auto">
          {guests.map((guest) => (
            <li key={guest.email} className="flex justify-between gap-3">
              <span className="truncate">{guestLabel(guest)}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{t(answers[guest.responseStatus ?? ""] ?? "No reply")}</span>
            </li>
          ))}
        </ul>
      )}
      {description && <p className="max-h-40 overflow-y-auto whitespace-pre-wrap wrap-anywhere">{description}</p>}
      <GoogleLink event={event} />
    </>
  );
}

function EventForm({ at, event, busy, knownGuests, onDirty, onSave, onClose }: {
  at: NewEventAt;
  event?: CalendarEvent;
  busy: boolean;
  knownGuests: string[];
  onDirty: () => void;
  onSave: (change: CalendarChange) => Promise<void>;
  onClose: () => void;
}) {
  const { t } = useMemberLanguage();
  const notify = useNotify();
  const [deleting, setDeleting] = useState(false);
  const [allDay, setAllDay] = useState(event ? Boolean(event.start.date) : at.allDay === true);
  const [times, setTimes] = useState(() => initialTimes(at, event));
  const call = event && videoCall(event);
  const hadMeet = !!call?.meet || (!!event && meetPending(event));
  const [meet, setMeet] = useState(hadMeet);
  const invited = guestsOf(event);
  const invitedEmails = invited.map((guest) => guest.email!.toLowerCase());
  const [guests, setGuests] = useState(invitedEmails);
  const [guestText, setGuestText] = useState("");
  const guestInput = useRef<HTMLInputElement>(null);

  /** Turns typed addresses into guests. Returns null when one is not an email address. */
  function addGuests() {
    const typed = readGuests(guestText);
    if (!typed.valid) {
      notify(t("Check the guests"), t("Enter each guest's full email address."), { id: "calendar-guests", variant: "error" });
      guestInput.current?.focus();
      return null;
    }
    const next = [...new Set([...guests, ...typed.emails])];
    setGuests(next);
    setGuestText("");
    return next;
  }

  if (deleting)
    return (
      <>
        <div className="space-y-1">
          <h2 className="font-medium">{t("Delete this event?")}</h2>
          <p className="text-muted-foreground wrap-anywhere">{event?.summary || t("Untitled")}</p>
          {event?.recurringEventId && <p className="text-xs text-muted-foreground">{t("This occurrence only")}</p>}
          {invited.length > 0 && <p className="text-xs text-muted-foreground">{t("Google will tell guests that it is cancelled.")}</p>}
        </div>
        <div className="flex justify-end gap-2">
          <Button autoFocus size="sm" variant="outline" disabled={busy} onClick={() => setDeleting(false)}>{t("Cancel")}</Button>
          <Button size="sm" variant="destructive" disabled={busy} onClick={() => void onSave({ operation: "delete" })}>{t("Delete event")}</Button>
        </div>
      </>
    );

  const move = (change: Partial<Times>) => { onDirty(); setTimes((current) => moveStart(current, change)); };
  const setEnd = (change: Partial<Times>) => { onDirty(); setTimes((current) => ({ ...current, ...change })); };
  return (
    <form
      className="flex flex-col gap-3"
      onInput={onDirty}
      onKeyDown={(e) => {
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
          e.preventDefault();
          e.currentTarget.requestSubmit();
        }
      }}
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const { startDate, startTime, endDate, endTime } = times;
        const start = allDay ? startDate : new Date(`${startDate}T${startTime}`).toISOString();
        const end = allDay ? offsetDay(endDate, 1) : new Date(`${endDate}T${endTime}`).toISOString();
        if (start >= end) {
          notify(t("Check the dates"), t("The event must end after it starts."), { id: "calendar-dates", variant: "error" });
          return;
        }
        const people = addGuests();
        if (!people) return;
        const guestsChanged = people.length !== invitedEmails.length || people.some((email) => !invitedEmails.includes(email));
        void onSave({
          operation: event ? "update" : "create",
          summary: String(data.get("summary")),
          allDay,
          start,
          end,
          location: String(data.get("location")),
          description: String(data.get("description")),
          ...(guestsChanged && { guests: people }),
          ...(meet !== hadMeet && { meet }),
        });
      }}
    >
      {event && <CallLink event={event} />}
      <fieldset disabled={busy} className="flex min-w-0 flex-col gap-3">
        <Input
          autoFocus
          name="summary"
          required
          maxLength={1024}
          aria-label={t("Title")}
          placeholder={t("Title")}
          autoComplete="off"
          defaultValue={event?.summary}
          className="font-medium"
        />
        <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1.5">
          <span aria-hidden="true" className="text-muted-foreground">{t("Starts")}</span>
          <Input type="date" required aria-label={t("Start date")} value={times.startDate} className={allDay ? "col-span-2 h-8" : "h-8"}
            onChange={(e) => move({ startDate: e.target.value })} />
          {!allDay && <Input type="time" required aria-label={t("Start time")} value={times.startTime} className="h-8 w-auto"
            onChange={(e) => move({ startTime: e.target.value })} />}
          <span aria-hidden="true" className="text-muted-foreground">{t("Ends")}</span>
          <Input type="date" required aria-label={t("End date")} value={times.endDate} className={allDay ? "col-span-2 h-8" : "h-8"}
            onChange={(e) => setEnd({ endDate: e.target.value })} />
          {!allDay && <Input type="time" required aria-label={t("End time")} value={times.endTime} className="h-8 w-auto"
            onChange={(e) => setEnd({ endTime: e.target.value })} />}
        </div>
        <label className="flex items-center gap-2">
          <Checkbox checked={allDay} onCheckedChange={(value) => { onDirty(); setAllDay(value === true); }} />
          {t("All day")}
        </label>
        {(!call || call.meet) && (
          <label className="flex items-center justify-between gap-2">
            {t("Google Meet video call")}
            <Switch checked={meet} onCheckedChange={(value) => { onDirty(); setMeet(value); }} />
          </label>
        )}
        <div className="space-y-1.5">
          {guests.length > 0 && (
            <ul aria-label={t("Guests")} className="max-h-28 space-y-0.5 overflow-y-auto">
              {guests.map((email) => {
                const guest = invited.find((item) => item.email!.toLowerCase() === email) ?? { email };
                const answer = answers[guest.responseStatus ?? ""];
                return (
                  <li key={email} className="flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate" title={email}>{guestLabel(guest)}</span>
                    {answer && <span className="text-xs text-muted-foreground">{t(answer)}</span>}
                    <MemberIconButton icon={IconX} size="icon-xs" label="Remove {name}" values={{ name: email }} onClick={() => {
                      onDirty();
                      setGuests(guests.filter((item) => item !== email));
                      guestInput.current?.focus();
                    }} />
                  </li>
                );
              })}
            </ul>
          )}
          <Input
            ref={guestInput}
            inputMode="email"
            autoComplete="off"
            list="calendar-known-guests"
            aria-label={t("Add guests by email")}
            placeholder={t("Add guests by email")}
            value={guestText}
            className="h-8"
            onChange={(e) => setGuestText(e.target.value)}
            onKeyDown={(e) => {
              if (!guestText.trim() || e.metaKey || e.ctrlKey || e.nativeEvent.isComposing || (e.key !== "Enter" && e.key !== ",")) return;
              e.preventDefault();
              addGuests();
            }}
          />
          {(guests.length > 0 || invited.length > 0) && (
            <p className="text-xs text-muted-foreground">{t(event ? "Google emails guests about your changes." : "Google emails guests an invitation.")}</p>
          )}
        </div>
        <datalist id="calendar-known-guests">
          {knownGuests.filter((email) => !guests.includes(email)).map((email) => <option key={email} value={email} />)}
        </datalist>
        <Input name="location" maxLength={1024} aria-label={t("Location")} placeholder={t("Location")} autoComplete="off" defaultValue={event?.location} className="h-8" />
        <Textarea name="description" maxLength={8192} aria-label={t("Description")} placeholder={t("Description")} defaultValue={event?.description} className="max-h-40 min-h-14" />
      </fieldset>
      {event?.recurringEventId && <p className="text-xs text-muted-foreground">{t("This occurrence only")}</p>}
      <GoogleLink event={event} />
      <div className="flex items-center gap-2">
        {event && <Button type="button" size="sm" variant="ghost" className="text-destructive" disabled={busy} onClick={() => setDeleting(true)}>{t("Delete")}</Button>}
        <Button type="button" size="sm" variant="outline" className="ml-auto" disabled={busy} onClick={onClose}>{t("Cancel")}</Button>
        <Button type="submit" size="sm" disabled={busy}>{t(event ? "Save changes" : "Create event")}</Button>
      </div>
    </form>
  );
}
