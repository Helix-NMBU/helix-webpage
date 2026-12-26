# Project module configuration

Use this procedure for an authorized operator change. The examples use synthetic UUIDs from [the S27 test](../../../test/project-modules-database.test.ts). No live associations are included.

## Schema order

Run `npm run neon:setup` against the intended direct connection to review the pending files. [101_project_module_overrides.sql](../../../db/migrations/101_project_module_overrides.sql) follows `100_feature_toggles.sql`. The runner sorts filenames and checks SHA-256 against `helix_migrations.applied`. Preserve previously applied files. Stop on checksum drift, an occupied migration number or unexpected pending files. With live migration approval, run `npm run neon:setup -- --apply` before releasing either updated reader. Verify a second preview has nothing pending.

The migration creates an empty association table and an invoker function. Both readers run under the trusted server role with project access checks. Browser roles have no table or function grants. No feature toggle, role assignment or seed is required.

## Review and preview

Use a single direct psql session as the database owner. Load the [session-only function](../../../db/operators/project-modules.sql) from the repository root. Capture the full current mapping, including absent overrides, before changing anything.

```sql
\set ON_ERROR_STOP on
\i db/operators/project-modules.sql
select p.season, p.id, p.name, p.category, p.departments,
       o.module_key, o.decision, project_management.project_module_keys(p.id, p.category) as membership
from project_management.projects p
left join project_management.project_module_overrides o on o.project_id = p.id
where p.season = project_management.current_season()
order by p.id, o.module_key;
```

Review IDs with the project owner. Resolve any unclear matches before continuing. The procedure accepts a single intended season and one row per project UUID and module. It never matches names. Use `default` for an absent override, `include` for explicit membership or `exclude` to suppress a default. Set `before` to the stored decision and `after` to the requested decision. Set `after` to `default` to remove an override.

```sql
\set season S27
\set reviewed '[{"projectId":"10000000-0000-4000-8000-000000000017","moduleKey":"business","before":"default","after":"include"},{"projectId":"10000000-0000-4000-8000-000000000018","moduleKey":"business","before":"default","after":"include"}]'
select jsonb_pretty(pg_temp.configure_project_modules(:'season', :'reviewed'::jsonb));
```

Check every returned ID, area, prior and proposed decision, and the resulting `moduleKeys` across all proposed changes. Save the preview and its `rollback` array with the change record. In the fixture, both rows retain Operations and gain Business. Production remains at 13, Business goes from three to five and seven projects remain unclassified. All 25 remain in Workspace for the full viewer.

## Apply and reconcile

After approval of the exact IDs, use the reviewed variables in the same session. Execute one statement in autocommit mode. It rechecks the current season, locks the selected projects and serializes override writes. Missing IDs, other seasons, duplicate pairs, unknown decisions or stale prior mappings abort the batch. A pair already in the requested state is a no-op.

```sql
select jsonb_pretty(pg_temp.configure_project_modules(:'season', :'reviewed'::jsonb, true));
```

Save the returned `rollback` from the first successful application. A retry may return an empty array. After an interrupted session, inspect the stored associations against the saved preview before retrying. Re-run the review query and compare both authorized readers by project ID under identical filters. Reconcile task IDs, owning teams, budget IDs, approved totals, obligations, allocations and invoice IDs. Resolve unexpected differences before continuing.

## Rollback

The previous application release can read the original records while the additive schema remains installed. To restore associations, use the saved nonempty `rollback` array as `reviewed`, preview again, check prior values and apply as above. An empty array requires no action. If the season, project IDs or decisions changed, stop and reconcile them before preparing a new change. Keep the schema, project records and migration ledger intact.
