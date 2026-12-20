import type { VercelRequest, VercelResponse } from "@vercel/node";
import { expect, it, vi } from "vitest";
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
  const res = {
    setHeader: vi.fn(),
    status: vi.fn().mockReturnThis(),
    json: vi.fn(),
    redirect: vi.fn(),
  } as unknown as VercelResponse;
  const handler = createCalendarHandler(authenticate, env, google, () => store);
  const request = (body?: unknown) =>
    ({
      method: body ? "POST" : "GET",
      body,
      headers: { authorization: "Bearer member" },
      query: { start: "2026-03-01T00:00:00.000Z", end: "2026-04-01T00:00:00.000Z" },
    }) as unknown as VercelRequest;
  return { store, google, res, handler, request, authenticate };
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

it.each(["status", "list", "create", "update", "delete"])("blocks Calendar %s before reading credentials when disabled", async (operation) => {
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
  expect(res.json).toHaveBeenCalledWith({ connected: true, events: [{ id: 1 }, { id: 2 }] });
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
      start: { date: "2026-03-01" },
      end: { date: "2026-03-02" },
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
  expect(JSON.parse(options.body)).toMatchObject({ start: { dateTime: start }, end: { dateTime: end } });
});
