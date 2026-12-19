# Local sponsor workflow validation

Run `npm run dev:member` and open the loopback URL printed by Vite. Sign in using the dedicated local member session. Create a partner and deal on Sponsor pipeline, add a current-season cash contribution and deliverable, and confirm the deal as Won. Open Partner agreements to inspect the deal and linked task progress. The local workspace contains the generated Finance and Business & Marketing project tasks. In the local access editor, grant the local member the Financials space to inspect the current-season secured cash contribution on Financing.

The local fixture stores its own fictional state in browser localStorage. Clearing site data removes it. Only the dedicated `member-local` development mode on a loopback origin can use it; a signed-out session cannot read or write it. A production build uses the authenticated server APIs instead.

The fixture simulates current-season task and funding records in one browser. Later-season invoice work is shown as planned; this fixture does not execute the scheduler. It does not exercise Neon, the actual transaction or duplicate-funding recovery, separate-user authorization, persistent server notifications, or provider delivery. Use the server-side integration tests and a properly configured isolated environment to verify those behavior paths.

## Companies and contacts

In Business & Marketing, create a company with a website and description. Add a contact from that company and use **New deal** on the contact to check that both records are preselected. Save a draft and follow its links from both directories. Changing a contact should update the draft while preserving the contact information recorded on signed agreements.

In Companies, compare the lifetime sponsor view with a season view. Only active, signed sponsorships count. Each contribution belongs to its recorded sponsor and season. Grants, cancelled agreements and retired contributions are excluded. Check the filtered totals, toggle a column in **View settings**, and open and close a record to verify the view and focus are restored.

For a database-backed release, apply `089_pipeline_contacts.sql` followed by `090_partner_directory.sql`. The first migration links existing deal emails within each company. The second adds the directory profile fields and save functions. Neither grants portal access. Run `npx vitest run src/features/PartnerDeals/PartnerDirectory.test.tsx test/api/_lib/partner-deals-foundation.test.ts` to check both UI and database behavior locally.
