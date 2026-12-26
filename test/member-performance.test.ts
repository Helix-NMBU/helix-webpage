import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPerformanceHandler } from "../api/_lib/member-performance.js";

const userId = randomUUID();
const host = "internal.helixnmbu.no";
const valid = {
  trace: randomUUID(), release: "a".repeat(40), route: "/members/:id", kind: "initial", outcome: "usable", ms: 343,
  stages: { session: 51, token: 24, login: 110 },
  requests: [{ endpoint: "login", offset: 100, ms: 110, status: 200, app: 95, auth: 85, sql: 50, pool: 34, queries: 3, cold: 1 }],
};
const verify = vi.fn(async () => ({ userId }));
const store = vi.fn(async (_sql: string, _args: unknown[]) => {});
const handle = createPerformanceHandler(verify, store);

async function post(body: unknown, headers = {}, handler = handle, method = "POST") {
  let status = 0;
  const res = { setHeader: vi.fn(), status: (value: number) => { status = value; return res; }, end: vi.fn() };
  const req = { method, body, headers: {
    host, origin: "https://" + host, "content-type": "application/json", authorization: "Bearer mock", ...headers,
  } };
  await handler(req as VercelRequest, res as unknown as VercelResponse);
  expect(res.setHeader).toHaveBeenCalledWith("Cache-Control", "no-store");
  expect(res.end).toHaveBeenCalledWith();
  return status;
}

describe("write-only member performance intake", () => {
  beforeEach(() => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("VERCEL_GIT_COMMIT_SHA", "b".repeat(40));
    vi.stubEnv("HELIX_PERFORMANCE", "");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it("rejects unrelated origins and methods, oversized bodies and invalid sessions before storage", async () => {
    expect(await post(valid, { origin: "https://partner.helixnmbu.no" })).toBe(404);
    expect(await post(valid, { host: "helixnmbu.no" })).toBe(404);
    expect(await post(valid, { "sec-fetch-site": "cross-site" })).toBe(404);
    expect(await post(valid, { origin: "" })).toBe(403);
    expect(await post(valid, {}, handle, "GET")).toBe(405);
    expect(await post(valid, { "content-type": "text/plain" })).toBe(415);
    expect(await post(valid, { "content-length": "4097" })).toBe(413);
    expect(await post(valid, { authorization: "" })).toBe(401);
    expect(verify).not.toHaveBeenCalled();
    verify.mockRejectedValueOnce(new Error("invalid"));
    expect(await post(valid)).toBe(401);
    expect(store).not.toHaveBeenCalled();
  });

  it("accepts no free text, unrecognized fields or unbounded numbers", async () => {
    for (const patch of [
      { release: "test" }, { route: "/members/1234" }, { kind: "cold" }, { trace: userId + "!" },
      { email: "sensitive" }, { ms: -1 }, { ms: NaN }, { ms: 120001 }, { ms: 3.2 },
      { stages: { token: "secret" } }, { stages: { url: 4 } }, { requests: Array(13).fill(valid.requests[0]) },
      ...[{ email: "user" }, { endpoint: "unknown" }, { status: 600 }, { offset: -1 }, { cold: 2 }, { sql: {} }]
        .map(extra => ({ requests: [{ ...valid.requests[0], ...extra }] })),
    ]) expect(await post({ ...valid, ...patch })).toBe(400);
    expect(verify).not.toHaveBeenCalled();
    expect(store).not.toHaveBeenCalled();
  });

  it("fails closed outside production and when disabled or missing deployment metadata", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(await post(valid)).toBe(404);
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("HELIX_PERFORMANCE", "off");
    expect(await post(valid)).toBe(404);
    vi.stubEnv("HELIX_PERFORMANCE", "");
    vi.stubEnv("VERCEL_GIT_COMMIT_SHA", undefined);
    expect(await post(valid)).toBe(404);
    expect(verify).not.toHaveBeenCalled();
  });

  it("bounds per-instance submissions and hides storage errors", async () => {
    const handler = createPerformanceHandler(verify, store);
    vi.spyOn(Date, "now").mockReturnValue(120000);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    store.mockRejectedValueOnce(new Error("customer secret"));
    expect(await post(valid, {}, handler)).toBe(503);
    expect(JSON.stringify(warn.mock.calls)).not.toContain("secret");
    for (let i = 1; i < 60; i++) expect(await post(valid, {}, handler)).toBe(204);
    expect(await post(valid, {}, handler)).toBe(429);
    expect(store).toHaveBeenCalledTimes(60);
  });

  it("checks the Google binding, deduplicates, and prunes old records without recording identity", async () => {
    const db = new PGlite();
    try {
      await db.exec(`
        create schema identity;
        create schema neon_auth;
        create table identity.members (auth_user_id uuid, google_sub text, email text);
        create table neon_auth."user" (id uuid, "emailVerified" bool, banned bool, email text);
        create table neon_auth.account ("userId" uuid, "providerId" text, "accountId" text);
        insert into neon_auth."user" values ('${userId}',true,false,'Test@helixnmbu.no');
        insert into identity.members values ('${userId}','subject','test@helixnmbu.no');
        insert into neon_auth.account values ('${userId}','google','subject');
      `);
      await db.exec(readFileSync("db/migrations/099_member_performance.sql", "utf8"));
      const handler = createPerformanceHandler(verify, async (sql, params) => { await db.query(sql, params); });
      const rows = async () => (await db.query("select * from telemetry.member_loads")).rows;
      const send = (trace = randomUUID()) => post({ ...valid, trace }, {}, handler);
      expect(await send(valid.trace)).toBe(204);
      expect(await send(valid.trace)).toBe(204);
      const stored = await rows();
      expect(stored).toEqual([{ ...valid, recorded_at: expect.anything(), server_release: "b".repeat(40) }]);
      expect(JSON.stringify(stored)).not.toMatch(/subject|@helixnmbu/);
      expect(JSON.stringify(stored)).not.toContain(userId);
      await db.exec("update telemetry.member_loads set recorded_at = now() - interval '15 days'");
      for (const change of [
        'update neon_auth."user" set banned = true',
        'update neon_auth."user" set banned = false, "emailVerified" = false',
        'update neon_auth."user" set "emailVerified" = true; update identity.members set google_sub = \'other\'',
        'update identity.members set google_sub = \'subject\', email = \'other@helixnmbu.no\'',
        "update identity.members set email = 'test@helixnmbu.no'; update neon_auth.account set \"providerId\" = 'email'",
      ]) {
        await db.exec(change);
        expect(await send()).toBe(204);
        expect(await rows()).toMatchObject([{ trace: valid.trace }]);
      }
      await db.exec(`update neon_auth.account set "providerId" = 'google'`);
      const fresh = randomUUID();
      expect(await send(fresh)).toBe(204);
      expect(await rows()).toMatchObject([{ trace: fresh }]);
      await db.exec("create role ordinary; set role ordinary");
      await expect(rows()).rejects.toThrow(/permission denied/i);
    } finally {
      await db.close();
    }
  }, 30000);
});
