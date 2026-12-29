import { localDate, occursOn, offsetDay, type CalendarEvent } from "./calendar-api";

export const DAY_MINUTES = 24 * 60;
/** Shorter events are drawn this long, so their title stays readable. */
const SHORTEST = 30;

/** The Monday of the week that holds a day. */
export function weekStart(day: string) {
  return offsetDay(day, -((new Date(day + "T12:00").getDay() + 6) % 7));
}

/** ISO week number, as used in Norway. The week belongs to the year of its Thursday. */
export function weekNumber(day: string) {
  const thursday = offsetDay(weekStart(day), 3);
  const firstDay = Date.parse(thursday.slice(0, 4) + "-01-01");
  return Math.floor((Date.parse(thursday) - firstDay) / 86_400_000 / 7) + 1;
}

export function weekLabel(first: string, locale: string) {
  const last = offsetDay(first, 6);
  const text = (day: string, options: Intl.DateTimeFormatOptions) => new Date(day + "T12:00").toLocaleDateString(locale, options);
  if (first.slice(0, 7) === last.slice(0, 7))
    return `${text(first, { day: "numeric" })} – ${text(last, { day: "numeric", month: "long", year: "numeric" })}`;
  const year = first.slice(0, 4) === last.slice(0, 4) ? undefined : "numeric";
  return `${text(first, { day: "numeric", month: "short", year })} – ${text(last, { day: "numeric", month: "short", year: "numeric" })}`;
}

/** All-day events, and timed ones that last a day or longer, sit above the hours. */
export function spansDays({ start, end }: CalendarEvent) {
  return !start.dateTime || !end.dateTime || Date.parse(end.dateTime) - Date.parse(start.dateTime) >= DAY_MINUTES * 60_000;
}

export type PlacedEvent = { event: CalendarEvent; start: number; end: number; column: number; columns: number };

/** Places one day's timed events in minutes from midnight. Events that overlap share the width. */
export function placeEvents(events: CalendarEvent[], day: string): PlacedEvent[] {
  // Wall-clock minutes keep events beside their hour label when the clocks change.
  const minutes = (value: string, outside: number) => {
    const local = localDate(new Date(value));
    return local.startsWith(day) ? Number(local.slice(11, 13)) * 60 + Number(local.slice(14, 16)) : outside;
  };
  const placed = events
    .filter((event) => !spansDays(event) && occursOn(event, day))
    .map((event) => {
      const start = Math.min(minutes(event.start.dateTime!, 0), DAY_MINUTES - SHORTEST);
      const end = Math.max(minutes(event.end.dateTime!, DAY_MINUTES), start + SHORTEST);
      return { event, start, end, column: 0, columns: 1 };
    })
    .sort((a, b) => a.start - b.start || b.end - a.end || a.event.id.localeCompare(b.event.id));

  let group: PlacedEvent[] = [];
  let columnEnds: number[] = [];
  const close = () => {
    for (const item of group) item.columns = columnEnds.length;
    group = [];
    columnEnds = [];
  };
  for (const item of placed) {
    if (columnEnds.every((end) => end <= item.start)) close();
    const free = columnEnds.findIndex((end) => end <= item.start);
    item.column = free === -1 ? columnEnds.length : free;
    columnEnds[item.column] = item.end;
    group.push(item);
  }
  close();
  return placed;
}
