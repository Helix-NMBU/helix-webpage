# CTL · Trace stock, fitted components and test runs

Revision 1 · approved · Linear HELIX / P-HELIX-4 · [HELIX-127](https://linear.app/helixnmbu/issue/HELIX-127/trace-stock-fitted-components-and-test-runs)

[Scope](scope.md) · Henrik authorized Linear publication and Deliver in the step 7 handoff and selected the revision 1 scope on 21 December 2026. Include stock, serials, installations, runs, mileage and task-linked issues. Exclude inspection sign-off and automatic readiness decisions.

## Contract

Workshop and test crews need to know which component was installed when a problem occurred. Replacing a wheel hub after an S27 run must leave its mileage with the original hub.

Track bulk stock by revision and location, and individual components by serial where needed. Connect accepted receipts to stock once. Record installation history, runs, usage and unresolved issues with existing task links.

Branch editors manage their own stock and installations. People who can edit Vehicle systems record runs and resolve blocking issues. Task visibility and changes always follow the project rules.

Use authenticated member access, current-season IDs and server-side authorization on every request. Reject stale or invalid writes atomically. Keep recoverable input and offer retry through the shared error toast. Clear restricted data on access loss. Use existing shadcn controls and the English and Bokmål language system.

This revision excludes live telemetry ingestion, automated safety or readiness decisions, formal inspection certification and a second issue task system.

## Acceptance and implementation

### CTL-01 · Receive stock and trace installation history · [HELIX-128](https://linear.app/helixnmbu/issue/HELIX-128/ctl-01-receive-stock-and-trace-installation-history)

- **CTL-R1** Add existing stock or accept delivered quantities once. Locate a batch, consume bulk stock or register a serial, install a compatible component, remove it and record a replacement or retirement with dated history.
- **CTL-R2** Prevent negative balances, duplicate intake, overlapping installations and reuse of retired units. Show available and installed quantities separately. Restrict movements to the appropriate engineering scope.

Blocked by [HELIX-120](https://linear.app/helixnmbu/issue/HELIX-120/bfs-02-record-split-receipts-and-sponsored-supply).

#### Shared work

Inventory movements, receipt references, installed components, placement history and workshop controls.

#### Verification

Test two simultaneous withdrawals, duplicate receipts, serial reuse, invalid dates, incompatible revisions and a hub replacement in isolated PostgreSQL and loopback UI.

### CTL-02 · Record runs and link component issues to shared tasks · [HELIX-129](https://linear.app/helixnmbu/issue/HELIX-129/ctl-02-record-runs-and-link-component-issues-to-shared-tasks)

- **CTL-R3** Record run time, build, setup, distance, result and feedback. Preserve the fitted set at run time. Correcting distance replaces prior usage. Show per-component usage and open issues with authorized follow-up task links.
- **CTL-R4** A hub fitted for 12 km and its replacement for 5 km retain separate totals. Correct the first run to 10 km without changing the second. Task completion alone cannot clear a blocker. Hide restricted tasks and require explicit authorized resolution.

Blocked by [HELIX-128](https://linear.app/helixnmbu/issue/HELIX-128/ctl-01-receive-stock-and-trace-installation-history), [HELIX-117](https://linear.app/helixnmbu/issue/HELIX-117/bwl-02-connect-existing-tasks-to-project-placements).

#### Shared work

Run and issue records, component history, task link access and test view.

#### Verification

Replay the swap, correction and issue resolution. Check duplicate retries, missing installations, inaccessible tasks and history after reload.

## Integration and verification

Use Helix-NMBU/helix-webpage. The default branch was main at a5f4262 on 21 December 2026. Refresh before starting. Target codex/bom-weight-costing while stacked, or current origin/main once predecessors merge. Integrate on codex/component-lifecycle. Give each worker a clean codex/ctl-NN branch under ~/.codex/worktrees/<name>/helix-webpage. Verify prerequisite commits before dispatch. Serialize changes to shared project handlers, migrations and member routes. The PR stack follows priority even where tickets are independent.

Use Node 24.19.0, npm 11.17.0, npm ci, ignored .env.local and npm run dev:member on a distinct loopback port. Run focused Vitest and Playwright scenarios, isolated PostgreSQL migration and permission checks, npm run verify and npm run verify:ui. Check pointer and keyboard behavior, focus, narrow layouts, denied requests and recovery. Reuse existing handlers within 11 functions and the 10 MB static limit.

Close children only after integrated evidence. Require independent full-diff review, repairs and current-head checks for one unmerged PR. Check verify, ui and Finance PostgreSQL concurrency against main. Record missing stacked checks until retargeted. Keep the parent open. No live database writes or deployment.
