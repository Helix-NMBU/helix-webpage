# Member platform performance baseline and first changes

These are local comparisons against `1b069c9` on the `work` branch. They use production builds with synthetic API responses and local PGlite and PostgreSQL databases. The tests exercise real application code without credentials, user records, remote databases or deployment changes. Timings describe this machine and these fixtures. An intermittent production delay could also involve network distance, connection waits, service cold starts or contention.

## Changes measured independently

| Scenario | Before | After | What still happens |
| --- | ---: | ---: | --- |
| Home as an authorized recruiter, 205 applicants | 4 private data requests | 0 | The permission check still runs. Recruiting reads three pages and positions on entry and refreshes on return. |
| Home with an empty recruiting dataset, after deferring Recruiting | 9 API requests | 7 | Two connection flags travel with the authenticated access response. Each integration checks access separately. |
| Returning from Recruiting to Home in the same tab, after deferring Recruiting | 2 API requests | 0 | Focus and successful disconnects refresh the access response. Older servers without the flags still use status endpoints. |
| Ordinary member visit with the platform module held back | 0 session reads started while waiting | 1 | One session read, one token request and one login POST in total on both builds. Login and callback handling are unchanged. |
| Inbox mount, open read, open unread, reopen cached message | 4 list reads | 1 | Two detail reads and one successful mark-read POST in both cases. Focus, search and manual refresh still work. |
| Pointer sweeps over three messages | 3 speculative body reads | 0 | Hover or focus waits 150 ms. One speculative read can run at a time. Selection bypasses the delay. |
| Project tab and sidebar over seven refreshes | 14 summaries + 7 details | 7 summaries + 7 details | Mount, focus, storage, visibility, workspace update, grant change and 30-second poll each request an authorized summary and detail. |
| Cross-tab view preference change after sharing summaries | 1 summary + 1 detail | 0 | Unknown storage keys, local access changes and full clears still refresh. |
| One project requested by a lead with 25 candidates | 29 SQL calls | 5 | Verification, scope authorization, totals, department ownership and the approved-only projection still run where applicable. The full directory still resolves every eligible scope. |

### Where the work changed

- [App startup](../../src/App.tsx) calls [the session helper](../../src/features/MemberCV/session.ts) while the member module downloads. [App tests](../../src/App.test.tsx) hold the import back to verify ordering and cover callbacks, login errors, hidden pages, narrow viewports and non-member routes.
- [RecruitmentAccess](../../src/features/MemberPlatform/RecruitmentAccess.tsx) retains the session check. [RecruitmentPortal](../../src/features/Recruitment/RecruitmentPortal.tsx) owns the existing fresh read on entry. [Connection badges](../../src/features/MemberPlatform/WorkspacePreview.tsx) use [member access](../../api/_lib/member-access-service.ts) when available.
- [MailWorkspace](../../src/features/MemberPlatform/MailWorkspace.tsx) schedules speculative reads and reconciles confirmed labels. [Mail tests](../../src/features/MemberPlatform/MailWorkspace.test.tsx) exercise late list responses, rejected actions, unread-only pagination, hover and selection.
- [The budget repository](../../src/features/Finance/project-budget-repository.ts) shares work between the panel and widget. [The lifecycle tests](../../src/features/Finance/ProjectBudgetReads.test.tsx) cover concurrent readers. [Server-side scope discovery](../../api/_lib/finance-project-budget-foundation.ts) filters by project before enumerating scopes. [Budget authorization tests](../../test/api/_lib/project-budget-member-read.test.ts) check the query budget and department selection.

### Freshness and isolation

- Budget readers share only a pending GET for the same authenticated owner, exact token and project. Department-filtered requests stay separate. Cancellation, writes, account changes and grant loss have dedicated tests. The response leaves the shared map on settlement.
- The Home flags use member-keyed existence checks in the existing self query. Calendar also checks the signed-in email. They require the existing Gmail and Calendar tables from migrations 003 and 094. No token material is added to this response.
- Inbox reconciles read labels after a confirmed operation. Opening a cached message uses session memory. An active search can require another list read because labels affect Gmail search results. Leaving the authenticated workspace clears mail data, including after explicit sign-out. A test that retained a list after logout before this change now sees no list or connection state. Late speculative responses cannot restore cleared entries.
- No new browser persistence, shared cache service, data migration, paid tier or serverless endpoint is involved.

## Timing results

| Interaction or service | Median before → after | p95 before → after |
| --- | ---: | ---: |
| Home title, fresh browser context | 471.5 → 412 ms | 562 → 509 ms |
| First Recruiting visit, empty results | 122 → 111 ms | 149 → 166 ms |
| Return to Home, same tab | 44 → 43 ms | 46 → 45 ms |
| Select a cached, already-read message | 48 → 11 ms | 66 → 15 ms |
| PostgreSQL 17.12, lead opening one of 25 projects | 29.69 → 16.68 ms | 36.01 → 21.64 ms |
| PostgreSQL 17.12, lead opening one of two projects | 13.98 → 13.65 ms | 20.08 → 20.93 ms |
| PostgreSQL 17.12, approved-only member, 25 projects | 10.18 → 10.12 ms | 12.13 → 12.63 ms |
| PGlite, lead opening one of 25 projects | 24.97 → 10.79 ms | 31.66 → 12.21 ms |
| PGlite, lead opening one of two projects | 11.74 → 11.35 ms | 15.33 → 14.12 ms |
| PGlite, approved-only member, 25 projects | 8.84 → 8.79 ms | 10.59 → 9.73 ms |
| PGlite, 25 projects, **simulated** 5 ms delay per SQL call | 185.04 → 39.29 ms | 311.81 → 44.27 ms |

**Browser method.** Forty samples per build, alternating order, 1,500 × 1,000 viewport, reduced motion, 25 ms artificial delay per API call. Each Home sample starts a new context using locally served assets and the actual authentication client. The marker is the next animation frame after the Home title or Recruiting empty state is visible. It does not measure all content, a physical screen paint, real Google requests or a cold remote service. Inbox uses a separate warm tab per build, a 25-row list and two previously opened messages. It measures from a scripted click to the first frame with the correct subject, enabled Reply and enabled row. They must stay ready for 150 ms, excluded from the result. One new-build mail sample reached 85 ms. These small samples are useful for direction and repeatability, with limited precision in the tail.

**Isolating startup changes.** A separate 12-run comparison per build added one change at a time. The largest observed drop followed starting the session while loading the platform module. This operation still verifies the account before mounting the workspace. It runs only for ordinary foreground member visits on supported desktop screens.

| Cumulative build | Home requests | Median Home | Median Recruiting | Median return |
| --- | ---: | ---: | ---: | ---: |
| Original | 11 | 476 ms | 122 ms | 43 ms |
| Defer applications and positions | 9 | 457 ms | 113.5 ms | 42 ms |
| Include the connection flags with access | 7 | 468.5 ms | 121 ms | 43 ms |
| Overlap verification and module load | 7 | 412 ms | 112.5 ms | 44 ms |

The two removed status reads ran beside other work. The smaller sample did not show a Home latency improvement from the flags alone. Their benefit here is fewer requests. The small timing differences between adjacent builds may be noise.

**Trade-off.** The Recruiting p95 increased by 17 ms in this run. The first visit now waits for the authorized page read. The previous version could briefly show a preloaded result while refreshing. The marker records the first visible empty state, which could be that earlier result. Forty observations cannot establish a sustained tail regression. Returning Home saved requests with almost no change in visible time. A separate check populated three pages with 205 synthetic applicants and marked on-route results with different IDs from any preload. The script waited for a fresh row to render and verified all 205 records were present. Across 12 samples per build the median changed from 258.5 to 206.5 ms, with ranges of 226–312 and 196–229 ms respectively. That sample is too small for a reliable p95. Home requests were 13 → 7 in this scenario. Keep applicant records off unrelated pages.

**Database method.** For the native PostgreSQL comparison, an initial sequential run also sped up the unchanged two-query path. To control for warm-up effects, the table uses a repeat with 12 warm-ups and 100 measured reads per version and role. Both services used a single loopback PostgreSQL connection and the same fixture, alternating order at every pair. Complete responses matched in every pair. The approved-only path showed little change. The two-project case saved one SQL call and showed a small p95 increase. The benefit is clearest for leads with many projects.

The checked-in PGlite runner uses four warm-ups then 40 reads per case. Both database comparisons use nearest-rank percentiles. The same finance service fixture creates an approved NOK 1,000 budget and checks its project and amount after each read. Identities are preauthenticated. Durations include query execution and application logic, excluding HTTP and authentication. The SQL count is the number of database calls made by the application, excluding SQL statements executed inside a database function. The delay experiment deliberately sleeps at each call. Its numbers illustrate sensitivity to sequential calls and timer jitter. They do not predict the actual hosting penalty.

**Cost of the badge flags.** In a separate two-member PGlite fixture, 100 alternating `self` reads per version after 12 warm-ups kept the SQL count at two. Median time changed from 1.476 to 1.579 ms and p95 from 2.031 to 2.262 ms. The endpoint does slightly more database work in this sample. Home avoids two API round trips. The browser fixture holds the self response delay fixed. The two measurements address different parts of the system.

The raw entry module grew from 523,546 to 526,766 bytes. The member module fell from 376,818 to 375,984 bytes. Combined gzip size at level 6 grew by 754 bytes. This comparison covers only those two chunks. The build still warns about large JavaScript chunks. Future bundle work should use a real loading trace to decide which dependencies to split.

## Reproduce locally

Use Node 24, the locked dependencies and Playwright Chromium. Set `CHROMIUM_PATH` if using a system Chromium. The runs used Node 24.22.3, npm 11.19.1 and Chromium 156.0.8078.79. The repository specifies npm 11.17.x. The browser harness intercepts the internal hostname in memory, blocks service workers and disables DNS resolution. Use a clean shell without real service configuration.

From the repository root, run `npm ci` if dependencies are missing, then run the following in a POSIX shell. The temporary directory keeps the comparison build separate from the current checkout.

```sh
base=$(mktemp -d)
git archive 1b069c9 | tar -x -C "$base"
ln -s "$PWD/node_modules" "$base/node_modules"
cp scripts/benchmark-project-budget.ts "$base/scripts/"
(cd "$base" && VITE_NEON_AUTH_URL=/api/auth npm run build)
VITE_NEON_AUTH_URL=/api/auth npm run build
node scripts/benchmark-member.mjs 40 "$base/dist" dist
node scripts/benchmark-member.mjs --populated 12 "$base/dist" dist
node scripts/benchmark-member.mjs --mail 40 "$base/dist" dist
(cd "$base" && node --import tsx scripts/benchmark-project-budget.ts)
node --import tsx scripts/benchmark-project-budget.ts
```

The included scripts reproduce the browser and PGlite scenarios. The native PostgreSQL cross-check used the same setup as [the isolated PostgreSQL suite](../../test/api/_lib/project-budget-member-read.postgres.test.ts), using a disposable loopback database with the same migrations for both versions. The second service was created with the same DB adapter and identity fixture. The driver alternated the two `projectBudgets(role, projectId)` calls and checked deep equality outside the timed interval.

Run one timing command at a time after the test suite exits. The browser script alternates build order. It reports per-interaction counts, median, range and p95 for at least 40 samples. Use request and SQL counts for deterministic regression tests. Wall-clock timings on shared machines are noisy.

## Verification and rollout

- TypeScript checks for app, API, API runtime and browser tests, repository lint, build and three deployment guard tests passed. The build used 7.81 MB of the 10 MB static budget and 11 of 11 configured functions. No deployment was performed.
- All 20 targeted Playwright checks passed across runs. Finance access and project ordering timed out during concurrent work and passed on their own with the original timeouts.
- A first unit run overlapped edits and loaded inconsistent versions of the budget storage helper. All five affected or timed-out files passed on a fresh run. A subsequent full run with local PostgreSQL reported 2,895 passes, two sponsor test timeouts and one skip. Both timed-out tests passed individually without raising the timeout. The remaining skip needs the optional `ATTIO_IMPORT_SNAPSHOT` input. All 92 PostgreSQL integration tests also passed in a dedicated run. Both temporary database instances were stopped.
- The working branch was two commits behind the local `origin/main` at `7587c74`. The patch applied cleanly in a scratch compatibility check. All timing and functional results refer to the working revision and its changes.

After approval for a separate release, compare the same routes and roles at equal traffic. Track time to usable Home, click to enabled Reply, requests per navigation, SQL calls per budget and p50/p95 handler latency by project-count bucket. Separate first loads from same-tab navigation and isolate cold starts. Compare errors, denied reads, grant changes, stale unread counts and disconnect behavior as well. Collect route templates and timings only. Exclude tokens, email, message content, raw URLs, applicant records and financial values.
