import { getApplicationOrigin } from "../../libs/lib/app-hosts";
import { maxMs, maxRequests, metrics, releasePattern, routes, type MemberLoad, type MemberRequest } from "./performance-contract";

type Pending = Omit<MemberLoad, "outcome" | "ms"> & { start: number; timer: number };
let active: Pending | undefined;
let settings: { release: string; getToken: () => string | null } | undefined;
let lastPath: string | undefined;

const normalized = (path: string) => path.replace(/\/+$/, "") || "/";
const duration = (value: number) => Math.min(maxMs, Math.max(0, Math.round(value)));

function routeFor(path: string) {
  const segments = path.split("/");
  return routes.find(route => {
    const template = route.split("/");
    return template.length === segments.length && template.every((part, i) =>
      part.startsWith(":") ? Boolean(segments[i]) : part === segments[i]);
  });
}

function finish(outcome: MemberLoad["outcome"]) {
  if (!active) return;
  const { start, timer, ...sample } = active;
  active = undefined;
  window.clearTimeout(timer);
  try {
    const token = settings?.getToken();
    if (!token) return; // Never start or renew a session for instrumentation.
    const ms = duration(performance.now() - start);
    for (const req of sample.requests) if (req.status === -1) req.ms = Math.max(0, ms - req.offset);
    const body: MemberLoad = { ...sample, outcome, ms };
    void fetch("/api/member-login?__module=performance", {
      method: "POST", credentials: "omit", referrerPolicy: "origin", redirect: "error",
      keepalive: true, cache: "no-store", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    }).catch(() => {});
  } catch { /* No retries, UI feedback or changes to session state. */ }
}

function onHidden() {
  if (document.visibilityState === "hidden") finish("abandoned");
}
function onPageHide() { finish("abandoned"); }
function onNavigation() { trackMemberPath(window.location.pathname); }

export function startMemberPerformance(release: string, getToken: () => string | null) {
  if (settings || !releasePattern.test(release) || window.location.origin !== getApplicationOrigin("member", "production")
      || typeof window.crypto?.randomUUID !== "function") return;
  settings = { release, getToken };
  // currententrychange runs on history writes, before React commits the new
  // page. AppContent also observes pathname for browsers without this API.
  const navigation = (window as Window & { navigation?: EventTarget }).navigation;
  navigation?.addEventListener("currententrychange", onNavigation);
  window.addEventListener("popstate", onNavigation);
  window.addEventListener("pagehide", onPageHide);
  document.addEventListener("visibilitychange", onHidden);
  trackMemberPath(window.location.pathname);
  return () => {
    navigation?.removeEventListener("currententrychange", onNavigation);
    window.removeEventListener("popstate", onNavigation);
    window.removeEventListener("pagehide", onPageHide);
    document.removeEventListener("visibilitychange", onHidden);
    if (active) window.clearTimeout(active.timer);
    settings = undefined;
    active = undefined;
    lastPath = undefined;
  };
}

export function trackMemberPath(pathname: string) {
  if (!settings || normalized(pathname) !== normalized(window.location.pathname)) return;
  const path = normalized(pathname);
  if (path === lastPath) return;
  const initial = lastPath === undefined;
  lastPath = path;
  finish("abandoned");
  const route = routeFor(path);
  if (!route || document.visibilityState !== "visible") return;
  try {
    const nav = initial ? performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined : undefined;
    const kind = !initial ? "spa" : nav?.type === "reload" || nav?.type === "back_forward" ? nav.type : "initial";
    const start = initial ? 0 : performance.now();
    active = {
      release: settings.release, trace: crypto.randomUUID(), start, route, kind,
      stages: nav?.responseStart ? { ttfb: duration(nav.responseStart) } : {}, requests: [],
      timer: window.setTimeout(() => finish("timeout"), maxMs - (performance.now() - start)),
    };
  } catch { /* Browsers can restrict timing or randomness APIs. */ }
}

export function reportMemberRender(pathname: string, outcome: "usable" | "rendered" | "failed") {
  if (!settings) return () => {};
  trackMemberPath(pathname);
  const sample = active;
  if (!sample || lastPath !== normalized(pathname)) return () => {};
  // Give the committed content a paint opportunity. A hidden tab or a new
  // navigation terminates the old sample even if this callback never runs.
  let frame = requestAnimationFrame(() => {
    frame = requestAnimationFrame(() => {
      if (active === sample) finish(outcome);
    });
  });
  return () => cancelAnimationFrame(frame);
}

// The auth SDK owns the response. Its get-session request can still join a
// slow server log when it uses our same-origin proxy.
export function sessionTrace(authUrl: string | null) {
  if (active && authUrl === window.location.origin + "/api/auth") return active.trace;
}

export function measureMemberStage<T>(stage: "session" | "token" | "login", work: Promise<T>): Promise<T> {
  const sample = active;
  if (!sample) return work;
  const start = performance.now();
  return work.finally(() => { sample.stages[stage] = duration(performance.now() - start); });
}

function collectServerTiming(request: MemberRequest, response: Response) {
  for (const field of response.headers.get("Server-Timing")?.split(",") ?? []) {
    const match = /^\s*(\w+);\s*dur=(\d+(?:\.\d+)?)\s*$/.exec(field);
    const name = metrics.find(metric => metric === match?.[1]);
    if (name && match) request[name] = duration(Number(match[2]));
  }
}

// Only instrument first-party member requests. Never intercept global fetch, the
// OAuth exchange, presigned uploads or the measurement POST itself.
export function memberFetch(endpoint: MemberRequest["endpoint"], input: string, init: RequestInit, fetchImpl = fetch): Promise<Response> {
  if (!settings || !input.startsWith("/api/")) return fetchImpl(input, init);
  let headers: Headers;
  let record: MemberRequest | undefined;
  const start = performance.now();
  try {
    headers = new Headers(init.headers);
    headers.set("x-helix-trace", active?.trace ?? crypto.randomUUID());
    if (active && active.requests.length < maxRequests) {
      record = { endpoint, offset: duration(start - active.start), ms: 0, status: -1 };
      active.requests.push(record);
    }
  } catch { return fetchImpl(input, init); }

  const work = fetchImpl(input, { ...init, headers });
  if (!record) return work;
  const request = record;
  return work.then(response => {
    request.ms = duration(performance.now() - start);
    request.status = response.status;
    try { collectServerTiming(request, response); } catch { /* Optional header. */ }
    return response;
  }, error => {
    request.ms = duration(performance.now() - start);
    request.status = 0;
    throw error;
  });
}
