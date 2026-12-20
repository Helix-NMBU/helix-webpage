# Platform architecture and navigation delivery

[HELIX-104](https://linear.app/helixnmbu/issue/HELIX-104/platform-architecture-and-navigation) · [Approved specification, revision 1](spec.md) · Helix-NMBU/helix-webpage

Henrik approved revision 1, publication to Linear and delivery from the latest main on 20 December 2026. The integration branch is `codex/platform-architecture-and-navigation` based on `main` at 2b31c94fa00d2b3743462cb544f3acfb10602a97. The initial checkout contains unrelated work. The integration and worker worktrees use `/Users/henrik.noteless/.codex/worktrees/<branch suffix>/helix-webpage`. Each branch uses the codex/ prefix. See the linked briefs for requirements and acceptance checks.

| Ticket | Linear | Branch suffix | Prerequisites | Integration |
| --- | --- | --- | --- | --- |
| PAN-01 | [HELIX-105](https://linear.app/helixnmbu/issue/HELIX-105/pan-01-preserve-member-destinations-across-sign-in) | pan-01-return-links | None | Verified at `4d3c498` |
| PAN-02 | [HELIX-106](https://linear.app/helixnmbu/issue/HELIX-106/pan-02-keep-team-work-and-favorite-people-easy-to-find) | pan-02-teams-members | None | Verified after review at `7c8b078` |
| PAN-03 | [HELIX-107](https://linear.app/helixnmbu/issue/HELIX-107/pan-03-resolve-project-membership-in-each-module) | pan-03-module-scope | None | Verified at `6982bfc` |
| PAN-04 | [HELIX-108](https://linear.app/helixnmbu/issue/HELIX-108/pan-04-open-shared-project-lists-boards-and-timelines-by-module) | pan-04-module-projects | PAN-03 | Verified after review at `7c8b078` |
| PAN-05 | [HELIX-109](https://linear.app/helixnmbu/issue/HELIX-109/pan-05-open-shared-task-lists-and-boards-by-module) | pan-05-module-tasks | PAN-03 | Verified after review at `7c8b078` |
| PAN-06 | [HELIX-110](https://linear.app/helixnmbu/issue/HELIX-110/pan-06-switch-the-sidebar-to-workspace-modules-and-organization) | pan-06-sidebar | PAN-02, PAN-04, PAN-05 | Verified after review at `7c8b078` |
| PAN-07 | [HELIX-111](https://linear.app/helixnmbu/issue/HELIX-111/pan-07-update-the-user-guide-and-verify-the-complete-navigation) | pan-07-guide-verification | PAN-01, PAN-06 | Verified after review at `7c8b078` |

## Execution log

Initial dispatch uses the approved documentation commit on the verified base. PAN-01, PAN-02 and PAN-03 go to workers /root/returns, /root/teams and /root/scope respectively. Reserve loopback ports 5311 through 5317 for workers in ticket order, 5310 for integration and 54196 for the integrated Playwright suite. See [acceptance evidence and release order](verification.md).

### PAN-01 · HELIX-105

Worker `80e28f7` integrated at `4d3c498`. All 221 checks across six integrated suites passed. Local Chromium covered keyboard sign-in, an existing session and unsafe return fallback. The access matrix in PAN-01 lists the allow and deny fixtures. Module destinations passed both matchers and will be exercised in the mounted app after PAN-04 and PAN-05.

### PAN-03 · HELIX-107

Worker `ae494fb` integrated at `6982bfc`. All 59 checks across six integrated suites passed. Both readers returned the same synthetic S27 membership. The full viewer saw 13 Production and five Business projects, including two explicit Operations associations. The restricted viewer saw four projects in total. Retry, interruption and rollback preserved 25 projects, 93 tasks, 16 budgets and financial safeguards. See [the operator procedure](project-module-configuration.md) for migration 101. No live changes.

PAN-04 and PAN-05 started from `6982bfc` in their assigned worktrees with /root/returns and /root/scope. The coordinator will verify their route registrations together. PAN-02 was developed from `f1673f2` in parallel.

### Integration checks before module views

The baseline core run passed 2,885 tests, skipped 94 and timed out on three fixture tests during concurrent work. A single-worker run passed all 18 checks in the two affected suites and workspace repository suite. No timeout or test baseline changed.

Commits `e4ce966` and `cd472f9` discard delayed workspace responses and mounted work after visibility changes. All 115 workspace and member checks passed. Commit `4c1d6dc` keeps transient query parameters and hashes separate from stored settings. Four preference checks passed.

### PAN-02 · HELIX-106

Worker `83e7538` integrated at `f2cc0c6`. The integrated suite passed 214 tests and four browser scenarios. Team links returned to the selected tab. Favorites stayed clearable after removing the last star. Keyboard, pointer, Bokmål, dark mode and the 768 px viewport passed. Sidebar labels follow in PAN-06.

### PAN-04 · HELIX-108

Worker `3c49383` integrated at `cde3189`. Combined verification at `f523cac` passed 316 focused tests and 16 Chromium scenarios. List, board and timeline preserve authorized scope and count shared IDs once. Tests covered creation outside scope, a read-only account, cleared stale filters and Back focus. All four module URLs restored signed-out visits with query and fragment. Type checks and lint passed.

### PAN-05 · HELIX-109

Worker `c67d293` integrated at `8706c7f`. Combined verification at `f523cac` passed 316 focused tests and 16 Chromium scenarios. List and board filters, assignment restrictions, blocked reasons, edit propagation and Back focus passed. Rollover cleared the visible task and its project filter. All four module URLs restored signed-out visits with query and fragment. Type checks and lint passed.

### Sidebar handoff

PAN-06 started on `f523cac` in the assigned worktree with /root/teams. Both module branches started from `6982bfc`. Integration retained both save mocks in WorkspaceContext tests and the group navigation that preserves the route state and fragment. The original shared checkout remains separate.

- The macOS contact test reproduced the pre-existing cursor failure. Commit `a46da95` places the caret with a collapsed selection, checks its position and keeps the original formatting assertion. The browser scenario passed.
- Commit `5264b31` covers the empty directory on season change and late order writes. Commit `e4e20b5` selects the loopback member before view restoration removes setup parameters. The direct member route failed before this change, then four browser and 173 unit checks passed.
- Commit `481b89d` covers all four signed-out returns and a season change. Commit `f523cac` aligns team controls and drops stale filter choices. The baseline access notification test failed again on integration. It now waits for the shared toaster and checks the actual message and recovery control.
- The Finance workflow selection passed 198 tests across 28 suites on a temporary PostgreSQL 17.12 cluster. The four module database tests also passed on a second PostgreSQL 17.12 cluster using a temporary pg client adapter in place of PGlite. Both clusters ran only on loopback and stopped. Neither run used a hosted connection or live IDs.

No hosted database or production configuration was changed during these rehearsals.

### PAN-06 · HELIX-110

Worker `b37b187` integrated at `9398703`. All 194 integrated component checks and 13 browser scenarios passed. Six additional local access profiles confirmed the complete tree, agreements without Pipeline, a recruiter outside Management, a catalogue manager without projects, a member without management access and an empty Modules section hidden after access loss. Expansion, guarded navigation, Back and recovery passed in English and Bokmål.

### Guide handoff

PAN-07 started from `9398703` in the assigned worktree with /root/returns. PAN-06 was integrated after `78e9eba` fixed overlapping team names. The measured 768 px overflow went from 111 px to zero for a member and 84 px to zero for an editor. All 62 browser scenarios before the sidebar switch passed. The core pipeline passed 2,983 tests, four deployment checks and the build. Its 94 skips include the optional real Attio snapshot and the separately exercised PostgreSQL cases. Static output was 7.84 MB of 10 MB.

Henrik explicitly authorized pushing the feature branch after review, opening one draft PR against main and marking it ready once the checks pass. Leave the PR unmerged. Keep HELIX-104 open. No shared database or release actions are authorized.

### PAN-07 · HELIX-111

Worker `0c08cbe` integrated at `3bbf647`. All 199 integrated tests and six Chromium guide scenarios passed, including English and Bokmål, restricted topics, valid anchors, dark mode, empty search and draft recovery at 767 to 768 px. The 11 requirements, role walkthrough, S27 fixture totals and PostgreSQL 17 and UI rollback rehearsals are in verification.md. The module header fix at `800fccf` passed four browser scenarios and 182 tests. Both Linear prerequisites are Done. The results follow below.

## Independent review and repair

[Standards, Spec and Correctness reports](review.md). The integration lead reopened the five affected issues. Workers /root/teams, /root/returns and /root/scope handled the PAN-02, PAN-04 and PAN-05 repairs. The coordinator updated the shared routes, added regression coverage and checked the integrated result.

- PAN-02 · Worker `7ded7e3` integrated at `df182e3`. Denied team saves now invalidate the old snapshot and recheck access. Profiles intersect records with current visibility. A changed viewer, season or team set closes the stale access form. The profile draft regression failed before `7c8b078` and passed after it. All 20 scope and context checks passed together.
- PAN-04 · Worker `df2f088` integrated at `dfe2aee`. Workspace and module views remove stale filters and localize project timeline and team controls. Saved tabs no longer hide a directly opened milestone.
- PAN-05 · Worker `635991c` integrated at `48236b3`. A filtered move returns focus to the board if its card disappears. The transfer announcement omits private titles. The priority, date and assignee controls have localized labels. Tasks use the shared return-focus logic.
- PAN-06 · Commit `311a659` uses links for destinations, preserves guarded navigation and restores origin and keyboard focus from task, milestone, project and season links. Stale filters no longer hide My tasks. Adding a project preserves existing editor state. Losing access invalidates mounted work.
- PAN-07 · The full feature was independently reviewed against `2b31c94`. Three reviewers checked the repairs through `7c8b078`, including the profile draft follow-up. See review.md, verification.md and delivery.md for coverage, test reruns and release steps.

## Final local checks

Application code `7c8b078` and test revision `2ac5552` use the confirmed main base `2b31c94`. GitHub requires up-to-date `verify` and `ui` checks. The Finance PostgreSQL job also runs on pull requests to main. CI is pending at the time of this pre-push record. Follow the PR linked to HELIX-104 for the checks on its current head.

- The first post-guide core run passed 2,999 tests with one Pipeline contact selection failure. Chromium reached 54 passes and one macOS caret failure before stopping that run during the repairs. Parallel work also triggered unrelated five-second test timeouts. No timeout or baseline changed. `db0021e` waits for the actual contact choices and sets the starting caret directly while retaining the keyboard edit and formatting assertion. The focused rerun passed 249 checks and three Chromium scenarios.
- During the first repair rerun the new profile draft test reproduced the issue before the key change. A preload test also still queried the old Projects button. Both affected suites then passed all 16 checks. The final runs below used the reviewed application code.
- The target branch has no `review:changes`, `lint:ci`, `check:ui`, `check:architecture` or Storybook command. The review command from the original checkout was run against the integration diff and its checklist applied manually. Target lint covers the files selected by its existing ESLint configuration. Type checks and tests cover the changed TypeScript. Local Chromium exercised real consumers of the shared controls in both themes. No screenshots are committed.
- The following core run timed out on a reduced-motion Pipeline test and an anonymous sponsor request denial test. The two suites passed all 79 checks in isolation. In the browser run, 75 of 77 passed. Escape closed both contact dialogs before the nested dialog had received focus. A second filter popover could return focus while the test was opening the next menu. Commits `e133e87` and `2ac5552` check focus before proceeding and retain the dismissal, formatting and filter assertions. Both browser cases passed three consecutive runs each.

### Result

At `2ac5552`, `npm run verify` passed all type checks, lint, 3,017 tests, four deployment guard checks and the production build. There were 94 skips. The PostgreSQL Finance run separately passed 198 tests. `npm run verify:ui` passed all 77 Chromium scenarios. Static output was 7.86 MB of 10 MB. The function check counted 11 of 11. The 94 skipped tests include the optional real Attio snapshot and the tests that require a dedicated PostgreSQL connection. All seven Linear children were checked after closure with their native prerequisites intact. HELIX-104 remains open for merge.
