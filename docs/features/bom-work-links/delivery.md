# Link BOM placements to projects and tasks

Helix-NMBU/helix-webpage · [HELIX-115](https://linear.app/helixnmbu/issue/HELIX-115/link-bom-placements-to-projects-and-tasks) · [approved revision 1](spec.md) · [scope](scope.md)

## 21 December 2026

Verified publication in HELIX / P-HELIX-4. No existing implementation PR. Use codex/bom-work-links with codex/vehicle-bom as the stacked base while unmerged. The planning baseline was origin/main a5f42620da8ba045285f4ed5a65ff9f0d1e52ff5.

- [HELIX-116](https://linear.app/helixnmbu/issue/HELIX-116/bwl-01-show-shared-placements-in-project-detail) · Show shared placements in project detail. Verify HELIX-114 in the integration history before assignment.
- [HELIX-117](https://linear.app/helixnmbu/issue/HELIX-117/bwl-02-connect-existing-tasks-to-project-placements) · Connect existing tasks to project placements. Verify HELIX-116 in the integration history before assignment.

Prepared codex/bom-work-links and codex/bwl-01 under /Users/henrik.noteless/.codex/worktrees/<branch suffix>/helix-webpage at 3a621be. Bring in the reviewed BOM recovery changes before dispatch. No implementation assigned at publication. Branch verification, review and PR remain pending.

### Worker bases

The worktrees advanced to reviewed BOM change 76bf303. Integration follows the stack in the [approved plan](spec.md).

- HELIX-116 assigned to /root/ui in /Users/henrik.noteless/.codex/worktrees/bwl-01/helix-webpage, codex/bwl-01, 76bf303. Reserve port 5375 and migration 103.

- HELIX-116 BWL-R1 and R2 integrated 95206d2 at 2d63628. Verified 40 focused tests, 5 browser scenarios including both retries after a worker timeout, and PostgreSQL 17 through 103 with RLS and concurrent first saves. Confirmed Done in Linear.
- HELIX-117 assigned to /root/ui on codex/bwl-02 at 2d63628 under /Users/henrik.noteless/.codex/worktrees/bwl-02/helix-webpage. Reserve port 5375 and migration 104.
