# Manufacturing tasks delivery

Helix-NMBU/helix-webpage · [HELIX-121](https://linear.app/helixnmbu/issue/HELIX-121) · [approved revision 1](spec.md) · [scope](scope.md)

## 21 December 2026

- HELIX-122 (MFG-R1 and MFG-R2) has no prerequisites. Worker /root/model began on codex/mfg-01 at /Users/henrik.noteless/.codex/worktrees/mfg-01/helix-webpage from verified origin/main a5f42620da8ba045285f4ed5a65ff9f0d1e52ff5. Local port 5374 and migration 108 reserved. No existing PR. Integration waits for codex/bom-finance-supply.
- HELIX-123 awaits integrated HELIX-122 and HELIX-117. Check the stacked base, run verification and review before opening the unmerged PR.

### Awaiting integration

Worker commit 82c502319520f41bdae3c4cebb1e10591d61d735 passed 270 focused tests, five isolated PostgreSQL 17.12 scenarios, eleven Chromium tests on 5374, type checks, lint and build. The worker verified a jig across four contexts and denied unauthorized type changes. Before merging the worker commit into the feature, check that the definition of project_management.mutate still matches the migration 108 guards, then repeat the checks. HELIX-122 remains In Progress.
