# Internal page switching

## What to measure

Start the clock on sidebar activation. Stop it on the frame after the destination's primary content becomes visible and usable. Track first visits and revisits separately. For the 10× goal, compare each route's p75 with one tenth of its own baseline under the same conditions. Report p95 and the time until secondary panels finish separately. A skeleton, a changed URL, or a new breadcrumb alone doesn't count.

## Local findings

The signed-in member shell and workspace directory already survive navigation. Home and Notifications are in the shell. On a first visit, other destinations can wait for page modules, rendering, and any data reads started on mount. Warming code can move part of that work ahead of the click. It helps less when someone clicks immediately, uses a deep link, or has already opened the page.

## Navigation benchmark

The comparison starts at `f0dafc2` and includes both rounds of changes. Each cell shows the median of three fresh Chromium contexts per revision at 1500 × 1000. The whole circuit is the median of the seven click times summed within each run. It excludes focus time and the pauses between clicks.

| Destination | First visit, before → after | Speedup | Revisit, before → after | Speedup |
| --- | ---: | ---: | ---: | ---: |
| Members | 290 → 146 ms | 1.99× | 81 → 56 ms | 1.45× |
| Projects | 483 → 151 ms | 3.20× | 192 → 132 ms | 1.45× |
| Departments | 223 → 108 ms | 2.06× | 245 → 93 ms | 2.63× |
| Tasks | 636 → 258 ms | 2.47× | 492 → 286 ms | 1.72× |
| Season Overview | 1025 → 503 ms | 2.04× | 1041 → 355 ms | 2.93× |
| Notifications | 165 → 69 ms | 2.39× | 214 → 70 ms | 3.06× |
| Home | 113 → 53 ms | 2.13× | 101 → 70 ms | 1.44× |
| Whole circuit | 2719 → 1248 ms | 2.18× | 2396 → 1061 ms | 2.26× |

The first circuit ranged from 2,421–4,999 ms before to 930–1,667 ms after. The 10× targets for the two circuit medians are about 272 ms and 240 ms, respectively. Neither was reached. Season Overview had the longest median switch in both passes.

Each context ran Members → Projects → Departments → Tasks → Season Overview → Notifications → Home twice. Focus preceded each click by 200 ms, and the next focus followed the measured frame by 300 ms. The revisions alternated in pairs, reversing the order in the second pair. Vite transforms were warmed before recording. The dedicated loopback fixture had 16 members, 20 projects and 108 tasks. Both servers used Vite in `member-local` serve mode with HMR off, production React dependencies, non-debug JSX and the same compiled global CSS. Route imports still used the development module graph. For Members, Projects, Departments and Tasks, the median number of TSX requests started after the click went from 14, 31, 5 and 5 respectively to zero in this sequence. A small sample on a shared machine estimates median performance only. Immediate clicks, different page sequences and larger seasons can give different results.

The Season Overview marker covers the progress section. The [local finance fixture](../../../src/features/Finance/local-finance-read.ts) marks income and spend unavailable. The browser results exclude that panel's complete load, production sign-in and live Neon latency. The separate service benchmark below measures the financial data path.

## Production bundle sizes

Each row measures the extra static JavaScript dependencies of a single destination after Home, counting each file once and gzipping it independently. Dynamic modules requested on demand are excluded. Use `npm run build` and trace the imports from the respective page in `dist/assets`. Transfer size and click latency measure different things.

| Destination | Original | Optimized | Change |
| --- | ---: | ---: | ---: |
| Members | 48.1 KiB | 8.3 KiB | −83% |
| Projects | 110.8 KiB | 17.0 KiB | −85% |
| Departments | 47.4 KiB | 5.3 KiB | −89% |
| Tasks / Season Overview | 81.7 KiB | 85.5 KiB | +5% |
| Home including shared modules | 333.2 KiB | 334.2 KiB | +0.3% |

The split moves work to the pages that use the controls. A user who visits Tasks after Projects will now fetch more of the editing code on Tasks. Hover and focus can also download modules for a page or editor that the user never opens.

## Finance service benchmark

With a current season, the [financial summary](../../../api/_lib/season-financials-service.ts) now runs three database calls per successful attempt after authentication, down from seven. Two calls still check the linked account, grants and view version. The middle statement reads finance presence, department facts, catalog, bank and cash flow in one snapshot. It omits the full funding scenario arrays. If an optional source fails, the service retries core data separately and isolates bank and cash-flow failures. A changed version or grant still triggers a retry or denial.

Using the [PGlite integration fixture](../../../test/api/_lib/season-financials.test.ts) after the unbudgeted allocation and version retry case, the median of seven sequential summary calls with a 25 ms delay per database query fell from 246 ms to 122 ms. With no added latency it was 47.4 ms before and 47.9 ms after. These measurements isolate the effect of four fewer round trips. They use a fixed authenticated identity and a small local dataset. No live database was involved.

## Repeat the interaction check

Run `npm run dev:member` in a fresh local browser profile. Open [Home with the full testing scenario](http://127.0.0.1:5190/?memberRole=platform_tester&testData=full). Wait until Season Overview appears in the sidebar, then run this in the browser console twice. Reload in a fresh profile for a new cold run. This uses the normal development runtime, so compare like-for-like runs. Development timings include React's additional checks and Vite's individual module requests.

```js
async function measureMemberSwitches() {
  if (location.origin !== "http://127.0.0.1:5190" ||
      !localStorage.getItem("helix-platform-testing-scenario-v1")) {
    throw new Error("Open the full member-local fixture on loopback first.")
  }
  const markers = {
    Members: 'table[aria-label="Members list"] tbody tr',
    Projects: 'table[aria-label="Projects list"] tbody tr',
    Departments: 'section[aria-label="Departments"] tbody tr',
    Tasks: 'button[aria-label="Refresh tasks"]:enabled',
    "Season Overview": "#progress-title",
    Notifications: "#member-notifications-title",
    Home: "#workspace-home-title",
  }
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
  const frame = () => new Promise(resolve => requestAnimationFrame(resolve))
  const rows = []
  for (const [name, selector] of Object.entries(markers)) {
    const button = document.querySelector(`button[data-sidebar="menu-button"][aria-label="${name}"]`)
    button.focus()
    await wait(200)
    const start = performance.now()
    button.click()
    do {
      await frame()
      if (performance.now() - start > 10000) throw new Error(`${name} timed out`)
    } while (!document.querySelector(selector)?.getClientRects().length)
    await frame()
    rows.push({ name, milliseconds: Math.round(performance.now() - start) })
    await wait(300)
  }
  console.table(rows)
}
await measureMemberSwitches()
```

## Implementation notes

- The [sidebar](../../../src/libs/components/nav-main.tsx) starts a [route import](../../../src/features/MemberPlatform/member-pages.ts) on focus or after 60 ms of pointer hover. Leaving early cancels the timer. The page still controls its data requests and access checks. The expanded sidebar skips tooltips for labels that are already visible.
- Tasks and Season Overview use an already loaded [project workspace](../../../src/features/ProjectManagement/repository.ts) on the first render when the directory grants access and the viewer matches. The existing 30-second lifetime and invalidation still apply. A miss uses the normal loading and error paths.
- Project and directory dates reuse formatters. The progress chart reuses its series until the tasks, history or Oslo date change. The browser's resize observer handles initial label measurement and later resizes.
- Projects and Departments load separate list and detail modules. Direct URLs resolve to the detail module immediately. Focusing or hovering an eligible row warms that module. The Members editor and project creation form load on demand. Read-only indicators no longer bring calendar and command controls into Projects.
- The browser can skip layout and painting of offscreen Season Overview tables through `content-visibility: auto`. Rows stay mounted for focus and in-page search. The assignee picker builds and filters options only while open.

## Validating the 10× target

Capture a larger set of signed-in production traces with representative data. Separate route transfer, render time and API waits. Record immediate clicks separately from clicks after focus or hover. Track route templates, durations and cache hits only. Exclude member identifiers, query strings and response bodies. Check the full finance panel and repeat visits to Tasks and Season Overview before interpreting local medians as a production gain.
