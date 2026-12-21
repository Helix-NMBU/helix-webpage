# MFG · Add task types and a manufacturing view

Revision 1 · approved · Linear HELIX / P-HELIX-4 · [HELIX-121](https://linear.app/helixnmbu/issue/HELIX-121/add-task-types-and-a-manufacturing-view)

[Scope](scope.md) · Henrik authorized Linear publication and Deliver in the step 7 handoff and selected the revision 1 scope on 21 December 2026. Use shared typed tasks, a Manufacturing filter and standalone tooling.

## Contract

Workshop members need to find manufacturing work without duplicating the tasks assigned to them. A jig for an S27 suspension arm is work even when it never goes on the car.

Add a task type independent of work area, kind, priority and workflow state. Start with General, Design, Design review, Manufacturing, Procurement, Assembly, Inspection, Testing and Repair. Existing tasks default to General. Use the shared task editor, permissions, filters, list and board.

Preserve project task management rights and assignee status-only changes. Keep the existing BoardTransfer checks and URL filters.

Use authenticated member access, current-season IDs and server-side authorization on every request. Reject stale or invalid writes atomically. Keep recoverable input and offer retry through the shared error toast. Clear restricted data on access loss. Use existing shadcn controls and the English and Bokmål language system.

This revision excludes a second workshop workflow, separate assignees, automatic task generation, time tracking and a new status model.

## Acceptance and implementation

### MFG-01 · Classify ordinary tasks without changing workflow · [HELIX-122](https://linear.app/helixnmbu/issue/HELIX-122/mfg-01-classify-ordinary-tasks-without-changing-workflow)

- **MFG-R1** Offer the nine types listed above. Create and edit a Manufacturing task through existing controls. Reload it in personal, department, Production and project contexts with the same ID and type. Existing tasks keep General by default.
- **MFG-R2** Reject invalid types and unauthorized type edits, including status-only assignees. Preserve blocked reasons and exclude milestones and derived reminders from classification.

No prerequisites.

#### Shared work

Task input, validation, shared composer and details, project service, mutation persistence and local repository.

#### Verification

Test old and new clients, existing tasks, permission boundaries and status changes across views. Confirm a jig works without a BOM link.

### MFG-02 · Filter shared work and inspect linked drawings · [HELIX-123](https://linear.app/helixnmbu/issue/HELIX-123/mfg-02-filter-shared-work-and-inspect-linked-drawings)

- **MFG-R3** Offer a Manufacturing view in Production tasks. Filter the same authorized records by type in list and board. Show linked revision and drawing or a clear missing reference, while retaining standalone tooling tasks.
- **MFG-R4** Preserve project scope, ownership, sorting, filters, counts and empty workflow columns. A permitted keyboard or pointer move updates the same task in My tasks, department and project. Blocked requires a reason. Denied moves do not persist.

Blocked by [HELIX-122](https://linear.app/helixnmbu/issue/HELIX-122/mfg-01-classify-ordinary-tasks-without-changing-workflow), [HELIX-117](https://linear.app/helixnmbu/issue/HELIX-117/bwl-02-connect-existing-tasks-to-project-placements).

#### Shared work

Module task page, shared list and BoardTransfer, task filters and BOM work references.

#### Verification

Compare visible IDs across layouts and scopes. Move a card by pointer and keyboard, cancel a blocked move, reload the task and inspect a linked drawing and an unlinked jig.

## Integration and verification

Use Helix-NMBU/helix-webpage. The default branch was main at a5f4262 on 21 December 2026. Refresh before starting. Target codex/bom-finance-supply while stacked, or current origin/main once predecessors merge. Integrate on codex/manufacturing-tasks. Give each worker a clean codex/mfg-NN branch under ~/.codex/worktrees/<name>/helix-webpage. Verify prerequisite commits before dispatch. Serialize changes to shared project handlers, migrations and member routes. The PR stack follows priority even where tickets are independent.

Use Node 24.19.0, npm 11.17.0, npm ci, ignored .env.local and npm run dev:member on a distinct loopback port. Run focused Vitest and Playwright scenarios, isolated PostgreSQL migration and permission checks, npm run verify and npm run verify:ui. Check pointer and keyboard behavior, focus, narrow layouts, denied requests and recovery. Reuse existing handlers within 11 functions and the 10 MB static limit.

Close children only after integrated evidence. Require independent full-diff review, repairs and current-head checks for one unmerged PR. Check verify, ui and Finance PostgreSQL concurrency against main. Record missing stacked checks until retargeted. Keep the parent open. No live database writes or deployment.
