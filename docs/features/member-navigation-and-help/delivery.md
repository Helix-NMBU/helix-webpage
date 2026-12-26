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

### Guide and navigation integration

- MNH-01. Reopened for the Gmail settings destination. /root/sidebar fast-forwarded 01-sidebar to 3c02bc5 and delivered 63216bb. Fast-forward integration passed 103 tests. Browser checks covered Open Inbox and Åpne Innboks.
- MNH-07. /root/guide delivered b390d7d from 25da4e3. Integrated at e956b0a. 101 combined tests passed. Catalog tests cover 35 topics for 29 mounted routes. Chromium walked 31 topics in both languages and blocked 16 direct links for the more restricted member.
- At e956b0a lint, the three typechecks, npm test (2,690 passed, 90 skipped, 3 deployment guards passed) and build (9.97 MB, 11 functions) passed. The Finance timeouts did not recur. Logs in /private/tmp/mnh-final-*.log.

### Independent review of e956b0a against 7582217

- Standards (/root/standards). Four findings. The purchase instructions misplaced the control. The member filter needed to distinguish Admin and Member from the assigned position. The guide needed link semantics and three app descriptions lacked Bokmål. One maintainability suggestion covered an unused catalog override.
- Spec (/root/spec). Three findings. A signed-out guide link lost the topic. The project board shows milestones, so new tasks should be located in the list or department board. Purchase allocation is optional and the entry point is in the workspace footer. No scope expansion reported.
- Correctness (/root/correctness). Two medium findings covered sign-in return and indefinite blocking when report submission stalls. Two low findings covered purchase location and the Bokmål Departments label. The reviewer also recommended omitting the report request referrer. No additional permission or transaction findings.

Reopened MNH-01, 05, 06 and 07. Coordinator fast-forwarded 06-guide to e956b0a and repaired sign-in at da549a7. Two positive cases failed before repair. All 139 tests passed after repair including invalid sibling paths. Coordinator fast-forwarded 01-sidebar to da549a7 and delivered c0f043a for link behavior and translations. All 97 focused tests passed. Both integrated by fast-forward. Chromium confirmed signed-out return to the language article, keyboard navigation and Avdelinger. Reassigned 05-dialog and 07-articles from da549a7 to their original workers for the remaining repairs.

### Repaired integration at 6467a25

- MNH-07. 6761d25 integrated at d770849. Eight catalog tests passed. Corrected purchase, project and filter instructions in English and Bokmål and removed the catalog override. Repeated all 31 visible articles per language and all 16 restricted direct links in Chromium.
- MNH-05. 48323ad integrated at 6467a25. All 111 combined tests passed. The request omits the referrer. A single 15-second deadline covers token acquisition, the request and receipt parsing. Timeout restores dismissal, focuses Retry and retains the submission ID and payload.
- Standards. /root/standards confirmed all four documented findings and one suggestion resolved at d770849 and cleared the remaining diff through 6467a25.
- Spec. /root/spec confirmed all three findings resolved at d770849 and no new findings through 6467a25.
- Correctness. /root/correctness confirmed both medium findings, both copy issues and the referrer change resolved at 6467a25. No open review findings. All implementation workers finished.

### Local verification complete

At 6467a25904a4718142540b9e1e66269c098e3a41, npm run lint, typecheck, typecheck:api, typecheck:api:runtime, npm test and npm run build passed. 2,700 Vitest tests passed, 90 skipped in 14 files. All three deployment guards passed. Output measured 9.98 MB of 10 MB and 11 of 11 functions. Rollup removed two misplaced annotations in the auth dependency's bundled Zod. Repository lint on this base covers JavaScript. The aggregate verify, check:ui, check:architecture and review:changes commands are unavailable. The individual CI steps, mounted checks and reviewer inspection supplied the evidence. Logs are in /private/tmp/mnh-verified-*.log. All 43 local documentation links and the dependency graph checked out.

Linear confirmed HELIX-97 through HELIX-103 Done. HELIX-96 remains in Backlog until merge. The next step is a single PR against main. See the [activation instructions](feedback-setup.md) for migration and routing prerequisites. No shared data, deployment settings or live AI connections changed.
