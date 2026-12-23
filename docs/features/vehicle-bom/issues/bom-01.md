# BOM-01 · Create builds and maintain revision-pinned assemblies

Parent [HELIX-112](https://linear.app/helixnmbu/issue/HELIX-112/build-a-bill-of-materials-under-production) · Build a bill of materials under Production · revision 1

Keep the existing catalogue and its administration route. Members open Bill of materials in Production and select a build within the current season. A build owns a tree under catalogue subsystems. Each placement identifies an assembly or part revision, a parent and a positive quantity per parent. One revision can occur in several branches. Enter records manually. Show subsystem responsibility and allow a placement owner to be identified without granting new permissions.

Current members can browse. People who can already edit Vehicle systems create builds and manage the full tree. Today this means Project Managers, Platform administrators and current Management members or leads, excluding viewers without another grant. Reuse the existing permission check. A current subsystem owner linked by member ID can edit that branch. Check both ends of a move. Shared revision changes must leave other uses intact.

- **BOM-R1** Create and reopen two named builds in one season. Add a numbered part with revision, source and optional drawing reference. Place an assembly and its children in one build without changing the other. Create a new revision without changing existing placements. Show the responsible member and a safe drawing link.
- **BOM-R2** Reject stale changes, invalid parents, cycles, cross-build moves, zero or negative quantities and unauthorized edits. Close the season and verify writes stop. A recorded name alone confers no access.

No prerequisites.

#### Shared work

VehicleCatalog, new BOM model, Neon migration, project handler and loopback repository, Production route and entry form.

#### Verification

Replay creation and conflicts through the API and local UI. Exercise manager, owner, unrelated member and closed season with isolated PostgreSQL fixtures.

Use authenticated member access, current-season IDs and server-side authorization on every request. Reject stale or invalid writes atomically. Keep recoverable input and offer retry through the shared error toast. Clear restricted data on access loss. Use existing shadcn controls and the English and Bokmål language system.

Follow docs/features/vehicle-bom/spec.md and AGENTS.md. Verify on isolated local data. Return commit and criterion evidence before closure.

[HELIX-113](https://linear.app/helixnmbu/issue/HELIX-113/bom-01-create-builds-and-maintain-revision-pinned-assemblies)
