import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import {
  IconAlignLeft, IconCheck, IconClock, IconCopy, IconExternalLink, IconMapPin, IconTrash, IconUsers, IconVideo, IconX, type TablerIcon,
} from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { Checkbox } from "@libs/components/ui/checkbox";
import { DatePicker } from "@libs/components/ui/date-picker";
import { Input } from "@libs/components/ui/input";
import { Popover, PopoverAnchor, PopoverContent } from "@libs/components/ui/popover";
import { Switch } from "@libs/components/ui/switch";
import { Textarea } from "@libs/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@libs/components/ui/tooltip";
import { cn } from "@libs/lib/utils";
import { useMemberLanguage } from "./MemberLanguage";
import { MemberIconButton } from "./MemberIconButton";
import { useNotify } from "./MemberNotifications";
import { CalendarDescription } from "./CalendarDescription";
import { CalendarGuests, CalendarResponseBar, guestPerson, visibleGuests, type CalendarPeople } from "./CalendarGuests";
import { MemberAvatar } from "../ProjectManagement/TaskAssignees";
import type { NewEventAt } from "./CalendarWeek";
import {
  CalendarError,
  defaultStart,
  guestsOf,
  localDate,
  meetPending,
  offsetDay,
  readGuests,
  videoCall,
  withResponse,
  type CalendarChange,
  type CalendarEvent,
  type CalendarResponse,
} from "./calendar-api";

const answers: Record<string, string> = { accepted: "Accepted", declined: "Declined", tentative: "Maybe" };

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

/** An end before the start on the same day means that the event runs past midnight. */
function moveEndTime(times: Times, endTime: string): Times {
  const nextDay = offsetDay(times.startDate, 1);
  const next = { ...times, endTime };
  if (!endTime || !times.startTime) return next;
  if (times.endDate === times.startDate && endTime <= times.startTime) return { ...next, endDate: nextDay };
  // Undo it when the member keeps typing, such as 1 and then 15:00.
  if (times.endDate === nextDay && times.endTime <= times.startTime && endTime > times.startTime) return { ...next, endDate: times.startDate };
  return next;
}
function dayLabel(day: string, locale: string) {
  const year = day.slice(0, 4) === localDate(new Date()).slice(0, 4) ? undefined : "numeric";
  return new Date(day + "T12:00").toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short", year });
}

// Quiet until used, so the card reads as an event rather than a form.
const field =
  "h-7 rounded-md border-transparent bg-transparent px-1.5 text-[13px] shadow-none hover:bg-foreground/5 focus-visible:border-transparent focus-visible:bg-foreground/5 focus-visible:ring-1 focus-visible:ring-ring/60 md:text-[13px] dark:bg-transparent";

/** The icon stands in for a field label. Each field also has its own accessible name. */
function Row({ icon: Icon, children }: { icon: TablerIcon; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[1rem_minmax(0,1fr)] gap-x-2">
      <Icon aria-hidden="true" className="mt-1.5 size-4 text-muted-foreground" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function CalendarEventPopover({
  at,
  event: initialEvent,
  people,
  anchor,
  returnFocus,
  dirty,
  knownGuests,
  onPreview,
  onSave,
  onRespond,
  onRefresh,
  onClose,
}: {
  /** Where a new event starts. */
  at: NewEventAt;
  event?: CalendarEvent;
  /** Helix members among the guests, by email address. */
  people: CalendarPeople;
  anchor: HTMLElement;
  /** Takes focus on closing, when the anchor cannot. */
  returnFocus?: HTMLElement | null;
  /** Tells the page that closing would lose typed changes. */
  dirty: RefObject<boolean>;
  knownGuests: string[];
  /** Shows a new event in the calendar while it is written. */
  onPreview: (event: CalendarEvent) => void;
  onSave: (change: CalendarChange) => Promise<void>;
  onRespond: (event: CalendarEvent, response: CalendarResponse) => Promise<CalendarEvent | undefined>;
  onRefresh: () => void;
  onClose: () => void;
}) {
  const { t, language } = useMemberLanguage();
  const notify = useNotify();
  const [event, setEvent] = useState(initialEvent);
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

  async function respond(response: CalendarResponse) {
    if (busy || !event) return;
    const answered = withResponse(event, response);
    setBusy(true);
    setEvent(answered);
    try {
      setEvent((await onRespond(event, response)) ?? answered);
    } catch (error) {
      setEvent(event);
      const stale = error instanceof CalendarError && error.status === 409;
      notify(t("Could not send your response"), t(error instanceof Error ? error.message : "Try again."), {
        variant: "error",
        action: stale ? { label: t("Refresh"), onClick: () => { onClose(); onRefresh(); } } : undefined,
      });
    } finally {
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
        className="max-h-(--radix-popover-content-available-height) w-84 max-w-[calc(100vw-1.5rem)] gap-0 overflow-y-auto p-3 text-[13px] shadow-xl"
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
          ? <EventDetails event={event} people={people} language={language} busy={busy} onRespond={(response) => void respond(response)} />
          : <EventForm at={at} event={event} busy={busy} people={people} knownGuests={knownGuests} onPreview={onPreview} onSave={save} onClose={onClose}
              onDirty={() => { dirty.current = true; }} />}
      </PopoverContent>
    </Popover>
  );
}

/** Joining is the main action once a call exists. */
function CallLink({ event }: { event: CalendarEvent }) {
  const { t } = useMemberLanguage();
  const notify = useNotify();
  const [copied, setCopied] = useState(false);
  const call = videoCall(event);
  if (!call) return null;
  return (
    <span className="flex min-w-0 items-center gap-1">
      <Button asChild size="sm" className="h-7 min-w-0 px-2.5 text-[13px]">
        <a href={call.url} target="_blank" rel="noreferrer"><span className="truncate">{t("Join {service}", { service: t(call.name) })}</span></a>
      </Button>
      <MemberIconButton
        size="icon-xs"
        icon={copied ? IconCheck : IconCopy}
        label={copied ? "Copied" : "Copy meeting link"}
        onClick={() => {
          navigator.clipboard.writeText(call.url).then(() => setCopied(true), () =>
            notify(t("Could not copy the link"), t("Try again."), { variant: "error" }));
        }}
      />
    </span>
  );
}

function GoogleLink({ event }: { event?: CalendarEvent }) {
  const { t } = useMemberLanguage();
  if (!event?.htmlLink?.startsWith("https://")) return null;
  const label = t("Open in Google Calendar");
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button asChild size="icon-sm" variant="ghost">
          <a href={event.htmlLink} target="_blank" rel="noreferrer" aria-label={label}><IconExternalLink aria-hidden="true" /></a>
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

function EventDetails({ event, people, language, busy, onRespond }: {
  event: CalendarEvent;
  people: CalendarPeople;
  language: "en" | "nb";
  busy: boolean;
  onRespond: (response: CalendarResponse) => void;
}) {
  const { t } = useMemberLanguage();
  const locale = language === "nb" ? "nb-NO" : "en-GB";
  const start = localDate(new Date(event.start.dateTime ?? event.start.date + "T12:00"));
  const end = localDate(new Date(event.end.dateTime ?? offsetDay(event.end.date!, -1) + "T12:00"));
  const from = dayLabel(start.slice(0, 10), locale);
  const to = dayLabel(end.slice(0, 10), locale);
  const when = event.start.dateTime
    ? `${from}, ${start.slice(11)} – ${from === to ? "" : to + ", "}${end.slice(11)}`
    : from === to ? from : `${from} – ${to}`;
  // The guest list already marks an organizer who takes part.
  const organizer = event.organizer && !event.organizer.self && !visibleGuests(event).some((guest) => guest.organizer)
    ? guestPerson(event.organizer, people).name : undefined;
  return (
    <div className="space-y-2 leading-7">
      <div className="flex items-start justify-between gap-2">
        <h2 className="min-w-0 py-0.5 pl-1 text-base leading-6 font-semibold wrap-anywhere">{event.summary || t("Untitled")}</h2>
        <GoogleLink event={event} />
      </div>
      <Row icon={IconClock}>{when}</Row>
      {(videoCall(event) || meetPending(event)) && (
        <Row icon={IconVideo}>{videoCall(event) ? <CallLink event={event} /> : t("Google is creating the Meet link.")}</Row>
      )}
      {event.location && <Row icon={IconMapPin}><p className="py-1 leading-5 wrap-anywhere">{event.location}</p></Row>}
      {event.description?.trim() && (
        <Row icon={IconAlignLeft}><div className="max-h-40 overflow-y-auto py-1 leading-5"><CalendarDescription value={event.description} /></div></Row>
      )}
      {(organizer || !!event.attendees?.length) && (
        <Row icon={IconUsers}>
          {organizer && <p className="truncate text-muted-foreground">{t("Organized by {name}", { name: organizer })}</p>}
          <CalendarGuests event={event} people={people} />
        </Row>
      )}
      <CalendarResponseBar event={event} sending={busy} onRespond={onRespond} />
    </div>
  );
}

function EventForm({ at, event, people, busy, knownGuests, onDirty, onPreview, onSave, onClose }: {
  at: NewEventAt;
  event?: CalendarEvent;
  people: CalendarPeople;
  busy: boolean;
  knownGuests: string[];
  onDirty: () => void;
  onPreview: (event: CalendarEvent) => void;
  onSave: (change: CalendarChange) => Promise<void>;
  onClose: () => void;
}) {
  const { t, language } = useMemberLanguage();
  const locale = language === "nb" ? "nb-NO" : "en-GB";
  const notify = useNotify();
  const [deleting, setDeleting] = useState(false);
  const [title, setTitle] = useState(event?.summary ?? "");
  const [allDay, setAllDay] = useState(event ? Boolean(event.start.date) : at.allDay === true);
  const [times, setTimes] = useState(() => initialTimes(at, event));
  const [endDateShown, setEndDateShown] = useState(false);
  const call = event && videoCall(event);
  const hadMeet = !!call?.meet || (!!event && meetPending(event));
  const [meet, setMeet] = useState(hadMeet);
  const invited = guestsOf(event);
  const invitedEmails = invited.map((guest) => guest.email!.toLowerCase());
  const [guests, setGuests] = useState(invitedEmails);
  const [guestText, setGuestText] = useState("");
  const guestInput = useRef<HTMLInputElement>(null);
  const isNew = !event;

  useEffect(() => {
    if (!isNew) return;
    const { startDate, startTime, endDate, endTime } = times;
    const start = Date.parse(`${startDate}T${allDay ? "00:00" : startTime}`);
    const end = Date.parse(`${allDay ? offsetDay(endDate, 1) : endDate}T${allDay ? "00:00" : endTime}`);
    if (!(end > start)) return;
    onPreview({
      id: "draft", etag: "", summary: title.trim() || t("New event"),
      start: allDay ? { date: startDate } : { dateTime: new Date(start).toISOString() },
      end: allDay ? { date: offsetDay(endDate, 1) } : { dateTime: new Date(end).toISOString() },
    });
  }, [allDay, isNew, onPreview, t, times, title]);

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
      <div className="space-y-3 p-1">
        <div className="space-y-1">
          <h2 className="text-sm font-medium">{t("Delete this event?")}</h2>
          <p className="text-muted-foreground wrap-anywhere">{event?.summary || t("Untitled")}</p>
          {event?.recurringEventId && <p className="text-xs text-muted-foreground">{t("This occurrence only")}</p>}
          {invited.length > 0 && <p className="text-xs text-muted-foreground">{t("Google will tell guests that it is cancelled.")}</p>}
        </div>
        <div className="flex justify-end gap-2">
          <Button autoFocus size="sm" variant="outline" disabled={busy} onClick={() => setDeleting(false)}>{t("Cancel")}</Button>
          <Button size="sm" variant="destructive" disabled={busy} onClick={() => void onSave({ operation: "delete" })}>{t("Delete event")}</Button>
        </div>
      </div>
    );

  const change = (update: (current: Times) => Times) => { onDirty(); setTimes(update); };
  const sameDay = times.startDate === times.endDate;
  const date = (label: string, value: string, set: (value: string) => void) => (
    <DatePicker label={t(label)} value={value} locale={locale} text={t} clearable={false} disabled={busy}
      format={(day) => dayLabel(day, locale)} className="h-7 min-h-7 px-1.5 text-[13px] first-letter:uppercase"
      onChange={(next) => { if (next) set(next); }} />
  );
  const time = (label: string, value: string, set: (value: string) => void) => (
    <Input type="time" required aria-label={t(label)} value={value} onChange={(e) => set(e.target.value)}
      className={cn(field, "w-auto tabular-nums [&::-webkit-calendar-picker-indicator]:hidden")} />
  );
  return (
    <form
      className="flex flex-col"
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
          summary: title,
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
      <fieldset disabled={busy} className="flex min-w-0 flex-col gap-1.5">
        <Input
          autoFocus
          required
          maxLength={1024}
          aria-label={t("Title")}
          placeholder={t("Add title")}
          autoComplete="off"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className={cn(field, "mb-0.5 h-9 text-base font-semibold placeholder:font-medium md:text-base")}
        />
        <Row icon={IconClock}>
          <div className="flex flex-wrap items-center gap-x-0.5">
            {date("Start date", times.startDate, (startDate) => change((current) => moveStart(current, { startDate })))}
            {!allDay && time("Start time", times.startTime, (startTime) => change((current) => moveStart(current, { startTime })))}
            <span aria-hidden="true" className="text-muted-foreground">–</span>
            {(allDay || endDateShown || !sameDay) &&
              <span data-end-date="">{date("End date", times.endDate, (endDate) => change((current) => ({ ...current, endDate })))}</span>}
            {!allDay && time("End time", times.endTime, (endTime) => change((current) => moveEndTime(current, endTime)))}
          </div>
          <div className="flex h-7 items-center justify-between gap-2 pl-1.5">
            <label className="flex items-center gap-2">
              <Checkbox checked={allDay} onCheckedChange={(value) => { onDirty(); setAllDay(value === true); }} />
              {t("All day")}
            </label>
            {!allDay && !endDateShown && sameDay && (
              <Button type="button" variant="ghost" size="xs" className="font-normal text-muted-foreground" onClick={(e) => {
                const row = e.currentTarget.closest("form");
                setEndDateShown(true);
                requestAnimationFrame(() => row?.querySelector<HTMLElement>("[data-end-date] button")?.focus());
              }}>
                {t("Ends another day")}
              </Button>
            )}
          </div>
        </Row>
        <Row icon={IconVideo}>
          <div className="flex min-h-7 items-center justify-between gap-2 pl-1.5">
            {call && (meet || !call.meet) ? <span className="-ml-1.5 min-w-0"><CallLink event={event} /></span>
              : <span id="calendar-meet">{t("Google Meet")}{meet && event && meetPending(event) && <span className="block text-xs text-muted-foreground">{t("Google is creating the Meet link.")}</span>}</span>}
            {(!call || call.meet) && (
              <Switch aria-label={t("Google Meet video call")} checked={meet} onCheckedChange={(value) => { onDirty(); setMeet(value); }} />
            )}
          </div>
        </Row>
        <Row icon={IconUsers}>
          {guests.length > 0 && (
            <ul aria-label={t("Guests")} className="max-h-28 overflow-y-auto">
              {guests.map((email) => {
                const guest = invited.find((item) => item.email!.toLowerCase() === email) ?? { email };
                const person = guestPerson(guest, people);
                const answer = answers[guest.responseStatus ?? ""];
                return (
                  <li key={email} className="group/guest flex h-8 items-center gap-2 rounded-md pl-1.5 hover:bg-muted">
                    <span aria-hidden="true"><MemberAvatar member={person} /></span>
                    <span className="min-w-0 flex-1 truncate" title={email}>{person.name}</span>
                    {answer && <span className="text-xs text-muted-foreground">{t(answer)}</span>}
                    <MemberIconButton icon={IconX} size="icon-xs" label="Remove {name}" values={{ name: email }} className="text-muted-foreground" onClick={() => {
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
            className={cn(field, "[&::-webkit-calendar-picker-indicator]:hidden!")}
            onChange={(e) => setGuestText(e.target.value)}
            onKeyDown={(e) => {
              if (!guestText.trim() || e.metaKey || e.ctrlKey || e.nativeEvent.isComposing || (e.key !== "Enter" && e.key !== ",")) return;
              e.preventDefault();
              addGuests();
            }}
          />
          <datalist id="calendar-known-guests">
            {knownGuests.filter((email) => !guests.includes(email)).map((email) => <option key={email} value={email} />)}
          </datalist>
          {(guests.length > 0 || invited.length > 0) && (
            <p className="pt-0.5 pl-1.5 text-xs text-muted-foreground">{t(event ? "Google emails guests about your changes." : "Google emails guests an invitation.")}</p>
          )}
        </Row>
        <Row icon={IconMapPin}>
          <Input name="location" maxLength={1024} aria-label={t("Location")} placeholder={t("Add location")} autoComplete="off" defaultValue={event?.location} className={field} />
        </Row>
        <Row icon={IconAlignLeft}>
          <Textarea name="description" maxLength={8192} rows={1} aria-label={t("Description")} placeholder={t("Add description")} defaultValue={event?.description}
            className={cn(field, "h-auto max-h-32 min-h-7 resize-none py-1 leading-5")} />
        </Row>
      </fieldset>
      <div className="mt-2.5 flex items-center gap-1">
        {event && <MemberIconButton icon={IconTrash} label="Delete event" className="text-muted-foreground hover:text-destructive" disabled={busy} onClick={() => setDeleting(true)} />}
        <GoogleLink event={event} />
        {event?.recurringEventId && <span className="min-w-0 text-xs text-muted-foreground">{t("This occurrence only")}</span>}
        <Button type="button" size="sm" variant="ghost" className="ml-auto" disabled={busy} onClick={onClose}>{t("Cancel")}</Button>
        <Button type="submit" size="sm" disabled={busy}>{t(event ? "Save" : "Create event")}</Button>
      </div>
    </form>
  );
}
