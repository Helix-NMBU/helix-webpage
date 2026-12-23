import { AsyncLocalStorage } from "node:async_hooks";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getApplicationOrigin } from "../../src/libs/lib/app-hosts.js";
import { maxMs, releasePattern, tracePattern } from "../../src/features/MemberPlatform/performance-contract.js";

const memberOrigin = getApplicationOrigin("member", "production");
const memberHost = new URL(memberOrigin).host;

// Several traced functions also serve the public site or the partner portal.
export function memberPerformanceRelease(req: VercelRequest) {
  const sha = process.env.VERCEL_GIT_COMMIT_SHA ?? "";
  if (process.env.VERCEL_ENV !== "production" || process.env.HELIX_PERFORMANCE === "off"
      || !releasePattern.test(sha) || req.headers.host !== memberHost
      || (req.headers.origin && req.headers.origin !== memberOrigin)
      || (req.headers["sec-fetch-site"] && req.headers["sec-fetch-site"] !== "same-origin")) return;
  return sha;
}

let invoked = false;
type Stage = "auth" | "pool" | "sql" | "upstream";
const span = () => ({ active: 0, since: 0, elapsed: 0 });
const requestTiming = () => ({
  start: performance.now(), sent: false, queries: 0,
  auth: span(), pool: span(), sql: span(), upstream: span(),
});
type Timing = ReturnType<typeof requestTiming>;
const requests = new AsyncLocalStorage<Timing>();

// Measure the union of overlapping intervals within each stage. For example,
// 25 parallel Gmail calls spend one interval waiting on Google. Stages overlap
// each other too, since authentication itself runs database queries.
function start(timing: Timing, name: Stage) {
  const stage = timing[name];
  if (name === "sql") timing.queries++;
  if (stage.active++ === 0) stage.since = performance.now();
  return () => {
    if (--stage.active === 0) stage.elapsed += performance.now() - stage.since;
  };
}

export function measureStage<T>(name: Stage, operation: () => Promise<T>): Promise<T> {
  const timing = requests.getStore();
  if (!timing || timing.sent) return operation();
  const finish = start(timing, name);
  try {
    return operation().finally(finish);
  } catch (error) {
    finish();
    throw error;
  }
}

// The pool may wake a waiter from another request's release callback. Capture
// the original context at checkout and keep it through the driver's release.
export function beginCheckout() {
  const timing = requests.getStore();
  if (!timing || timing.sent) return;
  const acquired = start(timing, "pool");
  return (connected: boolean) => {
    acquired();
    if (connected) return start(timing, "sql");
  };
}

function bounded(value: number) {
  return Number.isFinite(value) ? Math.max(0, Math.min(Math.round(value), maxMs)) : 0;
}

type Endpoint = string | ((req: VercelRequest) => string);

export function withPerformance<T>(endpoint: Endpoint, handler: (req: VercelRequest, res: VercelResponse) => Promise<T>) {
  return (req: VercelRequest, res: VercelResponse): Promise<T> => {
    const cold = invoked ? 0 : 1;
    invoked = true;
    const trace = req.headers?.["x-helix-trace"];
    if (typeof trace !== "string" || !tracePattern.test(trace)) return handler(req, res);
    const sha = memberPerformanceRelease(req);
    if (!sha) return handler(req, res);

    const timing = requestTiming();
    function publish(status: number) {
      if (timing.sent) return;
      timing.sent = true;
      const now = performance.now();
      const duration = (stage: ReturnType<typeof span>) => bounded(stage.elapsed + (stage.active ? now - stage.since : 0));
      const metrics = {
        app: bounded(now - timing.start), auth: duration(timing.auth), pool: duration(timing.pool),
        sql: duration(timing.sql), queries: bounded(timing.queries), upstream: duration(timing.upstream), cold,
      };
      try {
        if (!res.headersSent) res.setHeader("Server-Timing", Object.entries(metrics).map(([name, value]) => `${name};dur=${value}`).join(", "));
      } catch { /* A response adapter may have already committed the headers. */ }
      try {
        if (now - timing.start >= 1000 || status >= 400 || Math.random() < 0.1) {
          const label = typeof endpoint === "string" ? endpoint : endpoint(req);
          console.info(JSON.stringify({
            endpoint: /^[a-z0-9._-]{1,48}$/i.test(label) ? label : "unknown",
            sha, trace, status, ...metrics,
          }));
        }
      } catch { /* Telemetry must never turn a successful response into an error. */ }
    }

    // Node sends implicit headers through writeHead, including JSON and binary
    // responses. Hook only this response and preserve both writeHead overloads.
    const writeHead = res.writeHead;
    try {
      if (writeHead) res.writeHead = function (this: VercelResponse, ...args: Parameters<typeof writeHead>) {
        publish(args[0]);
        return Reflect.apply(writeHead, this, args);
      } as typeof writeHead;
    } catch { /* Some adapters provide a read-only response. */ }
    return requests.run(timing, async () => {
      try {
        const result = await handler(req, res);
        publish(res.statusCode ?? 200);
        return result;
      } catch (error) {
        publish(500);
        throw error;
      }
    });
  };
}
