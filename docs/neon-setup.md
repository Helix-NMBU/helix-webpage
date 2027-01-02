# Neon application setup

Helix uses Neon Postgres, Managed Better Auth, and private Neon Object Storage. New applications, partner access, and contact messages start in Neon. No legacy records or files are imported.

## Application surfaces

| Surface | Production host | Access |
| --- | --- | --- |
| Website and application forms | `helixnmbu.no` and `www.helixnmbu.no` | Public |
| Member platform, including recruitment | `internal.helixnmbu.no` | Verified Helix Google Workspace account; recruitment additionally requires an administrator or recruiter grant |
| Partner portal | `partner.helixnmbu.no` | Email OTP, verified email, active approved organization membership |

Legacy public `/recruitment` and `/recruitment/login` links redirect to the member portal at `/recruiting`. Public `/apply` and `/apply/form` stay on the website. Legacy sponsor portal links lead to the partner portal.

## Local development

Copy `.env.example` to the untracked `.env.local` file and fill in the Neon database, auth, Google client, and storage values. Browser variables use `VITE_`; database URLs, Google validation settings, storage keys, and email credentials remain server-only. Restart Vite after changing environment values.

Run `npm run dev -- --host 127.0.0.1 --port 5190 --strictPort`. Vite serves the existing `/api/*` handlers locally, with real authentication and authorization. Requests must come from loopback and the same origin. Do not expose this development server to a network.

- `VITE_MEMBER_PLATFORM=true`: member app at `/login`, `/profile`, `/mail`, and `/recruiting`.
- `VITE_MEMBER_PLATFORM=false`: website; partner OTP at `/sponsorportal-login`.
- `npm run dev:member`: the existing dedicated loopback-only UI development mode. It uses a local account and empty recruitment collection, and disables real API access. It does not prove cloud login, database, or mail delivery.

Hosted staging is no longer required. For real local integration testing, select the intended Neon database in `.env.local` and use real authorized accounts. The database URL determines which data is changed.

## Staging

Staging is being prepared in HELIX-144 and is not live yet. The code already recognizes these hosts:

| Surface | Staging host |
| --- | --- |
| Website and application forms | `staging.helixnmbu.no` |
| Member platform | `internal.staging.helixnmbu.no` |
| Partner portal | `partner.staging.helixnmbu.no` |

One Vercel project serves all three. Give it its own Neon branch, Neon Auth, storage buckets and secrets, with test records only. Never reuse a production credential or copy production data. Set `HELIX_ENVIRONMENT=staging`: email then goes only to addresses in `WEBSITE_EMAIL_TEST_RECIPIENTS`. Leave the invoice runner secret and the Finance Google Drive settings unset. Staging responses tell search engines not to index them.

## Schema and storage

The Helix Neon project is `cool-lake-32274277`; current main branch is `br-super-resonance-ba0eq1wt`. Managed Better Auth must already be provisioned and own `neon_auth."user"` and `neon_auth.account`.

Use a direct/unpooled owner connection for migrations:

```sh
npm run neon:setup
npm run neon:setup -- --apply
```

The first command only reports pending migrations. The second runs them with an advisory lock and checksum ledger. Existing migrations 001–003 are idempotent; an older database without a ledger can adopt them without importing users or replacing existing member records. Do not edit a recorded migration; add a new one.

Schemas: `identity` for verified members, `cv` for CV drafts and publications, `identity.gmail_connections` for encrypted Gmail connection metadata, `partner` for approved partner organizations and memberships, and `website` for new applications and contact messages. Browser database roles have no direct access to the new private schemas; authenticated server APIs enforce authorization.

## Workspace schema recovery

The member directory, project directory, department pages, tasks, and Season Overview require the `project_management` schema. Deploying application code does not apply SQL migrations. A database that only has the earlier member and recruitment schemas cannot load these workspaces.

Before releasing workspace changes, use the intended branch's direct connection in the untracked `.env.local`, run `npm run neon:setup`, and review all pending filenames. Apply them with `npm run neon:setup -- --apply` after production authorization. Preserve the migration ledger and existing member records. Run the dry check again afterward, then verify Members, Projects, Departments, and an assigned department with a real authorized account. A schema migration does not grant project access or department membership.

`test/workspace-migration-upgrade.test.ts` applies the full ordered migration chain to an isolated database containing an existing member and verifies that the workspace loads with that member preserved. It does not access Neon.

Production verification on 28 October 2026: the 15 workspace migrations from `009_project_management.sql` through `023_project_requires_lead.sql` were tested on the temporary Neon branch `workspace-migration-validation-20261028` (`br-still-poetry-baylswss`), then applied atomically to main (`br-super-resonance-ba0eq1wt`). All 15 repository checksums match `helix_migrations.applied`. Both existing members and both CV documents remain present. Members, Projects, and Departments were verified in the signed-in production browser; the directory shows seven departments and no projects. Tasks returns the expected project-access denial because no project grants exist. No department memberships were added, and no frontend deployment was performed. The validation branch is retained for inspection.

Platform access is managed from **Workspace → Members → edit → Access**. The former `/admin/access` route redirects to `/members`. The Access tab has separate Department access and Space access sections. Space access controls Season Overview, Recruiting, and Financials independently. Saving uses the administrator-authorized member-access API and updates memberships and space permissions in one transaction with revision checks. Existing management and administrator roles are preserved. Recruiting can be explicitly revoked even when a role would otherwise grant it. Another administrator must change your own access. Details contains the name and Assigned Helix Position. Migration `025_workspace_space_access.sql` must be applied before releasing these controls. Financials also requires the existing finance migrations, including `024_financials_member_role.sql`.

Keep both storage buckets private:

- `NEON_STORAGE_BUCKET=member-cvs` for published member CV PDFs.
- `NEON_APPLICATIONS_BUCKET=applications` for applicant files.

`AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `NEON_S3_ENDPOINT`, and `NEON_S3_REGION` must belong to the same Neon branch as the selected database. Applicant CVs are limited to 500 KiB. The server generates paths and returns short-lived signed downloads only after authorization.

If applicants see "Application file storage is unavailable. Please try again later.", the application backend is missing at least one of those four settings or `NEON_APPLICATIONS_BUCKET`. Confirm the private `applications` bucket exists on the selected branch, configure `NEON_APPLICATIONS_BUCKET=applications` on the Vercel project serving `internal.helixnmbu.no`, and release a new deployment with the corrected environment after authorization. Setting the bucket only on the public website project does not configure the internal API. This failure occurs before the application is saved; after the configuration is fixed, applicants can retry. Never substitute the member CV bucket.

Public application submissions are limited to 10 valid submissions per source IP in a one-hour window. The server stores only an HMAC of the IP, keyed with the server-only database URL; stale limiter rows are removed after two days when submissions arrive. Migration 007 creates the private limiter table.

## Google member login

Keep the existing Google OAuth provider. `GOOGLE_CLIENT_ID` must match that provider's client ID. In Google Cloud, register the exact Neon callback `{NEON_AUTH_BASE_URL}/callback/google` on that client. A client ID ending in `.apps.googleusercontent.com` is an identifier, not a redirect URI.

Neon trusted origins must include the public, internal, and partner HTTPS origins. Enable Neon Allow Localhost for local integration testing. Member login requests Google's account chooser. OTP sign-in does not create a recruiter or partner permission.

Neon Auth copies the Google profile photo only when it creates a login. Migration `121_member_photo.sql` adds `identity.members.photo_url`, which the member API refreshes from the verified Google ID token after each sign-in. Views use it before the photo in `neon_auth."user"`. A failed refresh is logged as `Member photo sync failed.` and does not stop sign-in. Apply the migration before releasing the matching application code. A changed Google photo appears after the member signs out and in again.

## Partner OTP

In Neon Console → main branch → Settings → Better Auth, enable **Sign-up with Email** and **Sign-in with Email**. The installed Neon SDK exposes `emailOtp.sendVerificationOtp` and `signIn.emailOtp` through Managed Better Auth. Password fields are not part of the partner interface.

Configure a dedicated production email provider in the same settings. Neon's shared email server is for development; do not treat a successful UI test as production delivery verification. See [Neon email OTP documentation](https://neon.com/docs/auth/guides/plugins/email-otp).

Partner administrators approve organizations and contacts under **Business & Marketing → Partnerships → Partner access** (`/partner-access`). The page requires migration `115_partner_access.sql` and the grant described under [Partner administrators](#partner-administrators). Adding a contact does not send an invitation. No organizations, contacts, or recruiters are seeded by migrations.

The agreement tier and dates apply to the whole organization. Access starts on the first day and lasts through the last day in Oslo time. Bronze includes Engagement Requests. Silver, Gold, Platinum and Main sponsor also include Talent Directory. Partner and Service include no portal pages. An organization approved before migration 115 has no dates, so its access does not end until an administrator adds them. Every change is recorded in `partner.access_audit`.

The database owner can still approve access directly. Set a tier, or the contact can sign in without seeing any portal pages:

```sql
-- Set organization_name, agreement_tier, first_day, last_day and partner_email.
insert into partner.organizations (name, active, agreement_tier, agreement_starts_on, agreement_ends_on)
values (:'organization_name', true, :'agreement_tier', :'first_day'::date, :'last_day'::date)
returning id as organization_id \gset

insert into partner.memberships (organization_id, invited_email, status, approved_at)
values (:'organization_id'::uuid, lower(btrim(:'partner_email')), 'active', now());
```

A membership can optionally bind `auth_user_id` after verifying the contact's Neon identity. The organization, its agreement, and the membership must all remain active, unrevoked, and unexpired. To revoke access without the page, update that membership to `status = 'revoked', revoked_at = now()`. Authorization is repeated on session reads, directory listing, and downloads.

OTP requests use a generic response so they do not reveal which emails are invited. Requesting a code does not grant access. The directory reads current published CVs and respects each member's sharing settings; private drafts are never shown.

## Partner administrators

Partner requests and Partner access are available to Helix members who have an explicit grant. No administrator is seeded. Using the database owner, add the member's `@helixnmbu.no` address in lowercase:

```sql
insert into sponsor.staff (email, role) values (:'member_email', 'admin')
on conflict (email) do update set role = 'admin', active = true;
```

Partner requests and Partner access then appear under **Business & Marketing → Partnerships** the next time the member returns to the platform. Other administrators can assign requests to them after they open the page once. Set `active = false` to remove access.

## Recruitment roles

Recruiting is `/recruiting` inside the member shell. Its sidebar entry appears only after the server confirms access. Existing server-designated administrators can manage recruiting. Other members need an explicit active recruiter grant:

```sql
-- Set recruiter_email to the approved verified Helix member's email.
insert into website.recruiters (email, active)
values (lower(btrim(:'recruiter_email')), true)
on conflict (email) do update set active = true;
```

Remove an ordinary recruiter's access with `update website.recruiters set active = false where email = lower(btrim(:'recruiter_email'));`. Every application list, detail, file, rejection, deletion, and confirmation request checks the verified Google identity and current permission. The sidebar rechecks on focus; unauthorized direct routes return to Home. Signing out clears private application state. Granting recruiter access does not make a user an administrator.

## Transactional email and cleanup

Website email requires `WEBSITE_EMAIL_ENABLED=true` and `RESEND_API_KEY`. Use `HELIX_ENVIRONMENT=production` only in production. Locally, set `HELIX_ENVIRONMENT=local` and explicitly allow test recipients in `WEBSITE_EMAIL_TEST_RECIPIENTS`; otherwise delivery stays disabled. This website-mail switch is separate from the Neon OTP provider.

Contact messages are saved before optional notification delivery. Application submissions are saved even if confirmation delivery fails. Uncertain email outcomes remain recorded for review, avoiding blind retries and duplicate sends. A rejection with disabled delivery explicitly reports that no email was sent.

`website.application_uploads` tracks uploads with uncertain outcomes. `website.file_cleanup` tracks files whose deletion needs retry. Before manual cleanup, confirm that no application references a path and that it matches that application's server-generated directory. Never delete files after an uncertain submission commit without checking whether the application was saved.

### Rejected applications

Rejecting moves an application to Rejected and keeps it and its files for 60 days. The application form states this. `REJECTED_RETENTION_DAYS` in `src/features/Recruitment/stages.ts` sets the period for the form, the recruiter screens and the server.

After 60 days, recruiters can no longer open the application. A daily Vercel cron calls `/api/erase-applications`, which deletes the row, its CV and its photo. It also retries earlier files in `website.file_cleanup` and never deletes a file that an application still references. The request fails with 503 while files remain, so the cron log shows it.

A rejected applicant can apply again in the same season. `122_reapply_after_rejection.sql` limits the one-application rule to applications that are not rejected. A rejected application cannot be reopened while the same person has a newer active one. Apply the migration on its own, before or after releasing the code.

On 28 December 2026, `118_application_stages.sql` was applied to Neon main (`br-super-resonance-ba0eq1wt`) on its own, with its checksum recorded, and `CRON_SECRET` was set in Vercel Production. The secret must be a random value of at least 32 characters. Without it, nothing is erased and each run fails with 503. Vercel runs crons only on production deployments.

## Release checks

Run `npm run typecheck`, `npm run typecheck:api:runtime`, `npm run typecheck:api`, the relevant Vitest tests, and `npm run build`. Verify the affected UI locally. Before production release, verify real Google sign-in, an approved partner's OTP delivery, ordinary-member recruitment denial, approved-recruiter access, revocation, and private file downloads against the chosen Neon services.

Run `node --env-file=.env.local scripts/check-sponsor-config.mjs --partner` for a read-only shape check of the shared member and partner build. Use the relative `/api/auth` proxy on both sites. The default legacy sponsor check covers a separate Magic Link workflow.

On 19 December 2026 the connected Helix project showed verified member and partner aliases on [the same ready deployment](https://vercel.com/helix-nmbu/helix-webpage/3F6wZ7V9c3bfnxWUXDsC8XkYGbsu) at `828b064`. Neon production listed both trusted origins and private member CV and application buckets. Before accepting the pilot, confirm live sign-in, SMTP delivery, membership and storage behavior with approved participants. The configuration check makes no service calls.

## Member access production release, 28 October 2026

Applied the 12 existing Financials migrations (`011_finance_core.sql` through `021_finance_final_candidate_ledger.sql`, plus `024_financials_member_role.sql`) and `025_workspace_space_access.sql` atomically to Neon main after validation on `br-still-poetry-baylswss` and explicit production approval. All 13 ledger checksums match the repository. The migrations added no member space grants. Both existing member and CV records remain present.

Published immutable Vercel deployment `dpl_Gf6RoT3Fd61KFkBs4WwDmoxUJuHW` from the tested working tree on `codex/workspace-loading-member-access`, based on main `87b1749`. The source snapshot preserves the production finance implementation. Later concurrent department-permission edits in the local checkout are outside this deployment. Validation passed 1,558 tests, three deployment guards, lint, TypeScript checks, and the production build. Six environment-dependent tests were skipped. Static output is 9.56 MB and the function count is 11.

Production browser verification confirmed that Member access is absent from the sidebar, `/admin/access` redirects to `/members`, and pencil edit controls open Department access and Space access inside Members. Space access lists Season Overview, Recruiting, and Financials. Permission writes were exercised locally and on the isolated validation branch; no real member permissions were changed to test the published UI.

### Department access levels

Migration `026_department_access_levels.sql` adds Member, Viewer, and Lead access. Existing members stay Members and existing department Leads stay Leads. Project Managers and Platform Administrators are assigned Viewer access to all departments, with full management permissions supplied by their platform role. Removing either role leaves Viewer access in place unless the member has the other management role.

Department Leads can edit settings and create, edit, assign, and delete projects, milestones, and tasks in their department. Members can view department work and update the status and blocked reason of tasks assigned to them. Viewers can only read department work. Legacy work-area grants do not grant department management access. Department access works independently of Season Overview access.

Migration `119_task_access.sql` extends this. A project Lead who is a Member of one of the project's departments can create, edit, assign and delete that project's milestones and tasks. Project settings, project Leads, project deletion, BOM links and invoice progress stay with department Leads. Members can create tasks assigned only to themselves, edit the description of tasks assigned to them, and comment on tasks in their departments. Comments are visible to everyone who can open the task, and only the author can delete one. Viewers stay read-only, also when they are named project Lead. Apply the migration before releasing the matching application code.

Deleting a project removes its milestones and tasks. Deleting a milestone removes its tasks. Both actions require confirmation and preserve recorded task status history. The migration must be applied before the matching application code is released.


Department access release validation, 28 October 2026: migration `026_department_access_levels.sql` was tested on `department-access-validation-20261028` (`br-misty-rain-baz8khoh`), then applied atomically to Neon main (`br-super-resonance-ba0eq1wt`) for the authorized main merge. Its recorded SHA-256 is `d5be9dbfb77197977ec20cc14260c1842c4fadb16fe85a118dfc30f9829bafe4`. Both member profiles remain present, and the database still contains zero projects and tasks. The two members with management roles each have seven Viewer memberships. Lead flags match the new access levels. The validation branch is retained for inspection.

Validation passed 1,571 tests and three deployment guards, with six environment-dependent tests skipped. Lint, frontend and API TypeScript checks, and the production build passed. Static output is 9.56 MB with 11 functions. The member access selector and Members column filtering were inspected locally.

## Member Calendar and Inbox

Apply migrations 093 and 094 with the normal Neon setup before releasing the member changes. Migration 093 removes the retired notification trigger, functions, history and read receipts. It leaves the finance reviews and email delivery workflows intact. Migration 094 stores encrypted Calendar refresh tokens separately from Gmail tokens.

Enable Google Calendar API in the existing Google OAuth project. Use the same server-only `GMAIL_GOOGLE_CLIENT_ID`, `GMAIL_GOOGLE_CLIENT_SECRET`, `GMAIL_OAUTH_REDIRECT_URI` (the registered `/api/gmail-callback`), `GMAIL_OAUTH_STATE_SECRET` and `GMAIL_TOKEN_ENCRYPTION_KEY`. Allow the Calendar events and email identity scopes on the consent screen. Each member connects their own matching Google account at `/calendar`. Existing Gmail consent alone does not grant Calendar access.

The month view reads the primary calendar at open, on window focus, every minute while visible and after writes. Times use the viewer's time zone. Recurring events expand into occurrences. Editing or deleting affects the selected occurrence. Invitations and special events open read-only with a link to Google Calendar. Google emails guests about new, edited or deleted meetings. Google Meet links are created with the same Calendar events scope and need no extra API; Meet must be on for the member's Workspace account. The link can arrive shortly after the event is saved, so the server waits briefly and the next refresh picks up a late one. Disconnecting Calendar in Settings removes the stored credential. Revoking the entire Google app grant can require reconnecting both services.

### Member feature toggles

Apply [100_feature_toggles.sql](../db/migrations/100_feature_toggles.sql) through the normal Neon setup **before** releasing the application. Member access, the Google APIs and feedback submissions read this table. Settings apply to all members using that database. Calendar, Inbox and Report a bug start enabled to preserve existing access.

Platform administrators open the profile menu at the bottom left of the workspace, select **Workspace settings** and find **Features**. Each switch saves independently and records the last administrator and time. The API enforces changes on the next request. Other open tabs refresh their navigation when they regain focus or reload. Disabling a feature keeps stored connections intact and still permits authenticated disconnect requests. The loopback-only member fixture stores settings in the browser for local testing.

To add another toggle, add a stable key, label, short description and default to the [shared registry](../src/features/MemberPlatform/feature-toggles.ts) and Bokmål text in `platform-copy.ts`. The settings page, API validation and storage use the registry automatically. Wrap its routes in `RequireEnabledFeature`, use `member.featureToggles` for links and related UI, and call `requireFeatureEnabled` after authentication in the relevant server handlers. Keep existing permission checks and test both states.

## Production migration ledger, 27 December 2026

A read-only check found that the `sponsor` schema and the partner request functions were missing from Neon main, although migrations up to 114 were recorded. With authorization, `003_sponsor_portal.sql`, `004_sponsor_requests.sql`, `009_partner_engagement_requests.sql`, `092_sponsor_request_ownership.sql` and `115_partner_access.sql` were applied to `br-super-resonance-ba0eq1wt` in one transaction, and their checksums were recorded. The change was first rehearsed on an isolated database that matched production.

These files were missing from the ledger although their objects existed, so `npm run neon:setup -- --apply` would have run them again and restored older versions of functions that later migrations replaced:

- `001_member_cv.sql`, `002_member_helix_role.sql`, `003_admin_managed_member_names.sql`, `003_member_gmail.sql`
- `008_partner_agreement_terms.sql`, `009_platform_access_and_managed_positions.sql`
- `084_s27_vehicle_catalog_structure.sql`, `093_directory_deletion.sql`

Resolved on 29 December 2026 with authorization. A read-only comparison with a database built from every migration through 125 found the same columns, constraints, indexes, functions, triggers, row security and public grants in production. No S27 project links to a retired vehicle component. The eight files were then recorded in the ledger with their checksums, without running them. `npm run neon:setup` reports that the schema is up to date, so `--apply` can be used again after the usual review of pending files.
