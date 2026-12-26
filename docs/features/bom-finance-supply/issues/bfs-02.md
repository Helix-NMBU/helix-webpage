# BFS-02 · Record split receipts and sponsored supply

Parent [HELIX-118](https://linear.app/helixnmbu/issue/HELIX-118/track-bom-demand-against-budgets-and-purchase-lines) · Track BOM demand against budgets and purchase lines · revision 1

Link project demand to approved budget entries and the actual lines that supply it. Track physical quantities separately. Keep Finance authoritative for approvals, amounts, purchase completion, payment and invoice evidence. A sponsored allocation needs no fabricated purchase.

Use current project purchase authority to manage Finance links and log deliveries for the relevant project. Engineering readers can see shortages without gaining access to restricted purchase details.

- **BFS-R3** Show required, committed, received and outstanding quantities. Accept partial deliveries against allocated supply and support sponsored quantities with no expense. Six needed, two sponsored and received, four purchased and three delivered leave one outstanding even after payment.
- **BFS-R4** Block negative receipts, duplicate retries and receipts beyond allocation. Preserve receipt history and flag invalidated supply. Keep warehouse quantities distinct from administrative completion.

Blocked by [HELIX-119](https://linear.app/helixnmbu/issue/HELIX-119/bfs-01-allocate-demand-to-existing-budget-entries-and-purchase-lines).

#### Shared work

Supply controls, receipt records, shortage calculation and project purchase references.

#### Verification

Replay the six-unit example including duplicate submission and a voided purchase. Check Finance access, unchanged payment state and reload.

Use authenticated member access, current-season IDs and server-side authorization on every request. Reject stale or invalid writes atomically. Keep recoverable input and offer retry through the shared error toast. Clear restricted data on access loss. Use existing shadcn controls and the English and Bokmål language system.

Follow docs/features/bom-finance-supply/spec.md and AGENTS.md. Verify on isolated local data. Return commit and criterion evidence before closure.

[HELIX-120](https://linear.app/helixnmbu/issue/HELIX-120/bfs-02-record-split-receipts-and-sponsored-supply)
