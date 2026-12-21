# Vehicle BOM delivery

Helix-NMBU/helix-webpage · [HELIX-112](https://linear.app/helixnmbu/issue/HELIX-112) · [approved revision 1](spec.md) · [scope](scope.md)

Base origin/main a5f42620da8ba045285f4ed5a65ff9f0d1e52ff5. Integration codex/vehicle-bom. The [delivery sequence](step-7.md) records related features. No live migration, merge or deployment.

## 21 December 2026

- Confirmed six parents, 12 children, native blockers and no existing PR. Baseline build and 25 focused tests plus 10 module-task browser checks passed.
- [HELIX-113](https://linear.app/helixnmbu/issue/HELIX-113) (BOM-R1 and BOM-R2) started from a5f4262 without blockers. Workers under /Users/henrik.noteless/.codex/worktrees/<branch suffix>/helix-webpage use codex/bom-01-model (/root/model), codex/bom-01-api (/root/api) and codex/bom-01-ui (/root/ui). UI uses port 5371 and the Playwright port 54196. Model owns the change contract shared by both adapters.
- [HELIX-114](https://linear.app/helixnmbu/issue/HELIX-114) (BOM-R3 and BOM-R4) awaits integrated verification of HELIX-113. Independent review and PR pending.
