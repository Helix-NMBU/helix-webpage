# BWL-02 · Connect existing tasks to project placements

Parent [HELIX-115](https://linear.app/helixnmbu/issue/HELIX-115/link-bom-placements-to-projects-and-tasks) · Link BOM placements to projects and tasks · revision 1

Use explicit many-to-many links by placement ID. Keep project vehicle classification and module membership independent. A project view reads the shared placements. An ordinary task can reference several placements in its project.

Existing project and task managers control links within their scope. Membership and visibility are checked separately for both records. Ownership of a placement grants no project rights.

- **BWL-R3** Link an ordinary task to one or more project placements and navigate both ways. Unlink without deleting work. Preserve the existing task status, assignees, dates, milestone and project progress.
- **BWL-R4** Reject milestones, Pipeline reminders, foreign projects, stale links and unauthorized writes. Use task management rights. Prevent silent reassignment or dangling active links when a task moves or a project link disappears.

Blocked by [HELIX-116](https://linear.app/helixnmbu/issue/HELIX-116/bwl-01-show-shared-placements-in-project-detail).

#### Shared work

Task detail, project BOM view, access-filtered project service and relationship validation.

#### Verification

Test a shared project and member with status-only access. Check move, deletion or unlink, return navigation and hidden records on revocation.

Use authenticated member access, current-season IDs and server-side authorization on every request. Reject stale or invalid writes atomically. Keep recoverable input and offer retry through the shared error toast. Clear restricted data on access loss. Use existing shadcn controls and the English and Bokmål language system.

Follow docs/features/bom-work-links/spec.md and AGENTS.md. Verify on isolated local data. Return commit and criterion evidence before closure.

[HELIX-117](https://linear.app/helixnmbu/issue/HELIX-117/bwl-02-connect-existing-tasks-to-project-placements)
