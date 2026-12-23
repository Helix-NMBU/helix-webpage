# BOM · Build a bill of materials under Production

Revision 1 · approved · Linear HELIX / P-HELIX-4 · [HELIX-112](https://linear.app/helixnmbu/issue/HELIX-112/build-a-bill-of-materials-under-production)

[Scope](scope.md) · Henrik authorized Linear publication and Deliver in the step 7 handoff and selected the revision 1 scope on 21 December 2026. Use manual entry, one BOM per build and the Vehicle systems and subsystem permissions below.

## Contract

Engineers need to identify exactly which parts a car uses and how many to source. Vehicle systems currently stops at subsystems. S27 has six systems and 26 subsystems, and the dashboard sits under Electronics.

Keep the existing catalogue and its administration route. Members open Bill of materials in Production and select a build within the current season. A build owns a tree under catalogue subsystems. Each placement identifies an assembly or part revision, a parent and a positive quantity per parent. One revision can occur in several branches. Enter records manually. Show subsystem responsibility and allow a placement owner to be identified without granting new permissions.

Current members can browse. People who can already edit Vehicle systems create builds and manage the full tree. Today this means Project Managers, Platform administrators and current Management members or leads, excluding viewers without another grant. Reuse the existing permission check. A current subsystem owner linked by member ID can edit that branch. Check both ends of a move. Shared revision changes must leave other uses intact.

Use authenticated member access, current-season IDs and server-side authorization on every request. Reject stale or invalid writes atomically. Keep recoverable input and offer retry through the shared error toast. Clear restricted data on access loss. Use existing shadcn controls and the English and Bokmål language system.

This revision excludes CAD and spreadsheet imports, cross-season copying, procurement and work assignment.

## Acceptance and implementation

### BOM-01 · Create builds and maintain revision-pinned assemblies · [HELIX-113](https://linear.app/helixnmbu/issue/HELIX-113/bom-01-create-builds-and-maintain-revision-pinned-assemblies)

- **BOM-R1** Create and reopen two named builds in one season. Add a numbered part with revision, source and optional drawing reference. Place an assembly and its children in one build without changing the other. Create a new revision without changing existing placements. Show the responsible member and a safe drawing link.
- **BOM-R2** Reject stale changes, invalid parents, cycles, cross-build moves, zero or negative quantities and unauthorized edits. Close the season and verify writes stop. A recorded name alone confers no access.

No prerequisites.

#### Shared work

VehicleCatalog, new BOM model, Neon migration, project handler and loopback repository, Production route and entry form.

#### Verification

Replay creation and conflicts through the API and local UI. Exercise manager, owner, unrelated member and closed season with isolated PostgreSQL fixtures.

### BOM-02 · Navigate the tree and total demand by revision · [HELIX-114](https://linear.app/helixnmbu/issue/HELIX-114/bom-02-navigate-the-tree-and-total-demand-by-revision)

- **BOM-R3** Expand and collapse assemblies with keyboard and pointer. Edit placement quantities, move a branch safely or remove an unused leaf. Display the affected locations of a revision before changing its use.
- **BOM-R4** Two dashboard assemblies with three connectors each yield six. Add a second use of two to get eight. Switch that use to revision B and show six A and two B. Keep distinct units separate and reject overflow.

Blocked by [HELIX-113](https://linear.app/helixnmbu/issue/HELIX-113/bom-01-create-builds-and-maintain-revision-pinned-assemblies).

#### Shared work

BOM tree, placement changes, flat rollup, route and accessible controls.

#### Verification

Test repeated leaves and nested assemblies, edit and reload, blocked moves, focus recovery, narrow and desktop layouts. Compare rollups to a hand-counted fixture.

## Integration and verification

Use Helix-NMBU/helix-webpage. The default branch was main at a5f4262 on 21 December 2026. Refresh before starting. Target main while stacked, or current origin/main once predecessors merge. Integrate on codex/vehicle-bom. Give each worker a clean codex/bom-NN branch under ~/.codex/worktrees/<name>/helix-webpage. Verify prerequisite commits before dispatch. Serialize changes to shared project handlers, migrations and member routes. The PR stack follows priority even where tickets are independent.

Use Node 24.19.0, npm 11.17.0, npm ci, ignored .env.local and npm run dev:member on a distinct loopback port. Run focused Vitest and Playwright scenarios, isolated PostgreSQL migration and permission checks, npm run verify and npm run verify:ui. Check pointer and keyboard behavior, focus, narrow layouts, denied requests and recovery. Reuse existing handlers within 11 functions and the 10 MB static limit.

Close children only after integrated evidence. Require independent full-diff review, repairs and current-head checks for one unmerged PR. Check verify, ui and Finance PostgreSQL concurrency against main. Record missing stacked checks until retargeted. Keep the parent open. No live database writes or deployment.
