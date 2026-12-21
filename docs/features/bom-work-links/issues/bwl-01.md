# BWL-01 · Show shared placements in project detail

Parent [HELIX-115](https://linear.app/helixnmbu/issue/HELIX-115/link-bom-placements-to-projects-and-tasks) · Link BOM placements to projects and tasks · revision 1

Use explicit many-to-many links by placement ID. Keep project vehicle classification and module membership independent. A project view reads the shared placements. An ordinary task can reference several placements in its project.

Existing project and task managers control links within their scope. Membership and visibility are checked separately for both records. Ownership of a placement grants no project rights.

- **BWL-R1** Link and unlink a placement to two accessible projects in the same season. The project BOM view shows linked rows and assembly context. Opening the source leads to the same build and placement. Shared demand stays constant.
- **BWL-R2** Enforce existing project management rights for link edits. Hide inaccessible project references on every read. Unlinking leaves the placement and the other project intact.

Blocked by [HELIX-114](https://linear.app/helixnmbu/issue/HELIX-114/bom-02-navigate-the-tree-and-total-demand-by-revision).

#### Shared work

BOM detail, project tabs, link storage, project API and local adapter.

#### Verification

Check both directions with shared S27 projects, an unrelated viewer, duplicate requests, revoked access and unchanged rollups.

Use authenticated member access, current-season IDs and server-side authorization on every request. Reject stale or invalid writes atomically. Keep recoverable input and offer retry through the shared error toast. Clear restricted data on access loss. Use existing shadcn controls and the English and Bokmål language system.

Follow docs/features/bom-work-links/spec.md and AGENTS.md. Verify on isolated local data. Return commit and criterion evidence before closure.

[HELIX-116](https://linear.app/helixnmbu/issue/HELIX-116/bwl-01-show-shared-placements-in-project-detail)
