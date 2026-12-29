# Local sponsor workflow validation

Run `npm run dev:member` and open the loopback URL printed by Vite. Sign in using the dedicated local member session. Create a partner and deal on Sponsor pipeline, add a current-season cash contribution and deliverable, and confirm the deal as Won. Open Partner agreements to inspect the deal and linked task progress. The local workspace contains the generated Finance and Business & Marketing project tasks. In the local access editor, grant the local member the Financials space to inspect the current-season secured cash contribution on Financing.

The local fixture stores its own fictional state in browser localStorage. Clearing site data removes it. Only the dedicated `member-local` development mode on a loopback origin can use it; a signed-out session cannot read or write it. A production build uses the authenticated server APIs instead.

The fixture simulates current-season task and funding records in one browser. Later-season invoice work is shown as planned; this fixture does not execute the scheduler. It does not exercise Neon, the actual transaction or duplicate-funding recovery, separate-user authorization, persistent server notifications, or provider delivery. Use the server-side integration tests and a properly configured isolated environment to verify those behavior paths.

## Companies and contacts

In Business & Marketing, create a company with a website and description. Add a contact from that company and use **New deal** on the contact to check that both records are preselected. Save a draft and follow its links from both directories. Changing a contact should update the draft while preserving the contact information recorded on signed agreements.

In Companies, compare the lifetime sponsor view with a season view. Only active, signed sponsorships count. Each contribution belongs to its recorded sponsor and season. Grants, cancelled agreements and retired contributions are excluded. Check the filtered totals, toggle a column in **View settings**, and open and close a record to verify the view and focus are restored.

For a database-backed release, apply `089_pipeline_contacts.sql` followed by `090_partner_directory.sql`. The first migration links existing deal emails within each company. The second adds the directory profile fields and save functions. Neither grants portal access. Run `npx vitest run src/features/PartnerDeals/PartnerDirectory.test.tsx test/api/_lib/partner-deals-foundation.test.ts` to check both UI and database behavior locally.

Edit a company name with the pencil, then edit a domain and description directly in the table. Enter saves a single-line value and Escape cancels. Select **Filter**, choose an attribute and operator, then enter a value if needed. Use **+** to add more conditions and **And** or **Or** to combine them. Each condition menu can duplicate, group or delete a filter. **Sort** offers an attribute and direction. Click **Sorted by** to adjust priority or remove a sort. Search and reset are under **View settings**. Reload and confirm the view is preserved. Sponsor status, seasons and amounts are calculated from agreements.

Use **Import / Export** to export the visible columns and filtered rows. For imports, download the template, use a unique company name for each new company and link contacts by existing company name. Check the preview before confirming. Files are limited to 500 rows and 256 KiB. Each record saves separately. If a save fails, earlier rows remain saved and only remaining rows are offered for retry.

## Pipeline cards

Run the pipeline browser tests with `npx playwright test tests/browser/pipeline.pw.ts`. In the local member session, check the following on both Deals and Grants.

- Open an assignee picker. It should list Business & Marketing members and Unassigned. Search for a member of another department, select them, then reopen the picker.
- Follow the company name or logo to the company. Use the number to open the agreement. Change the contact, then change company and check that the previous contact clears.
- Type directly into the amount without expanding the card. Escape restores the saved value. Enter or leaving the field saves it. Change the season on a single-season deal and check that the amount follows it. On a multi-year deal, edit one season and check that the other amounts are unchanged.
- Confirm a deal with a current-season cash contribution as Won without entering an invoice date. Check for one Finance invoice task without a deadline. Record the sent date on the task and verify it appears on the agreement.
- Open each footer action and press Escape. Verify that focus returns to the button you used.
- Drag a card to Won or Approved. Cancel once, then confirm. Only a successful confirmation should launch confetti. With reduced motion enabled, check that the transfer still works and confetti stays off.
- Open Comments, post a multiline note and reopen the deal. Confirm the author and comment count, then delete the note. Prior negotiation notes remain separate from posts. Partner contributions appear in Agreement.

Apply `095_pipeline_records.sql` after the directory migrations for database-backed use. It assigns permanent numbers to existing and new opportunities and resolves selected contact IDs within the deal save transaction. Numbers are shared by deals and grants and may have gaps.

Apply `096_deal_comments.sql` after `095_pipeline_records.sql` for database-backed comments. Only members with Pipeline access can read threads. They can delete only their own posts. Shared agreements exclude both threads and counts.

Apply `097_invoice_on_send.sql` after `096_deal_comments.sql` to allow Won and agreement changes without an invoice date. Finance records the sent date on the linked task. Historical estimates do not count as sent dates.

Apply `117_company_notes.sql` after `097_invoice_on_send.sql`, and before releasing the code that reads it. Company pages load these notes when they open. Only members with Pipeline access can read or add them. They can delete their own notes and any imported note. Imported notes have no member account. They keep the original author name, season and source document, and `import_key` prevents a repeated import from adding them twice. Deleting a company also deletes its notes. On production, apply this file alone, because [the setup command must not run there yet](../../neon-setup.md).

- Open a company and choose Notes. Save a multiline note, reload and check that it is still there with its author and time. Delete it and check that focus returns to the note field.
- Open a contact. Its Notes tab still lists deal notes only.

## Correcting a won agreement

Apply `125_won_deal_corrections.sql` after `097_invoice_on_send.sql` and before releasing the code that uses it. It replaces three agreement functions and changes no existing rows. It stops without changes if the reconciliation function is not the version it expects.

On **Changes**, use **Propose amendment** to correct the company, assignee, season or sponsor level. Nothing changes until a manager reconciles the proposal, and the previous values stay in the history.

- A new company needs Finance first. Finance changes the source of each linked funding record in Financing, then a manager reconciles the amendment. Open tasks and their projects get the new company name. Completed tasks and closed seasons keep the original.
- The company cannot be changed while the agreement has cash in a closed season. Add new cash in a separate amendment.
- An amendment that only corrects the assignee, season or sponsor level does not check funding, so imported agreements without linked funding can be corrected.

When an agreement with closed-season cash is cancelled or reopened, use **Request Finance review**. Finance verifies the funding record as it stands. The manager then confirms manual handling while reconciling. Funding and tasks from the closed season are not edited. Each new cancellation or reopening needs its own review.

Run `npx vitest run test/api/_lib/partner-won-deal-corrections.test.ts src/features/PartnerDeals/AgreementDetailFields.test.tsx` and `npm run verify:ui -- tests/browser/partner-agreement.pw.ts`.
