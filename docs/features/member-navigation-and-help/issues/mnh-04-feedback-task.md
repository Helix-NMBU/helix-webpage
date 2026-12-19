# MNH-04 · Create one authorized backlog task per feedback submission

Parent: [Member navigation, help and directories](../spec.md) (member-navigation-and-help, revision 1)
Requirements: F-08, F-09
Blocked by: None

## What to build

Implement the specification's feedback contract through the existing workspace endpoint, durable storage and typed client. Supply a matching loopback repository and a setup and rollover note.

## Acceptance criteria

- [x] A member outside Software & Autonomous can submit both types. An authorized viewer finds each task after reload with type, text, correct creator, hierarchy, defaults and exactly one initial progress event. Backlog adds to scope only.
- [x] Validate the configured current-season pair and department ownership. Reject invalid input, overridden fields, revoked, partner and anonymous actors, closed or missing targets and wrong-season records. No task, event or receipt leaks on failure.
- [x] Identical concurrent requests and lost-response retries yield one receipt and task. Changed payload with the same key conflicts. A reporter gains no read or ordinary write rights.
- [x] Use server-side identifiers and document how to validate and replace them. Test on isolated data. Never create live projects, milestones or tasks during development.

## Shared contracts and change areas

Workspace module in api/member-login.ts, workspace-handler, dedicated feedback service, typed repository, local project fixtures, additive Neon migration and test/api. Preserve ordinary project_management.mutate and existing project access. Coordinate response shape and recovery with MNH-05. Recheck paths on the integration base.

## Verification

Test through the handler and an isolated database with clean and upgraded schemas. Read through the normal project service as allowed and denied users, test direct unauthorized mutations, duplicate races, rollback, closed milestone and rollover. Exercise local reload and status changes. Run both API typechecks, deployment guards and build. Follow the parent verification matrix and record evidence before closing.

## Status

Approved revision 1. [HELIX-100](https://linear.app/helixnmbu/issue/HELIX-100/mnh-04-create-one-authorized-backlog-task-per-feedback-submission). No ticket prerequisites.

Closed on integration. 097ddab integrated at 39208fe. 35 tests passed for receipt replay, denial, rollback, triage and rollover. An isolated eight-connection PostgreSQL race created one receipt, task and progress event. Activation requires migration 091 and both server IDs. 2816f86 integrated at 534cf15. Preserved local receipts across position edits and scenario setup. All 44 integrated regression tests passed.
