# Track BOM demand against budgets and purchase lines

Helix-NMBU/helix-webpage · [HELIX-118](https://linear.app/helixnmbu/issue/HELIX-118/track-bom-demand-against-budgets-and-purchase-lines) · [approved revision 1](spec.md) · [scope](scope.md)

## 21 December 2026

Verified publication in HELIX / P-HELIX-4. No existing implementation PR. Use codex/bom-finance-supply with codex/bom-work-links as the stacked base while unmerged. The planning baseline was origin/main a5f42620da8ba045285f4ed5a65ff9f0d1e52ff5.

- [HELIX-119](https://linear.app/helixnmbu/issue/HELIX-119/bfs-01-allocate-demand-to-existing-budget-entries-and-purchase-lines) · Allocate demand to existing budget entries and purchase lines. Verify HELIX-116 in the integration history before assignment.
- [HELIX-120](https://linear.app/helixnmbu/issue/HELIX-120/bfs-02-record-split-receipts-and-sponsored-supply) · Record split receipts and sponsored supply. Verify HELIX-119 in the integration history before assignment.

No implementation assigned at publication. Branch verification, review and PR remain pending.

- Confirmed BWL-01 at 2d63628 with focused database and browser checks. HELIX-119 assigned to /root/api on codex/bfs-01 at 2d63628 under /Users/henrik.noteless/.codex/worktrees/bfs-01/helix-webpage, local port 5377 and migration 105. Bring in the rest of codex/bom-work-links before final review.

HELIX-119 resumed by /root/supply on codex/bfs-01 at 2d63628. Adopted interrupted changes including migration 105. Verified HELIX-116 in branch history.

BFS-R1/R2, 6dbb12f integrated at 32089a5. Two isolated PG17 tests with independent connections verified line and placement splits across projects and builds, approvals, voids, permission checks and unchanged Finance totals. Supply dialog browser workflow passed.

HELIX-120 assigned to /root/supply at 32089a5 in /Users/henrik.noteless/.codex/worktrees/bfs-02/helix-webpage on codex/bfs-02, migration 106 and port 5377. Bring in upstream access repairs before final review.

BFS-R3/R4, cf71129 integrated at c6a1f9e. Independent PostgreSQL connections and browser tests checked two sponsored units and three received against four purchased, leaving one outstanding after payment. Verified replay safety, invalidation and immutable receipt history.

Full review of c6a1f9e by /root/finance_review and /root/bfs_spec found stale supply labels, recovery on focus failure and partly received allocation limits. /root/bfs_standards had only nonblocking tuple and repeated lookup suggestions. HELIX-119 reopened and HELIX-120 still open. Repair assigned to /root/supply in codex/bfs-02 at c6a1f9e. Integrated access changes from e7435e7 at 8cd07cc.

Final full-diff independent review of e7435e7...6d9a248 passed. /root/finance_review cleared correctness, /root/bfs_spec confirmed BFS-R1–R4, /root/bfs_standards found no outstanding issues. Three integrated PostgreSQL 17 scenarios, app and UI type checks and eight Chromium workflows passed including split reservations, two-buyer drafts, no-focus denial, sponsored receipts, lost responses, invalidation, revision changes and partial delivery. One of six remains outstanding after payment. Integrated 339953a and b94dee1 at 7c51175 and 6d9a248.

### Final verification

The only change from reviewed code 6d9a248 to 0c6eb1f was the predecessor's delivery record. Confirmed HELIX-119 and HELIX-120 Done. At 0c6eb1f, npm run verify passed with 3,064 tests and 94 skipped, deployment guards, 7.95 MB of static output and 11 functions. All 123 Chromium scenarios passed with one worker. The separate Finance PostgreSQL 17 workflow passed 201 tests across 29 files. No live data touched. Stack on #211 and rerun main-only checks when retargeted.
