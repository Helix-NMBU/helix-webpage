# BFS · Track BOM demand against budgets and purchase lines

Revision 1 · approved · Linear HELIX / P-HELIX-4 · [HELIX-118](https://linear.app/helixnmbu/issue/HELIX-118/track-bom-demand-against-budgets-and-purchase-lines)

[Scope](scope.md) · Henrik authorized Linear publication and Deliver in the step 7 handoff and selected the revision 1 scope on 21 December 2026. Use existing budget entries and purchase lines with partial receipts and sponsored supply.

## Contract

Engineers and buyers need to know what is still missing even after Finance pays an invoice. A sponsored S27 bracket can arrive without any cash payment.

Link project demand to approved budget entries and the actual lines that supply it. Track physical quantities separately. Keep Finance authoritative for approvals, amounts, purchase completion, payment and invoice evidence. A sponsored allocation needs no fabricated purchase.

Use current project purchase authority to manage Finance links and log deliveries for the relevant project. Engineering readers can see shortages without gaining access to restricted purchase details.

Use authenticated member access, current-season IDs and server-side authorization on every request. Reject stale or invalid writes atomically. Keep recoverable input and offer retry through the shared error toast. Clear restricted data on access loss. Use existing shadcn controls and the English and Bokmål language system.

This revision excludes changing budget submission, purchase registration, invoice storage, existing approvals, payment state or competition valuations.

## Acceptance and implementation

### BFS-01 · Allocate demand to existing budget entries and purchase lines · [HELIX-119](https://linear.app/helixnmbu/issue/HELIX-119/bfs-01-allocate-demand-to-existing-budget-entries-and-purchase-lines)

- **BFS-R1** From a linked project placement, select an eligible approved budget entry and allocate quantities from matching purchase lines. Support multiple lines per placement and one line split across placements. Retain stable IDs across display changes.
- **BFS-R2** Enforce project and Finance scope on the server. Reject unrelated entries, voided lines and concurrent over-allocation across builds. Protect drafts, amounts and invoices from unauthorized readers. Never change a Finance total.

Blocked by [HELIX-116](https://linear.app/helixnmbu/issue/HELIX-116/bwl-01-show-shared-placements-in-project-detail).

#### Shared work

Project BOM, Finance project access, effective entries, purchase lines and allocation migration.

#### Verification

Use isolated transactions for concurrent splits, stale approvals and denied IDs. Compare budget, actual, allocation and completion values before and after.

### BFS-02 · Record split receipts and sponsored supply · [HELIX-120](https://linear.app/helixnmbu/issue/HELIX-120/bfs-02-record-split-receipts-and-sponsored-supply)

- **BFS-R3** Show required, committed, received and outstanding quantities. Accept partial deliveries against allocated supply and support sponsored quantities with no expense. Six needed, two sponsored and received, four purchased and three delivered leave one outstanding even after payment.
- **BFS-R4** Block negative receipts, duplicate retries and receipts beyond allocation. Preserve receipt history and flag invalidated supply. Keep warehouse quantities distinct from administrative completion.

Blocked by [HELIX-119](https://linear.app/helixnmbu/issue/HELIX-119/bfs-01-allocate-demand-to-existing-budget-entries-and-purchase-lines).

#### Shared work

Supply controls, receipt records, shortage calculation and project purchase references.

#### Verification

Replay the six-unit example including duplicate submission and a voided purchase. Check Finance access, unchanged payment state and reload.

## Integration and verification

Use Helix-NMBU/helix-webpage. The default branch was main at a5f4262 on 21 December 2026. Refresh before starting. Target codex/bom-work-links while stacked, or current origin/main once predecessors merge. Integrate on codex/bom-finance-supply. Give each worker a clean codex/bfs-NN branch under ~/.codex/worktrees/<name>/helix-webpage. Verify prerequisite commits before dispatch. Serialize changes to shared project handlers, migrations and member routes. The PR stack follows priority even where tickets are independent.

Use Node 24.19.0, npm 11.17.0, npm ci, ignored .env.local and npm run dev:member on a distinct loopback port. Run focused Vitest and Playwright scenarios, isolated PostgreSQL migration and permission checks, npm run verify and npm run verify:ui. Check pointer and keyboard behavior, focus, narrow layouts, denied requests and recovery. Reuse existing handlers within 11 functions and the 10 MB static limit.

Close children only after integrated evidence. Require independent full-diff review, repairs and current-head checks for one unmerged PR. Check verify, ui and Finance PostgreSQL concurrency against main. Record missing stacked checks until retargeted. Keep the parent open. No live database writes or deployment.
