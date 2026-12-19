# Finance migration review with Oskar Gabrielsen

19 December 2026 · HELIX-26

The [source inventory](source-inventory.md) identifies [oskarrandel/helix-finance at 6bf4b15](https://github.com/oskarrandel/helix-finance/tree/6bf4b15a51b50e86b4212e62c8b2dfb552eed1e9). The website already contains the functional migration tracked under HELIX-34. The current integration uses the Helix member shell and Neon. Keep application writes in that system. A second ledger or background spreadsheet sync would duplicate ownership.

| Source workflow | Current review location | Comparison |
| --- | --- | --- |
| Overview and funding scenarios | Finance → Income & Spend and Season Overview | Compare agreed cash, actual receipts and registered spending separately from the manual bank balance. |
| Department plans | Finance → Budgets and project budgets | Compare approved versions, revisions and unbudgeted purchases per department and system. |
| Purchase requests and actuals | Project purchases and the authorized purchase register | Check partial fulfillment, overrun, void and restoration of open commitments. Keep private evidence outside public projections. |
| Funding and earmarks | Funding, income and project allocation records | Separate secured, received and prospective amounts. Verify restricted surplus cannot cover an unrelated shortfall. |

## Acceptance session

Use synthetic data on loopback. With NOK 12,000 planned, NOK 10,000 approved and NOK 4,000 registered, expect NOK 6,000 committed. The eligible scenario needs NOK 12,000. A scenario excluding the remaining plan still needs NOK 10,000. Registering NOK 11,000 against that approval leaves no open commitment. Review the excess separately. Repeat with an ordinary member and check denial of private register, funding and evidence reads.

The [calculation tests](../../../src/features/Finance/finance-calculations.test.ts) encode these cases. The [project budget specification](../project-budget-approvals/spec.md) records later changes to the original purchase threshold and approval model. Apply current Financials grants and verified Workspace membership.

Oskar is the named source contact. His review, any source changes since the inventory revision, final operating ownership and reconciliation against the approved reference data remain unconfirmed. Record reviewer, accepted revision, differences and disposition before declaring parity. No legacy data transfer or external contact is part of this review.
