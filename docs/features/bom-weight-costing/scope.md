# WCC · Manage build weight and competition costing

Status: ready-for-prepare

## Need and users

Engineers need a credible mass estimate. Competition leads need a reproducible explanation of a part's cost and emissions even when it was sponsored. S27 bodywork illustrates why internal systems cannot determine event scope.

## Requested outcome

Henrik selected item 5 of step 7, “Manage build weight and competition costing”, for individual planning, Linear publication and delivery in order. Preserve existing records across seasons and team structures. S27 examples are fixtures.

## Workflow

Use the build tree for weight and classify placements separately for each named event and rule version. Keep competition values independent of cash expenditure. Require explicit event configuration and preserve the inputs behind each frozen report. For example, the S27 project Deliver the Cost Report and Judging Binder may need bodywork from Aerodynamics. An internal report requires no portal template.

Apply branch editing rights to measurements. People who can edit Vehicle systems configure events, edit reporting data and freeze reports. Restrict reports to those editors.

Use authenticated member access, current-season IDs and server-side authorization on every request. Reject stale or invalid writes atomically. Keep recoverable input and offer retry through the shared error toast. Clear restricted data on access loss. Use existing shadcn controls and the English and Bokmål language system.

## Boundaries and decisions

This revision excludes portal automation, assumed official formats, licensed factor datasets, automatic compliance claims and changes to Finance.

Henrik authorized Linear publication and Deliver in the step 7 handoff and selected the revision 1 scope on 21 December 2026. Include targets, measurements and frozen internal event costing and emissions exports. Exclude portal submission.

## Evidence

At origin/main a5f4262, see docs/features/member-navigation-and-help/formula-student-engineering-research.md (event rules, Lions Racing and More Modena Racing), src/features/VehicleCatalog/s27.json and the BOM rollup. The [engineering research](../member-navigation-and-help/formula-student-engineering-research.md) informs the scenarios. Its suggested phases are background. Use the [glossary](../../../CONTEXT.md), [navigation contract](../platform-architecture-and-navigation/spec.md) and [local test setup](../../testing/local-platform-testing.md).
