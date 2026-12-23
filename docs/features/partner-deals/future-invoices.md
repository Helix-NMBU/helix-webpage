# Future-season invoice tasks

Won cash contributions without invoice tasks appear as planned on the agreement. The server-only runner considers a contribution due when its season starts according to the Oslo calendar, then creates an invoice task in the configured current working season and links it to the contribution's own season. This makes a missed task visible to Finance after a later rollover while preserving the season being invoiced. It uses a transaction lock and unique deal/season link; a retry does not duplicate tasks. A failed item remains unlinked, is returned as a failure, and is retried on the next run. Product and service contributions do not create invoice tasks.

The Partner invoice catch-up workflow runs daily at 05:17 UTC and supports manual runs. Both run on the default branch and require `PARTNER_INVOICE_SCHEDULER_ENABLED=true`. Before enabling it, an authorized operator must:

1. Provision each future finance season with `finance.provision_future_season(operator_member_id, code, name, start_date, end_date)`. The operator must hold the platform-administrator role. The function preserves the current-season setting, rejects overlapping dates with the current season, and records a finance audit entry.
2. At rollover, explicitly configure the new finance current season using the existing operator workflow. Then call `project_management.provision_current_departments(operator_member_id)` for that current season. It creates empty department records and does not transfer any member permissions. Use member access administration to grant the current Finance team access and a lead. Ensure the season dates cover the current Oslo date and the season is not closed.
3. Set the same random secret of at least 32 characters as `PARTNER_INVOICE_RUNNER_SECRET` in Vercel Production and as a GitHub Actions repository secret. Keep it out of source, logs and browser sessions. The workflow sends it in the authorization header to the fixed production runner URL, refuses redirects and times out after 60 seconds.
4. Enable `PARTNER_INVOICE_SCHEDULER_ENABLED=true`, manually dispatch Partner invoice catch-up on the default branch and confirm that the run succeeds. The manual run can create due invoice tasks in production. The workflow reports the created count and fails for unavailable, malformed or partial results. A failed run can be dispatched again after setup or agreement issues are resolved. Failed contributions remain due for the next run.

The migration rejects overlapping existing season date ranges, so an operator must reconcile any overlap before applying it. Invoice creation requires a verified, active Finance lead in the current season. An empty or revoked Finance roster leaves the work due and reports a failure. Current-season settings are locked during task creation.

The migration changes project-management reads, mutations and authorization to use the configured current season. Historical task rows remain stored; the normal workspace shows the current working season. No member roster is copied automatically, and the scheduler will not create inaccessible tasks when the current season or Finance department is missing.

A due invoice paused by a pending agreement change is returned as a failed item with code `agreement_change_pending`, so monitoring does not mistake it for a successful empty run. After the change is reconciled, a later run creates the task. A contribution explicitly recorded as handled manually is not treated as an automatic task failure.

## Project ownership after migrations 088 and 098

Apply `088_partner_project_leads.sql` through the reviewed migration process before activating invoice catch-up. Migration 023 requires every new project to have a lead. The original partner functions omitted that field, so an otherwise eligible invoice could fail even with a staffed Finance department.

Migration 098 lets Business & Marketing receive tasks before its designated lead first signs in. Won deals and reviewed amendments use a verified lead when available. Otherwise, they use a pending lead from the same department and working season. The lowest member UUID breaks ties within each group. The department still needs a designated lead.

Unassigned tasks appear in the department's task list. Project ownership grants no sign-in access. The member confirming Won, explicit task assignees and Finance leads still require verified accounts.

For a local rehearsal, set `FINANCE_TEST_POSTGRES_URL` to a disposable loopback PostgreSQL 17 maintenance database named `postgres` and run `npx vitest run test/api/_lib/partner-invoice-rollover.postgres.test.ts`. The test creates a separate database, runs the repository migrations and drops the database after the checks. It never invokes the hosted scheduler.

### Credential check before activation

Use the same randomly generated secret in both server settings. Use at least 32 printable ASCII characters without spaces or line breaks. A pasted newline or a whitespace-only value fails configuration checks before a request or database call. Replace malformed values in both locations together. Never paste the secret in a workflow input, support ticket or log.
