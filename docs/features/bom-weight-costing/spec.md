# WCC · Manage build weight and competition costing

Revision 1 · approved · Linear HELIX / P-HELIX-4 · [HELIX-124](https://linear.app/helixnmbu/issue/HELIX-124/manage-build-weight-and-competition-costing)

[Scope](scope.md) · Henrik authorized Linear publication and Deliver in the step 7 handoff and selected the revision 1 scope on 21 December 2026. Include targets, measurements and frozen internal event costing and emissions exports. Exclude portal submission.

## Contract

Engineers need a credible mass estimate. Competition leads need a reproducible explanation of a part's cost and emissions even when it was sponsored. S27 bodywork illustrates why internal systems cannot determine event scope.

Use the build tree for weight and classify placements separately for each named event and rule version. Keep competition values independent of cash expenditure. Require explicit event configuration and preserve the inputs behind each frozen report. For example, the S27 project Deliver the Cost Report and Judging Binder may need bodywork from Aerodynamics. An internal report requires no portal template.

Apply branch editing rights to measurements. People who can edit Vehicle systems configure events, edit reporting data and freeze reports. Restrict reports to those editors.

Use authenticated member access, current-season IDs and server-side authorization on every request. Reject stale or invalid writes atomically. Keep recoverable input and offer retry through the shared error toast. Clear restricted data on access loss. Use existing shadcn controls and the English and Bokmål language system.

This revision excludes portal automation, assumed official formats, licensed factor datasets, automatic compliance claims and changes to Finance.

## Acceptance and implementation

### WCC-01 · Compare target and measured build mass · [HELIX-125](https://linear.app/helixnmbu/issue/HELIX-125/wcc-01-compare-target-and-measured-build-mass)

- **WCC-R1** Record target and measured mass with units and show branch and build totals, variance and missing measurement coverage. Prefer a measured assembly over its children without double counting. Label estimates and unknowns explicitly.
- **WCC-R2** Two assemblies with three 10 g parts each total 60 g. A measured 35 g assembly changes the total to 70 g. Restrict edits to authorized engineering scope and isolate builds.

Blocked by [HELIX-114](https://linear.app/helixnmbu/issue/HELIX-114/bom-02-navigate-the-tree-and-total-demand-by-revision).

#### Shared work

Revision measurements, placement rollup and BOM weight view.

#### Verification

Exercise nested quantities, missing values, zero, mixed coverage, unit conversion, access denial and reload.

### WCC-02 · Map and freeze event costing with evidence · [HELIX-126](https://linear.app/helixnmbu/issue/HELIX-126/wcc-02-map-and-freeze-event-costing-with-evidence)

- **WCC-R3** Configure event, rule version, currency and reporting scope. Map each included use to event system and assembly, record make or buy separately from sourcing and capture cost and emissions lines with units, rates, conversion and evidence. Flag omissions before freezing.
- **WCC-R4** Review totals by quantity, freeze and export an internal report. Show a modified bought part and sponsored part with independent event cost. Preserve the snapshot across price, mapping and BOM changes. Allow only build managers to freeze.

Blocked by [HELIX-114](https://linear.app/helixnmbu/issue/HELIX-114/bom-02-navigate-the-tree-and-total-demand-by-revision).

#### Shared work

Event mappings, calculation model, immutable report storage, BOM reporting interface and internal export.

#### Verification

Test unmapped bodywork, incomplete inputs, excluded stock, two rule versions, a nonzero sponsored valuation, denied writes and reproducible export after edits.

## Integration and verification

Use Helix-NMBU/helix-webpage. The default branch was main at a5f4262 on 21 December 2026. Refresh before starting. Target codex/manufacturing-tasks while stacked, or current origin/main once predecessors merge. Integrate on codex/bom-weight-costing. Give each worker a clean codex/wcc-NN branch under ~/.codex/worktrees/<name>/helix-webpage. Verify prerequisite commits before dispatch. Serialize changes to shared project handlers, migrations and member routes. The PR stack follows priority even where tickets are independent.

Use Node 24.19.0, npm 11.17.0, npm ci, ignored .env.local and npm run dev:member on a distinct loopback port. Run focused Vitest and Playwright scenarios, isolated PostgreSQL migration and permission checks, npm run verify and npm run verify:ui. Check pointer and keyboard behavior, focus, narrow layouts, denied requests and recovery. Reuse existing handlers within 11 functions and the 10 MB static limit.

Close children only after integrated evidence. Require independent full-diff review, repairs and current-head checks for one unmerged PR. Check verify, ui and Finance PostgreSQL concurrency against main. Record missing stacked checks until retargeted. Keep the parent open. No live database writes or deployment.
