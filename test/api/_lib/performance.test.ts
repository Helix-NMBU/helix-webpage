import { EventEmitter } from "node:events";
import { IncomingMessage, ServerResponse } from "node:http";
import { Socket } from "node:net";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import type pg from "pg";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { measureStage, withPerformance } from "../../../api/_lib/performance.js";
import { TimedPool } from "../../../api/_lib/timed-pool.js";

const trace = "e0708fcc-0194-4fcb-a75a-3f7545d04028";
const sha = "1234567890abcdef1234567890abcdef12345678";
let now = 0;
function exchange(id: string | readonly string[] = trace) {
  // Exercise real implicit headers without opening a network connection.
  const req = new IncomingMessage(new Socket()) as VercelRequest;
  req.headers = { host: "internal.helixnmbu.no", "x-helix-trace": typeof id === "string" ? id : [...id], authorization: "Bearer secret" };
  req.url = "/api/example?q=private";
  const res = new ServerResponse(req) as unknown as VercelResponse;
  return { req, res, header: () => res.getHeader("Server-Timing") };
}

beforeEach(() => {
  now = 0;
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("VERCEL_GIT_COMMIT_SHA", sha);
  vi.stubEnv("HELIX_PERFORMANCE", undefined);
  vi.spyOn(performance, "now").mockImplementation(() => now);
  vi.spyOn(Math, "random").mockReturnValue(0.5);
  vi.spyOn(console, "info").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("request timing", () => {
  it.each([
    ["preview", undefined, trace],
    ["production", "off", trace],
    ["production", undefined, ""],
    ["production", undefined, [trace, trace]],
    ["production", undefined, trace.replace("-4fcb", "-1fcb")],
    ["production", undefined, trace + "?email=private"],
  ] as const)("skips disabled or invalid traces", async (environment, setting, id) => {
    vi.stubEnv("VERCEL_ENV", environment);
    vi.stubEnv("HELIX_PERFORMANCE", setting);
    const { req, res, header } = exchange(id);
    const original = res.writeHead;
    await withPerformance("test", async () => res.writeHead(503).end())(req, res);
    expect(header()).toBeUndefined();
    expect(res.writeHead).toBe(original);
    expect(console.info).not.toHaveBeenCalled();
  });

  it("never exposes timings on another application host sharing the same function", async () => {
    const { req, res, header } = exchange();
    req.headers.host = "partner.helixnmbu.no";
    await withPerformance("auth", async () => res.writeHead(403).end())(req, res);
    expect(header()).toBeUndefined();
    expect(console.info).not.toHaveBeenCalled();
  });

  it.each([false, true])("counts the first invocation even when it lacks a trace", async (traced) => {
    vi.resetModules();
    const { withPerformance } = await import("../../../api/_lib/performance.js");
    const handler = withPerformance("test", async (_req, res) => res.end());
    const first = exchange();
    if (!traced) delete first.req.headers["x-helix-trace"];
    await handler(first.req, first.res);
    if (traced) expect(first.header()).toContain("cold;dur=1");
    else expect(first.header()).toBeUndefined();
    const next = exchange();
    await handler(next.req, next.res);
    expect(next.header()).toContain("cold;dur=0");
  });

  it("measures overlapping upstream calls once and stops when headers go out", async () => {
    const { req, res, header } = exchange();
    const handler = withPerformance("gmail", async () => {
      await measureStage("auth", async () => { now += 10; });
      let release!: () => void;
      const first = measureStage("upstream", () => new Promise<void>(resolve => { release = resolve; }));
      now += 20;
      await measureStage("upstream", async () => { now += 100; });
      now += 25;
      release();
      await first;
      res.end("private");
      now += 1800;
      return 42;
    });
    expect(await handler(req, res)).toBe(42);
    expect(header()).toMatch(/^app;dur=155, auth;dur=10, pool;dur=0, sql;dur=0, queries;dur=0, upstream;dur=145, cold;dur=[01]$/);
    expect(console.info).not.toHaveBeenCalled();
  });

  it.each([[200, 1000, 0.5], [403, 3, 0.5], [200, 2, 0.09]])("logs only allowlisted fields", async (status, ms, sample) => {
    vi.mocked(Math.random).mockReturnValue(sample);
    const { req, res } = exchange();
    await withPerformance("member-access", async () => {
      now = ms;
      res.writeHead(status, "Private reason", { "Cache-Control": "no-store" }).end("redacted");
    })(req, res);
    expect(res.getHeader("Cache-Control")).toBe("no-store");
    expect(console.info).toHaveBeenCalledTimes(1);
    expect(JSON.parse(vi.mocked(console.info).mock.calls[0][0])).toEqual({
      endpoint: "member-access", sha, trace, status, app: ms, auth: 0, pool: 0, sql: 0,
      queries: 0, upstream: 0, cold: expect.any(Number),
    });
  });

  it("never masks a handler failure or retries a request if reporting fails", async () => {
    const { req, res } = exchange();
    vi.spyOn(res, "setHeader").mockImplementation(() => { throw new Error("headers locked"); });
    vi.mocked(console.info).mockImplementation(() => { throw new Error("logger unavailable"); });
    const failure = new Error("sensitive failure");
    const handler = vi.fn(async () => { throw failure; });
    await expect(withPerformance("test", handler)(req, res)).rejects.toBe(failure);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(console.info).toHaveBeenCalledTimes(1);
    expect(vi.mocked(console.info).mock.calls[0][0]).not.toContain("sensitive");
  });

  it("separates queued callers and releases clients on errors using the real pg pool", async () => {
    let ready!: () => void;
    let done!: (error?: Error) => void;
    class Client extends EventEmitter {
      _queryable = true;
      connect(callback: () => void) { ready = callback; }
      query(_text: string, _values: unknown[], callback: typeof done) { done = callback; }
      end(callback: () => void) { callback(); }
    }
    const pool = new TimedPool({ max: 1, Client: Client as unknown as pg.PoolConfig["Client"] });
    const handler = withPerformance("finance", async (_req, res) => {
      await pool.query("sensitive query", ["private parameter"]);
      res.end();
    });
    const first = exchange(), next = exchange("126892c1-0471-4367-935a-a49579a1e31f");
    const a = handler(first.req, first.res);
    const b = handler(next.req, next.res);
    now = 5;
    ready();
    now = 7;
    done();
    await a;
    expect(first.header()).toContain("pool;dur=5, sql;dur=2, queries;dur=1");
    now = 16;
    const error = new Error("SQL failed");
    done(error);
    await expect(b).rejects.toBe(error);
    expect(next.header()).toContain("pool;dur=7, sql;dur=9, queries;dur=1");
    expect(pool.totalCount).toBe(0);
    expect(vi.mocked(console.info).mock.calls[0][0]).not.toMatch(/sensitive|private|SQL failed/);
    await pool.end();
  });
});
