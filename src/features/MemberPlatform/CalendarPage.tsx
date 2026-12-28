import { CalendarSkeleton, TextSkeleton } from "./LoadingSkeletons";
import { useCallback, useEffect, useRef, useState } from "react";
import { CvRequestError } from "../MemberCV/repository";
import { useSearchParams } from "react-router-dom";
import { IconChevronLeft, IconChevronRight, IconRefresh } from "@tabler/icons-react";
import {
  Calendar,
  CalendarDay,
  CalendarGrid,
  CalendarHeading,
  CalendarWeekday,
  CalendarWeekdays,
  CalendarWeeks,
} from "@ui-sdk/react/calendar";
import { Button } from "@libs/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@libs/components/ui/tabs";
import { cn } from "@libs/lib/utils";
import { MemberIconButton } from "./MemberIconButton";
import { useMemberLanguage } from "./MemberLanguage";
import { recordAppVisit } from "./app-usage";
import { useMemberAccount } from "./MemberAccountContext";
import { useNotify } from "./MemberNotifications";
import { CalendarEventPopover } from "./CalendarEventPopover";
import { CalendarGuestStack, type CalendarPeople } from "./CalendarGuests";
import { CalendarWeek, draftClass, draftProps, isDraft, replyClass, replyLabel, type NewEventAt } from "./CalendarWeek";
import { weekLabel, weekNumber, weekStart } from "./calendar-week";
import {
  calendarRequest,
  CalendarError,
  guestsOf,
  localDate,
  occursOn,
  offsetDay,
  videoCall,
  type CalendarEvent,
} from "./calendar-api";
import { monthGridStart } from "../MemberHome/home-model";

function today() {
  return localDate(new Date()).slice(0, 10);
}
function time(event: CalendarEvent, allDay: string) {
  if (!event.start.dateTime || !event.end.dateTime) return allDay;
  return [event.start.dateTime, event.end.dateTime]
    .map((value) => localDate(new Date(value)).slice(11))
    .join(" – ");
}

/** The start time, on the first day of a timed event. */
function startsOn(event: CalendarEvent, day: string) {
  const start = event.start.dateTime && localDate(new Date(event.start.dateTime));
  return start && start.startsWith(day) ? start.slice(11) : undefined;
}

type Editor = NewEventAt & { event?: CalendarEvent; anchor: HTMLElement; returnFocus?: HTMLElement | null };

export default function CalendarPage() {
  const notify = useNotify();
  const { language, t } = useMemberLanguage();
  const [params, setParams] = useSearchParams();
  const [day, setDay] = useState(today);
  const [month, setMonth] = useState(() => day.slice(0, 7));
  const [editor, setEditor] = useState<Editor>();
  const [draft, setDraft] = useState<CalendarEvent>();
  const dirty = useRef(false);
  const week = params.get("view") === "week";
  const first = week ? weekStart(day) : monthGridStart(month);
  const shownDays = week ? 7 : 42;
  const [connected, setConnected] = useState<boolean>();
  const [loading, setLoading] = useState(true);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [people, setPeople] = useState<CalendarPeople>({});
  const owner = useRef<string | null>(null);
  const request = useRef(0);
  const email = useMemberAccount()?.email;
  useEffect(() => {
    if (connected && email) recordAppVisit(email, "google-calendar");
  }, [connected, email]);
  const locale = language === "nb" ? "nb-NO" : "en-GB";

  useEffect(() => {
    const failure = params.get("connection");
    if (!failure) return;
    notify(
      t("Could not connect Google Calendar"),
      t(failure === "account" ? "Choose your Helix Google account." : "Try again and allow calendar access."),
      { id: "calendar-connect", variant: "error" },
    );
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.delete("connection");
      return next;
    }, { replace: true });
  }, [notify, params, setParams, t]);

  const load = useCallback(async () => {
    const id = ++request.current;
    setLoading(true);
    const instant = (value: string) => new Date(value + "T00:00").toISOString();
    try {
      const result = await calendarRequest(
        owner,
        new URLSearchParams({
          start: instant(first),
          end: instant(offsetDay(first, shownDays)),
        }).toString(),
      );
      if (id !== request.current) return;
      if (!result.connected) setEditor(undefined);
      setConnected(result.connected);
      setEvents(result.events ?? []);
      setPeople(result.people ?? {});
    } catch (error) {
      if (id !== request.current) return;
      if ((error instanceof CalendarError || error instanceof CvRequestError) && [401, 403].includes(error.status)) {
        setConnected(false);
        setEditor(undefined);
        setEvents([]);
      }
      notify(t("Could not sync calendar"), t(error instanceof Error ? error.message : "Try again."), {
        id: "calendar-sync",
        variant: "error",
      });
    } finally {
      if (id === request.current) setLoading(false);
    }
  }, [first, shownDays, notify, t]);

  useEffect(() => {
    void load();
    const refresh = () => {
      if (!document.hidden) void load();
    };
    window.addEventListener("focus", refresh);
    const timer = window.setInterval(refresh, 60000);
    return () => {
      request.current++;
      window.removeEventListener("focus", refresh);
      window.clearInterval(timer);
    };
  }, [load]);

  async function connect() {
    setLoading(true);
    try {
      const { url } = await calendarRequest(owner, "connect");
      if (url) window.location.assign(url);
      else await load();
    } catch (error) {
      notify(t("Could not connect calendar"), t(error instanceof Error ? error.message : "Try again."), {
        variant: "error",
      });
      setLoading(false);
    }
  }
  function showMonth(next: string) {
    setMonth(next);
    setDay(next === today().slice(0, 7) ? today() : next + "-01");
  }
  /** Selects a day and turns the month only when the day is not on screen. */
  function showDay(next: string) {
    setDay(next);
    if (next < first || next >= offsetDay(first, shownDays)) setMonth(next.slice(0, 7));
  }
  function openEditor(next: Editor) {
    // Never replace an event the member is still typing.
    if (dirty.current) return;
    setDraft(undefined);
    setEditor(next);
  }
  function showView(next: "month" | "week") {
    setMonth(day.slice(0, 7));
    setParams((current) => {
      const updated = new URLSearchParams(current);
      if (next === "week") updated.set("view", next);
      else updated.delete("view");
      return updated;
    }, { replace: true });
  }
  function navigate(delta: number) {
    if (week) return setDay(offsetDay(day, delta * 7));
    const date = new Date(month + "-01T12:00");
    date.setMonth(date.getMonth() + delta);
    showMonth(localDate(date).slice(0, 7));
  }

  if (connected === undefined && loading) return <CalendarSkeleton week={week} />;
  if (!connected)
    return (
      <section className="m-auto max-w-sm space-y-3 py-12 text-center">
        <h1 className="text-lg font-medium">Google Calendar</h1>
        {connected === false && (
          <p className="text-sm text-muted-foreground">
            {t("Connect your Helix account to view and manage events on your primary calendar.")}
          </p>
        )}
        <Button disabled={loading} onClick={connected === false ? connect : load}>
          {t(connected === false ? "Connect Google Calendar" : "Try again")}
        </Button>
      </section>
    );

  // The event being written shows in the calendar, but not yet in the schedule.
  const shownEvents = editor && !editor.event && draft ? [draft, ...events] : events;
  const eventsFor = (date: string, source = events) =>
    source
      .filter((event) => occursOn(event, date))
      .sort((a, b) =>
        a.start.dateTime && b.start.dateTime
          ? Date.parse(a.start.dateTime) - Date.parse(b.start.dateTime)
          : Number(!!a.start.dateTime) - Number(!!b.start.dateTime),
      );
  const agenda = eventsFor(day);
  const knownGuests = [...new Set(events.flatMap((event) => guestsOf(event).map(({ email }) => email!.toLowerCase())))].sort();
  return (
    <section aria-label={t("Calendar")} className="min-w-0 px-1 py-2">
      <Tabs value={week ? "week" : "month"} onValueChange={(next) => showView(next === "week" ? "week" : "month")} className="block">
      <Calendar
        locale={locale}
        weekStartsOn={1}
        fixedWeeks
        weekdayFormat="short"
        value={day}
        month={month}
        onMonthChange={showMonth}
        onValueChange={(next) => {
          if (typeof next === "string") setDay(next);
        }}
      >
        <header className="mb-4 flex flex-wrap items-center gap-1">
          <Button size="sm" variant="outline" className="mr-1" onClick={() => { setDay(today()); setMonth(today().slice(0, 7)); }}>
            {t("Today")}
          </Button>
          <MemberIconButton icon={IconChevronLeft} label={week ? "Previous week" : "Previous month"} onClick={() => navigate(-1)} />
          <MemberIconButton icon={IconChevronRight} label={week ? "Next week" : "Next month"} onClick={() => navigate(1)} />
          {week ? (
            <h2 className="ml-1.5 flex items-baseline gap-2 text-base font-semibold">
              {weekLabel(first, locale)}
              <span className="text-xs font-normal text-muted-foreground">{t("Week {number}", { number: weekNumber(first) })}</span>
            </h2>
          ) : <CalendarHeading className="ml-1.5 text-base font-semibold first-letter:uppercase" />}
          <div className="ml-auto flex items-center gap-1">
            <MemberIconButton
              label="Refresh calendar"
              icon={IconRefresh}
              disabled={loading}
              onClick={load}
            />
            <TabsList aria-label={t("Calendar view")} className="mx-1 group-data-horizontal/tabs:h-8">
              <TabsTrigger value="week" className="min-w-16 px-3 text-[13px]">{t("Week")}</TabsTrigger>
              <TabsTrigger value="month" className="min-w-16 px-3 text-[13px]">{t("Month")}</TabsTrigger>
            </TabsList>
            <Button size="sm" onClick={(e) => openEditor({ day, anchor: e.currentTarget })}>
              {t("New event")}
            </Button>
          </div>
        </header>
        <TabsContent value={week ? "week" : "month"} tabIndex={-1}>
        {week ? (
          <CalendarWeek
            first={first}
            day={day}
            events={shownEvents}
            locale={locale}
            onSelect={setDay}
            onCreate={(at, anchor, returnFocus) => {
              setDay(at.day);
              openEditor({ ...at, anchor, returnFocus });
            }}
            onOpen={(date, event, anchor) => {
              setDay(date);
              openEditor({ day: date, event, anchor });
            }}
          />
        ) : <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1fr)_17rem]">
          <div className="min-w-0 overflow-hidden rounded-xl border">
            <CalendarGrid className="w-full table-fixed border-collapse text-[13px]">
              <CalendarWeekdays>
                {(index) => (
                  <CalendarWeekday
                    index={index}
                    className="h-9 bg-muted/40 text-xs font-medium text-muted-foreground"
                  />
                )}
              </CalendarWeekdays>
              <CalendarWeeks>
                {(cell) => {
                  const items = eventsFor(cell.date, shownEvents).sort((a, b) => Number(isDraft(b)) - Number(isDraft(a)));
                  return (
                    <CalendarDay
                      value={cell.date}
                      onClick={(e) => {
                        // The SDK turns the page for a neighboring month's day, which would move the
                        // day away between the two clicks of a double-click.
                        if (!cell.outside) return;
                        e.preventDefault();
                        setDay(cell.date);
                      }}
                      onDoubleClick={(e) => {
                        setDay(cell.date);
                        openEditor({ day: cell.date, anchor: e.currentTarget });
                      }}
                      onKeyDown={(e) => {
                        if (e.key !== "Enter" || cell.date !== day || e.metaKey || e.ctrlKey || e.altKey) return;
                        e.preventDefault();
                        openEditor({ day: cell.date, anchor: e.currentTarget });
                      }}
                      className="group select-none h-[clamp(5rem,11vh,9rem)] cursor-pointer border-t border-l p-1 align-top outline-none first:border-l-0 hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring data-[selected]:bg-foreground/5 data-outside:text-muted-foreground"
                    >
                      {(state) => (
                        <span className="block space-y-1 overflow-hidden">
                          <span className="grid size-6 place-items-center rounded-full group-data-today:font-bold group-data-today:ring-1 group-data-today:ring-inset group-data-[selected]:bg-foreground group-data-[selected]:text-background">
                            {state.label}
                          </span>
                          {items.slice(0, 2).map((event) => (
                            // Keyboard users open the same event from the schedule.
                            <button
                              type="button"
                              tabIndex={-1}
                              key={event.id}
                              {...draftProps(event)}
                              className={cn(
                                "flex w-full cursor-pointer items-center gap-1 rounded-[5px] px-1.5 py-0.5 text-left text-[11px] font-medium text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring",
                                event.start.date ? "bg-primary/15 hover:bg-primary/25" : "hover:bg-foreground/10",
                                replyClass(event),
                                isDraft(event) && draftClass,
                              )}
                              onClick={(e) => {
                                e.stopPropagation();
                                setDay(cell.date);
                                openEditor({ day: cell.date, event, anchor: e.currentTarget });
                              }}
                              onDoubleClick={(e) => e.stopPropagation()}
                              onKeyDown={(e) => e.stopPropagation()}
                            >
                              {!event.start.date && <span aria-hidden="true" className={cn("h-3 w-[3px] shrink-0 rounded-full", isDraft(event) ? "bg-current" : "bg-primary")} />}
                              <span className="min-w-0 flex-1 truncate">{event.summary || t("Untitled")}</span>
                              {startsOn(event, cell.date) && (
                                <span className={cn("hidden shrink-0 font-normal tabular-nums lg:inline", !isDraft(event) && "text-muted-foreground")}>{startsOn(event, cell.date)}</span>
                              )}
                            </button>
                          ))}
                          {items.length > 2 && (
                            <span className="block px-1.5 text-[11px] text-muted-foreground">{t("+{count} more", { count: items.length - 2 })}</span>
                          )}
                        </span>
                      )}
                    </CalendarDay>
                  );
                }}
              </CalendarWeeks>
            </CalendarGrid>
          </div>
          <aside aria-label={t("Schedule")} className="min-w-0 space-y-3">
            <h2 className="text-sm font-medium first-letter:uppercase">
              {new Date(day + "T12:00").toLocaleDateString(locale, {
                weekday: "long",
                month: "long",
                day: "numeric",
              })}
            </h2>
            <p className="text-xs text-muted-foreground">
              {Intl.DateTimeFormat().resolvedOptions().timeZone}
            </p>
            {!agenda.length && (loading ? (
              <TextSkeleton label="Loading events" lines={2} className="rounded-xl border p-3" />
            ) : (
              <div className="space-y-1 rounded-lg border border-dashed p-5 text-center text-sm text-muted-foreground">
                <p>{t("No events")}</p>
                <p className="text-xs">{t("Double-click a day to add one.")}</p>
              </div>
            ))}
            {agenda.map((event) => {
              const call = videoCall(event);
              return <div key={event.id} className="flex items-center rounded-xl border bg-card text-sm">
              <button
                type="button"
                className="block min-w-0 flex-1 space-y-1 rounded-xl p-3 text-left hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring"
                onClick={(e) => openEditor({ day, event, anchor: e.currentTarget })}
              >
                <span className="flex justify-between gap-2 text-xs tabular-nums text-muted-foreground">
                  <span>{time(event, t("All day"))}</span>
                  {replyLabel(event) && <span>{t(replyLabel(event))}</span>}
                </span>
                <span className={cn("block font-medium wrap-anywhere", replyLabel(event) === "Declined" && "text-muted-foreground line-through")}>{event.summary || t("Untitled")}</span>
                {event.location && (
                  <span className="block truncate text-xs text-muted-foreground">{event.location}</span>
                )}
                <CalendarGuestStack event={event} people={people} />
              </button>
              {call && (
                <Button asChild size="sm" variant="outline" className="mx-2">
                  <a href={call.url} target="_blank" rel="noreferrer" aria-label={t("Join {service} for {event}", { service: t(call.name), event: event.summary || t("Untitled") })}>{t("Join")}</a>
                </Button>
              )}
              </div>;
            })}
          </aside>
        </div>}
        </TabsContent>
      </Calendar>
      </Tabs>
      {editor && (
        <CalendarEventPopover
          key={editor.event?.id ?? `new-${editor.day}-${editor.time}-${editor.allDay}`}
          at={editor}
          event={editor.event}
          people={people}
          anchor={editor.anchor}
          returnFocus={editor.returnFocus}
          dirty={dirty}
          knownGuests={knownGuests}
          onPreview={setDraft}
          onClose={() => setEditor(undefined)}
          onRefresh={() => void load()}
          onRespond={async ({ id, etag }, response) => {
            const { event } = await calendarRequest(owner, "", { operation: "respond", id, etag, response });
            if (event) setEvents((current) => current.map((item) => (item.id === id ? event : item)));
            void load();
            return event;
          }}
          onSave={async (change) => {
            const { event } = await calendarRequest(owner, "", change);
            // Show the result at once. The refresh then brings it in line with Google.
            setEvents((current) => [...current.filter(({ id }) => id !== change.id), ...(event ? [event] : [])]);
            const next =
              change.start && (change.allDay ? change.start : localDate(new Date(change.start)).slice(0, 10));
            if (next) showDay(next);
            void load();
            if (change.meet && event?.conferenceData?.createRequest?.status?.statusCode === "failure")
              notify(t("Could not add Google Meet"), t("The event is saved. Open it to try adding the call again."), { variant: "error" });
          }}
        />
      )}
    </section>
  );
}
