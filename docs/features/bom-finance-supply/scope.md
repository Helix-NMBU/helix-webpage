# BFS · Track BOM demand against budgets and purchase lines

Status: ready-for-prepare

## Need and users

Engineers and buyers need to know what is still missing even after Finance pays an invoice. A sponsored S27 bracket can arrive without any cash payment.

## Requested outcome

Henrik selected item 3 of step 7, “Track BOM demand against budgets and purchase lines”, for individual planning, Linear publication and delivery in order. Preserve existing records across seasons and team structures. S27 examples are fixtures.

## Workflow

Link project demand to approved budget entries and the actual lines that supply it. Track physical quantities separately. Keep Finance authoritative for approvals, amounts, purchase completion, payment and invoice evidence. A sponsored allocation needs no fabricated purchase.

Use current project purchase authority to manage Finance links and log deliveries for the relevant project. Engineering readers can see shortages without gaining access to restricted purchase details.

Use authenticated member access, current-season IDs and server-side authorization on every request. Reject stale or invalid writes atomically. Keep recoverable input and offer retry through the shared error toast. Clear restricted data on access loss. Use existing shadcn controls and the English and Bokmål language system.

## Boundaries and decisions

This revision excludes changing budget submission, purchase registration, invoice storage, existing approvals, payment state or competition valuations.

Henrik authorized Linear publication and Deliver in the step 7 handoff and selected the revision 1 scope on 21 December 2026. Use existing budget entries and purchase lines with partial receipts and sponsored supply.

## Evidence

At origin/main a5f4262, see CONTEXT.md, docs/features/project-budget-approvals/department-submission-amendment.md, docs/adr/0001-store-finance-invoices-in-shared-drive.md, db/migrations/070_project_budget_purchases.sql and 079_management_purchase_registration.sql. The [engineering research](../member-navigation-and-help/formula-student-engineering-research.md) informs the scenarios. Its suggested phases are background. Use the [glossary](../../../CONTEXT.md), [navigation contract](../platform-architecture-and-navigation/spec.md) and [local test setup](../../testing/local-platform-testing.md).
