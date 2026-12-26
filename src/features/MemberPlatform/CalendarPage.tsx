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
import { MemberIconButton } from "./MemberIconButton";
import { useMemberLanguage } from "./MemberLanguage";
import { recordAppVisit } from "./app-usage";
import { useMemberAccount } from "./MemberAccountContext";
import { useNotify } from "./MemberNotifications";
import { CalendarEventDialog } from "./CalendarEventDialog";
import {
  calendarRequest,
  CalendarError,
  localDate,
  occursOn,
  offsetDay,
  type CalendarEvent,
} from "./calendar-api";

function today() {
  return localDate(new Date()).slice(0, 10);
}
function time(event: CalendarEvent) {
  if (!event.start.dateTime || !event.end.dateTime) return "All day";
  return [event.start.dateTime, event.end.dateTime]
    .map((value) => localDate(new Date(value)).slice(11))
    .join(" – ");
}

export default function CalendarPage() {
  const notify = useNotify();
  const { language } = useMemberLanguage();
  const [params, setParams] = useSearchParams();
  const [day, setDay] = useState(today);
  const month = day.slice(0, 7);
  const [editor, setEditor] = useState<{ event?: CalendarEvent }>();
  const [connected, setConnected] = useState<boolean>();
  const [loading, setLoading] = useState(true);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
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
      "Could not connect Google Calendar",
      failure === "account" ? "Choose your Helix Google account." : "Try again and allow calendar access.",
      { id: "calendar-connect", variant: "error" },
    );
    setParams({}, { replace: true });
  }, [notify, params, setParams]);

  const load = useCallback(async () => {
    const id = ++request.current;
    setLoading(true);
    const first = month + "-01";
    const start = offsetDay(first, -((new Date(first + "T12:00").getDay() + 6) % 7));
    const instant = (value: string) => new Date(value + "T00:00").toISOString();
    try {
      const result = await calendarRequest(
        owner,
        new URLSearchParams({
          start: instant(start),
          end: instant(offsetDay(start, 42)),
        }).toString(),
      );
      if (id !== request.current) return;
      if (!result.connected) setEditor(undefined);
      setConnected(result.connected);
      setEvents(result.events ?? []);
    } catch (error) {
      if (id !== request.current) return;
      if ((error instanceof CalendarError || error instanceof CvRequestError) && [401, 403].includes(error.status)) {
        setConnected(false);
        setEditor(undefined);
        setEvents([]);
      }
      notify("Could not sync calendar", error instanceof Error ? error.message : "Try again.", {
        id: "calendar-sync",
        variant: "error",
      });
    } finally {
      if (id === request.current) setLoading(false);
    }
  }, [month, notify]);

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
      notify("Could not connect calendar", error instanceof Error ? error.message : "Try again.", {
        variant: "error",
      });
      setLoading(false);
    }
  }
  function navigateMonth(delta: number) {
    const date = new Date(month + "-01T12:00");
    date.setMonth(date.getMonth() + delta);
    setDay(localDate(date).slice(0, 10));
  }

  if (connected === undefined && loading) return <CalendarSkeleton />;
  if (!connected)
    return (
      <section className="m-auto max-w-sm space-y-3 py-12 text-center">
        <h1 className="text-lg font-medium">Google Calendar</h1>
        {connected === false && (
          <p className="text-sm text-muted-foreground">
            Connect your Helix account to view and manage events on your primary calendar.
          </p>
        )}
        <Button disabled={loading} onClick={connected === false ? connect : load}>
          {connected === false ? "Connect Google Calendar" : "Try again"}
        </Button>
      </section>
    );

  const eventsFor = (date: string) =>
    events
      .filter((event) => occursOn(event, date))
      .sort((a, b) =>
        a.start.dateTime && b.start.dateTime
          ? Date.parse(a.start.dateTime) - Date.parse(b.start.dateTime)
          : Number(!!a.start.dateTime) - Number(!!b.start.dateTime),
      );
  const agenda = eventsFor(day);
  return (
    <section aria-label="Calendar" className="min-w-0 px-1 py-2">
      <Calendar
        locale={locale}
        weekStartsOn={1}
        fixedWeeks
        weekdayFormat="short"
        value={day}
        month={month}
        onMonthChange={(next) => setDay(next + "-01")}
        onValueChange={(next) => {
          if (typeof next === "string") setDay(next);
        }}
      >
        <header className="mb-4 flex flex-wrap items-center gap-1">
          <CalendarHeading className="mr-2 min-w-36 text-base font-medium" />
          <MemberIconButton icon={IconChevronLeft} label="Previous month" onClick={() => navigateMonth(-1)} />
          <MemberIconButton icon={IconChevronRight} label="Next month" onClick={() => navigateMonth(1)} />
          <Button size="sm" variant="outline" className="ml-2" onClick={() => setDay(today())}>
            Today
          </Button>
          <MemberIconButton
            className="ml-auto mr-1"
            label="Refresh calendar"
            icon={IconRefresh}
            disabled={loading}
            onClick={load}
          />
          <Button size="sm" onClick={() => setEditor({})}>
            New event
          </Button>
        </header>
        <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1fr)_17rem]">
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
                  const items = eventsFor(cell.date);
                  return (
                    <CalendarDay
                      value={cell.date}
                      className="group h-[clamp(5rem,11vh,9rem)] cursor-pointer border-t border-l p-1 align-top outline-none first:border-l-0 hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring data-[selected]:bg-foreground/5 data-outside:text-muted-foreground"
                    >
                      {(state) => (
                        <span className="block space-y-1 overflow-hidden">
                          <span className="grid size-6 place-items-center rounded-full group-data-today:font-bold group-data-today:ring-1 group-data-today:ring-inset group-data-[selected]:bg-foreground group-data-[selected]:text-background">
                            {state.label}
                          </span>
                          {items.slice(0, 2).map((event) => (
                            <span
                              key={event.id}
                              className="block truncate rounded bg-primary/10 px-1.5 py-0.5 text-left text-[11px] font-medium text-foreground"
                            >
                              {event.summary || "Untitled"}
                            </span>
                          ))}
                          {items.length > 2 && (
                            <span className="text-xs text-muted-foreground">+{items.length - 2} more</span>
                          )}
                        </span>
                      )}
                    </CalendarDay>
                  );
                }}
              </CalendarWeeks>
            </CalendarGrid>
          </div>
          <aside aria-label="Schedule" className="min-w-0 space-y-3">
            <h2 className="text-sm font-medium">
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
              <p className="rounded-lg border border-dashed p-5 text-center text-sm text-muted-foreground">
                No events
              </p>
            ))}
            {agenda.map((event) => (
              <button
                type="button"
                key={event.id}
                className="block w-full space-y-1 rounded-xl border bg-card p-3 text-left text-sm hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => setEditor({ event })}
              >
                <span className="block text-xs tabular-nums text-muted-foreground">{time(event)}</span>
                <span className="block font-medium wrap-anywhere">{event.summary || "Untitled"}</span>
                {event.location && (
                  <span className="block truncate text-xs text-muted-foreground">{event.location}</span>
                )}
              </button>
            ))}
          </aside>
        </div>
      </Calendar>
      {editor && (
        <CalendarEventDialog
          day={day}
          event={editor.event}
          onClose={() => setEditor(undefined)}
          onSave={async (change) => {
            await calendarRequest(owner, "", change);
            const next =
              change.start && (change.allDay ? change.start : localDate(new Date(change.start)).slice(0, 10));
            if (next) setDay(next);
            if (!next || next.startsWith(month)) await load();
          }}
        />
      )}
    </section>
  );
}
