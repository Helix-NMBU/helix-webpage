---
name: impact
description: Find what a change could break elsewhere and prove the fact that makes it safe. Use when the user types /impact or asks what a change could break, and before finishing changes to money, access, migrations, email or shared code.
---

# Impact

A list of callers is not the answer. Look for breakage that a search does not show, and prove the change is safe instead of arguing that it is.

## Steps

1. **Read the change.** Include behavior that changed without being mentioned.
2. **Name the fact that makes it safe.** Most changes depend on one or two, such as "only approved budgets reach this function".
3. **Look past the search results.** In this repo, check:
   - The same rule in two places: SQL in `db/`, handlers in `api/_lib/`, and local adapters such as `src/features/Finance/*-local.ts`.
   - Access for each role, including someone whose access is removed while a page is open.
   - Totals that must agree: purchases, budgets, funding and the season overview.
   - Saved browser state from an older version, and requests from a tab that has not reloaded.
   - Repeated or interrupted requests, stale revisions and drafts.
   - Bokmål text, and shared components used on both public and member pages.
   - The limit on Vercel functions when an API entry point changes.
4. **Prove the fact.** Run a test or small script against the real code, or reproduce the risky case with the [verify skill](../verify/SKILL.md). Never test against production data. If you cannot prove it, write "unproven".

## Reply

- **Safe because:** the fact and its proof, or "unproven".
- **Risks:** how each one breaks, where, how likely and how serious. Leave out theoretical ones.
- **Checked and fine:** one line each.
- **Before merging:** the cheapest check that would catch the most serious risk.
