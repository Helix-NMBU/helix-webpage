import type { CalendarPerson } from "./calendar-person";
import { memberFeatureRequest } from "./member-access-api";
import { isLocalMemberMode, localMemberSignedIn } from "./local-mode";

type When = { date: string; dateTime?: never } | { dateTime: string; date?: never };
export type CalendarResponse = "accepted" | "tentative" | "declined";
export type CalendarGuest = {
  email?: string;
  displayName?: string;
  self?: boolean;
  organizer?: boolean;
  optional?: boolean;
  resource?: boolean;
  responseStatus?: string;
};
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
  organizer?: { self?: boolean; email?: string; displayName?: string };
  attendees?: CalendarGuest[];
  /** Google left some guests out of a very large list. */
  attendeesOmitted?: boolean;
  guestsCanSeeOtherGuests?: boolean;
  conferenceData?: {
    createRequest?: { status?: { statusCode?: string } };
    entryPoints?: { entryPointType?: string; uri?: string }[];
    conferenceSolution?: { name?: string };
  };
  eventType?: string;
  locked?: boolean;
};
export type CalendarChange = {
  operation: "create" | "update" | "delete" | "respond" | "disconnect";
  response?: CalendarResponse;
  id?: string;
  etag?: string;
  summary?: string;
  location?: string;
  description?: string;
  start?: string;
  end?: string;
  allDay?: boolean;
  /** Email addresses. Leave out to keep the guests as they are. */
  guests?: string[];
  /** Add or remove Google Meet. Leave out to keep the call as it is. */
  meet?: boolean;
};
type Result = { connected?: boolean; events?: CalendarEvent[]; people?: Record<string, CalendarPerson>; event?: CalendarEvent; url?: string; error?: string };
export function localDate(value: Date) {
  return new Date(value.getTime() - value.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
/** The link to join a call, from Google Meet or another service connected to Google Calendar. */
export function videoCall(event: CalendarEvent) {
  const isMeet = (url?: string) => url?.startsWith("https://meet.google.com/") === true;
  const entry = event.conferenceData?.entryPoints?.find(
    ({ entryPointType, uri }) => entryPointType === "video" && uri?.startsWith("https://"),
  );
  const url = isMeet(event.hangoutLink) ? event.hangoutLink : entry?.uri;
  if (!url) return;
  const meet = isMeet(url);
  return { url, meet, name: meet ? "Google Meet" : (event.conferenceData?.conferenceSolution?.name ?? "video call") };
}
/** Google is still making the Meet link. */
export function meetPending(event: CalendarEvent) {
  return !videoCall(event) && event.conferenceData?.createRequest?.status?.statusCode === "pending";
}
/** People the organizer invited, without the organizer and booked rooms. */
export function guestsOf(event?: CalendarEvent) {
  return (event?.attendees ?? []).filter(({ email, self, organizer, resource }) => email && !self && !organizer && !resource);
}
/** The member's own answer, when they are invited. */
export function ownResponse(event: CalendarEvent) {
  const own = event.attendees?.find(({ self }) => self);
  return own && (own.responseStatus ?? "needsAction");
}
export function withResponse(event: CalendarEvent, response: CalendarResponse): CalendarEvent {
  return {
    ...event,
    attendees: event.attendees?.map((guest) => (guest.self ? { ...guest, responseStatus: response } : guest)),
  };
}
export function readGuests(text: string) {
  const emails = text.split(/[\s,;]+/).map((part) => part.replace(/^<|>$/g, "").toLowerCase()).filter(Boolean);
  return { emails, valid: emails.every((email) => /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/.test(email)) };
}
/** Start at the next full hour today, and at 09:00 on other days. */
export function defaultStart(day: string, now = new Date()) {
  if (day !== localDate(now).slice(0, 10)) return day + "T09:00";
  return day + "T" + String(Math.min(now.getHours() + 1, 23)).padStart(2, "0") + ":00";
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
  let event: CalendarEvent | undefined;
  if (change) {
    const index = events.findIndex((event) => event.id === change.id);
    if (change.id && events[index]?.etag !== change.etag)
      throw new CalendarError("Event changed. Refresh and try again.", 409);
    const previous = events[index];
    if (change.operation === "respond" && change.response) {
      event = { ...withResponse(previous, change.response), etag: crypto.randomUUID() };
      events[index] = event;
      localStorage.setItem(key, JSON.stringify(events));
      return { connected: true, events, event };
    }
    if (index !== -1) events.splice(index, 1);
    if (change.operation !== "delete") {
      const when = (value: string) => (change.allDay ? { date: value } : { dateTime: value });
      const guests = new Map((previous?.attendees ?? []).map((guest) => [guest.email, guest]));
      event = {
        id: change.id ?? crypto.randomUUID(),
        etag: crypto.randomUUID(),
        organizer: { self: true },
        summary: change.summary,
        location: change.location,
        description: change.description,
        start: when(change.start!),
        end: when(change.end!),
        attendees: change.guests
          ? change.guests.map((email) => guests.get(email) ?? { email, responseStatus: "needsAction" })
          : previous?.attendees,
        hangoutLink: change.meet === undefined ? previous?.hangoutLink
          : change.meet ? "https://meet.google.com/abc-defg-hij" : undefined,
      };
      events.push(event);
    }
    localStorage.setItem(key, JSON.stringify(events));
  }
  return { connected: true, events, event };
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
  const connect = query === "connect";
  const response = await memberFeatureRequest("/api/gmail?action=" + (connect ? "calendarConnect" : "calendar&" + query), owner, {
    method: change || connect ? "POST" : "GET",
    headers: { "Content-Type": "application/json" },
    body: change && JSON.stringify(change),
  }, "calendar");
  const body = (await response.json()) as Result;
  if (!response.ok) throw new CalendarError(body.error ?? "Please try again.", response.status);
  return body;
}
