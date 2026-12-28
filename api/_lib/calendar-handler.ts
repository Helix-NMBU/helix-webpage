import { randomUUID } from "node:crypto";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { bearer, MemberCvError, neonCvServices, type WorkspaceIdentity } from "./member-cv-service.js";
import { createGmailConnectionStore } from "./gmail-connection.js";
import { CALENDAR_SCOPE } from "./gmail-connect-handler.js";
import { accessToken } from "./gmail-messages-handler.js";
import { measureStage } from "./performance.js";
import { calendarPeople, type CalendarPeople } from "./calendar-people.js";
import { requireFeatureEnabled } from "./feature-toggles.js";

const endpoint = "https://www.googleapis.com/calendar/v3/calendars/primary/events";
const fields =
  "id,etag,summary,description,location,start,end,htmlLink,hangoutLink,recurringEventId,organizer(self,email,displayName),eventType,locked,guestsCanSeeOtherGuests,attendeesOmitted," +
  "attendees(email,displayName,self,organizer,optional,resource,responseStatus)," +
  "conferenceData(createRequest(status),entryPoints(entryPointType,uri),conferenceSolution(name))";
const responses = ["accepted", "tentative", "declined"];
const MAX_GUESTS = 100;
// Google makes the Meet link shortly after it saves the event.
const MEET_WAITS_MS = [300, 700, 1200];

type Attendee = { email?: string; self?: boolean; organizer?: boolean; resource?: boolean };
type GoogleEvent = {
  id?: string;
  hangoutLink?: string;
  organizer?: Attendee;
  attendees?: Attendee[];
  attendeesOmitted?: boolean;
  conferenceData?: { createRequest?: { status?: { statusCode?: string } } };
};

function guestEmails(value: unknown, own: string) {
  if (value === undefined) return;
  if (
    !Array.isArray(value) ||
    value.length > MAX_GUESTS ||
    value.some((email) => typeof email !== "string" || email.length > 254 || !/^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/.test(email))
  )
    throw new MemberCvError(400, "Check the guest email addresses.");
  return [...new Set(value.map((email: string) => email.toLowerCase()))].filter((email) => email !== own.toLowerCase());
}

/** Changes only the member's own answer. Google replaces the whole list, so every other guest goes back unchanged. */
function answerInvitation({ attendees = [], attendeesOmitted, organizer }: GoogleEvent, responseStatus: string) {
  const own = attendees.find(({ self }) => self);
  if (!own) throw new MemberCvError(400, "You are not on the guest list for this event.");
  const answered = { ...own, responseStatus };
  if (!attendeesOmitted) return { attendees: attendees.map((guest) => (guest === own ? answered : guest)) };
  // Google left guests out. An attendee can still send only their own answer.
  if (organizer?.self) throw new MemberCvError(400, "This guest list is too large. Respond in Google Calendar.");
  return { attendeesOmitted, attendees: [answered] };
}

/** Google replaces the whole list, so keep each remaining guest's answer and any booked rooms. */
function mergeGuests(current: Attendee[], guests: string[]) {
  const wanted = new Set(guests);
  const kept = current.filter(
    ({ self, organizer, resource, email }) => self || organizer || resource || wanted.has(email?.toLowerCase() ?? ""),
  );
  const present = new Set(kept.map(({ email }) => email?.toLowerCase()));
  return [...kept, ...guests.filter((email) => !present.has(email)).map((email) => ({ email }))];
}
function date(value: unknown, allDay = false) {
  const pattern = allDay ? /^\d{4}-\d\d-\d\d$/ : /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/;
  if (
    typeof value !== "string" ||
    !pattern.test(value) ||
    !Number.isFinite(Date.parse(value)) ||
    !new Date(value).toISOString().startsWith(value)
  )
    throw new MemberCvError(400, "Choose a valid date.");
  return value;
}

function eventBody(body: Record<string, unknown>, update: boolean) {
  const allDay = body.allDay === true;
  const start = date(body.start, allDay);
  const end = date(body.end, allDay);
  if (end <= start) throw new MemberCvError(400, "The event must end after it starts.");
  const { summary, location, description } = body;
  if (
    typeof summary !== "string" ||
    !summary.trim() ||
    summary.length > 1024 ||
    typeof location !== "string" ||
    location.length > 1024 ||
    typeof description !== "string" ||
    description.length > 8192
  ) {
    throw new MemberCvError(400, "Check the event details.");
  }
  const key = allDay ? "date" : "dateTime";
  // A patch merges with the saved times, so clear the kind that no longer applies.
  const other = update ? { [allDay ? "dateTime" : "date"]: null } : {};
  return {
    summary: summary.trim(),
    description,
    location,
    start: { [key]: start, ...other },
    end: { [key]: end, ...other },
  };
}

export function createCalendarHandler(
  authenticate: (token: string) => Promise<WorkspaceIdentity> = (token) =>
    neonCvServices().authenticate(token),
  env = process.env,
  fetchImpl = fetch,
  getStore = () => createGmailConnectionStore(undefined, env, "calendar"),
  findPeople: (emails: string[]) => Promise<CalendarPeople> = calendarPeople,
) {
  return async (req: VercelRequest, res: VercelResponse) => {
    res.setHeader("Cache-Control", "private, no-store");
    try {
      if (req.method !== "GET" && req.method !== "POST")
        return res.status(405).json({ error: "Method not allowed." });
      const member = await authenticate(bearer(req.headers.authorization));
      const store = getStore();
      if (req.method === "POST" && req.body?.operation === "disconnect") {
        // Google revocation can also revoke Gmail grants for the same OAuth client.
        await store.disconnect(member.userId);
        return res.json({ connected: false });
      }
      await requireFeatureEnabled("calendar");
      if (req.method === "GET" && req.query.status === "1") {
        return res.json({ connected: (await store.read(member.userId))?.email === member.email });
      }
      const credentials = await store.readCredentials(member.userId);
      if (credentials?.email !== member.email || !credentials.scope.split(" ").includes(CALENDAR_SCOPE)) {
        if (req.method === "GET") return res.json({ connected: false });
        throw new MemberCvError(401, "Connect Google Calendar to save changes.");
      }
      const token = await accessToken(credentials.refreshToken, env, fetchImpl, true);
      async function google(url: string, init: RequestInit = {}) {
        const response = await measureStage("upstream", () => fetchImpl(url, {
          ...init,
          headers: { Authorization: `Bearer ${token}`, ...init.headers },
        }));
        if (response.status === 412)
          throw new MemberCvError(
            409,
            "This event changed in Google Calendar. Refresh before editing again.",
          );
        if (response.status === 401) throw new MemberCvError(401, "Reconnect Google Calendar.");
        if (response.status === 403)
          throw new MemberCvError(403, "Google Calendar denied access. Check your permissions.");
        if (!response.ok)
          throw new MemberCvError(
            502,
            "Google Calendar could not complete this request. Refresh and try again.",
          );
        if (response.status === 204) return {};
        return measureStage("upstream", () => response.json());
      }
      if (req.method === "GET") {
        const timeMin = date(req.query.start);
        const timeMax = date(req.query.end);
        if (timeMax <= timeMin || Date.parse(timeMax) - Date.parse(timeMin) > 50 * 86400000) {
          throw new MemberCvError(400, "Choose a range of up to 50 days.");
        }
        const query = new URLSearchParams({
          timeMin,
          timeMax,
          singleEvents: "true",
          orderBy: "startTime",
          maxResults: "2500",
          fields: `nextPageToken,items(${fields})`,
        });
        const events: GoogleEvent[] = [];
        for (;;) {
          const page = await google(`${endpoint}?${query}`);
          events.push(...(page.items ?? []));
          if (!page.nextPageToken) break;
          query.set("pageToken", page.nextPageToken);
        }
        const emails = events
          .flatMap((event) => [event.organizer, ...(event.attendees ?? [])])
          .flatMap((guest) => guest?.email?.toLowerCase() ?? []);
        // Photos and roles are extras. The calendar still loads without them.
        const people = emails.length ? await findPeople([...new Set(emails)]).catch(() => ({})) : {};
        return res.json({ connected: true, events, people });
      }
      const { id, etag, operation } = req.body ?? {};
      if (!["create", "update", "delete", "respond"].includes(operation))
        throw new MemberCvError(400, "Choose a calendar action.");
      const create = operation === "create";
      if (
        !create &&
        (typeof id !== "string" ||
          !/^[\w-]{1,1024}$/.test(id) ||
          typeof etag !== "string" ||
          !/^"[^"\r\n]+"$/.test(etag))
      )
        throw new MemberCvError(400, "Choose a valid event.");
      const url = create ? endpoint : `${endpoint}/${id}`;
      if (operation === "respond") {
        const { response } = req.body;
        if (!responses.includes(response)) throw new MemberCvError(400, "Choose accept, maybe or decline.");
        const current: GoogleEvent = await google(`${url}?fields=organizer(self),attendeesOmitted,attendees`);
        const event: GoogleEvent = await google(`${url}?${new URLSearchParams({ sendUpdates: "all", fields })}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json", "If-Match": etag },
          body: JSON.stringify(answerInvitation(current, response)),
        });
        return res.json({ ok: true, event });
      }
      const remove = operation === "delete";
      const { meet } = req.body;
      if (meet !== undefined && typeof meet !== "boolean") throw new MemberCvError(400, "Check the event details.");
      const change: Record<string, unknown> | undefined = remove ? undefined : eventBody(req.body, !create);
      const query = new URLSearchParams({ sendUpdates: "all" });
      if (change) {
        query.set("fields", fields);
        const guests = guestEmails(req.body.guests, member.email);
        if (guests) {
          const current: GoogleEvent = create ? {} : await google(`${url}?fields=attendees`);
          change.attendees = mergeGuests(current.attendees ?? [], guests);
        }
        // Without this version Google ignores conference data and leaves an existing call alone.
        if (meet !== undefined && (meet || !create)) {
          query.set("conferenceDataVersion", "1");
          change.conferenceData = meet
            ? { createRequest: { requestId: randomUUID(), conferenceSolutionKey: { type: "hangoutsMeet" } } }
            : null;
        }
      }
      let event: GoogleEvent = await google(`${url}?${query}`, {
        method: create ? "POST" : remove ? "DELETE" : "PATCH",
        headers: { "Content-Type": "application/json", ...(!create && { "If-Match": etag }) },
        body: change && JSON.stringify(change),
      });
      if (change && meet && event.id) {
        try {
          for (const wait of MEET_WAITS_MS) {
            if (event.hangoutLink || event.conferenceData?.createRequest?.status?.statusCode !== "pending") break;
            await new Promise((resolve) => setTimeout(resolve, wait));
            event = await google(`${endpoint}/${event.id}?${new URLSearchParams({ fields })}`);
          }
        } catch {
          // The event is saved. The next refresh picks up its link.
        }
      }
      return res.json({ ok: true, event: event.id ? event : undefined });
    } catch (error) {
      if (error instanceof MemberCvError) return res.status(error.status).json({ error: error.message });
      return res.status(503).json({ error: "Google Calendar is unavailable. Try again." });
    }
  };
}
