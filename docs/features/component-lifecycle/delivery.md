# Trace stock, fitted components and test runs

Helix-NMBU/helix-webpage · [HELIX-127](https://linear.app/helixnmbu/issue/HELIX-127/trace-stock-fitted-components-and-test-runs) · [approved revision 1](spec.md) · [scope](scope.md)

## 21 December 2026

Verified publication in HELIX / P-HELIX-4. No existing implementation PR. Use codex/component-lifecycle with codex/bom-weight-costing as the stacked base while unmerged. The planning baseline was origin/main a5f42620da8ba045285f4ed5a65ff9f0d1e52ff5.

- [HELIX-128](https://linear.app/helixnmbu/issue/HELIX-128/ctl-01-receive-stock-and-trace-installation-history) · Receive stock and trace installation history. Verify HELIX-120 in the integration history before assignment.
- [HELIX-129](https://linear.app/helixnmbu/issue/HELIX-129/ctl-02-record-runs-and-link-component-issues-to-shared-tasks) · Record runs and link component issues to shared tasks. Verify HELIX-128 and HELIX-117 in the integration history before assignment.

No implementation assigned at publication. Branch verification, review and PR remain pending.

### Intake assignment

Integrated receipts from c6a1f9e at ed8465f and final Finance review repairs at 6b3070a. HELIX-120 is Done after independent review and PostgreSQL and browser verification. Assigned HELIX-128 to /root/stock on codex/ctl-01 at 6b3070a, /Users/henrik.noteless/.codex/worktrees/ctl-01/helix-webpage. Reserve migration 111. Run all heavy checks centrally and serially.

Integrated 8c7bf22 at 8af56f6. Thirteen checks with isolated PostgreSQL passed along with application, UI and API types. The browser could not find Inventory after a narrow-screen reload. /root/inventory_check found stale dialog targets on focus and a stale build retained on season change. Assigned repairs and additional regression coverage to /root/stock on codex/ctl-01 at 8af56f6. HELIX-128 stays open.

Integrated 2ef5862 at d9bf86e. /root/inventory_check passed re-review. All 13 checks with isolated PostgreSQL 17, app/API/UI types and five Chromium scenarios passed. At 390 px the member platform shows its existing window-size gate. Verified workshop controls at 768 px. HELIX-128 Done. Verified HELIX-117 at e7435e7 in history. Assigned HELIX-129 to /root/runs on codex/ctl-02 at d9bf86e in /Users/henrik.noteless/.codex/worktrees/ctl-02/helix-webpage, reserved migration 112. Heavy checks remain centralized.

Integrated a3fcce84 at 802ecdf6. Application, API and UI types and seven browser scenarios passed. Of 17 focused checks with PostgreSQL, one test fixture lacked the required milestone. Stacked on 0a689f14 at 10e7d446, preserving both sets of routes, tabs and migrations.

## Standards

/root/ctl_standards found two groups need keyboard disclosure and counts. It suggested a shared timestamp check, reusable dialog footer and a contextual UUID error.

## Spec

/root/ctl_spec found one verification gap for conflicting stock movements in loopback. No product gaps.

## Correctness

/root/ctl_full found that an in-flight save could be invalidated by a directory refresh and that cached receipts could remain after revoked access. Reopened HELIX-128. Assigned repairs to /root/stock and /root/runs at 10e7d446 on their existing isolated branches. Reserve useBuildHistory and PG fixtures for /root/runs.

Repair commits 751c599e and 0f01da8d integrated at 67f96c7a and d0d06c27. Correctness passed on 0a689f14...d0d06c27 after deferring refresh during saves and narrowing visible controls to current grants. Spec passed with additional two-tab cases. Standards confirmed keyboard disclosure, counts and translations. Repeated value validation and footer controls remain nonblocking. Await central verification of the new tests.

At d0d06c27, passed 21 tests with isolated PostgreSQL and 12 browser scenarios, plus app, API and UI types. Correcting 12 km to 10 km kept the replacement at 5 km. Verified competing writes, permission loss and lost responses. Both children confirmed Done. Included Manufacturing compatibility changes at 5c9bf785. The reviewed feature patch against 0a689f14 is identical to 5c9bf785 against 899d7125 (stable patch ID d5eeeb635508bfa2d27a7022bff922b383833b80).

### Final verification

At 5c9bf785 the complete isolated PostgreSQL 17 rehearsal through migration 112 passed. Confirmed row security on all 14 BOM tables and one winner for simultaneous build creation. The Finance and project-budget suite passed 203 tests. npm run verify passed with 3,104 tests and 94 skipped, lint, types, build, 8.02 MB static output and 11 functions. All 153 Chromium scenarios passed with one worker. Included upstream verification records at 81d59720. Confirmed no code change and the same reviewed patch ID. Stack on #214 and rerun main-only workflows when retargeted.
