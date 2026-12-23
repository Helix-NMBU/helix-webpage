import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, expect, it } from "vitest";

const migration = readFileSync(new URL("../db/migrations/099_member_performance.sql", import.meta.url), "utf8");
const report = readFileSync(new URL("../db/reports/member-performance.sql", import.meta.url), "utf8");
type Row = Record<string, unknown>;
let loads: Row[], requests: Row[], traces: Row[];

beforeAll(async () => {
  const db = new PGlite();
  try {
    await db.exec(migration);
    await db.exec(`
      insert into telemetry.member_loads
        (trace, release, server_release, route, kind, outcome, ms, stages, requests)
      select gen_random_uuid(), repeat('a',40), repeat('b',40), '/projects', 'initial', 'usable', 300+i,
             '{"ttfb":12,"session":22,"token":10,"login":20}',
             jsonb_build_array(jsonb_build_object(
               'endpoint','workspace','offset',100,'ms',i,'status',200,'cold',(i=100)::int
             )) || case when i=100 then '[
               {"endpoint":"access","offset":90,"ms":80,"status":200,"cold":0,
                "app":70,"auth":12,"pool":3,"sql":25,"queries":4,"upstream":14},
               {"endpoint":"workspace","offset":200,"ms":180,"status":403},
               {"endpoint":"workspace","offset":210,"ms":170,"status":503},
               {"endpoint":"workspace","offset":220,"ms":160,"status":0},
               {"endpoint":"workspace","offset":245,"ms":155,"status":-1}
             ]'::jsonb else '[]'::jsonb end
      from generate_series(1,100) as i;

      insert into telemetry.member_loads
        (recorded_at, trace, release, server_release, route, kind, outcome, ms, stages, requests)
      select now() - age_days * interval '1 day', gen_random_uuid(), repeat(client,40), repeat(server,40),
             route, kind, outcome, ms, '{}', requests::jsonb
      from (values
        (0,'a','b','/projects','initial','rendered',700, '[{"endpoint":"workspace","offset":20,"ms":480,"status":200}]'),
        (0,'a','b','/projects','initial','rendered',900, '[]'),
        (0,'a','b','/projects','initial','failed',9000, '[]'),
        (0,'a','b','/projects','initial','failed',7000, '[{"endpoint":"workspace","offset":10,"ms":500,"status":200}]'),
        (0,'a','b','/projects','initial','timeout',120000, '[]'),
        (0,'a','b','/projects','initial','abandoned',3000, '[]'),
        (0,'a','b','/projects','reload','usable',10, '[]'),
        (0,'a','b','/projects','back_forward','usable',11, '[]'),
        (0,'a','b','/projects','spa','usable',12, '[]'),
        (0,'a','b','/mail','initial','usable',13, '[]'),
        (0,'c','b','/projects','initial','usable',14, '[]'),
        (0,'a','d','/projects','initial','usable',15, '[]'),
        (8,'a','b','/projects','initial','usable',60000, '[{"endpoint":"workspace","offset":0,"ms":60000,"status":200}]')
      ) as samples(age_days, client, server, route, kind, outcome, ms, requests);
    `);
    await db.exec("begin read only");
    [loads, requests, traces] = (await db.exec(report)).map(result => result.rows as Row[]);
    await db.exec("rollback");
  } finally {
    await db.close();
  }
}, 30_000);

const cohort = {
  release: "a".repeat(40), server_release: "b".repeat(40), route: "/projects", kind: "initial",
};

it("uses continuous medians and discrete p95 for separate outcomes within each seven-day cohort", () => {
  const totals = loads.filter(row => row.observed_start === "all");
  expect(totals).toHaveLength(7);
  expect(totals).toContainEqual(expect.objectContaining({
    ...cohort, loads_n: 106, failed_n: 2, timeout_n: 1, abandoned_n: 1,
    usable_n: 100, usable_p50_ms: 350.5, usable_p95_ms: 395, usable_warning: null,
    rendered_n: 2, rendered_p50_ms: 800, rendered_p95_ms: 900, rendered_warning: "small sample",
  }));
});

it("requires explicit cold or warm evidence and counts a mixed page once as cold", () => {
  expect(loads).toContainEqual(expect.objectContaining({ ...cohort, observed_start: "cold", loads_n: 1, usable_p50_ms: 400 }));
  expect(loads).toContainEqual(expect.objectContaining({ ...cohort, observed_start: "warm", loads_n: 99, usable_warning: "small sample" }));
  expect(loads).toContainEqual(expect.objectContaining({ ...cohort, observed_start: "unknown", loads_n: 6, usable_p95_ms: null }));
});

it("excludes pending, unsuccessful and failed-page calls from completed API timings", () => {
  const endpoint = { ...cohort, endpoint: "workspace", observed_start: "all" };
  expect(requests).toContainEqual(expect.objectContaining({
    ...endpoint, outcome: "usable", loads_n: 100, requests_n: 104, timed_n: 100,
    http_2xx_n: 100, http_4xx_n: 1, http_5xx_n: 1, network_error_n: 1, pending_n: 1,
    headers_p50_ms: 50.5, headers_p95_ms: 95, timing_warning: null,
  }));
  expect(requests).toContainEqual(expect.objectContaining({
    ...endpoint, outcome: "rendered", timed_n: 1, headers_p50_ms: 480, timing_warning: "small sample",
  }));
  expect(requests).toContainEqual(expect.objectContaining({
    ...endpoint, outcome: "failed", http_2xx_n: 1, timed_n: 0, headers_p50_ms: null, headers_p95_ms: null,
  }));
});

it("ranks whole traces before expanding the waterfall and retains failures without requests", () => {
  const usable = traces.filter(row => row.outcome === "usable");
  expect(new Set(usable.map(row => row.trace)).size).toBe(10);
  const slowest = usable.filter(row => row.slow_rank === 1);
  expect(slowest.map(row => row.request_offset_ms)).toEqual([90, 100, 200, 210, 220, 245]);
  expect(slowest[0]).toMatchObject({
    ...cohort, page_ms: 400, endpoint: "access", observed_start: "warm", headers_ms: 80,
    ttfb_ms: 12, session_ms: 22, token_ms: 10, login_ms: 20, app_ms: 70, auth_ms: 12,
    pool_ms: 3, sql_ms: 25, query_count: 4, upstream_ms: 14,
  });
  expect(slowest[4]).toMatchObject({ status: 0, network_error_ms: 160, headers_ms: null });
  expect(slowest[5]).toMatchObject({ status: -1, pending_elapsed_ms: 155, headers_ms: null, auth_ms: null });
  expect(traces).toContainEqual(expect.objectContaining({
    outcome: "failed", slow_rank: 1, page_ms: 9000, endpoint: null, login_ms: null,
  }));
});
