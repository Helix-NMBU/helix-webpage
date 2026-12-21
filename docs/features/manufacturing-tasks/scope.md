# MFG · Add task types and a manufacturing view

Status: ready-for-prepare

## Need and users

Workshop members need to find manufacturing work without duplicating the tasks assigned to them. A jig for an S27 suspension arm is work even when it never goes on the car.

## Requested outcome

Henrik selected item 4 of step 7, “Add task types and a manufacturing view”, for individual planning, Linear publication and delivery in order. Preserve existing records across seasons and team structures. S27 examples are fixtures.

## Workflow

Add a task type independent of work area, kind, priority and workflow state. Start with General, Design, Design review, Manufacturing, Procurement, Assembly, Inspection, Testing and Repair. Existing tasks default to General. Use the shared task editor, permissions, filters, list and board.

Preserve project task management rights and assignee status-only changes. Keep the existing BoardTransfer checks and URL filters.

Use authenticated member access, current-season IDs and server-side authorization on every request. Reject stale or invalid writes atomically. Keep recoverable input and offer retry through the shared error toast. Clear restricted data on access loss. Use existing shadcn controls and the English and Bokmål language system.

## Boundaries and decisions

This revision excludes a second workshop workflow, separate assignees, automatic task generation, time tracking and a new status model.

Henrik authorized Linear publication and Deliver in the step 7 handoff and selected the revision 1 scope on 21 December 2026. Use shared typed tasks, a Manufacturing filter and standalone tooling.

## Evidence

At origin/main a5f4262, see src/features/ProjectManagement/{types,permissions}.ts, api/_lib/project-management-service.ts, docs/features/platform-architecture-and-navigation/spec.md and docs/features/project-management/project-detail.md. The [engineering research](../member-navigation-and-help/formula-student-engineering-research.md) informs the scenarios. Its suggested phases are background. Use the [glossary](../../../CONTEXT.md), [navigation contract](../platform-architecture-and-navigation/spec.md) and [local test setup](../../testing/local-platform-testing.md).
