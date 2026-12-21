# WCC-02 · Map and freeze event costing with evidence

Parent [HELIX-124](https://linear.app/helixnmbu/issue/HELIX-124/manage-build-weight-and-competition-costing) · Manage build weight and competition costing · revision 1

Use the build tree for weight and classify placements separately for each named event and rule version. Keep competition values independent of cash expenditure. Require explicit event configuration and preserve the inputs behind each frozen report. For example, the S27 project Deliver the Cost Report and Judging Binder may need bodywork from Aerodynamics. An internal report requires no portal template.

Apply branch editing rights to measurements. People who can edit Vehicle systems configure events, edit reporting data and freeze reports. Restrict reports to those editors.

- **WCC-R3** Configure event, rule version, currency and reporting scope. Map each included use to event system and assembly, record make or buy separately from sourcing and capture cost and emissions lines with units, rates, conversion and evidence. Flag omissions before freezing.
- **WCC-R4** Review totals by quantity, freeze and export an internal report. Show a modified bought part and sponsored part with independent event cost. Preserve the snapshot across price, mapping and BOM changes. Allow only build managers to freeze.

Blocked by [HELIX-114](https://linear.app/helixnmbu/issue/HELIX-114/bom-02-navigate-the-tree-and-total-demand-by-revision).

#### Shared work

Event mappings, calculation model, immutable report storage, BOM reporting interface and internal export.

#### Verification

Test unmapped bodywork, incomplete inputs, excluded stock, two rule versions, a nonzero sponsored valuation, denied writes and reproducible export after edits.

Use authenticated member access, current-season IDs and server-side authorization on every request. Reject stale or invalid writes atomically. Keep recoverable input and offer retry through the shared error toast. Clear restricted data on access loss. Use existing shadcn controls and the English and Bokmål language system.

Follow docs/features/bom-weight-costing/spec.md and AGENTS.md. Verify on isolated local data. Return commit and criterion evidence before closure.

[HELIX-126](https://linear.app/helixnmbu/issue/HELIX-126/wcc-02-map-and-freeze-event-costing-with-evidence)
