# Manage build weight and competition costing

Helix-NMBU/helix-webpage · [HELIX-124](https://linear.app/helixnmbu/issue/HELIX-124/manage-build-weight-and-competition-costing) · [approved revision 1](spec.md) · [scope](scope.md)

## 21 December 2026

Verified publication in HELIX / P-HELIX-4. No existing implementation PR. Use codex/bom-weight-costing with codex/manufacturing-tasks as the stacked base while unmerged. The planning baseline was origin/main a5f42620da8ba045285f4ed5a65ff9f0d1e52ff5.

- [HELIX-125](https://linear.app/helixnmbu/issue/HELIX-125/wcc-01-compare-target-and-measured-build-mass) · Compare target and measured build mass. Verify HELIX-114 in the integration history before assignment.
- [HELIX-126](https://linear.app/helixnmbu/issue/HELIX-126/wcc-02-map-and-freeze-event-costing-with-evidence) · Map and freeze event costing with evidence. Verify HELIX-114 in the integration history before assignment.

Prepared codex/wcc-01 and codex/wcc-02 under /Users/henrik.noteless/.codex/worktrees/<branch suffix>/helix-webpage at 3a621be. Bring in the reviewed BOM recovery changes before dispatch. No implementation assigned at publication. Branch verification, review and PR remain pending.

### Worker bases

The worktrees advanced to reviewed BOM change 76bf303. Integration follows the stack in the [approved plan](spec.md).

- HELIX-125 assigned to /root/model in /Users/henrik.noteless/.codex/worktrees/wcc-01/helix-webpage, codex/wcc-01, 76bf303. Reserve port 5376 and migration 109.
- HELIX-126 assigned to /root/api in /Users/henrik.noteless/.codex/worktrees/wcc-02/helix-webpage, codex/wcc-02, 76bf303. Reserve port 5377 and migration 110.
