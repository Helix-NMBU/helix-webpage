# MFG-02 · Filter shared work and inspect linked drawings

Parent [HELIX-121](https://linear.app/helixnmbu/issue/HELIX-121/add-task-types-and-a-manufacturing-view) · Add task types and a manufacturing view · revision 1

Add a task type independent of work area, kind, priority and workflow state. Start with General, Design, Design review, Manufacturing, Procurement, Assembly, Inspection, Testing and Repair. Existing tasks default to General. Use the shared task editor, permissions, filters, list and board.

Preserve project task management rights and assignee status-only changes. Keep the existing BoardTransfer checks and URL filters.

- **MFG-R3** Offer a Manufacturing view in Production tasks. Filter the same authorized records by type in list and board. Show linked revision and drawing or a clear missing reference, while retaining standalone tooling tasks.
- **MFG-R4** Preserve project scope, ownership, sorting, filters, counts and empty workflow columns. A permitted keyboard or pointer move updates the same task in My tasks, department and project. Blocked requires a reason. Denied moves do not persist.

Blocked by [HELIX-122](https://linear.app/helixnmbu/issue/HELIX-122/mfg-01-classify-ordinary-tasks-without-changing-workflow), [HELIX-117](https://linear.app/helixnmbu/issue/HELIX-117/bwl-02-connect-existing-tasks-to-project-placements).

#### Shared work

Module task page, shared list and BoardTransfer, task filters and BOM work references.

#### Verification

Compare visible IDs across layouts and scopes. Move a card by pointer and keyboard, cancel a blocked move, reload the task and inspect a linked drawing and an unlinked jig.

Use authenticated member access, current-season IDs and server-side authorization on every request. Reject stale or invalid writes atomically. Keep recoverable input and offer retry through the shared error toast. Clear restricted data on access loss. Use existing shadcn controls and the English and Bokmål language system.

Follow docs/features/manufacturing-tasks/spec.md and AGENTS.md. Verify on isolated local data. Return commit and criterion evidence before closure.

[HELIX-123](https://linear.app/helixnmbu/issue/HELIX-123/mfg-02-filter-shared-work-and-inspect-linked-drawings)
