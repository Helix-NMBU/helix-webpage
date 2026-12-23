# Get started delivery

[Helix-NMBU/helix-webpage](https://github.com/Helix-NMBU/helix-webpage) · [Approved scope and acceptance checks](scope.md) · [Research](research.md)

## Baseline on 21 December 2026

The user approved the implemented walkthrough and requested its own unmerged PR after the six engineering features. The specification is the scope in 21103146, blob 607c59d3db5a45cff85f128428b0bd3c1c30c392. The incoming request authorizes publication of this PR. No deployment or live database change is part of implementation.

- Base [#215](https://github.com/Helix-NMBU/helix-webpage/pull/215) on codex/component-lifecycle at cb0ba3e6bd24c866f52ce4c18fe0b62b60b543f6. Confirmed the live base chain through #210. All six predecessors were open and non-draft.
- Integration branch codex/get-started in /Users/henrik.noteless/.codex/worktrees/get-started/helix-webpage. Only the coordinator updates this branch. No previous Get started PR, implementation branch or matching issue in the HELIX Linear team. The approved local scope is the parent. Keep it open through merge.
- GS-01, implement the approved tour and progress storage. Adopted the complete pre-existing implementation in 21103146b288b13ac9d349350bb17ec7987796dd. Local verification covered 227 focused tests, nine Chromium cases, app, API, runtime and UI types, lint, and the production build. Verified 10 visible steps with all tools available, seven with the three environment switches off, a 768 px window, blocked saves and retry, account isolation and migration 113 in PGlite. Existing user data and both local servers are separate from the PR.

## Standards

On cb0ba3e6...21103146, /root/gs_standards identified one focus visibility violation in member-platform.css. A tour outline and shadow could override the keyboard focus indicator. The reviewer also suggested sharing the route predicate between navigation and step selection.

## Spec

On the same diff /root/gs_spec identified two return path errors. Resuming could replace the initial destination, and Finish could restore a destination after access changed.

## Correctness

On the same diff /root/gs_correctness reproduced the lost destination and identified a stale redirect if the guide article changed during Finish.

## Repair assignments

Both depend on 21103146. The coordinator owns the single local test worker and isolated browser server. No external services are used for these checks.

- GS-01A, preserve the entry link, recheck current permissions, consolidate route matching and prevent stale redirects. Assigned to /root/gs_return_fix on codex/gs-return in /Users/henrik.noteless/.codex/worktrees/gs-return/helix-webpage.
- GS-01B, distinguish keyboard focus from tour highlighting. Assigned to /root/gs_focus_fix on codex/gs-focus in /Users/henrik.noteless/.codex/worktrees/gs-focus/helix-webpage.

## Integrated review and verification

- GS-01A closed. Worker 2124aa57 integrated as 081b7d7d. A pause on My tasks now preserves the initial URL, including search and hash. Returning to a disabled Calendar falls back to Home. A late Finish save no longer moves a member away from a newer guide article. Return links stay in memory. After a reload the new resume page becomes the destination.
- GS-01B closed. Worker 0bb77828 integrated as 66a39fc0. A wider browser run caught an additional focus race on dismissal while User Guide was loading. Worker be8e7b8d plus the sidebar marker integrated as ba16cfe2. A regression test delays the guide import, verifies that focus stays on Get started, then checks article focus. Calendar retains its keyboard focus ring.
- The branch-specific Vercel exclusion in c3a49877 follows ad430010. Earlier preview authorization covered only the six predecessors. Confirmed the only change to the parsed configuration is the exact codex/get-started key. No protected checks were removed.
- All three independent reviewers passed cb0ba3e6...ba16cfe2 after repair. Standards and Spec have zero unresolved findings. No material correctness findings remain. Reviewers inspected the code. The coordinator ran the tests.

GS-01 closed locally on ba16cfe243e79641a4c5e360bb3d51f14db39295. The initial full Vitest run passed 3,110 tests with 94 skipped, followed by four passing Node deployment guards. The expanded Chromium run passed all 29 platform scenarios and caught the dismissal race above. After the last repair all 12 onboarding and help scenarios and 242 focused tests passed. Verification used one worker at a time. App, API, API runtime and UI type checks, lint and the production build passed. No hosted migration was applied. Run migration 113 before rollout.

## PR handoff on 21 December 2026

[PR #216](https://github.com/Helix-NMBU/helix-webpage/pull/216) was opened as a draft and marked ready for review on verified code ba16cfe2. Its base is #215 at cb0ba3e6. GitHub reported a clean comparison, no required checks or reviews for that base, no unresolved review threads and no auto-merge request. No automatic preview was requested. The delivery record is the only follow-up change to the reviewed code.

Leave the PR open and unmerged. Review this diff against #215. After that dependency lands, recheck the base and run the workflows that target main before any merge. Do not merge into the preceding feature branch.
