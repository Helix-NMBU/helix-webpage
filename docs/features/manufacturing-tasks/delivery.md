# Manufacturing tasks delivery

Helix-NMBU/helix-webpage · [HELIX-121](https://linear.app/helixnmbu/issue/HELIX-121) · [approved revision 1](spec.md) · [scope](scope.md)

## 21 December 2026

- HELIX-122 (MFG-R1 and MFG-R2) has no prerequisites. Worker /root/model began on codex/mfg-01 at /Users/henrik.noteless/.codex/worktrees/mfg-01/helix-webpage from verified origin/main a5f42620da8ba045285f4ed5a65ff9f0d1e52ff5. Local port 5374 and migration 108 reserved. No existing PR. Integration waits for codex/bom-finance-supply.
- HELIX-123 awaits integrated HELIX-122 and HELIX-117. Check the stacked base, run verification and review before opening the unmerged PR.

### Awaiting integration

Worker commit 82c502319520f41bdae3c4cebb1e10591d61d735 passed 270 focused tests, five isolated PostgreSQL 17.12 scenarios, eleven Chromium tests on 5374, type checks, lint and build. The worker verified a jig across four contexts and denied unauthorized type changes. Before merging the worker commit into the feature, check that the definition of project_management.mutate still matches the migration 108 guards, then repeat the checks. HELIX-122 remains In Progress.

### Integrated task types

MFG-R1 and R2, 82c5023 integrated at 4b537df. 231 tests across 18 files and 11 Chromium scenarios passed on rerun including a standalone jig across four task views. Local PostgreSQL 17 applied 108. Existing status-only permissions and legacy edits preserved. Confirmed HELIX-122 Done in Linear. HELIX-123 waits for HELIX-117. Bring in the remaining predecessor changes before the full review.

BWL-02 integrated at b19db5e and access repairs at d1e363f. Verified both prerequisites. Assigned HELIX-123 to /root/manufacturing at d1e363f in /Users/henrik.noteless/.codex/worktrees/mfg-02/helix-webpage, codex/mfg-02. Coordinator runs tests serially.

Integrated ff72ee4 at f497582 then reconciled the Finance predecessor 6d9a248 at 8f1017e, retaining both the authorized revision lookup and the guard against unlinking active supply. Central tests pending.

At 8f1017e the app and UI types and 50 focused checks passed. An occupied loopback port prevented the browser run. /root/mfg_review, /root/mfg_spec and /root/mfg_standards identified stale editor and blocked-reason drafts, incorrect milestone conversion and a conflicting Assembly translation. Reopened HELIX-122. Assigned /root/manufacturing to codex/mfg-02 at 8f1017e. Integrated 53e3b05 at c221fb0 for revision review, shared task choices and badge, and preservation of authorized edits only. Repeat all checks on this revision.

Review at c221fb0 passed Standards. The Spec reviewer found the recovery toast was unreachable in TaskComposer. The correctness reviewer found stale inline status and assignee drafts and long blocked-reason overflow. Assigned repairs on codex/mfg-02 at c221fb0. Integrated f654b44 at 7b23ed4. /root/mfg_final, /root/mfg_spec_final and /root/mfg_standards rechecking before closure.

Independent review at 7b23ed4 found a status regroup could unmount the inline editor. Integrated 2aaea04 at 7a9efb23 after including Finance #212 (9bd27a1) at 2e5ace6. All three review axes passed with a nonblocking repeated assignee label. PostgreSQL rehearsal, app and UI types, 159 focused tests and 15 of 20 browser scenarios passed. Five failures identified header geometry, layout restoration and focus loss during the conflict handoff. /root/manufacturing repairing in the same worker checkout at 7a9efb23.

Integrated 67096763 at ef000c06. The 768 px layout assertion now checks the actual scrolling pane and records. The two blocked reason tests specify the list to avoid restoring a board preference. Moved inline controls scroll into view and focus after the prior popover unmounts. All 159 focused tests and eight Manufacturing scenarios passed. Closed HELIX-122 and HELIX-123 with evidence.

## Standards

/root/mfg_standards passed 9bd27a1...ef000c06. No violations. Assignment summary formatting could be shared.

## Spec

/root/mfg_spec_final passed MFG-R1–R4 at ef000c06. Inline drafts clear on loss of scope or visibility, including a collapsed group.

## Correctness

/root/mfg_final cleared all issues at ef000c06 including competing moves, stale assignments and recovery in short windows.

The full run at ef000c06 passed 133 browser scenarios. One database regression in test/department-access-database.test.ts showed legacy untyped task snapshots failed validation before the Viewer permission check. Reopened HELIX-122, assigned /root/manufacturing on codex/mfg-02 at ef000c06 and integrated 84186362 at f41cf450. The Git trees match. All 33 targeted tests passed including unchanged Viewer assertions. /root/mfg_final, /root/mfg_spec_final and /root/mfg_standards passed this revision. Confirmed HELIX-122 Done again.

### Final verification

At f41cf450, npm run verify passed with 3,082 tests and 94 skipped, lint, type checks, build, 7.97 MB static output and 11 functions. All 20 affected module task, manufacturing and task-type Chromium scenarios passed after the validator repair, following the 133-scenario run before that change. Migration 108 was rehearsed on isolated PostgreSQL 17. Stack on #212 and recheck main-only workflows when retargeted.
