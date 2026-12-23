# Measuring member load times

The first instrumented release establishes a baseline. Historical browser timings are unavailable. Keep the collection policy and readiness markers stable across the baseline and the next release.

## Rollout after approval

1. Review [migration 099](../../db/migrations/099_member_performance.sql) and the pending migration list with the [Neon setup procedure](../neon-setup.md). Apply the approved migration before releasing the app. Do not apply unrelated pending migrations. The runtime database role needs access to the existing member and Neon Auth binding and must be the owner of the private telemetry table or have equivalent tightly scoped access. The table has row security enabled and no browser role policies. Never grant access to public or authenticated browser roles.
2. Verify that Vercel's system variables `VERCEL_ENV=production` and the 40-character lowercase `VERCEL_GIT_COMMIT_SHA` are available at both build and runtime. No new service, key, public API route, scheduled job or paid plan is required. A missing SHA prevents page collection. `HELIX_PERFORMANCE=off` disables collection on the next build and deployment. An old tab might still try to send a sample, which the disabled handler rejects.
3. After release, open Home in an ordinary signed-in foreground desktop tab. Check that the login and workspace requests share an `x-helix-trace` and return `Server-Timing`. A single POST to the performance module follows the readiness mark. Verify a matching row by trace using the third [report query](../../db/reports/member-performance.sql). HTTP 204 is also returned for unlinked accounts and duplicates. Confirm a distinct SPA sample for navigation and a separate reload sample. Do not export raw network logs, which can include credentials.
4. Review function invocation counts, Neon compute hours, storage and collection errors after a day. Start with a week of traffic, comparing the same weekdays and hours across releases if possible. There is no separate license fee. For every 1,000 eligible loads, expect up to 1,000 additional short function invocations and 1,000 parameterized database statements, including some on otherwise fully cached navigations. Those can keep compute warm. The zero incremental spend assumption depends on existing quota headroom. Disable on unacceptable overhead, volume, or recurring timing-write warnings.

## Read the numbers

Run [member-performance.sql](../../db/reports/member-performance.sql) in an authorized read-only session. The three queries cover the last seven days by server receipt time. Adjust the time predicate in each for matched windows. Compare like routes, navigation kinds, outcomes and releases. `release` identifies the browser bundle and `server_release` the receiver. A tab can outlive a deployment, so exclude mixed revisions from clean release comparisons. Browser events can be lost or forged. Use them for diagnostics only.

- Start with the `all` row per cohort. The other rows break down the same samples. Check counts of failures, timeouts and abandonments before interpreting faster successful loads. A p95 from fewer than 100 successful samples is flagged. Even at 100, only five observations are above that rank. Compare multiple windows before declaring a regression.
- The median interpolates the middle pair. p95 uses the nearest rank. Both are in milliseconds. `initial` starts at the browser's document time origin. It includes redirects, connection setup, download and startup. A new document can still have a warm cache. `reload` and document `back_forward` are separate. In-document path changes, including Back, use `spa`. Timing starts on the history entry change, with a router commit fallback where the Navigation API is unavailable. That fallback can miss pre-commit waiting. Same-path query or fragment changes and restored back-forward cache snapshots do not count as new loads.
- A successful mark waits for React to commit and for two animation frame callbacks, allowing a paint opportunity. Home waits for member access and workspace data. Projects, Members and Departments indexes wait for their directory. Inbox waits for an enabled list or empty result. Recruiting waits for permission and its list. Other routes measure the first route render inside Suspense, which can still include a feature-specific loading state. Profile waits for its deferred module. The Inbox connection prompt also counts as rendered. Keep these values separate from time to usable content.
- `failed` denotes a reported route or data failure. A backgrounded tab, a page exit or an interrupted navigation before the mark is `abandoned`. A 120-second cutoff yields `timeout`. The browser never initiates a login or refresh for a measurement. A missing or expiring cached token, pre-login failure, hidden start, blocked browser, lost keepalive or page crash can leave no row. Check server logs for slow and failed login requests separately. Counts are lower bounds.
- The request report includes up to the first twelve instrumented calls starting during a navigation. Request duration ends at response headers. A pending call has status -1 and an elapsed lower bound. A network error has status 0. Check both counts because requests finishing after the marker cannot contribute to the successful API percentiles. Standalone actions outside page loads can appear only in server logs.

## Trace a slow load

Find a slow or failed trace in the third query. Filter the ranked input by route or trace UUID to narrow it down. Compare against a normal trace for the same route and release. Follow request offsets and durations along the longest chain. Concurrent requests overlap and authentication includes database work.

| Field | Interpretation |
| --- | --- |
| ttfb, session, token, login | Initial document to first byte, SDK session lookup, token acquisition and member login. Token and login can also appear in individual request rows. |
| app, auth | Time in the API handler until headers and the portion spent in member authentication. Platform startup before the handler is outside app time. |
| pool, sql, queries | Time waiting for pool checkout including connection setup, driver query wall time including network and decoding, and driver call count. Inspect slow SQL in the database separately. |
| upstream | Time waiting on instrumented Google or auth proxy operations. Parallel intervals in one stage are counted once. |
| cold | First invocation observed in this server module. It cannot establish whether the database resumed or the browser used cache. No timing header means unknown. |

For example, high pool time after idle warrants checking Neon operation timestamps. High SQL time with many calls warrants tracing sequential round trips. A large difference between headers time and app time can include network, platform queueing and startup. High Gmail list upstream time points to the Google dependency. These are investigation leads. Corroborate them before changing infrastructure.

On Vercel, search by trace UUID while logs are retained. Each traced handler logs a fixed JSON summary for responses taking at least one second, HTTP errors, and a random 10% of other calls. This biased log sample is unsuitable for computing percentiles. The browser uses one random ID per navigation, with fresh IDs for later standalone requests. The SDK session lookup has browser stage timing and can correlate a same-origin proxy log outside verifier exchanges. It does not expose the raw response to the timing collector.

## Privacy and retention

Only the production member origin collects browser samples. No browser storage, cookies for telemetry, persistent tracking IDs, member identifiers, query strings, SQL values, exception text or message content enter the measurements. The collector takes the existing bearer token in the authorization header, omits cookies, refuses redirects and sends at most the origin as referrer. The API validates a closed schema, verifies the Neon token and checks a verified, unbanned, linked Google identity in the insert statement. The per-instance rate limit retains at most 1,000 subjects in a minute bucket, cleared on the next verified request in another minute. It allows 60 submissions per subject per minute per instance. It is not a global quota.

The load table has a unique trace key and no read endpoint. A separate single-connection pool limits interference with member queries. The application never waits for the diagnostic POST and never retries it. Each accepted write can purge up to 50 rows older than 14 days. Purging pauses when traffic stops. Arrange owner cleanup of expired rows when disabling or retiring collection. Vercel's own request metadata, logs and database backups follow their separate retention policies. Treat traces and timestamps as internal operational data.

## Verify locally

Use the repository's Node 24 environment with no service credentials. The test build below uses a synthetic revision. The Chromium fixture intercepts or aborts every request, disables DNS and exercises the production-only code paths. It checks a delayed workspace, trace correlation, Inbox, Back, reload and Recruiting.

```sh
node_modules/.bin/vitest run --maxWorkers=2 src/features/MemberPlatform/performance.test.ts test/api/_lib/performance.test.ts test/member-performance.test.ts test/member-performance-report.test.ts
VERCEL_ENV=production VERCEL_GIT_COMMIT_SHA=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa VITE_NEON_AUTH_URL=/api/auth npm run build
node scripts/benchmark-member.mjs --telemetry 1 dist
```

Set `CHROMIUM_PATH` for a system Chromium. Rebuild normally before using the [local performance benchmarks](../testing/member-performance.md). Local timings do not establish production latency.
