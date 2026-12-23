import type { VercelRequest, VercelResponse } from "@vercel/node";
import pg from "pg";
import { memberPerformanceRelease } from "./performance.js";
import {
  endpoints, kinds, maxMs, maxRequests, metrics, outcomes, releasePattern, routes, stages, tracePattern,
  type MemberLoad,
} from "../../src/features/MemberPlatform/performance-contract.js";
import { verifyNeonSession } from "./neon-session.js";
import { withVerifyFullSsl } from "./pg-ssl.js";

const maxBytes = 4096;
const integer = (n: unknown, max = maxMs): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= max;
const record = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);
const only = (v: Record<string, unknown>, keys: readonly string[]) => Object.keys(v).every(k => keys.includes(k));
const allowed = (v: unknown, values: readonly string[]) => typeof v === "string" && values.includes(v);

function validLoad(body: unknown): body is MemberLoad {
  if (!record(body) || !only(body, ["trace", "release", "route", "kind", "outcome", "ms", "stages", "requests"])) return false;
  if (typeof body.trace !== "string" || !tracePattern.test(body.trace)
      || typeof body.release !== "string" || !releasePattern.test(body.release)
      || !allowed(body.route, routes) || !allowed(body.kind, kinds) || !allowed(body.outcome, outcomes) || !integer(body.ms)) return false;
  if (!record(body.stages) || !only(body.stages, stages) || !Object.values(body.stages).every(value => integer(value))) return false;
  if (!Array.isArray(body.requests) || body.requests.length > maxRequests) return false;
  return body.requests.every(req => record(req)
    && only(req, ["endpoint", "offset", "status", "ms", ...metrics])
    && allowed(req.endpoint, endpoints) && integer(req.ms) && integer(req.offset)
    && (req.status === -1 || req.status === 0 || (integer(req.status, 599) && req.status >= 100))
    && metrics.every(key => !(key in req) || integer(req[key], key === "cold" ? 1 : maxMs)));
}

// Verify the existing Workspace binding in the same round trip as the write.
// Do not run onboarding or store the subject. Prune in bounded batches on
// accepted traffic so retention doesn't require a scheduled function.
export const writeLoad = `
  with authorized as (
    select 1 from identity.members m
    join neon_auth."user" u on u.id = m.auth_user_id
    join neon_auth.account a on a."userId" = u.id and a."providerId" = 'google'
    where u.id = $1 and u."emailVerified" is true and u.banned is not true
      and lower(u.email) = m.email and m.email like '%@helixnmbu.no'
      and a."accountId" = m.google_sub
    limit 1
  ), prune as (
    delete from telemetry.member_loads where trace in (
      select trace from telemetry.member_loads
      where recorded_at < now() - interval '14 days' and exists(select from authorized)
      order by recorded_at limit 50 for update skip locked
    )
  )
  insert into telemetry.member_loads (trace, release, server_release, route, kind, outcome, ms, stages, requests)
    select $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10::jsonb from authorized
    on conflict (trace) do nothing`;

let pool: pg.Pool | undefined;
async function save(sql: string, args: unknown[]) {
  if (!process.env.DATABASE_URL) throw new Error("Missing database configuration");
  if (!pool) {
    pool = new pg.Pool({
      connectionString: withVerifyFullSsl(process.env.DATABASE_URL),
      max: 1, connectionTimeoutMillis: 3000, query_timeout: 4000,
    });
    pool.on("error", () => console.warn("Member timing connection unavailable."));
  }
  await pool.query(sql, args);
}

export function createPerformanceHandler(verify = verifyNeonSession, store = save) {
  // Best-effort per-instance limit. Rotate the in-memory subject counters each active minute.
  const counts = new Map<string, number>();
  let minute = 0;
  return async (req: VercelRequest, res: VercelResponse) => {
    res.setHeader("Cache-Control", "no-store");
    const serverRelease = memberPerformanceRelease(req);
    if (!serverRelease) return res.status(404).end();
    if (req.method !== "POST") return res.status(405).end();
    if (!req.headers.origin) return res.status(403).end();
    if (req.headers["content-type"]?.split(";")[0] !== "application/json") return res.status(415).end();
    if (Number(req.headers["content-length"]) > maxBytes) return res.status(413).end();
    const token = req.headers.authorization?.match(/^Bearer (\S+)$/i)?.[1];
    if (!token) return res.status(401).end();
    const sample: unknown = req.body;
    if (!validLoad(sample)) return res.status(400).end();

    let subject: string;
    try {
      subject = (await verify(token)).userId;
    } catch {
      return res.status(401).end();
    }
    const now = Math.floor(Date.now() / 60_000);
    if (minute !== now) { counts.clear(); minute = now; }
    const count = counts.get(subject) ?? 0;
    if (count >= 60 || (!count && counts.size >= 1000)) return res.status(429).end();
    counts.set(subject, count + 1);
    try {
      await store(writeLoad, [
        subject, sample.trace, sample.release, serverRelease, sample.route, sample.kind,
        sample.outcome, sample.ms, JSON.stringify(sample.stages), JSON.stringify(sample.requests),
      ]);
      // Duplicate or unlinked sessions have the same opaque response.
      return res.status(204).end();
    } catch {
      console.warn("Member timing write unavailable.");
      return res.status(503).end();
    }
  };
}

export const performanceHandler = createPerformanceHandler();
