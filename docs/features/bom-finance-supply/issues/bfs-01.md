# BFS-01 · Allocate demand to existing budget entries and purchase lines

Parent [HELIX-118](https://linear.app/helixnmbu/issue/HELIX-118/track-bom-demand-against-budgets-and-purchase-lines) · Track BOM demand against budgets and purchase lines · revision 1

Link project demand to approved budget entries and the actual lines that supply it. Track physical quantities separately. Keep Finance authoritative for approvals, amounts, purchase completion, payment and invoice evidence. A sponsored allocation needs no fabricated purchase.

Use current project purchase authority to manage Finance links and log deliveries for the relevant project. Engineering readers can see shortages without gaining access to restricted purchase details.

- **BFS-R1** From a linked project placement, select an eligible approved budget entry and allocate quantities from matching purchase lines. Support multiple lines per placement and one line split across placements. Retain stable IDs across display changes.
- **BFS-R2** Enforce project and Finance scope on the server. Reject unrelated entries, voided lines and concurrent over-allocation across builds. Protect drafts, amounts and invoices from unauthorized readers. Never change a Finance total.

Blocked by [HELIX-116](https://linear.app/helixnmbu/issue/HELIX-116/bwl-01-show-shared-placements-in-project-detail).

#### Shared work

Project BOM, Finance project access, effective entries, purchase lines and allocation migration.

#### Verification

Use isolated transactions for concurrent splits, stale approvals and denied IDs. Compare budget, actual, allocation and completion values before and after.

Use authenticated member access, current-season IDs and server-side authorization on every request. Reject stale or invalid writes atomically. Keep recoverable input and offer retry through the shared error toast. Clear restricted data on access loss. Use existing shadcn controls and the English and Bokmål language system.

Follow docs/features/bom-finance-supply/spec.md and AGENTS.md. Verify on isolated local data. Return commit and criterion evidence before closure.

[HELIX-119](https://linear.app/helixnmbu/issue/HELIX-119/bfs-01-allocate-demand-to-existing-budget-entries-and-purchase-lines)
