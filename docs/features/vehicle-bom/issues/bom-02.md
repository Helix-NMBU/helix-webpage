# BOM-02 · Navigate the tree and total demand by revision

Parent [HELIX-112](https://linear.app/helixnmbu/issue/HELIX-112/build-a-bill-of-materials-under-production) · Build a bill of materials under Production · revision 1

Keep the existing catalogue and its administration route. Members open Bill of materials in Production and select a build within the current season. A build owns a tree under catalogue subsystems. Each placement identifies an assembly or part revision, a parent and a positive quantity per parent. One revision can occur in several branches. Enter records manually. Show subsystem responsibility and allow a placement owner to be identified without granting new permissions.

Current members can browse. People who can already edit Vehicle systems create builds and manage the full tree. Today this means Project Managers, Platform administrators and current Management members or leads, excluding viewers without another grant. Reuse the existing permission check. A current subsystem owner linked by member ID can edit that branch. Check both ends of a move. Shared revision changes must leave other uses intact.

- **BOM-R3** Expand and collapse assemblies with keyboard and pointer. Edit placement quantities, move a branch safely or remove an unused leaf. Display the affected locations of a revision before changing its use.
- **BOM-R4** Two dashboard assemblies with three connectors each yield six. Add a second use of two to get eight. Switch that use to revision B and show six A and two B. Keep distinct units separate and reject overflow.

Blocked by [HELIX-113](https://linear.app/helixnmbu/issue/HELIX-113/bom-01-create-builds-and-maintain-revision-pinned-assemblies).

#### Shared work

BOM tree, placement changes, flat rollup, route and accessible controls.

#### Verification

Test repeated leaves and nested assemblies, edit and reload, blocked moves, focus recovery, narrow and desktop layouts. Compare rollups to a hand-counted fixture.

Use authenticated member access, current-season IDs and server-side authorization on every request. Reject stale or invalid writes atomically. Keep recoverable input and offer retry through the shared error toast. Clear restricted data on access loss. Use existing shadcn controls and the English and Bokmål language system.

Follow docs/features/vehicle-bom/spec.md and AGENTS.md. Verify on isolated local data. Return commit and criterion evidence before closure.

[HELIX-114](https://linear.app/helixnmbu/issue/HELIX-114/bom-02-navigate-the-tree-and-total-demand-by-revision)
