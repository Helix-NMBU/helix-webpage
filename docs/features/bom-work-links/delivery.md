# Link BOM placements to projects and tasks

Helix-NMBU/helix-webpage · [HELIX-115](https://linear.app/helixnmbu/issue/HELIX-115/link-bom-placements-to-projects-and-tasks) · [approved revision 1](spec.md) · [scope](scope.md)

## 21 December 2026

Verified publication in HELIX / P-HELIX-4. No existing implementation PR. Use codex/bom-work-links with codex/vehicle-bom as the stacked base while unmerged. The planning baseline was origin/main a5f42620da8ba045285f4ed5a65ff9f0d1e52ff5.

- [HELIX-116](https://linear.app/helixnmbu/issue/HELIX-116/bwl-01-show-shared-placements-in-project-detail) · Show shared placements in project detail. Verify HELIX-114 in the integration history before assignment.
- [HELIX-117](https://linear.app/helixnmbu/issue/HELIX-117/bwl-02-connect-existing-tasks-to-project-placements) · Connect existing tasks to project placements. Verify HELIX-116 in the integration history before assignment.

Prepared codex/bom-work-links and codex/bwl-01 under /Users/henrik.noteless/.codex/worktrees/<branch suffix>/helix-webpage at 3a621be. Bring in the reviewed BOM recovery changes before dispatch. No implementation assigned at publication. Branch verification, review and PR remain pending.

### Worker bases

The worktrees advanced to reviewed BOM change 76bf303. Integration follows the stack in the [approved plan](spec.md).

- HELIX-116 assigned to /root/ui in /Users/henrik.noteless/.codex/worktrees/bwl-01/helix-webpage, codex/bwl-01, 76bf303. Reserve port 5375 and migration 103.

- HELIX-116 BWL-R1 and R2 integrated 95206d2 at 2d63628. Verified 40 focused tests, 5 browser scenarios including both retries after a worker timeout, and PostgreSQL 17 through 103 with RLS and concurrent first saves. Confirmed Done in Linear.
- HELIX-117 assigned to /root/ui on codex/bwl-02 at 2d63628 under /Users/henrik.noteless/.codex/worktrees/bwl-02/helix-webpage. Reserve port 5375 and migration 104.

HELIX-117 resumed by /root/links in the existing codex/bwl-02 checkout at 2d63628. Adopted interrupted changes including migration 104. Confirmed HELIX-116 Done and integrated. No duplicate issue or PR.

BWL-R3/R4, 9ab5f55 integrated at 6a9d9b6. 33 focused tests, 5 browser workflows and PG17 through 104 passed. Linked two placements bidirectionally, checked unchanged progress and rejected status-only, wrong project, stale edits, reassignment and deletion. Confirmed Done. Full checks and independent review against c8ff023 started.

### Findings at 6a9d9b6

- Complete review by /root/links_review found stale task detail after access loss or a new revision and lost return context.
- Standards by /root/bwl_standards found F-07 origin handling and untranslated errors. Consider sharing the local visibility check.
- Spec by /root/bwl_spec found reverse index denial did not clear the page, plus untranslated recovery text.
- Reopened HELIX-116 and HELIX-117. Assigned /root/links at 6a9d9b6 on codex/bwl-02 to repair and verify. Interrupted overlapping full checks during heavy machine load. Run serially after repairs.

### Repair verification

Integrated 0c79b0e at 887f219, ba1ec39 at afc4a74 and 22b6c01 at e7435e7. Repeated review caught remaining task-origin and reverse-index access loss. Denied reads now invalidate the directory and shared cache. An unsuccessful edit rechecks read access.

Independent full correctness, Standards and Spec re-reviews passed at e7435e7 against c8ff023. Verified 13/13 Chromium scenarios and app and UI typechecks, including denial on task, project, build and index with failed directory reload and read retention after lost edit rights. 33 focused API tests passed on unchanged server.

### Verification and handoff

HELIX-116 and HELIX-117 confirmed Done after independent re-review. At e7435e7 all 115 Chromium cases passed in npm run verify:ui. A contact picker in the Pipeline suite initially timed out. Its 59 isolated tests then passed, followed by a successful full npm run verify (3,061 passed, 94 skipped, 7.94 MB and 11 functions). No Pipeline change. Keep HELIX-115 open. Target codex/vehicle-bom and rerun main-only workflows on retargeting. Apply 103 and 104 after 102 before enabling in production.
