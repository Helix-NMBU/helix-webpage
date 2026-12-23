# WCC-01 · Compare target and measured build mass

Parent [HELIX-124](https://linear.app/helixnmbu/issue/HELIX-124/manage-build-weight-and-competition-costing) · Manage build weight and competition costing · revision 1

Use the build tree for weight and classify placements separately for each named event and rule version. Keep competition values independent of cash expenditure. Require explicit event configuration and preserve the inputs behind each frozen report. For example, the S27 project Deliver the Cost Report and Judging Binder may need bodywork from Aerodynamics. An internal report requires no portal template.

Apply branch editing rights to measurements. People who can edit Vehicle systems configure events, edit reporting data and freeze reports. Restrict reports to those editors.

- **WCC-R1** Record target and measured mass with units and show branch and build totals, variance and missing measurement coverage. Prefer a measured assembly over its children without double counting. Label estimates and unknowns explicitly.
- **WCC-R2** Two assemblies with three 10 g parts each total 60 g. A measured 35 g assembly changes the total to 70 g. Restrict edits to authorized engineering scope and isolate builds.

Blocked by [HELIX-114](https://linear.app/helixnmbu/issue/HELIX-114/bom-02-navigate-the-tree-and-total-demand-by-revision).

#### Shared work

Revision measurements, placement rollup and BOM weight view.

#### Verification

Exercise nested quantities, missing values, zero, mixed coverage, unit conversion, access denial and reload.

Use authenticated member access, current-season IDs and server-side authorization on every request. Reject stale or invalid writes atomically. Keep recoverable input and offer retry through the shared error toast. Clear restricted data on access loss. Use existing shadcn controls and the English and Bokmål language system.

Follow docs/features/bom-weight-costing/spec.md and AGENTS.md. Verify on isolated local data. Return commit and criterion evidence before closure.

[HELIX-125](https://linear.app/helixnmbu/issue/HELIX-125/wcc-01-compare-target-and-measured-build-mass)
