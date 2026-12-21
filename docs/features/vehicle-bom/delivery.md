# Vehicle BOM delivery

Helix-NMBU/helix-webpage · [HELIX-112](https://linear.app/helixnmbu/issue/HELIX-112) · [approved revision 1](spec.md) · [scope](scope.md)

Base origin/main a5f42620da8ba045285f4ed5a65ff9f0d1e52ff5. Integration codex/vehicle-bom. The [delivery sequence](step-7.md) records related features. No live migration, merge or deployment.

## 21 December 2026

- Confirmed six parents, 12 children, native blockers and no existing PR. Baseline build and 25 focused tests plus 10 module-task browser checks passed.
- [HELIX-113](https://linear.app/helixnmbu/issue/HELIX-113) (BOM-R1 and BOM-R2) started from a5f4262 without blockers. Workers under /Users/henrik.noteless/.codex/worktrees/<branch suffix>/helix-webpage use codex/bom-01-model (/root/model), codex/bom-01-api (/root/api) and codex/bom-01-ui (/root/ui). UI uses port 5371 and the Playwright port 54196. Model owns the change contract shared by both adapters.
- [HELIX-114](https://linear.app/helixnmbu/issue/HELIX-114) (BOM-R3 and BOM-R4) awaits integrated verification of HELIX-113. Independent review and PR pending.

### BOM-01 complete and BOM-02 started

BOM-R1 and BOM-R2 passed on codex/vehicle-bom at fd18ecc. Integrated model 86a4a8b, UI 849c5a9 and API f91d2f8. All 42 focused tests and four Chromium scenarios passed. Two builds retained separate placements after revision B, assigned owners could edit only their own subsystem, invalid trees and stale edits were rejected. PostgreSQL 17 applied migrations through 102 locally. Concurrent creates from the same version persisted one build and rejected the other with 409. Confirmed Done in Linear. The initial 390 px check encountered the existing 768 px member viewport gate. The Bokmål case passed at the supported minimum width.

HELIX-114 is In Progress. /root/ui owns tree and rollups in codex/bom-02-tree, /root/api owns edits in codex/bom-02-edits. Both use /Users/henrik.noteless/.codex/worktrees/<branch suffix>/helix-webpage from fd18ecc. Ports 54196 and 5372 respectively. Coordinate PlacementActions and language strings during integration.

Integrated f2f30e2 and 325e982 in 3a621be on codex/vehicle-bom. BOM-R3 and BOM-R4 passed 45 focused tests and 7 Chromium scenarios, covering keyboard and pointer collapse, where-used paths, 6 then 8 then 6A + 2B, separate units, overflow, editing, moving an assembly, confirmed leaf removal and restricted access. Independent review and whole-app checks in progress.

### Independent review of 3a621be against a5f4262

- Correctness (/root/bom_correctness) found P2 recovery defects when a parent disappears, the default build order changes, the network loses a response or a retry duplicates a placement. P3 catalogue deletion needs clearer archive advice.
- Standards (/root/bom_standards) identified lost edits after reload, missing transient retry and untranslated errors. The form size and duplicated descendant lookup were maintainability suggestions.
- Spec (/root/bom_spec) also flagged those three recovery and translation requirements. The reviewers found no scope expansion.
- Reopened HELIX-113 and HELIX-114. /root/ui is repairing recovery and adding regression coverage on codex/bom-recovery in /Users/henrik.noteless/.codex/worktrees/bom-recovery/helix-webpage, base 3a621be, port 5373. Pending re-verification and fresh review. The prepared downstream checkouts have no assignments until blockers pass.

### Recovery integrated at 76bf303

/root/ui committed f447e02 and 0c7954c. Current and draft values can be reconciled after conflicts. Guarded retries reuse the same request after an interrupted response. Added localized validation, archive guidance, and tests for missing parents, stale retries and ambiguous commits. A follow-up review of f447e02 caught editor state crossing builds or seasons. Keys on the build and season now close those drafts. Correctness, Spec and Standards reviewers rechecked through 76bf303 with no outstanding material findings. Standards suggested separating form command construction on a later edit.

All 46 focused tests passed. A private PostgreSQL 17 instance applied the migrations through 102 and returned one successful create and one 409 to concurrent saves from the same version. At 3a621be, npm run verify passed 3,057 tests with 94 skipped. Running both suites concurrently in one checkout produced Vite 504 errors. The separate run passed 92/93, with a stale sidebar assertion updated in f447e02. Run the final checks with separate caches.

### Final local checks

The committed trees at 0c7954c and 76bf303 are identical. On the isolated 0c7954c checkout, npm run verify passed all type checks, lint, 3,058 tests with 94 skipped, deployment guards and build (7.93 MB, 11 functions). On 76bf303, npm run verify:ui passed 101 of 102 Chromium checks. A timestamp on the Vite entry prevented the calendar reload fixture from substituting its script. A fresh server passed both recovery checks and playwright test --last-failed on 76bf303 passed 1/1. All 16 BOM scenarios passed in the full run.

Confirmed both children Done in Linear. Parent HELIX-112 remains open. GitHub main requires verify and ui against an up-to-date base. The #209 head had a Vercel preview, so branch push awaits the user's automatic preview decision. No hosted migration or deployment performed. Apply 102 before enabling the new code in production.
