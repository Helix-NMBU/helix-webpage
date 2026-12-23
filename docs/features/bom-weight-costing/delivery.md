# Manage build weight and competition costing

Helix-NMBU/helix-webpage · [HELIX-124](https://linear.app/helixnmbu/issue/HELIX-124/manage-build-weight-and-competition-costing) · [approved revision 1](spec.md) · [scope](scope.md)

## 21 December 2026

Verified publication in HELIX / P-HELIX-4. No existing implementation PR. Use codex/bom-weight-costing with codex/manufacturing-tasks as the stacked base while unmerged. The planning baseline was origin/main a5f42620da8ba045285f4ed5a65ff9f0d1e52ff5.

- [HELIX-125](https://linear.app/helixnmbu/issue/HELIX-125/wcc-01-compare-target-and-measured-build-mass) · Compare target and measured build mass. Verify HELIX-114 in the integration history before assignment.
- [HELIX-126](https://linear.app/helixnmbu/issue/HELIX-126/wcc-02-map-and-freeze-event-costing-with-evidence) · Map and freeze event costing with evidence. Verify HELIX-114 in the integration history before assignment.

Prepared codex/wcc-01 and codex/wcc-02 under /Users/henrik.noteless/.codex/worktrees/<branch suffix>/helix-webpage at 3a621be. Bring in the reviewed BOM recovery changes before dispatch. No implementation assigned at publication. Branch verification, review and PR remain pending.

### Worker bases

The worktrees advanced to reviewed BOM change 76bf303. Integration follows the stack in the [approved plan](spec.md).

- HELIX-125 assigned to /root/model in /Users/henrik.noteless/.codex/worktrees/wcc-01/helix-webpage, codex/wcc-01, 76bf303. Reserve port 5376 and migration 109.
- HELIX-126 assigned to /root/api in /Users/henrik.noteless/.codex/worktrees/wcc-02/helix-webpage, codex/wcc-02, 76bf303. Reserve port 5377 and migration 110.

### Verified implementation

WCC-R1/R2 integrated 372776b at d88fd88, verified in ef478dd with 40 focused tests and four browser scenarios. Two assemblies with three 10 g parts each gave 60 g, then 70 g with measured assembly mass. Checked partial coverage, permissions, retry and narrow Bokmål controls.

WCC-R3/R4 integrated 2751077 at ef478dd. Verified manager-only freeze, missing evidence, two rule versions, immutable sponsored valuation and export after a placement change. 40 focused tests and four browser scenarios passed alongside weight. PostgreSQL 17 rehearsal through 110 on this branch passed.

Kept locking and reading separate for the shared project service, isolated membership fixtures and waited for the stale retry toast to close before testing the next save. Review starts against 4b537df pending the rest of the Manufacturing stack. Repeat verification after bringing in predecessors.

### Correctness review of ef478dd

/root/cost_review found refresh could advance a weight draft version, costing did not show repeated placement paths, a background reload could discard a mapping and transient errors lacked guarded retry. Reopened HELIX-125 and HELIX-126. Assigned /root/repair_mass at ef478dd in the existing codex/wcc-01 worktree for fixes and regression tests.

Review repairs 3bc9a7f integrated at bc9fb33 passed 14 focused tests, 7 browser scenarios and independent correctness re-review. Versions remain pinned during refresh. Reports preserve assembly paths, drafts and guarded retry. Confirmed both tickets Done.

Spec and Standards reviews reopened HELIX-126. Catalog version checks, preservation of recoverable edits, excluded spares and Bokmål controls were addressed by /root/repair_mass on codex/wcc-01. Integrated 9d7cddc and 4e6bafd at c428b7c and 1d4aeaf. Spec passed. Correctness review requested one additional recovery check for a lost create response.

Integrated 56b3772 at 63ec23a. The stored report ID and normalized settings are now reconciled when the response to a committed create is lost. Independent correctness review passed. Recheck all three axes after stacking on Manufacturing.

Reconciled project handlers and database fixtures at 742734c against Manufacturing 8f1017e. Passed 43 focused checks, eight browser scenarios, PostgreSQL 17 rehearsal and /root/weight_pass correctness recheck. /root/wcc_spec_pass found a 50 g estimate could mask 80 g of measured children with incomplete coverage. Reopened HELIX-125 and assigned /root/mass_guard in /Users/henrik.noteless/.codex/worktrees/wcc-01/helix-webpage at 742734c. Standards and Spec rerun sequentially due to available slots.

Integrated 4e3fe2e and 5407415 at 805a834. /root/weight_pass and /root/wcc_spec_pass cleared correctness and Spec on 8f1017e...805a834. /root/wcc_standards_pass confirmed consistent UTF-8 request limits, with no Standards violation. Three nonblocking suggestions remain for repeated ancestry traversal, editor labels and database fixtures. Heavy checks queued behind Finance.

The request-size regression fixture required a typed query for API type checking. Integrated b665763 at b657d4d. /root/weight_pass cleared the test-only fix. All 48 focused checks, app/UI/API types and eight browser scenarios passed. Both HELIX-125 and HELIX-126 are Done.

Included the remaining Manufacturing repairs at 0a689f14 and 899d7125. The reviewed code patch against 8f1017e is identical to 899d7125 against f41cf450 (stable patch ID 3e8a2c39a94a0db490dc1d917361920e243c2745). Rehearsed migrations through 110 and ran 201 isolated Finance PostgreSQL checks at b657d4d.

### Final verification

At 899d7125, npm run verify passed with 3,097 tests and 94 skipped, lint, type checks, build, 8.00 MB static output and 11 functions. All 141 Chromium scenarios passed using one worker. Included the predecessor's delivery record at 6fdf5969. The code remains identical to the verified revision. Stack on #213 and recheck main-only workflows when retargeted.

## Standards

No remaining violations. Three optional maintenance suggestions above.

## Spec

Passed all four requirements after the incomplete weight estimate fix. Costing depends on user-provided event and rule information and produces internal reports only.
