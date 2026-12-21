# Verification and release notes

[Approved requirements](spec.md) · [Integration log](delivery.md) · [Module configuration](project-module-configuration.md)

The comparisons below use synthetic records and loopback sessions. A ticket marked Done records verification on the feature branch. Production still requires approval for the migration, module associations and release.

## Acceptance evidence

| Requirement | Scenario and evidence |
| --- | --- |
| F-01 | [Session](../../../src/features/MemberCV/session.test.ts) and [router](../../../src/features/MemberCV/repository.test.ts) tests cover allowed, malformed and external targets. [Four signed-out browser visits](../../../tests/browser/module-return.pw.ts) restore the path, query, fragment and correct records. Google authentication uses local fixtures. |
| F-02 | The [role matrix](issues/pan-01-return-links.md) identifies the permission tested at each service. [Workspace tests](../../../src/features/Workspace/WorkspaceContext.test.tsx) cover late responses, denied saves, renewal and rollover. [Navigation tests](../../../src/features/MemberPlatform/MemberPlatform.test.tsx) check late grants, disabled features and denied direct visits. |
| F-03 | [Team and member scenarios](../../../tests/browser/platform.pw.ts) return from Projects and Tasks to the selected team tab and clear an empty Favorites filter after the last star is removed. Stored team names and keys remain unchanged. |
| F-04 | [Module database tests](../../../test/project-modules-database.test.ts) compare both readers by ID with default, explicit, overlapping, excluded, stale-season and restricted projects. Both return 13 Production and five Business projects after the two fixture overrides. A restricted viewer sees four projects across Workspace. |
| F-05 | [Project scenarios](../../../tests/browser/module-projects.pw.ts) cover list, board, timeline, grouping, edits, area changes, read-only views and creation. A shared project has two team placements and one distinct ID. An out-of-scope creation opens the saved Workspace detail. |
| F-06 | [Task filters](../../../src/features/Workspace/project-task-view.test.ts) cover Oslo calendar boundaries, unassigned work and deduplication. [Browser checks](../../../tests/browser/module-tasks.pw.ts) cover blocked moves, cancellation, assignment restrictions and the same edit in project, team and assigned views. |
| F-07 | [Breadcrumbs](../../../tests/browser/member-work.pw.ts) and module tests cover direct links and Back with layout, filters and focus. [Preferences](../../../src/features/MemberPlatform/MemberPagePreferences.test.tsx) isolate settings by path and keep record-specific module filters out of local storage. |
| F-08 | [Sidebar checks](../../../tests/browser/platform.pw.ts) exercise disclosure state, language changes and deep links. [Recovery](../../../tests/browser/member-recovery.pw.ts) keeps navigation usable after a chunk load fails. An empty chat history hides its heading. New chat remains available. |
| F-09 | [Financial records](../../../test/api/_lib/project-budget-funding-applications.test.ts) retain the budget owner, approved NOK 10,000, allocations, obligations and invoice records after configuration. Both override and UI rollback were rehearsed below. |
| F-10 | Browser checks cover English, Bokmål, light and dark, keyboard, pointer, error recovery, 768 px and the gate at 767 px. Long team names wrapped within their cells at 768 px in member and editor sessions. The gate preserved an open project draft. |
| F-11 | [Guide scenarios](../../../tests/browser/member-help.pw.ts) and [catalogue tests](../../../src/features/MemberPlatform/user-guide.test.ts) cover permitted topics, search and recovery. See the integration log for the tested guide revision and result. |

## Browser and database comparisons

The database fixture has 25 active-season projects, 93 tasks excluding milestones, four shared projects, nine vehicle component links and 16 budgets. For the browser walkthrough, seed 13 Production, three Marketing and nine Operations projects in the loopback project repository. Share projects 13, 14, 17 and 20 across two teams. Supply Business includes for IDs 17 and 18 through the existing local repository override argument. Keep their area as Operations. Assign 93 tasks round-robin across the 25 projects. This is synthetic distribution data.

Compare the distinct link IDs on each project list, board and timeline and the task IDs on each list and board. The observed counts were 25 Workspace projects, 13 Production projects with 52 tasks and five Business projects with 20 tasks. The other seven projects and 21 tasks remain outside both modules. Timeline bars and labels link to the same IDs. The project areas, project revisions and task revisions were unchanged after browsing.

The browser role walkthrough checked six local configurations. These cover the full tree, Agreements without Pipeline, Recruiting outside Management with matching projects but no tasks, an engineer without catalogue or sponsor tools, a catalogue manager without projects and a member with no module destinations. Detailed grant and write checks use the service fixtures in PAN-01. No real recruitment, Finance, sponsor or Google accounts were used.

## Upgrade and rollback rehearsal

1. Use disposable PostgreSQL 17 on loopback. Apply the numbered migrations through 100 to a clean database, seed the fixture, then apply 101. Check the empty association table and absent browser privileges. The normal PGlite suite and a separate PostgreSQL 17 run with a temporary pg client adapter passed all four module cases.
2. Use the [operator procedure](project-module-configuration.md) to preview, apply, retry and reverse the exact changes. Check interruption inside a transaction and rejection of malformed, stale and duplicate input. Save the first rollback payload. Compare IDs, amounts, membership and task history.
3. With both overrides still installed, load the original service readers from `2b31c94`. The manager still saw 25 projects and 93 tasks. Both old readers returned the same project IDs and limited the viewer to four. Neither returned the new field. Restoring the saved rollback payload left zero overrides.
4. In a separate browser rehearsal, retain the same local storage while loading the feature client, the original main client and the feature client again. All three opened the same Chassis & assembly detail. All four fixture project revisions remained at one.

## Release order

- Recheck the migration list, checksums and current season before an authorized release. Apply migration 101 before deploying the readers. The schema starts with no overrides. Defaults immediately follow the area.
- Confirm the two Operations selections by live project ID with the responsible operator. Review and save the preview and rollback payload. Run the procedure only with explicit configuration approval. Reconcile authorized IDs and financial totals under identical status filters.
- For an application rollback, restore the previous release with the additive schema in place. The four new paths require the feature client. Existing Workspace, team, project and task URLs still work. Restore the prior mapping only if required using the reviewed payload. Do not drop the table or replay other business writes.
