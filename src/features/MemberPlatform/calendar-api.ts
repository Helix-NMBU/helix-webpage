import { memberFetch } from "./performance";
import { memberSessionToken } from "../MemberCV/session";
import { isLocalMemberMode, localMemberSignedIn } from "./local-mode";

type When = { date: string; dateTime?: never } | { dateTime: string; date?: never };
export type CalendarEvent = {
  id: string;
  etag: string;
  summary?: string;
  location?: string;
  description?: string;
  start: When;
  end: When;
  htmlLink?: string;
  hangoutLink?: string;
  recurringEventId?: string;
  organizer?: { self?: boolean };
  eventType?: string;
  locked?: boolean;
};
export type CalendarChange = {
  operation: "create" | "update" | "delete" | "disconnect";
  id?: string;
  etag?: string;
  summary?: string;
  location?: string;
  description?: string;
  start?: string;
  end?: string;
  allDay?: boolean;
};
type Result = { connected?: boolean; events?: CalendarEvent[]; url?: string; error?: string };
export function localDate(value: Date) {
  return new Date(value.getTime() - value.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
export function offsetDay(day: string, count: number) {
  const date = new Date(day + "T12:00");
  date.setDate(date.getDate() + count);
  return localDate(date).slice(0, 10);
}
export function occursOn(event: CalendarEvent, day: string) {
  if (event.start.date && event.end.date) return event.start.date <= day && event.end.date > day;
  return (
    !!event.start.dateTime &&
    !!event.end.dateTime &&
    Date.parse(event.start.dateTime) < Date.parse(offsetDay(day, 1) + "T00:00") &&
    Date.parse(event.end.dateTime) > Date.parse(day + "T00:00")
  );
}

function localCalendar(query: string, change?: CalendarChange): Result {
  const key = "helix-member-local-calendar";
  if (query === "connect") localStorage.removeItem(key + "-off");
  if (change?.operation === "disconnect") localStorage.setItem(key + "-off", "1");
  if (localStorage.getItem(key + "-off")) return { connected: false };
  const events = JSON.parse(localStorage.getItem(key) ?? "[]") as CalendarEvent[];
  if (change) {
    const index = events.findIndex((event) => event.id === change.id);
    if (change.id && events[index]?.etag !== change.etag)
      throw new Error("Event changed. Refresh and try again.");
    if (index !== -1) events.splice(index, 1);
    if (change.operation !== "delete") {
      const when = (value: string) => (change.allDay ? { date: value } : { dateTime: value });
      events.push({
        id: change.id ?? crypto.randomUUID(),
        etag: crypto.randomUUID(),
        organizer: { self: true },
        summary: change.summary,
        location: change.location,
        description: change.description,
        start: when(change.start!),
        end: when(change.end!),
      });
    }
    localStorage.setItem(key, JSON.stringify(events));
  }
  return { connected: true, events };
}

export class CalendarError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}
export async function calendarRequest(
  owner: { current: string | null },
  query: string,
  change?: CalendarChange,
): Promise<Result> {
  if (isLocalMemberMode() && localMemberSignedIn()) return localCalendar(query, change);
  const token = await memberSessionToken(owner);
  const connect = query === "connect";
  const response = await memberFetch("calendar", "/api/gmail?action=" + (connect ? "calendarConnect" : "calendar&" + query), {
    method: change || connect ? "POST" : "GET",
    cache: "no-store",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: change && JSON.stringify(change),
  });
  const body = (await response.json()) as Result;
  if (!response.ok) throw new CalendarError(body.error ?? "Please try again.", response.status);
  return body;
}
