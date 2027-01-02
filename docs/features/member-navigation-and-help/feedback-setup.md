# Route member feedback

The member workspace uses its existing authenticated workspace endpoint. Only approved maintenance work may change a shared database or its server variables. Apply migration 091 after the existing migrations in the target environment before enabling intake. It creates an empty receipt table and one server operation. It creates no projects, milestones or roles.

Apply [migration 100](../../neon-setup.md#member-feature-toggles) before releasing the toggle controls. Platform administrators can pause bug reports and feature requests together under **Workspace settings → Feature toggles → Report a bug**. The switch defaults to on. Turning it off preserves existing tasks and receipts.

## Select a destination

Use the following read-only query in the intended environment. Verify the current season and the approved project and milestone with Software & Autonomous. The S27 choice is "Roll Out the Team's Internal Tools" and "Member pilot reviewed". Recheck that both remain open. If the pair is missing or ambiguous, leave intake unconfigured until the team confirms a replacement.

```sql
select p.season, p.name, p.id as project_id, t.title, t.id as milestone_id
from project_management.projects p
join project_management.tasks t
  on t.project_id = p.id and t.season = p.season and t.category = p.category
where p.season = project_management.current_season()
  and p.departments = array['Software & Autonomous']::text[]
  and p.category = 'operations' and p.status not in ('done', 'cancelled')
  and t.kind = 'milestone' and t.status not in ('done', 'cancelled');
```

Configure both server variables together, using the UUIDs from one approved row. Set `MEMBER_FEEDBACK_PROJECT_ID` to `project_id` and `MEMBER_FEEDBACK_MILESTONE_ID` to `milestone_id`. Keep values out of client configuration. Re-run the query with the two IDs as filters to verify the exact pair.

When the milestone closes or the season changes, repeat this procedure with the next approved pair. Earlier tasks remain where they were submitted. A missing, invalid or closed destination rejects new reports and allows members to retry. Retrying a previously committed submission with identical content returns the original receipt even after rollover.

## Local verification

Run `npx vitest run test/api/_lib/member-feedback.test.ts src/features/MemberPlatform/member-feedback.test.ts test/workspace-migration-upgrade.test.ts` against isolated fixtures. Verify the progress event, membership checks, destination mismatch, retries and rollover there. Never send test reports to live teams.

With `npm run dev:member`, start at `/?memberRole=project_member`, submit a report, then switch to `/?memberRole=default` on the same origin. Open Software & Autonomous, Tasks and Backlog. Confirm a single unassigned task survives reload and can be triaged. Only the loopback fixture supplies its own fictional destination.
