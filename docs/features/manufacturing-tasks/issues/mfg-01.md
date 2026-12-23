# MFG-01 · Classify ordinary tasks without changing workflow

Parent [HELIX-121](https://linear.app/helixnmbu/issue/HELIX-121/add-task-types-and-a-manufacturing-view) · Add task types and a manufacturing view · revision 1

Add a task type independent of work area, kind, priority and workflow state. Start with General, Design, Design review, Manufacturing, Procurement, Assembly, Inspection, Testing and Repair. Existing tasks default to General. Use the shared task editor, permissions, filters, list and board.

Preserve project task management rights and assignee status-only changes. Keep the existing BoardTransfer checks and URL filters.

- **MFG-R1** Offer the nine types listed above. Create and edit a Manufacturing task through existing controls. Reload it in personal, department, Production and project contexts with the same ID and type. Existing tasks keep General by default.
- **MFG-R2** Reject invalid types and unauthorized type edits, including status-only assignees. Preserve blocked reasons and exclude milestones and derived reminders from classification.

No prerequisites.

#### Shared work

Task input, validation, shared composer and details, project service, mutation persistence and local repository.

#### Verification

Test old and new clients, existing tasks, permission boundaries and status changes across views. Confirm a jig works without a BOM link.

Use authenticated member access, current-season IDs and server-side authorization on every request. Reject stale or invalid writes atomically. Keep recoverable input and offer retry through the shared error toast. Clear restricted data on access loss. Use existing shadcn controls and the English and Bokmål language system.

Follow docs/features/manufacturing-tasks/spec.md and AGENTS.md. Verify on isolated local data. Return commit and criterion evidence before closure.

[HELIX-122](https://linear.app/helixnmbu/issue/HELIX-122/mfg-01-classify-ordinary-tasks-without-changing-workflow)
