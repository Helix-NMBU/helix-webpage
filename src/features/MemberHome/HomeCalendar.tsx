import { useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { IconChevronLeft, IconChevronRight } from "@tabler/icons-react";
import {
  Calendar, CalendarDay, CalendarGrid, CalendarHeading, CalendarWeekday, CalendarWeekdays, CalendarWeeks,
} from "@ui-sdk/react/calendar";
import { Button } from "@libs/components/ui/button";
import { Card } from "@libs/components/ui/card";
import { cn } from "@libs/lib/utils";
import { calendarRequest, localDate, offsetDay, type CalendarEvent } from "../MemberPlatform/calendar-api";
import { HomeRowsSkeleton } from "../MemberPlatform/LoadingSkeletons";
import { MemberIconButton } from "../MemberPlatform/MemberIconButton";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { eventsOn, HOME_EVENTS, monthGridStart, upcomingEvents } from "./home-model";
import { HomeTitleLink } from "./HomeTitleLink";
import { useHomeSource } from "./useHomeSource";

export type CalendarTask = { id: string; title: string; detail: string; to: string; deadline: string };
const MAX_MARKS = 3;

// The calendar service answers for at most 50 days at a time.
const LOADED_DAYS = 49;

function loadDays(first: string) {
  const owner = { current: null as string | null };
  const query = new URLSearchParams({ start: midnight(first).toISOString(), end: midnight(offsetDay(first, LOADED_DAYS)).toISOString() }).toString();
  return () => calendarRequest(owner, query);
}
const midnight = (day: string) => new Date(day + "T00:00");

/** A square month with its agenda beside it in one panel. The agenda shows what is next until the member selects a day. */
export function HomeCalendar({ tasks, className }: { tasks: CalendarTask[]; className?: string }) {
  const { t, language } = useMemberLanguage();
  const locale = language === "nb" ? "nb-NO" : "en-GB";
  const now = new Date();
  const today = localDate(now).slice(0, 10);
  const currentMonth = today.slice(0, 7);
  const [month, setMonth] = useState(currentMonth);
  const [picked, setPicked] = useState<string | null>(null);
  const first = monthGridStart(month);
  const last = offsetDay(first, 41);
  const selected = picked && picked >= first && picked <= last ? picked : null;

  const next = useHomeSource("calendar", useMemo(() => loadDays(monthGridStart(currentMonth)), [currentMonth]), "Could not sync calendar");
  const other = useHomeSource("calendar-month", useMemo(() => month === currentMonth ? null : loadDays(monthGridStart(month)), [month, currentMonth]), "Could not sync calendar");
  const shown = month === currentMonth ? next : other;
  // Late in a month, or in a quiet one, look further ahead to fill the list.
  const countUpcoming = (days: ReturnType<typeof upcomingEvents>) => days.reduce((sum, day) => sum + day.events.length, 0);
  const short = next.data?.connected === true && countUpcoming(upcomingEvents(next.data.events ?? [], now)) < HOME_EVENTS;
  const later = useHomeSource("calendar-later", useMemo(() => short ? loadDays(offsetDay(monthGridStart(currentMonth), LOADED_DAYS)) : null, [short, currentMonth]), "Could not sync calendar");
  const monthEvents = shown.data?.events ?? [];

  const turn = (delta: number) => {
    const date = new Date(month + "-01T12:00");
    date.setMonth(date.getMonth() + delta);
    setMonth(localDate(date).slice(0, 7));
    setPicked(null);
  };
  const reset = () => { setMonth(currentMonth); setPicked(null); };
  const dayLabel = (day: string, weekday: "short" | "long") => day === today ? t("Today") : day === offsetDay(today, 1) ? t("Tomorrow")
    : new Date(day + "T12:00").toLocaleDateString(locale, { weekday, day: "numeric", month: weekday });

  const source = selected ? shown : next.data?.connected && short && !later.data ? later : next;
  const events = selected ? eventsOn(monthEvents, selected).map(event => ({ day: selected, event }))
    : upcomingEvents([...next.data?.events ?? [], ...later.data?.events ?? []], now).flatMap(({ day, events }) => events.map(event => ({ day, event })));
  const due = selected ? tasks.filter(task => task.deadline === selected) : [];
  const time = (event: CalendarEvent) => event.start.dateTime && event.end.dateTime
    ? [event.start.dateTime, event.end.dateTime].map(value => new Date(value).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })).join("–")
    : t("All day");

  return (
    <section aria-label={t("Calendar")} className={cn("min-h-0 min-w-0", className)}>
      <Card size="sm" className="h-full gap-0 py-0 lg:grid lg:min-h-58 lg:grid-cols-[17rem_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]">
        <Calendar
          className="flex min-h-0 flex-1 flex-col px-3 pt-2 pb-1.5"
          locale={locale}
          weekStartsOn={1}
          deselectable
          weekdayFormat="short"
          value={selected}
          month={month}
          onMonthChange={setMonth}
          onValueChange={day => setPicked(typeof day === "string" ? day : null)}
        >
          <header className="flex h-8 shrink-0 items-center pl-1">
            <CalendarHeading className="mr-auto text-sm font-medium first-letter:uppercase" />
            {(month !== currentMonth || selected) && <Button variant="ghost" size="sm" className="font-normal text-muted-foreground" onClick={reset}>{t("Today")}</Button>}
            <MemberIconButton icon={IconChevronLeft} label="Previous month" onClick={() => turn(-1)} />
            <MemberIconButton icon={IconChevronRight} label="Next month" onClick={() => turn(1)} />
          </header>
          <CalendarGrid className="w-full flex-1 table-fixed border-collapse text-sm">
            <CalendarWeekdays>
              {index => <CalendarWeekday index={index} className="h-6 text-xs font-normal text-muted-foreground" />}
            </CalendarWeekdays>
            <CalendarWeeks>
              {cell => {
                const eventCount = eventsOn(monthEvents, cell.date).length;
                const taskCount = tasks.filter(task => task.deadline === cell.date).length;
                const marks = [...Array<string>(eventCount).fill("event"), ...Array<string>(taskCount).fill("task")];
                const label = [
                  new Date(cell.date + "T12:00").toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long", year: "numeric" }),
                  ...(eventCount ? [t("Events: {count}", { count: eventCount })] : []),
                  ...(taskCount ? [t("Tasks due: {count}", { count: taskCount })] : []),
                ].join(", ");
                return (
                  <CalendarDay
                    value={cell.date}
                    aria-label={label}
                    className="group h-[1.875rem] cursor-pointer px-0.5 py-px align-middle outline-none data-outside:text-muted-foreground"
                  >
                    <span className="flex h-full min-h-[1.875rem] flex-col items-center justify-center rounded-lg transition-colors group-hover:bg-muted/70 group-focus-visible:ring-2 group-focus-visible:ring-ring group-data-[selected]:bg-sidebar-primary/10">
                      <span className="grid size-6 place-items-center rounded-full tabular-nums group-data-today:bg-primary group-data-today:text-primary-foreground">{Number(cell.date.slice(8))}</span>
                        <span aria-hidden="true" className="flex h-1.5 items-center gap-0.5">
                          {marks.slice(0, MAX_MARKS).map((mark, index) => (
                            <span key={index} className={cn("size-1.5 rounded-full", mark === "event" ? "bg-sidebar-primary" : "ring-1 ring-muted-foreground ring-inset")} />
                          ))}
                        </span>
                      </span>
                  </CalendarDay>
                );
              }}
            </CalendarWeeks>
          </CalendarGrid>
        </Calendar>
        {/* The month alone sets the height. A longer agenda scrolls. */}
        <div className="flex min-h-40 min-w-0 flex-col border-t lg:min-h-0 lg:contain-size lg:border-t-0 lg:border-l">
          <h2 id="home-events" className="mt-2 mb-1 flex h-8 shrink-0 items-center px-4 font-medium" aria-live="polite">
            <HomeTitleLink to="/calendar">{selected ? dayLabel(selected, "long") : t("Upcoming events")}</HomeTitleLink>
          </h2>
          <div role="group" aria-labelledby="home-events" tabIndex={0} className="min-h-0 flex-1 overflow-y-auto rounded-lg px-2 pb-2 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset">
            {(events.length > 0 || due.length > 0) && <ul>
              {events.map(({ day, event }) => (
                <AgendaRow key={event.id} when={selected ? time(event) : dayLabel(day, "short")} detail={selected ? undefined : time(event)} bar="bg-sidebar-primary">
                  <span className="block min-w-0 truncate" title={event.summary}>{event.summary || t("Untitled event")}</span>
                  {event.location && <span className="block truncate text-xs text-muted-foreground lg:max-w-[45%] lg:shrink-0" title={event.location}>{event.location}</span>}
                </AgendaRow>
              ))}
              {due.map(task => (
                <AgendaRow key={task.id} when={t("Task due")} bar="bg-muted-foreground/40">
                  <Link to={task.to} className="block min-w-0 truncate rounded-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring" title={task.title}>{task.title}</Link>
                  <span className="block truncate text-xs text-muted-foreground lg:max-w-[45%] lg:shrink-0">{task.detail}</span>
                </AgendaRow>
              ))}
            </ul>}
            <div className="px-2 py-1.5 empty:hidden">
              {source.loading ? !events.length && !due.length && <HomeRowsSkeleton label="Loading events" />
                : !source.data ? <Button variant="outline" size="sm" className="font-normal" onClick={source.reload}>{t("Try again")}</Button>
                : !source.data.connected ? (
                  <div className="space-y-3">
                    <p className="text-muted-foreground">{t("Connect your Google calendar to see your events here.")}</p>
                    <Button asChild variant="outline" size="sm" className="font-normal"><Link to="/calendar">{t("Set up calendar")}</Link></Button>
                  </div>
                ) : !events.length && !due.length && <p className="text-muted-foreground">{t(selected ? "Nothing planned this day." : "No upcoming events.")}</p>}
            </div>
          </div>
        </div>
      </Card>
    </section>
  );
}

function AgendaRow({ when, detail, bar, children }: { when: string; detail?: string; bar: string; children: ReactNode }) {
  return (
    <li className="flex items-stretch gap-3 px-2 py-1.5 lg:py-1">
      <span className="w-24 shrink-0 text-xs leading-5 tabular-nums lg:flex lg:w-44">
        <span className="block truncate first-letter:uppercase lg:w-22 lg:shrink-0">{when}</span>
        {detail && <span className="block truncate text-muted-foreground">{detail}</span>}
      </span>
      <span aria-hidden="true" className={cn("w-0.5 shrink-0 rounded-full", bar)} />
      <span className="min-w-0 flex-1 leading-5 lg:flex lg:items-baseline lg:justify-between lg:gap-4">{children}</span>
    </li>
  );
}
