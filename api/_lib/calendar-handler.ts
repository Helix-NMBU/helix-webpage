import type { VercelRequest, VercelResponse } from "@vercel/node";
import { bearer, MemberCvError, neonCvServices, type WorkspaceIdentity } from "./member-cv-service.js";
import { createGmailConnectionStore } from "./gmail-connection.js";
import { CALENDAR_SCOPE } from "./gmail-connect-handler.js";
import { accessToken } from "./gmail-messages-handler.js";
import { measureStage } from "./performance.js";
import { requireFeatureEnabled } from "./feature-toggles.js";

const endpoint = "https://www.googleapis.com/calendar/v3/calendars/primary/events";
const fields =
  "id,etag,summary,description,location,start,end,htmlLink,hangoutLink,recurringEventId,organizer(self),eventType,locked";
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

function eventBody(body: Record<string, unknown>) {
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
  return { summary: summary.trim(), description, location, start: { [key]: start }, end: { [key]: end } };
}

export function createCalendarHandler(
  authenticate: (token: string) => Promise<WorkspaceIdentity> = (token) =>
    neonCvServices().authenticate(token),
  env = process.env,
  fetchImpl = fetch,
  getStore = () => createGmailConnectionStore(undefined, env, "calendar"),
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
        const events: unknown[] = [];
        for (;;) {
          const page = await google(`${endpoint}?${query}`);
          events.push(...(page.items ?? []));
          if (!page.nextPageToken) break;
          query.set("pageToken", page.nextPageToken);
        }
        return res.json({ connected: true, events });
      }
      const { id, etag, operation } = req.body ?? {};
      if (!["create", "update", "delete"].includes(operation))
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
      const remove = operation === "delete";
      await google(`${url}?sendUpdates=all`, {
        method: create ? "POST" : remove ? "DELETE" : "PATCH",
        headers: { "Content-Type": "application/json", ...(!create && { "If-Match": etag }) },
        body: remove ? undefined : JSON.stringify(eventBody(req.body)),
      });
      return res.json({ ok: true });
    } catch (error) {
      if (error instanceof MemberCvError) return res.status(error.status).json({ error: error.message });
      return res.status(503).json({ error: "Google Calendar is unavailable. Try again." });
    }
  };
}
