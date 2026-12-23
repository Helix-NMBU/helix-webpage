# BWL · Link BOM placements to projects and tasks

Revision 1 · approved · Linear HELIX / P-HELIX-4 · [HELIX-115](https://linear.app/helixnmbu/issue/HELIX-115/link-bom-placements-to-projects-and-tasks)

[Scope](scope.md) · Henrik authorized Linear publication and Deliver in the step 7 handoff and selected the revision 1 scope on 21 December 2026. Reuse the same BOM across projects and link existing tasks under project permissions.

## Contract

Project teams need the same assembly in several contexts. S27 Chassis and Body and Integrate and Test the Car can both need the nose, even though the catalogue puts it under Aerodynamics.

Use explicit many-to-many links by placement ID. Keep project vehicle classification and module membership independent. A project view reads the shared placements. An ordinary task can reference several placements in its project.

Existing project and task managers control links within their scope. Membership and visibility are checked separately for both records. Ownership of a placement grants no project rights.

Use authenticated member access, current-season IDs and server-side authorization on every request. Reject stale or invalid writes atomically. Keep recoverable input and offer retry through the shared error toast. Clear restricted data on access loss. Use existing shadcn controls and the English and Bokmål language system.

This revision excludes separate project BOMs, new project or milestone hierarchies, automatic links by department or inferred membership.

## Acceptance and implementation

### BWL-01 · Show shared placements in project detail · [HELIX-116](https://linear.app/helixnmbu/issue/HELIX-116/bwl-01-show-shared-placements-in-project-detail)

- **BWL-R1** Link and unlink a placement to two accessible projects in the same season. The project BOM view shows linked rows and assembly context. Opening the source leads to the same build and placement. Shared demand stays constant.
- **BWL-R2** Enforce existing project management rights for link edits. Hide inaccessible project references on every read. Unlinking leaves the placement and the other project intact.

Blocked by [HELIX-114](https://linear.app/helixnmbu/issue/HELIX-114/bom-02-navigate-the-tree-and-total-demand-by-revision).

#### Shared work

BOM detail, project tabs, link storage, project API and local adapter.

#### Verification

Check both directions with shared S27 projects, an unrelated viewer, duplicate requests, revoked access and unchanged rollups.

### BWL-02 · Connect existing tasks to project placements · [HELIX-117](https://linear.app/helixnmbu/issue/HELIX-117/bwl-02-connect-existing-tasks-to-project-placements)

- **BWL-R3** Link an ordinary task to one or more project placements and navigate both ways. Unlink without deleting work. Preserve the existing task status, assignees, dates, milestone and project progress.
- **BWL-R4** Reject milestones, Pipeline reminders, foreign projects, stale links and unauthorized writes. Use task management rights. Prevent silent reassignment or dangling active links when a task moves or a project link disappears.

Blocked by [HELIX-116](https://linear.app/helixnmbu/issue/HELIX-116/bwl-01-show-shared-placements-in-project-detail).

#### Shared work

Task detail, project BOM view, access-filtered project service and relationship validation.

#### Verification

Test a shared project and member with status-only access. Check move, deletion or unlink, return navigation and hidden records on revocation.

## Integration and verification

Use Helix-NMBU/helix-webpage. The default branch was main at a5f4262 on 21 December 2026. Refresh before starting. Target codex/vehicle-bom while stacked, or current origin/main once predecessors merge. Integrate on codex/bom-work-links. Give each worker a clean codex/bwl-NN branch under ~/.codex/worktrees/<name>/helix-webpage. Verify prerequisite commits before dispatch. Serialize changes to shared project handlers, migrations and member routes. The PR stack follows priority even where tickets are independent.

Use Node 24.19.0, npm 11.17.0, npm ci, ignored .env.local and npm run dev:member on a distinct loopback port. Run focused Vitest and Playwright scenarios, isolated PostgreSQL migration and permission checks, npm run verify and npm run verify:ui. Check pointer and keyboard behavior, focus, narrow layouts, denied requests and recovery. Reuse existing handlers within 11 functions and the 10 MB static limit.

Close children only after integrated evidence. Require independent full-diff review, repairs and current-head checks for one unmerged PR. Check verify, ui and Finance PostgreSQL concurrency against main. Record missing stacked checks until retargeted. Keep the parent open. No live database writes or deployment.
