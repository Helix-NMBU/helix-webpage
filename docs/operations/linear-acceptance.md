# Member and partner acceptance

18 December 2026. Base revision [b2cf9c9](https://github.com/Helix-NMBU/helix-webpage/commit/b2cf9c9055b83c43f95593bfbc0095fc6f9fd5c7). Local evidence below includes the changes in this PR. The deployment inventory describes the base revision.

## Acceptance matrix

| Linear issues | Local evidence | Remaining live checks |
| --- | --- | --- |
| HELIX-8, HELIX-9 | Chromium with two tabs, the installed Neon client and simulated session responses. A focus check recovered after a 503. A changed subject ended access and blocked save, preview and publish before any CV request. Both 401 and 403 ended access. | Repeat on the released member portal with two authorized Helix accounts, actual expiry, a rejected external Google identity and service recovery. |
| HELIX-14, HELIX-15 | Partner API tests use signed test tokens, SQL and a simulated storage signer. Chromium at 1366 and 390 px used synthetic directory responses. Verified filtering, keyboard and pointer operation, profile dismissal, focus restoration, inline CV controls and file download. | Check the deployed partner route with an approved OTP contact and actual private storage. Verify PDF contents, including hidden contact fields, and withdrawal. |
| HELIX-20, HELIX-21 | See the host inventory below, [Neon setup](../neon-setup.md) and [pilot procedure](../features/sponsor-portal-mvp/pilot.md). The active partner portal uses the partner API and organization membership. The older sponsor fixture uses separate access records. | Use approved test participants for Workspace publication, OTP access, request submission, administrator response and denial across organizations. Verify callback, logout, delivery and storage on the actual hosts. |
| HELIX-34, HELIX-45, HELIX-59 | Loopback Chromium opened Income & Spend and Budgets. Finance and Head of Finance profiles opened Finance. An ordinary project member was redirected and notified. Season Overview expanded Management systems with Enter, Space and pointer input at 1280 and 768 px. The member app requires a wider screen at 390 px. | Configured mail, private file transfer, CORS, recovery and full role acceptance remain open. Bank editing is deferred under HELIX-61. The current chart uses registered purchase dates per commit 11f2baa. |
| HELIX-63, HELIX-68, HELIX-69 | Local Pipeline and Partner agreements opened with synthetic data. The PostgreSQL rehearsal covers confirmation, funding, department tasks and invoice rollover with a different Finance lead. | Verify real lead identities, review and apply migration 088, then follow the [scheduler procedure](../features/partner-deals/future-invoices.md) under release authorization. The runner secret was absent from the connected Vercel project's environment key inventory. |

## Partner access and recovery

Use the organization's current agreement and verified active contact for each directory, profile and file request. The profile exposes a projection of the published revision. Both inline viewing and download use a fresh grant with a **120-second** lifetime. Withdrawal and replacement prevent new grants for the old file. An issued link may still work until it expires. Downloaded copies cannot be recalled.

The partner view reuses the Helix shadcn controls, Radix dialog and existing sponsor profile renderer. The profile action reads the current publication again. Close the profile and refresh members after changes to visibility.

For a local PDF comparison, the server renderer generated two English CVs from one synthetic profile. Poppler extracted the email address and telephone number when both were shared. Neither appeared in the extracted text or rendered page when hidden. The name, study programme and Helix department remained visible. This check used the actual renderer independently of the simulated browser storage response.

## Invoice scheduler

GitHub marked the [scheduled runs](https://github.com/Helix-NMBU/helix-webpage/actions/workflows/partner-invoices.yml) from 15 through 18 December as skipped. The integration received 403 for the opt-in variable and runner secret metadata. GitHub configuration remains unverified. Check the working season, eligible leads and matching runner credentials before enabling the workflow. Record a successful authorized manual run and reconcile its results against task links before relying on the schedule.

## HELIX-88 read-only inventory

The Git source is [Helix-NMBU/helix-webpage](https://github.com/Helix-NMBU/helix-webpage). GitHub reports admin and push permissions for the connected account. Its default branch `main` is protected and lists the required check `verify`. The detailed branch protection endpoint returned 403 to the integration, so required reviewer counts and bypass rules remain unconfirmed. Repository permissions alone do not establish release authority over the public domains.

| Host | DNS and certificate inventory | Vercel ownership and release |
| --- | --- | --- |
| `internal.helixnmbu.no` | A record to Vercel. Certificate listed through 23 January 2027. | Verified alias in `helix-nmbu/helix-webpage` at [b2cf9c9](https://vercel.com/helix-nmbu/helix-webpage/7qKhSe9ki9cTzEtQJU2oefe28qBH). |
| `partner.helixnmbu.no` | A record to Vercel. Certificate listed through 24 January 2027. | Same verified production deployment as the member host. |
| `helixnmbu.no` and `www.helixnmbu.no` | Apex A record and www CNAME to Vercel. Certificates listed through 21 February 2027. | Both unverified in the connected team. Its apex configuration specifies a 307 to www. The www deployment lookup returned 404. Public release authority and rollback target remain unresolved. |

The connected team lists one Owner. GitHub's combined status on the same main commit points to a [successful build in a separate scope](https://vercel.com/joasmunds-projects/helix-webpage/Awht3sjNd9jE8JiRkEQ5CC4BK1GP). Both other project scopes named in Linear returned 403. A successful build alone cannot establish control of a public alias. Obtain the active alias record, deployment SHA, rollback target and release authority from the operators before changing public routing. Certificate metadata does not establish a live browser handshake.

The legacy staging alias is still associated with `internal-member-platform-mvp` and trusted by the Neon staging branch. Current application routing excludes it. Other consumers are unknown. The branch lists 25 tables across CV, identity, Neon Auth, partner and sponsor schemas. It lacks Finance and website tables and an applications bucket. It still trusts production origins. The production branch trusts both application hosts and lists member CV and applications buckets. No customer records, bucket contents or credential values were inspected.

Shared Preview settings include Google, Gmail OAuth and outbound email configuration. Older branch-specific overrides include database, auth, storage and mail configuration. Treat tester isolation and data classification as unverified. Validation stays on loopback. Any future protected pilot would need isolated data, auth origins, buckets and outbound integrations, with individually invited outer-gate access followed by normal partner OTP and membership checks. No protection bypass is needed for local validation.

Before an authorized release, capture a database recovery point, verify the migration ledger and record the previous deployment for each alias. The connected team's previous ready build was [ef3769b](https://vercel.com/helix-nmbu/helix-webpage/5HaA3osjtyAkp2jPqmWoZaQW4oij). Reconfirm alias ownership and rollback eligibility at release time. If checks fail, pause the scheduler, restore the last accepted deployment and reconcile task and funding links before retrying. A code rollback leaves database functions and created tasks in place. Use a reviewed forward repair for those functions and preserve history.
