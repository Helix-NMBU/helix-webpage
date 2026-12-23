# Finance integration review

19 December 2026 · HELIX-45 · Baseline 828b064

The original [Finance requirements](../helix-finance-migration/spec.md) predate Financials role gating, project budgets and removal of the purchase threshold. Use the [current role policy](verification.md) and [project purchase contract](../project-budget-approvals/purchase-contract.md) when those differ. This review separates repeatable checks from operator acceptance.

| Requirements | Repeatable checks | Outstanding evidence |
| --- | --- | --- |
| F-01, F-02 | finance-financials-role, finance-service and member session suites | Real Workspace role switch, denial and revocation across tabs and direct API calls |
| F-03 to F-06 | money, finance-budgets, finance-budget-import and project budget migration suites | Approved season settings, system mapping, reference start, ledger and representative CSV reconciliation |
| F-07 to F-09 | finance-funding, finance-requests, finance-fulfillment and finance-calculations | Reconcile a partial fulfillment, restricted source and approved commitment against the source owner’s examples |
| F-10, F-11 | finance-invoices, finance-drive, finance-concurrency and finance-invoice-readiness | Independent connections, lost response, live private upload and CORS, 15 files, 10 MiB boundaries and denied reads |
| F-12, F-13 | finance-processing and finance-threshold-retirement | Operator checks for invoice settlement, reimbursement, undo, void and overrun with current approval rules |
| F-14, F-15 | finance-scenarios-overview, local-finance-read, SeasonFinancialWidgets and BankSnapshotEditor | Compare read-only totals and retained drafts after another editor changes data |
| F-16, F-17 | finance-notifications-exports, finance-recovery and finance-recovery-candidates | Approved recipient delivery, duplicate suppression, private export access and reviewed recovery rehearsal |
| F-18 | Member loopback browser, typechecks, lint, deployment guards and build | Independent review, generated function count, full profile matrix, keyboard and viewport acceptance on the accepted revision |

## Local review findings

With the full synthetic profile, Income & Spend offered income registration. Switching to a restricted project member redirected both Budgets and Income & Spend and removed the Finance link and bank controls. The local season showed NOK 2,192,000 planned and NOK 1,100,700 recorded, including NOK 6,200 unbudgeted in Finance. These are synthetic figures. An unfilled bank balance remained distinct from spending.

For reproducibility use [local setup](../../testing/local-platform-testing.md), an untracked environment file and the repository verification commands. The independent PostgreSQL transaction checks run in [the Finance workflow](../../../.github/workflows/finance-postgres.yml). Check the workflow for the exact proposed revision. A skipped test, simulated provider, or source function count alone cannot establish the corresponding service or generated artifact behavior.

Do not release on this record alone. Record the candidate SHA, approver, checks, unresolved discrepancies and recovery point separately. No production mail, storage transfer, role edit, data import or release was exercised here.
