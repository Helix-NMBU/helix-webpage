# BWL · Link BOM placements to projects and tasks

Status: ready-for-prepare

## Need and users

Project teams need the same assembly in several contexts. S27 Chassis and Body and Integrate and Test the Car can both need the nose, even though the catalogue puts it under Aerodynamics.

## Requested outcome

Henrik selected item 2 of step 7, “Link BOM placements to projects and tasks”, for individual planning, Linear publication and delivery in order. Preserve existing records across seasons and team structures. S27 examples are fixtures.

## Workflow

Use explicit many-to-many links by placement ID. Keep project vehicle classification and module membership independent. A project view reads the shared placements. An ordinary task can reference several placements in its project.

Existing project and task managers control links within their scope. Membership and visibility are checked separately for both records. Ownership of a placement grants no project rights.

Use authenticated member access, current-season IDs and server-side authorization on every request. Reject stale or invalid writes atomically. Keep recoverable input and offer retry through the shared error toast. Clear restricted data on access loss. Use existing shadcn controls and the English and Bokmål language system.

## Boundaries and decisions

This revision excludes separate project BOMs, new project or milestone hierarchies, automatic links by department or inferred membership.

Henrik authorized Linear publication and Deliver in the step 7 handoff and selected the revision 1 scope on 21 December 2026. Reuse the same BOM across projects and link existing tasks under project permissions.

## Evidence

At origin/main a5f4262, see src/features/Workspace/ProjectSidebar.tsx, src/features/ProjectManagement/permissions.ts, docs/features/project-management/{project-detail,task-detail}.md and db/migrations/101_project_module_overrides.sql. The [engineering research](../member-navigation-and-help/formula-student-engineering-research.md) informs the scenarios. Its suggested phases are background. Use the [glossary](../../../CONTEXT.md), [navigation contract](../platform-architecture-and-navigation/spec.md) and [local test setup](../../testing/local-platform-testing.md).
