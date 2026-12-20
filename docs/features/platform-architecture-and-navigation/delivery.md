# Platform architecture and navigation delivery

[HELIX-104](https://linear.app/helixnmbu/issue/HELIX-104/platform-architecture-and-navigation) · [Approved specification, revision 1](spec.md) · Helix-NMBU/helix-webpage

Henrik approved revision 1, publication to Linear and delivery from the latest main on 20 December 2026. The integration branch is `codex/platform-architecture-and-navigation` based on `main` at 2b31c94fa00d2b3743462cb544f3acfb10602a97. The initial checkout contains unrelated work. The integration and worker worktrees use `/Users/henrik.noteless/.codex/worktrees/<branch suffix>/helix-webpage`. Each branch uses the codex/ prefix. See the linked briefs for requirements and acceptance checks.

| Ticket | Linear | Branch suffix | Prerequisites | Integration |
| --- | --- | --- | --- | --- |
| PAN-01 | [HELIX-105](https://linear.app/helixnmbu/issue/HELIX-105/pan-01-preserve-member-destinations-across-sign-in) | pan-01-return-links | None | Verified at `4d3c498` |
| PAN-02 | [HELIX-106](https://linear.app/helixnmbu/issue/HELIX-106/pan-02-keep-team-work-and-favorite-people-easy-to-find) | pan-02-teams-members | None | Starting |
| PAN-03 | [HELIX-107](https://linear.app/helixnmbu/issue/HELIX-107/pan-03-resolve-project-membership-in-each-module) | pan-03-module-scope | None | Starting |
| PAN-04 | [HELIX-108](https://linear.app/helixnmbu/issue/HELIX-108/pan-04-open-shared-project-lists-boards-and-timelines-by-module) | pan-04-module-projects | PAN-03 | Blocked |
| PAN-05 | [HELIX-109](https://linear.app/helixnmbu/issue/HELIX-109/pan-05-open-shared-task-lists-and-boards-by-module) | pan-05-module-tasks | PAN-03 | Blocked |
| PAN-06 | [HELIX-110](https://linear.app/helixnmbu/issue/HELIX-110/pan-06-switch-the-sidebar-to-workspace-modules-and-organization) | pan-06-sidebar | PAN-02, PAN-04, PAN-05 | Blocked |
| PAN-07 | [HELIX-111](https://linear.app/helixnmbu/issue/HELIX-111/pan-07-update-the-user-guide-and-verify-the-complete-navigation) | pan-07-guide-verification | PAN-01, PAN-06 | Blocked |

## Execution log

Initial dispatch uses the approved documentation commit on the verified base. PAN-01, PAN-02 and PAN-03 go to workers /root/returns, /root/teams and /root/scope respectively. Reserve loopback ports 5311 through 5317 for workers in ticket order, 5310 for integration and 54196 for the integrated Playwright suite. The feature remains local pending integrated verification and independent review.

### PAN-01 · HELIX-105

Worker `80e28f7` integrated at `4d3c498`. All 221 checks across six integrated suites passed. Local Chromium covered keyboard sign-in, an existing session and unsafe return fallback. The access matrix in PAN-01 lists the allow and deny fixtures. Module destinations passed both matchers and will be exercised in the mounted app after PAN-04 and PAN-05.
