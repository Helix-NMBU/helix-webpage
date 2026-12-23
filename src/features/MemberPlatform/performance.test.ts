import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  measureMemberStage, memberFetch, sessionTrace, reportMemberRender, startMemberPerformance, trackMemberPath,
} from "./performance";
import type { MemberLoad } from "./performance-contract";

const release = "a".repeat(40);
const getToken = vi.fn((): string | null => "private-token");
const post = vi.fn(async (_url: string, _init: RequestInit) => new Response(null, { status: 204 }));
const samples = () => post.mock.calls.map(([, init]) => JSON.parse(String(init.body)) as MemberLoad);
const location = { origin: "", pathname: "/" };
const navigation = new EventTarget();
const page = Object.assign(new EventTarget(), { visibilityState: "visible" });
let stop: (() => void) | undefined;
let now = 100;
let kind = "navigate";
function open(path = "/") {
  location.pathname = path;
  stop = startMemberPerformance(release, getToken);
}
function navigate(path: string) {
  location.pathname = path;
  navigation.dispatchEvent(new Event("currententrychange"));
}
function paint() { vi.advanceTimersByTime(32); }

beforeEach(() => {
  vi.useFakeTimers();
  location.origin = "https://internal.helixnmbu.no";
  page.visibilityState = "visible";
  now = 100;
  kind = "navigate";
  vi.stubGlobal("window", Object.assign(new EventTarget(), { location, navigation, crypto, setTimeout, clearTimeout }));
  vi.stubGlobal("document", page);
  vi.stubGlobal("requestAnimationFrame", (fn: () => void) => setTimeout(fn, 16));
  vi.stubGlobal("cancelAnimationFrame", clearTimeout);
  vi.stubGlobal("fetch", post);
  vi.stubGlobal("performance", {
    now: () => now, getEntriesByType: () => [{ type: kind, responseStart: 12 }],
  });
});
afterEach(() => {
  stop?.();
  vi.useRealTimers();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

it("measures initial navigation from time zero, redacts dynamic paths and includes only known timings", async () => {
  open("/projects/confidential/");
  const response = new Response("sensitive", {
    headers: { "Server-Timing": "app;dur=90, auth;dur=25, sql;dur=15.7, cold;dur=1, secret;dur=55, foo;desc=private" },
  });
  const send = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => { now = 225; return response; });
  const session = measureMemberStage("session", Promise.resolve("private"));
  now = 120;
  expect(await session).toBe("private");
  const init = { headers: { Authorization: "Bearer private" }, signal: new AbortController().signal };
  expect(await memberFetch("projects", "/api/projects?id=confidential", init, send)).toBe(response);
  const options = send.mock.calls[0][1]!;
  expect(sessionTrace(location.origin + "/api/auth")).toEqual(new Headers(options.headers).get("x-helix-trace"));
  expect(sessionTrace("https://elsewhere.invalid/api/auth")).toBeUndefined();
  expect(options.signal).toBe(init.signal);
  expect(new Headers(options.headers).get("authorization")).toBe("Bearer private");
  expect(init.headers).toEqual({ Authorization: "Bearer private" });
  reportMemberRender("/projects/confidential", "rendered");
  expect(post).not.toHaveBeenCalled();
  now = 355;
  paint();
  expect(samples()).toEqual([{
    trace: new Headers(options.headers).get("x-helix-trace"), release, route: "/projects/:id",
    outcome: "rendered", kind: "initial", ms: 355, stages: { session: 20, ttfb: 12 },
    requests: [{ endpoint: "projects", offset: 120, ms: 105, status: 200, app: 90, auth: 25, sql: 16, cold: 1 }],
  }]);
  expect(post.mock.calls[0][1]).toMatchObject({ keepalive: true, credentials: "omit", redirect: "error", referrerPolicy: "origin" });
  expect(post.mock.calls[0][1].body).not.toMatch(/confidential|private|secret|sensitive/);
});

it("measures subsequent paths separately from reload, honoring cancellations, stale paints and repeats", () => {
  kind = "reload";
  open();
  reportMemberRender("/", "usable");
  now = 155;
  navigate("/mail");
  const cancel = reportMemberRender("/mail", "rendered");
  vi.advanceTimersByTime(16);
  cancel();
  reportMemberRender("/", "usable");
  paint();
  expect(samples()).toMatchObject([{ kind: "reload", outcome: "abandoned", ms: 155 }]);
  now = 238;
  reportMemberRender("/mail", "usable");
  reportMemberRender("/mail", "usable");
  paint();
  trackMemberPath("/mail");
  navigate("/mail/");
  reportMemberRender("/mail", "failed");
  paint();
  expect(samples()).toMatchObject([{ route: "/" }, { route: "/mail", kind: "spa", outcome: "usable", ms: 83 }]);
  expect(samples()[1].trace).not.toBe(samples()[0].trace);
});

it("cuts off a hidden page, preserves network failures, and never adds unfinished durations as successes", async () => {
  open("/mail");
  const offline = new Error("private network error");
  await expect(memberFetch("gmail", "/api/gmail", {}, async () => { throw offline; })).rejects.toBe(offline);
  void memberFetch("access", "/api/member-access", {}, () => new Promise(() => {}));
  now = 201;
  page.visibilityState = "hidden";
  page.dispatchEvent(new Event("visibilitychange"));
  window.dispatchEvent(new Event("pagehide"));
  paint();
  expect(samples()).toMatchObject([{
    outcome: "abandoned", requests: [{ status: 0 }, { status: -1, ms: 101 }],
  }]);
  expect(JSON.stringify(samples())).not.toContain("private");
});

it("keeps only the first 12 requests and terminates hangs outside the successful distribution", async () => {
  open();
  for (let i = 0; i < 15; i++) await memberFetch("access", "/api/member-access", {}, async () => new Response());
  now = 130000;
  vi.advanceTimersByTime(120000);
  expect(samples()).toMatchObject([{ outcome: "timeout", ms: 120000 }]);
  expect(samples()[0].requests).toHaveLength(12);
  expect(String(post.mock.calls[0][1].body).length).toBeLessThan(4096);
});

it("does not retry or affect service calls when the collector fails or there is no reusable JWT", async () => {
  open();
  getToken.mockReturnValueOnce(null);
  reportMemberRender("/", "failed");
  paint();
  expect(post).not.toHaveBeenCalled();
  post.mockRejectedValueOnce(new Error("storage unavailable"));
  navigate("/members");
  reportMemberRender("/members", "failed");
  paint();
  expect(samples()).toMatchObject([{ outcome: "failed" }]);
  const send = vi.fn(async () => new Response());
  await memberFetch("projects", "https://storage.invalid/api/upload", {}, send);
  expect(send).toHaveBeenCalledWith("https://storage.invalid/api/upload", {});
  vi.advanceTimersByTime(240000);
  expect(post).toHaveBeenCalledOnce();
});

it("does not collect login, hidden starts, unknown routes, other hosts or builds without a revision", async () => {
  expect(startMemberPerformance("", getToken)).toBeUndefined();
  location.origin = "https://partner.helixnmbu.no";
  open();
  expect(stop).toBeUndefined();
  const send = vi.fn(async () => new Response());
  await memberFetch("access", "/api/member-access", {}, send);
  expect(send).toHaveBeenCalledWith("/api/member-access", {});
  location.origin = "https://internal.helixnmbu.no";
  page.visibilityState = "hidden";
  open();
  page.visibilityState = "visible";
  reportMemberRender("/", "usable");
  paint();
  for (const path of ["/login", "/private", "/profile/secret"]) {
    navigate(path);
    reportMemberRender(path, "rendered");
    paint();
  }
  expect(post).not.toHaveBeenCalled();
});
