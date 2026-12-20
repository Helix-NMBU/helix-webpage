# PAN-03 · Resolve project membership in each module

[Platform architecture and navigation, revision 1](../spec.md) · F-02, F-04, F-09

## Behavior

Implement the active-season classification contract in the two existing authorized project reads. Add a project override table, a reviewable dry run and a repeatable configuration step for explicit exceptions. Keep configuration separate from schema installation.

## Acceptance criteria

- [ ] Both reads agree on the resolved module keys for each accessible project. Include, exclude and default rules work independently for each module.
- [ ] The S27 fixture produces 13 Production and five Business projects for a fully authorized viewer. A restricted member sees only their subset. A missing assignment never removes a project from Workspace.
- [ ] A repeated configuration run has no additional effect. Reject invalid IDs, another season, conflicting overrides and ambiguous matches before writing. Show proposed changes by ID before application.
- [ ] A clean install and an upgrade preserve existing IDs, authorization, record counts, budget ownership, approved totals and obligations. The migration contains no organization-specific data.

## Blocked by

None

## Shared contracts and change areas

Own the shared `moduleKeys` contract, migration and configuration procedure. Recheck `db/migrations`, `api/_lib/workspace-service.ts`, `api/_lib/project-management-service.ts`, `ProjectManagement/types.ts` and the loopback repositories. Document a fresh migration number and checksum ordering. Coordinate fixture fields with PAN-04 and PAN-05.

## Verification

Use isolated database tests based on `test/department-access-database.test.ts`, `test/workspace-access-database.test.ts` and `test/api/_lib`. Compare both reads after granting and revoking access. Test a cross-listed project, an unclassified project, stale season and missing mapping. Record the dry run and reconciliation using fixtures only. Apply the parent verification matrix to changed behavior. Record results and integration evidence here and on the Linear issue.

## Status

Published as [HELIX-107](https://linear.app/helixnmbu/issue/HELIX-107/pan-03-resolve-project-membership-in-each-module) under HELIX-104. Ready to start once delivery is authorized.
