# CTL-01 · Receive stock and trace installation history

Parent [HELIX-127](https://linear.app/helixnmbu/issue/HELIX-127/trace-stock-fitted-components-and-test-runs) · Trace stock, fitted components and test runs · revision 1

Track bulk stock by revision and location, and individual components by serial where needed. Connect accepted receipts to stock once. Record installation history, runs, usage and unresolved issues with existing task links.

Branch editors manage their own stock and installations. People who can edit Vehicle systems record runs and resolve blocking issues. Task visibility and changes always follow the project rules.

- **CTL-R1** Add existing stock or accept delivered quantities once. Locate a batch, consume bulk stock or register a serial, install a compatible component, remove it and record a replacement or retirement with dated history.
- **CTL-R2** Prevent negative balances, duplicate intake, overlapping installations and reuse of retired units. Show available and installed quantities separately. Restrict movements to the appropriate engineering scope.

Blocked by [HELIX-120](https://linear.app/helixnmbu/issue/HELIX-120/bfs-02-record-split-receipts-and-sponsored-supply).

#### Shared work

Inventory movements, receipt references, installed components, placement history and workshop controls.

#### Verification

Test two simultaneous withdrawals, duplicate receipts, serial reuse, invalid dates, incompatible revisions and a hub replacement in isolated PostgreSQL and loopback UI.

Use authenticated member access, current-season IDs and server-side authorization on every request. Reject stale or invalid writes atomically. Keep recoverable input and offer retry through the shared error toast. Clear restricted data on access loss. Use existing shadcn controls and the English and Bokmål language system.

Follow docs/features/component-lifecycle/spec.md and AGENTS.md. Verify on isolated local data. Return commit and criterion evidence before closure.

[HELIX-128](https://linear.app/helixnmbu/issue/HELIX-128/ctl-01-receive-stock-and-trace-installation-history)
