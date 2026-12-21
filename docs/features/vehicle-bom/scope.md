# BOM · Build a bill of materials under Production

Status: ready-for-prepare

## Need and users

Engineers need to identify exactly which parts a car uses and how many to source. Vehicle systems currently stops at subsystems. S27 has six systems and 26 subsystems, and the dashboard sits under Electronics.

## Requested outcome

Henrik selected item 1 of step 7, “Build a bill of materials under Production”, for individual planning, Linear publication and delivery in order. Preserve existing records across seasons and team structures. S27 examples are fixtures.

## Workflow

Keep the existing catalogue and its administration route. Members open Bill of materials in Production and select a build within the current season. A build owns a tree under catalogue subsystems. Each placement identifies an assembly or part revision, a parent and a positive quantity per parent. One revision can occur in several branches. Enter records manually. Show subsystem responsibility and allow a placement owner to be identified without granting new permissions.

Current members can browse. People who can already edit Vehicle systems create builds and manage the full tree. Today this means Project Managers, Platform administrators and current Management members or leads, excluding viewers without another grant. Reuse the existing permission check. A current subsystem owner linked by member ID can edit that branch. Check both ends of a move. Shared revision changes must leave other uses intact.

Use authenticated member access, current-season IDs and server-side authorization on every request. Reject stale or invalid writes atomically. Keep recoverable input and offer retry through the shared error toast. Clear restricted data on access loss. Use existing shadcn controls and the English and Bokmål language system.

## Boundaries and decisions

This revision excludes CAD and spreadsheet imports, cross-season copying, procurement and work assignment.

Henrik authorized Linear publication and Deliver in the step 7 handoff and selected the revision 1 scope on 21 December 2026. Use manual entry, one BOM per build and the Vehicle systems and subsystem permissions below.

## Evidence

At origin/main a5f4262, see src/features/VehicleCatalog/{s27.json,access.ts}, db/migrations/068_vehicle_catalog.sql and 073_multiple_vehicle_subsystem_responsibilities.sql, api/_lib/project-management-handler.ts. The [engineering research](../member-navigation-and-help/formula-student-engineering-research.md) informs the scenarios. Its suggested phases are background. Use the [glossary](../../../CONTEXT.md), [navigation contract](../platform-architecture-and-navigation/spec.md) and [local test setup](../../testing/local-platform-testing.md).
