# Member navigation, help and directories delivery

[HELIX-96](https://linear.app/helixnmbu/issue/HELIX-96/member-navigation-help-and-directories) · [Approved specification, revision 1](spec.md) · [Scope](scope.md)

Henrik selected all seven tickets for delivery on 19 December 2026. The Linear parent stays open pending merge. Published all children under HELIX-96. See the specification for the acceptance and dependency map.

## Initial assignments

Helix-NMBU/helix-webpage, main at 75822170eb044db89c52b214eba91853b7fd2411. Integration uses codex/member-navigation-and-help. Each initial assignment starts at that commit. Worker suffixes below expand to codex/mnh-<suffix> and /Users/henrik.noteless/.codex/worktrees/mnh-<suffix>/helix-webpage. Integration is in /Users/henrik.noteless/.codex/worktrees/member-navigation-and-help/helix-webpage. The original checkout holds unrelated work. No previous PR, branch or delivery record was found. Local ports 5210 (integration), 5211 (sidebar) and 5216 (guide) are reserved for checks.

| Ticket | Linear | Worker at start | Suffix |
| --- | --- | --- | --- |
| MNH-01 | [HELIX-97](https://linear.app/helixnmbu/issue/HELIX-97/mnh-01-simplify-the-sidebar-and-show-the-assigned-position) | /root/sidebar | 01-sidebar |
| MNH-02 | [HELIX-98](https://linear.app/helixnmbu/issue/HELIX-98/mnh-02-restore-scrolling-in-the-members-list) | Coordinator | 02-members |
| MNH-03 | [HELIX-99](https://linear.app/helixnmbu/issue/HELIX-99/mnh-03-match-the-departments-directory-to-members) | Coordinator | 03-departments |
| MNH-04 | [HELIX-100](https://linear.app/helixnmbu/issue/HELIX-100/mnh-04-create-one-authorized-backlog-task-per-feedback-submission) | /root/feedback | 04-feedback |
| MNH-05 | [HELIX-102](https://linear.app/helixnmbu/issue/HELIX-102/mnh-05-submit-bugs-and-requests-from-the-current-page) | Waiting for 04 | pending |
| MNH-06 | [HELIX-101](https://linear.app/helixnmbu/issue/HELIX-101/mnh-06-open-and-search-a-bilingual-user-guide) | /root/guide | 06-guide |
| MNH-07 | [HELIX-103](https://linear.app/helixnmbu/issue/HELIX-103/mnh-07-cover-the-current-member-workflows-in-both-guide-languages) | Waiting for 01, 05, 06 | pending |

## Execution log

19 December. Work began in isolated worktrees. Integration, verification, review and PR creation pending. No live configuration changes.

### First integrations

- MNH-01. 2db4e4c integrated at d2c42c6. Mounted tests and local browser covered assignment refresh, absent positions, keyboard and pointer navigation, 16 px glyphs in 32 px targets, collapsed state, Settings and Inbox in Bokmål.
- MNH-02. 7971b30 integrated at 3f79c4a. The last row and Edit were reachable at 1280 × 300 and with 52 rows at 1280 × 720. Checked search, clear and profile return at 768 px.
- MNH-03. 70825ab integrated at 7a0af03. The 100-test directory and platform run passed. Checked seven rows, compact layout, allowed keyboard navigation, denied direct URL and Bokmål at 768 px in the dark theme.
- MNH-04. 097ddab integrated at 39208fe. 35 tests passed for receipt replay, denial, rollback, triage and rollover. An isolated eight-connection PostgreSQL race created one receipt, task and progress event. Activation requires migration 091 and both server IDs. 2816f86 integrated at 534cf15. Preserved local receipts across position edits and scenario setup. All 44 integrated regression tests passed.
- MNH-06. b771e03 integrated at 68ba8dd. 82 tests passed. Verified search, reset, direct reload, Back, unavailable topics, language switching, themes and viewport gate in Chromium. Remaining articles tracked separately.

MNH-03 fast-forwarded to 7971b30 to reuse the corrected scroll rule. MNH-06 retained the independent Settings guard and replaced obsolete Documentation checks during conflict resolution. MNH-04 was reopened and retested after discovering a loopback receipt loss. These five tickets are verified. MNH-05 is assigned to /root/sidebar on 05-dialog from 39208fe, port 5215. MNH-07 awaits the integrated report flow.

The first integrated build exceeded 10 MB. Commit 225e4fa losslessly recompressed the existing white logo PNG, saving 75,048 bytes. Both the inflated scanlines and all other chunks were identical. Build passed at 9.93 MB. The repository requires verify on an up-to-date branch. Shared Staging was absent. Target main for the unmerged review PR, with production promotion outside this delivery.

### Report integration and article assignment

- MNH-03. Added joined-first ordering and permission regression coverage in a8ac39b, integrated at 600bfed.
- MNH-05. 01b350b integrated at 25da4e3. All 89 focused tests passed. In Chromium, a project member submitted a bug and a feature request, kept their draft across the 767/768 px gate and stayed on Members. Escape restored focus. The reporter was denied direct access to the receiving department. After a cold restart of the local Vite server, the authorized profile found exactly one task of each type after reload and moved the bug to Todo. Mounted tests cover double clicks, failed delivery and lost receipts. HELIX-102 closed.
- MNH-07. Assigned /root/guide on 07-articles at 25da4e3, port 5217. All prerequisites verified. HELIX-103 in progress.

A preliminary run at 851d73c had two Finance scenario timeouts during parallel work. All seven passed separately. The final suite will run without other test jobs. The original checkout has aggregate verification scripts which are absent on the target branch. Use the individual CI commands from the spec.

Additional checks at 25da4e3. At 125% CSS zoom and 960 × 490, the last filtered member and Edit stayed reachable by keyboard. The sidebar remained fixed. Returning from a profile preserved the role filter, grouping, descending order and column selections. Empty search confirmed. At 768 × 620 in the dark theme, a Bokmål feature request from Home reached Backlog with the original title. The build passed at 9.93 MB with 11 functions.
