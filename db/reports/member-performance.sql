-- Run any of these read-only queries as the telemetry owner in the Neon SQL editor.
-- All use the last seven days of received samples. Compare matching routes and
-- navigation kinds. release identifies the browser build and server_release
-- identifies the ingestion build. Missing beacons or sessions are unobserved.
-- Use the 'all' rows for totals. The other rows break down those same samples.
-- Treat p95 below 100 observations as provisional.

-- 1. Page loads. Each trace contributes once, including pages with no API calls.
-- A cold indication from any recorded handler takes precedence. Warm means at
-- least one explicit warm observation and no cold indication. This describes
-- function processes only. Database wake-up and browser cache state are unknown.
with loads as (
  select release, server_release, route, kind, outcome,
         case when requests @> '[{"cold":1}]' then 'cold'
              when requests @> '[{"cold":0}]' then 'warm'
              else 'unknown' end as observed_start,
         case when outcome = 'usable' then ms end as usable_ms,
         case when outcome = 'rendered' then ms end as rendered_ms
  from telemetry.member_loads
  where recorded_at >= now() - interval '7 days'
)
select release, server_release, route, kind, coalesce(observed_start, 'all') as observed_start,
       count(*) as loads_n,
       count(*) filter (where outcome = 'failed') as failed_n,
       count(*) filter (where outcome = 'timeout') as timeout_n,
       count(*) filter (where outcome = 'abandoned') as abandoned_n,
       count(usable_ms) as usable_n,
       percentile_cont(0.5) within group (order by usable_ms) as usable_p50_ms,
       percentile_disc(0.95) within group (order by usable_ms) as usable_p95_ms,
       case when count(usable_ms) between 1 and 99 then 'small sample' end as usable_warning,
       count(rendered_ms) as rendered_n,
       percentile_cont(0.5) within group (order by rendered_ms) as rendered_p50_ms,
       percentile_disc(0.95) within group (order by rendered_ms) as rendered_p95_ms,
       case when count(rendered_ms) between 1 and 99 then 'small sample' end as rendered_warning
from loads
group by release, server_release, route, kind, rollup(observed_start)
order by route, kind, release, server_release, observed_start;

-- 2. Observed requests, up to 12 per load. A trace can include repeated calls.
-- Times cover fetch through response headers on successful 2xx reads during
-- usable or rendered loads. The two outcomes remain separate. A pending call
-- has only a lower bound at page completion and never enters the percentiles.
with reads as (
  select l.release, l.server_release, l.route, l.kind, l.outcome, l.trace,
         r.endpoint, r.status,
         case r.cold when 1 then 'cold' when 0 then 'warm' else 'unknown' end as observed_start,
         case when l.outcome in ('usable', 'rendered') and r.status between 200 and 299
              then r.ms end as headers_ms
  from telemetry.member_loads l
  cross join lateral jsonb_to_recordset(l.requests) as r(endpoint text, status int, ms int, cold int)
  where l.recorded_at >= now() - interval '7 days'
)
select release, server_release, route, kind, outcome, endpoint,
       coalesce(observed_start, 'all') as observed_start,
       count(distinct trace) as loads_n, count(*) as requests_n,
       count(*) filter (where status = -1) as pending_n,
       count(*) filter (where status = 0) as network_error_n,
       count(*) filter (where status between 100 and 199) as http_1xx_n,
       count(*) filter (where status between 200 and 299) as http_2xx_n,
       count(*) filter (where status between 300 and 399) as http_3xx_n,
       count(*) filter (where status between 400 and 499) as http_4xx_n,
       count(*) filter (where status between 500 and 599) as http_5xx_n,
       count(headers_ms) as timed_n,
       percentile_cont(0.5) within group (order by headers_ms) as headers_p50_ms,
       percentile_disc(0.95) within group (order by headers_ms) as headers_p95_ms,
       case when count(headers_ms) between 1 and 99 then 'small sample' end as timing_warning
from reads
group by release, server_release, route, kind, outcome, endpoint, rollup(observed_start)
order by endpoint, route, kind, outcome, release, server_release, observed_start;

-- 3. The ten slowest traces per outcome, including failures with no request.
-- Add a route, release or trace predicate inside ranked to narrow the search.
-- Offsets are relative to navigation. Overlapping calls and nested server
-- timings cannot be added together. Absent timings stay null.
with ranked as (
  select recorded_at, trace, release, server_release, route, kind, outcome, ms, stages, requests,
         row_number() over (partition by outcome order by ms desc, recorded_at desc, trace) as slow_rank
  from telemetry.member_loads
  where recorded_at >= now() - interval '7 days'
)
select l.recorded_at, l.trace, l.release, l.server_release, l.route, l.kind,
       l.outcome, l.slow_rank, l.ms as page_ms,
       (l.stages->>'ttfb')::int as ttfb_ms, (l.stages->>'session')::int as session_ms,
       (l.stages->>'token')::int as token_ms, (l.stages->>'login')::int as login_ms,
       r.endpoint, r."offset" as request_offset_ms, r.status,
       case when r.status >= 100 then r.ms end as headers_ms,
       case when r.status = -1 then r.ms end as pending_elapsed_ms,
       case when r.status = 0 then r.ms end as network_error_ms,
       case r.cold when 1 then 'cold' when 0 then 'warm' else 'unknown' end as observed_start,
       r.app as app_ms, r.auth as auth_ms, r.pool as pool_ms, r.sql as sql_ms,
       r.queries as query_count, r.upstream as upstream_ms
from ranked l
left join lateral jsonb_to_recordset(l.requests) as r(
  endpoint text, "offset" int, status int, ms int, cold int, app int, auth int,
  pool int, sql int, queries int, upstream int
) on true
where l.slow_rank <= 10
order by l.outcome, l.slow_rank, r."offset", r.endpoint;
