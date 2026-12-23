# CTL-02 · Record runs and link component issues to shared tasks

Parent [HELIX-127](https://linear.app/helixnmbu/issue/HELIX-127/trace-stock-fitted-components-and-test-runs) · Trace stock, fitted components and test runs · revision 1

Track bulk stock by revision and location, and individual components by serial where needed. Connect accepted receipts to stock once. Record installation history, runs, usage and unresolved issues with existing task links.

Branch editors manage their own stock and installations. People who can edit Vehicle systems record runs and resolve blocking issues. Task visibility and changes always follow the project rules.

- **CTL-R3** Record run time, build, setup, distance, result and feedback. Preserve the fitted set at run time. Correcting distance replaces prior usage. Show per-component usage and open issues with authorized follow-up task links.
- **CTL-R4** A hub fitted for 12 km and its replacement for 5 km retain separate totals. Correct the first run to 10 km without changing the second. Task completion alone cannot clear a blocker. Hide restricted tasks and require explicit authorized resolution.

Blocked by [HELIX-128](https://linear.app/helixnmbu/issue/HELIX-128/ctl-01-receive-stock-and-trace-installation-history), [HELIX-117](https://linear.app/helixnmbu/issue/HELIX-117/bwl-02-connect-existing-tasks-to-project-placements).

#### Shared work

Run and issue records, component history, task link access and test view.

#### Verification

Replay the swap, correction and issue resolution. Check duplicate retries, missing installations, inaccessible tasks and history after reload.

Use authenticated member access, current-season IDs and server-side authorization on every request. Reject stale or invalid writes atomically. Keep recoverable input and offer retry through the shared error toast. Clear restricted data on access loss. Use existing shadcn controls and the English and Bokmål language system.

Follow docs/features/component-lifecycle/spec.md and AGENTS.md. Verify on isolated local data. Return commit and criterion evidence before closure.

[HELIX-129](https://linear.app/helixnmbu/issue/HELIX-129/ctl-02-record-runs-and-link-component-issues-to-shared-tasks)
