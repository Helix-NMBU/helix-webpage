import type { VercelRequest, VercelResponse } from "@vercel/node";
import { expect, it, vi } from "vitest";
import { calendarPeople } from "../../../api/_lib/calendar-people.js";
import { createCalendarHandler } from "../../../api/_lib/calendar-handler.js";
import {
  CALENDAR_SCOPE,
  createGmailConnectHandler,
  stateCookie,
} from "../../../api/_lib/gmail-connect-handler.js";
import { createGmailCallbackHandler } from "../../../api/_lib/gmail-callback-handler.js";
import { requireFeatureEnabled } from "../../../api/_lib/feature-toggles.js";
import { MemberCvError } from "../../../api/_lib/member-cv-error.js";

vi.mock("../../../api/_lib/feature-toggles.js", () => ({ requireFeatureEnabled: vi.fn() }));

const member = { userId: "one", name: "Alex", email: "alex@example.invalid", googleSub: "google-one" };
const env = {
  GMAIL_GOOGLE_CLIENT_ID: "client",
  GMAIL_GOOGLE_CLIENT_SECRET: "secret",
  GMAIL_OAUTH_REDIRECT_URI: "https://example.invalid/api/gmail-callback",
  GMAIL_OAUTH_STATE_SECRET: "a-state-secret-that-is-long-enough-for-tests",
};
function setup() {
  const store = {
    readCredentials: vi.fn(async () => ({
      email: member.email,
      refreshToken: "refresh",
      scope: CALENDAR_SCOPE,
    })),
    read: vi.fn(async () => null),
    save: vi.fn(),
    memberEmail: vi.fn(async () => member.email),
    disconnect: vi.fn(),
  };
  const authenticate = vi.fn(async () => member);
  const google = vi.fn();
  const findPeople = vi.fn(async () => ({}));
  const res = {
    setHeader: vi.fn(),
    status: vi.fn().mockReturnThis(),
    json: vi.fn(),
    redirect: vi.fn(),
  } as unknown as VercelResponse;
  const handler = createCalendarHandler(authenticate, env, google, () => store, findPeople);
  const request = (body?: unknown) =>
    ({
      method: body ? "POST" : "GET",
      body,
      headers: { authorization: "Bearer member" },
      query: { start: "2026-03-01T00:00:00.000Z", end: "2026-04-01T00:00:00.000Z" },
    }) as unknown as VercelRequest;
  return { store, google, res, handler, request, authenticate, findPeople };
}

it("requests only Calendar and identity scopes via the signed callback", async () => {
  const { authenticate, res, request } = setup();
  const req = request({});
  req.query.action = "calendarConnect";
  await createGmailConnectHandler(authenticate, env)(req, res);
  expect(requireFeatureEnabled).toHaveBeenCalledWith("calendar");
  const url = new URL(vi.mocked(res.json).mock.calls[0][0].url);
  expect(url.searchParams.get("state")).toMatch(/^calendar\./);
  expect(url.searchParams.get("scope")).toBe(
    CALENDAR_SCOPE + " https://www.googleapis.com/auth/userinfo.email",
  );
});

it.each(["status", "list", "create", "update", "delete", "respond"])("blocks Calendar %s before reading credentials when disabled", async (operation) => {
  const { handler, request, res, store, google } = setup();
  const req = request(["list", "status"].includes(operation) ? undefined : { operation });
  if (operation === "status") req.query.status = "1";
  vi.mocked(requireFeatureEnabled).mockRejectedValueOnce(new MemberCvError(403, "Disabled"));
  await handler(req, res);
  expect(requireFeatureEnabled).toHaveBeenLastCalledWith("calendar");
  expect(res.status).toHaveBeenCalledWith(403);
  expect(store.read).not.toHaveBeenCalled();
  expect(store.readCredentials).not.toHaveBeenCalled();
  expect(google).not.toHaveBeenCalled();
});

it.each([member.email, "other@example.invalid"])(
  "checks Calendar identity %s before storing separate credentials",
  async (email) => {
    const { store, google, res, request } = setup();
    google
      .mockResolvedValueOnce(
        Response.json({ access_token: "access", refresh_token: "refresh", scope: CALENDAR_SCOPE }),
      )
      .mockResolvedValueOnce(Response.json({ email, verified_email: true }));
    const callback = createGmailCallbackHandler(
      env,
      google,
      () => {
        throw new Error("Unexpected Gmail access");
      },
      () => 100,
      () => store,
    );
    const req = request();
    req.query = { code: "code", state: "calendar.random" };
    req.headers.cookie = stateCookie(member.userId, "calendar.random", env.GMAIL_OAUTH_STATE_SECRET, 100);
    await callback(req, res);
    if (email === member.email)
      expect(store.save).toHaveBeenCalledWith(member.userId, email, "refresh", CALENDAR_SCOPE);
    else expect(store.save).not.toHaveBeenCalled();
  },
);

it("expands recurring events, follows all pages and returns no credentials", async () => {
  const { store, google, handler, request, res } = setup();
  google
    .mockResolvedValueOnce(Response.json({ access_token: "access" }))
    .mockResolvedValueOnce(Response.json({ items: [{ id: 1 }], nextPageToken: "next" }))
    .mockResolvedValueOnce(Response.json({ items: [{ id: 2 }] }));
  await handler(request(), res);
  expect(store.readCredentials).toHaveBeenCalledWith("one");
  expect(google.mock.calls[1][0]).toContain("singleEvents=true");
  expect(google.mock.calls[2][0]).toContain("pageToken=next");
  expect(res.json).toHaveBeenCalledWith({ connected: true, events: [{ id: 1 }, { id: 2 }], people: {} });
});

it.each([
  ["create", "POST"],
  ["update", "PATCH"],
  ["delete", "DELETE"],
])("sends a scoped %s to Google", async (operation, method) => {
  const { google, handler, request, res } = setup();
  google
    .mockResolvedValueOnce(Response.json({ access_token: "access" }))
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  await handler(
    request({
      operation,
      summary: "Review",
      description: "",
      location: "",
      id: "id",
      etag: '"1"',
      allDay: true,
      start: "2026-03-01",
      end: "2026-03-02",
      attendees: ["unexpected"],
    }),
    res,
  );
  const [url, options] = google.mock.calls[1];
  expect(url).toContain("/calendars/primary/events");
  expect(options.method).toBe(method);
  if (method !== "POST") expect(options.headers["If-Match"]).toBe('"1"');
  if (method !== "DELETE")
    expect(JSON.parse(options.body)).toEqual({
      summary: "Review",
      description: "",
      location: "",
      start: { date: "2026-03-01", ...(method === "PATCH" && { dateTime: null }) },
      end: { date: "2026-03-02", ...(method === "PATCH" && { dateTime: null }) },
    });
  expect(res.json).toHaveBeenCalledWith({ ok: true });
});

it("rejects stale writes and invalid date ranges", async () => {
  const { google, handler, request, res } = setup();
  google
    .mockResolvedValueOnce(Response.json({ access_token: "access" }))
    .mockResolvedValueOnce(new Response(null, { status: 412 }))
    .mockResolvedValueOnce(Response.json({ access_token: "access" }));
  await handler(request({ operation: "delete", id: "id", etag: '"1"' }), res);
  expect(res.status).toHaveBeenCalledWith(409);
  await handler(request({ operation: "create", start: "2026-03-02", end: "2026-03-01", allDay: true }), res);
  expect(res.status).toHaveBeenCalledWith(400);
  expect(google).toHaveBeenCalledTimes(3);
});

it("does not use another account's credentials", async () => {
  const { store, handler, google, request, res } = setup();
  store.readCredentials.mockResolvedValue({
    email: "other@example.invalid",
    refreshToken: "refresh",
    scope: CALENDAR_SCOPE,
  });
  await handler(request(), res);
  expect(res.json).toHaveBeenCalledWith({ connected: false });
  expect(google).not.toHaveBeenCalled();
});

it("requests reconnection instead of using a revoked grant", async () => {
  const { google, handler, request, res } = setup();
  google.mockResolvedValueOnce(Response.json({ error: "invalid_grant" }, { status: 400 }));
  await handler(request(), res);
  expect(res.status).toHaveBeenCalledWith(401);
  expect(res.json).toHaveBeenCalledWith({ error: "Reconnect Google Calendar." });
  expect(google).toHaveBeenCalledTimes(1);
});

it("disconnects only the authenticated member locally without revoking their other Google grants", async () => {
  const { google, handler, request, res, store } = setup();
  vi.mocked(requireFeatureEnabled).mockClear();
  await handler(request({ operation: "disconnect", userId: "another" }), res);
  expect(requireFeatureEnabled).not.toHaveBeenCalled();
  expect(store.disconnect).toHaveBeenCalledWith(member.userId);
  expect(google).not.toHaveBeenCalled();
  expect(res.json).toHaveBeenCalledWith({ connected: false });
});

it("updates a timed occurrence with UTC dates and the revision shown to the member", async () => {
  const { google, handler, request, res } = setup();
  google
    .mockResolvedValueOnce(Response.json({ access_token: "access" }))
    .mockResolvedValueOnce(Response.json({ id: "id" }));
  const start = "2026-03-29T11:00:00.000Z";
  const end = "2026-03-29T12:30:00.000Z";
  await handler(
    request({
      operation: "update",
      id: "meeting_20260329T110000Z",
      etag: '"2"',
      summary: "Review",
      description: "",
      location: "",
      start,
      end,
    }),
    res,
  );
  const [url, options] = google.mock.calls[1];
  expect(url).toContain("/events/meeting_20260329T110000Z");
  expect(options.headers["If-Match"]).toBe('"2"');
  expect(JSON.parse(options.body)).toMatchObject({ start: { dateTime: start, date: null }, end: { dateTime: end, date: null } });
});

const timed = { summary: "Review", description: "", location: "", start: "2026-03-02T11:00:00.000Z", end: "2026-03-02T12:00:00.000Z" };

it("creates a Meet link with invitations and waits for Google to finish it", async () => {
  const { google, handler, request, res } = setup();
  const ready = { id: "new", hangoutLink: "https://meet.google.com/abc" };
  google
    .mockResolvedValueOnce(Response.json({ access_token: "access" }))
    .mockResolvedValueOnce(Response.json({ id: "new", conferenceData: { createRequest: { status: { statusCode: "pending" } } } }))
    .mockResolvedValueOnce(Response.json(ready));
  await handler(request({ ...timed, operation: "create", meet: true, guests: ["Ada@example.invalid", "ada@example.invalid", member.email] }), res);
  const url = new URL(google.mock.calls[1][0]);
  expect(url.searchParams.get("conferenceDataVersion")).toBe("1");
  expect(url.searchParams.get("sendUpdates")).toBe("all");
  expect(JSON.parse(google.mock.calls[1][1].body)).toMatchObject({
    attendees: [{ email: "ada@example.invalid" }],
    conferenceData: { createRequest: { requestId: expect.stringMatching(/.{36}/), conferenceSolutionKey: { type: "hangoutsMeet" } } },
  });
  expect(google.mock.calls[2][0]).toContain("/events/new?");
  expect(res.json).toHaveBeenCalledWith({ ok: true, event: ready });
});

it("reports a saved event even when its Meet link cannot be checked", async () => {
  const { google, handler, request, res } = setup();
  const pending = { id: "new", conferenceData: { createRequest: { status: { statusCode: "pending" } } } };
  google
    .mockResolvedValueOnce(Response.json({ access_token: "access" }))
    .mockResolvedValueOnce(Response.json(pending))
    .mockRejectedValueOnce(new Error("offline"));
  await handler(request({ ...timed, operation: "create", meet: true }), res);
  expect(res.json).toHaveBeenCalledWith({ ok: true, event: pending });
});

it("keeps answers and rooms when guests change, and removes Meet only when asked", async () => {
  const { google, handler, request, res } = setup();
  const self = { email: member.email, self: true, organizer: true, responseStatus: "accepted" };
  const room = { email: "room@example.invalid", resource: true };
  const ada = { email: "Ada@example.invalid", responseStatus: "accepted" };
  google
    .mockResolvedValueOnce(Response.json({ access_token: "access" }))
    .mockResolvedValueOnce(Response.json({ attendees: [self, room, ada, { email: "gone@example.invalid" }] }))
    .mockResolvedValueOnce(Response.json({ id: "id" }));
  await handler(request({ ...timed, operation: "update", id: "id", etag: '"1"', meet: false, guests: ["ada@example.invalid", "bo@example.invalid"] }), res);
  const [url, options] = google.mock.calls[2];
  expect(url).toContain("conferenceDataVersion=1");
  expect(options.headers["If-Match"]).toBe('"1"');
  expect(JSON.parse(options.body)).toMatchObject({ conferenceData: null, attendees: [self, room, ada, { email: "bo@example.invalid" }] });
});

it("leaves the call and guests alone in an ordinary edit", async () => {
  const { google, handler, request, res } = setup();
  google
    .mockResolvedValueOnce(Response.json({ access_token: "access" }))
    .mockResolvedValueOnce(Response.json({ id: "id" }));
  await handler(request({ ...timed, operation: "update", id: "id", etag: '"1"' }), res);
  expect(google.mock.calls[1][0]).not.toContain("conferenceDataVersion");
  const body = JSON.parse(google.mock.calls[1][1].body);
  expect(body).not.toHaveProperty("conferenceData");
  expect(body).not.toHaveProperty("attendees");
});

it.each([{ guests: ["not an email"] }, { guests: "ada@example.invalid" }, { meet: "yes" }])("rejects %j before writing", async (extra) => {
  const { google, handler, request, res } = setup();
  google.mockResolvedValueOnce(Response.json({ access_token: "access" }));
  await handler(request({ ...timed, operation: "create", ...extra }), res);
  expect(res.status).toHaveBeenCalledWith(400);
  expect(google).toHaveBeenCalledTimes(1);
});

const invited = [
  { email: "lead@example.invalid", organizer: true, responseStatus: "accepted" },
  { email: member.email, self: true, responseStatus: "needsAction", comment: "Running late" },
  { email: "guest@example.invalid", responseStatus: "tentative" },
];
const reply = { operation: "respond", id: "meeting", etag: '"3"', response: "accepted" };

it("changes only the member's own answer and keeps every other guest", async () => {
  const { google, handler, request, res } = setup();
  const saved = { id: "meeting", etag: '"4"' };
  google
    .mockResolvedValueOnce(Response.json({ access_token: "access" }))
    .mockResolvedValueOnce(Response.json({ attendees: invited }))
    .mockResolvedValueOnce(Response.json(saved));
  await handler(request({ ...reply, attendees: [{ email: "injected@example.invalid" }], guests: ["injected@example.invalid"] }), res);
  const [url, options] = google.mock.calls[2];
  expect(url).toContain("/events/meeting?sendUpdates=all");
  expect(options.method).toBe("PATCH");
  expect(options.headers["If-Match"]).toBe('"3"');
  expect(JSON.parse(options.body)).toEqual({
    attendees: [invited[0], { ...invited[1], responseStatus: "accepted" }, invited[2]],
  });
  expect(res.json).toHaveBeenCalledWith({ ok: true, event: saved });
});

it("never overwrites a guest list that Google returned in part", async () => {
  const { google, handler, request, res } = setup();
  google
    .mockResolvedValueOnce(Response.json({ access_token: "access" }))
    .mockResolvedValueOnce(Response.json({ attendeesOmitted: true, attendees: [invited[1]] }))
    .mockResolvedValueOnce(Response.json({ id: "meeting" }))
    .mockResolvedValueOnce(Response.json({ access_token: "access" }))
    .mockResolvedValueOnce(
      Response.json({ attendeesOmitted: true, organizer: { self: true }, attendees: [invited[1]] }),
    );
  await handler(request(reply), res);
  expect(JSON.parse(google.mock.calls[2][1].body)).toEqual({
    attendeesOmitted: true,
    attendees: [{ ...invited[1], responseStatus: "accepted" }],
  });
  await handler(request(reply), res);
  expect(res.status).toHaveBeenCalledWith(400);
  expect(google).toHaveBeenCalledTimes(5);
});

it("rejects unknown answers, uninvited members and changed invitations", async () => {
  const { google, handler, request, res } = setup();
  google
    .mockResolvedValueOnce(Response.json({ access_token: "access" }))
    .mockResolvedValueOnce(Response.json({ access_token: "access" }))
    .mockResolvedValueOnce(Response.json({ attendees: [invited[0]] }))
    .mockResolvedValueOnce(Response.json({ access_token: "access" }))
    .mockResolvedValueOnce(Response.json({ attendees: invited }))
    .mockResolvedValueOnce(new Response(null, { status: 412 }));
  await handler(request({ ...reply, response: "needsAction" }), res);
  await handler(request(reply), res);
  await handler(request(reply), res);
  expect(vi.mocked(res.status).mock.calls).toEqual([[400], [400], [409]]);
  expect(google).toHaveBeenCalledTimes(6);
});

it("adds photos and roles for guests, and still loads when that lookup fails", async () => {
  const { google, handler, request, res, findPeople } = setup();
  const people = { "guest@example.invalid": { id: "two", name: "Guest", avatarUrl: "https://example.invalid/a.png" } };
  const events = [{ organizer: { email: "Lead@example.invalid" }, attendees: invited }];
  for (let call = 0; call < 2; call++)
    google
      .mockResolvedValueOnce(Response.json({ access_token: "access" }))
      .mockResolvedValueOnce(Response.json({ items: events }));
  findPeople.mockResolvedValueOnce(people).mockRejectedValueOnce(new Error("offline"));
  await handler(request(), res);
  expect(findPeople).toHaveBeenCalledWith(["lead@example.invalid", member.email, "guest@example.invalid"]);
  expect(res.json).toHaveBeenLastCalledWith({ connected: true, events, people });
  await handler(request(), res);
  expect(res.json).toHaveBeenLastCalledWith({ connected: true, events, people: {} });
});

it("looks up only the requested emails under the member directory rules", async () => {
  const query = vi.fn(async (_sql: string, _params?: unknown[]) => ({
    rows: [{ email: member.email, id: "one", name: "Alex", avatarUrl: null }],
  }));
  await expect(calendarPeople([member.email], { query } as never)).resolves.toEqual({
    [member.email]: { id: "one", name: "Alex", avatarUrl: null },
  });
  expect(query.mock.calls[0][1]).toEqual([[member.email]]);
  expect(query.mock.calls[0][0]).toContain("u.banned is not true");
});
