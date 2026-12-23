# CTL · Trace stock, fitted components and test runs

Status: ready-for-prepare

## Need and users

Workshop and test crews need to know which component was installed when a problem occurred. Replacing a wheel hub after an S27 run must leave its mileage with the original hub.

## Requested outcome

Henrik selected item 6 of step 7, “Trace stock, fitted components and test runs”, for individual planning, Linear publication and delivery in order. Preserve existing records across seasons and team structures. S27 examples are fixtures.

## Workflow

Track bulk stock by revision and location, and individual components by serial where needed. Connect accepted receipts to stock once. Record installation history, runs, usage and unresolved issues with existing task links.

Branch editors manage their own stock and installations. People who can edit Vehicle systems record runs and resolve blocking issues. Task visibility and changes always follow the project rules.

Use authenticated member access, current-season IDs and server-side authorization on every request. Reject stale or invalid writes atomically. Keep recoverable input and offer retry through the shared error toast. Clear restricted data on access loss. Use existing shadcn controls and the English and Bokmål language system.

## Boundaries and decisions

This revision excludes live telemetry ingestion, automated safety or readiness decisions, formal inspection certification and a second issue task system.

Henrik authorized Linear publication and Deliver in the step 7 handoff and selected the revision 1 scope on 21 December 2026. Include stock, serials, installations, runs, mileage and task-linked issues. Exclude inspection sign-off and automatic readiness decisions.

## Evidence

At origin/main a5f4262, see src/features/VehicleCatalog/s27.json, docs/features/project-management/task-detail.md, the supply receipt and BOM work contracts, and the engineering research on component life and telemetry. The [engineering research](../member-navigation-and-help/formula-student-engineering-research.md) informs the scenarios. Its suggested phases are background. Use the [glossary](../../../CONTEXT.md), [navigation contract](../platform-architecture-and-navigation/spec.md) and [local test setup](../../testing/local-platform-testing.md).
