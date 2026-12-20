# PAN-03 · Resolve project membership in each module

[Platform architecture and navigation, revision 1](../spec.md) · F-02, F-04, F-09

## Behavior

Implement the active-season classification contract in the two existing authorized project reads. Add a project override table, a reviewable dry run and a repeatable configuration step for explicit exceptions. Keep configuration separate from schema installation.

## Acceptance criteria

- [x] Both reads agree on the resolved module keys for each accessible project. Include, exclude and default rules work independently for each module.
- [x] The S27 fixture produces 13 Production and five Business projects for a fully authorized viewer. A restricted member sees only their subset. A missing assignment never removes a project from Workspace.
- [x] A repeated configuration run has no additional effect. Reject invalid IDs, another season, conflicting overrides and ambiguous matches before writing. Show proposed changes by ID before application.
- [x] A clean install and an upgrade preserve existing IDs, authorization, record counts, budget ownership, approved totals and obligations. The migration contains no organization-specific data.

## Blocked by

None

## Shared contracts and change areas

Own the shared `moduleKeys` contract, migration and configuration procedure. Recheck `db/migrations`, `api/_lib/workspace-service.ts`, `api/_lib/project-management-service.ts`, `ProjectManagement/types.ts` and the loopback repositories. Document a fresh migration number and checksum ordering. Coordinate fixture fields with PAN-04 and PAN-05.

## Verification

Use isolated database tests based on `test/department-access-database.test.ts`, `test/workspace-access-database.test.ts` and `test/api/_lib`. Compare both reads after granting and revoking access. Test a cross-listed project, an unclassified project, stale season and missing mapping. Record the dry run and reconciliation using fixtures only. Apply the parent verification matrix to changed behavior. Record results and integration evidence here and on the Linear issue.

## Status

[HELIX-107](https://linear.app/helixnmbu/issue/HELIX-107/pan-03-resolve-project-membership-in-each-module) was verified on the feature branch. Worker `ae494fb` integrated at `6982bfc`. All 59 checks across six integrated suites passed. Both readers returned the same synthetic S27 membership. The full viewer saw 13 Production and five Business projects, including two explicit Operations associations. The restricted viewer saw four projects in total. Retry, interruption and rollback preserved 25 projects, 93 tasks, 16 budgets and financial safeguards. See [the operator procedure](../project-module-configuration.md) for migration 101. No live changes.

### Local evidence

- The S27 database fixture retains 25 projects, four shared projects, 93 tasks, nine vehicle links and 16 project budgets. Both readers agree on all IDs. The manager sees 13 Production and five Business projects after the two explicit inclusions. A viewer sees four projects, then 25 under a temporary management role and four again on revocation.
- The isolated migration and operator tests cover restricted browser privileges, invalid inputs, duplicate pairs, explicit exclusions, area edits, cross-listing, interruption, retry, removal, restoring a prior inclusion and permitted deletion. The partner handoff test confirms the linked deliverable resolves to Business.
- An approved NOK 10,000 fixture retains the same budget owner, amount, P0 obligation, allocations and invoice records after an upgrade and association. Financial deletion safeguards still apply.
- Loopback checks cover current-season filtering, both read paths after edits and removal of derived keys from both outgoing request bodies. No production reads, migration, configuration or deployment were performed for this ticket.

Integrated browser, release and CI checks remain with the parent.
