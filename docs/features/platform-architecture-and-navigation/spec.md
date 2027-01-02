# Platform architecture and navigation

Feature `platform-architecture-and-navigation` · PAN · Revision 1 · 20 December 2026 · **Approved**

[HELIX-104](https://linear.app/helixnmbu/issue/HELIX-104/platform-architecture-and-navigation) is the parent issue. [Helix member Platform](https://linear.app/helixnmbu/project/helix-member-platform-d4f6b360b4c0) is the Linear project (HELIX, P-HELIX-4). Henrik approved revision 1, publication and delivery from the latest main in this conversation on 20 December 2026.

## Scope and decisions

A member should be able to find shared work without knowing which department runs a tool. A team lead should be able to review the same work by team. Both paths open the same project, task and budget.

The source is Henrik's 20 December PRD v1.0, sections 3 to 7, 9 and 12 to 14, narrowed to the first release in the revised Helix implementation plan of the same date. This document contains the approved contract for that release. The first release combines the navigation changes with the four shared work views. Only the shared views need a schema change. Moving sidebar items alone needs no data migration.

[Main at 2b31c94](https://github.com/Helix-NMBU/helix-webpage/commit/2b31c94fa00d2b3743462cb544f3acfb10602a97) supersedes the draft's assumptions about Inbox, Calendar, notifications, the help footer and Grants. Preserve the mounted behavior. [HELIX-96](https://linear.app/helixnmbu/issue/HELIX-96) and HELIX-50 are completed predecessors. Reuse the [guide and directory contracts](https://github.com/Helix-NMBU/helix-webpage/blob/2b31c94fa00d2b3743462cb544f3acfb10602a97/docs/features/member-navigation-and-help/spec.md), except for navigation instructions replaced here. Follow the [glossary](../../../CONTEXT.md), the [department budget decision](https://github.com/Helix-NMBU/helix-webpage/blob/2b31c94fa00d2b3743462cb544f3acfb10602a97/docs/features/project-budget-approvals/department-submission-amendment.md) and [invoice storage decision](../../adr/0001-store-finance-invoices-in-shared-drive.md).

Henrik’s local review of PR #208 on 20 December updated three navigation decisions. Use Departments, list Applications and Positions under Recruiting, and move purchase registration to Finance → Purchases. Live configuration, access changes and deployment require separate instructions.

## Search

Search replaced the Helix NMBU name at the top of the sidebar on 27 December 2026. Select it, or press ⌘K or Ctrl K, to open the search dialog. The shortcut does nothing while another modal is open.

- An empty search lists the pages in the sidebar plus Inbox, New chat, Profile, Settings and User Guide. A page the member cannot open is not listed.
- Typing also finds projects, members and departments from the loaded workspace. Tasks need project access. Companies and contacts need Pipeline and directory access. Tasks, companies and contacts load on the first keystroke through their existing endpoints and are discarded when the dialog is reopened.
- Every word must match the title, the detail beside it or a hidden keyword such as an email address. Case and accents are ignored. Each group shows six results at most, with finished tasks last.
- Opening a result goes through the shell, so an editor with unsaved changes still asks before leaving. Closing returns focus to where the member was.

## Layout and access

Keep the current member shell. The following is the expanded desktop tree when every listed destination is available.

```text
[Search                    ⌘K]     [Inbox] [New chat]
Home
Calendar
My tasks

Workspace
  Season Overview
  Projects

Modules
  Engineering
    Schedule
    Tasks
    Parts
  Business & Marketing
    Pipeline
    Companies
    Contacts
    Agreements
    Projects
    Tasks
  Finance
    Income & Spend
    Budgets
    Purchases
  Recruiting
    Applications
    Positions

Organization
  Members
  Departments

Chats
  Previous conversations

User Guide
Report a bug
Account
```

| Destination | Route and visibility |
| --- | --- |
| Personal, chats and help | Home (`/`) shows a month calendar with the next events above work that needs the member and their next tasks. It fits a desktop window without page scrolling. New chat opens `/chats` and saved chats stay at `/chats/:chatId`. Keep chat history, profile and settings. Inbox stays in the header at `/mail`. Calendar stays at `/calendar`. Preserve the independent Inbox, Calendar and feedback toggles. My tasks is the existing assigned view at `/tasks`. |
| Workspace | Keep the current Projects directory at `/projects`. Season Overview at `/season-overview` requires existing project access. Retain its schedule, milestones, progress history and financial widgets. |
| Module work | Use `/production/tasks`, `/business/projects` and `/business/tasks`. Engineering projects are the Engineering area at `/projects?area=production`, and `/production/projects` redirects there. Show a module's links when the viewer has project access and at least one authorized matching project, before personal filters. A project with no tasks still qualifies. A permitted direct visit with no matches shows an empty view. |
| Vehicle systems | Keep `/departments/management/vehicle-systems` and its existing management check. An authorized catalogue manager can see it without a Production project. Open it from the menu on Schedule, which stays active on this path, ahead of generic department matching. |
| Business tools | Use the current sponsor page flags. Pipeline requires pipeline access. Companies and Contacts also require directory access. Agreements retains its separate grant at `/partner-deals`. Keep Grants in the existing Pipeline selector. A shared Business project alone exposes none of these tools. |
| Finance | Preserve Finance access at `/finance` and `/finance/budgets`, including budget detail. Keep `/finance/funding-applications` and `/finance/sponsor-reviews` available under their own checks. Preserve current contextual links. Show `/finance/purchases` to Management members and leads independently of financial report access. Keep purchase registration on this page and preserve the previous purchase paths as redirects. |
| Recruiting | Show Applications at `/recruiting/applications` and Positions at `/recruiting/positions` when both the recruitment feature grant and recruitment access allow them. Redirect `/recruiting` to Applications. |
| Organization | Keep `/members`, profile routes and `/departments` with all team children. Keep joined teams first, existing directory visibility and individual entry checks. Never repurpose legacy `/teams/finance` redirects. |

Keep provider usage where enabled, position text, and account actions in their current locations. Platform administrators open Workspace settings at `/settings/workspace` from the account menu, with the seasons and the feature switches. No new module landing pages. A parent with no visible children is hidden. Defer visibility until the relevant access state is known. Reuse existing access reads. Hover and focus can preload code without requesting protected records.

## Requirements

| ID | Observable result |
| --- | --- |
| F-01 | Existing bookmarks, query parameters, fragments, aliases and new paths survive both member sign-in flows. Cover task detail, team projects and tasks, catalogue, Inbox, Calendar and Finance review links. Unsafe and unknown return targets fall back to member Home. Recheck access after authentication. |
| F-02 | Every destination follows the table above. Current server checks apply independently on reads and writes. Revocation, sign-out, account or season change clears inaccessible data, filters derived from private records and links. A late response cannot restore them. A project grant never implies pipeline, recruitment, finance or catalogue authority. |
| F-03 | Use Departments in member navigation, directory headings, breadcrumbs and related controls. Keep saved team names, formal role names and stored identifiers. A team header links to Projects and Tasks. Retain Home, Budget, Members and Documents as permitted. Members offers a clearable Favorites filter backed by the viewer's existing stars. Label access sections Department access and Feature access. Preserve grant implications, including Pipeline granting Agreements. |
| F-04 | Both project reads resolve the same active-season module membership under the rules below. A project can belong to zero, one or both modules. Each authorized project stays in Workspace and the same participating teams. No inaccessible project contributes to a count, filter or link. |
| F-05 | Both module project views reuse list, board and timeline, grouping, search, sort, filters, creation and inline edits under existing permissions. Layout changes preserve scope. Shared cards may appear in multiple deliberate team groups. The total counts distinct project IDs. Detail retains Overview, Activity, Tasks and Budget. |
| F-06 | Both module task views reuse list and board with project, team, assignee, status, priority and deadline filters. Include overdue, the next seven days including today and undated choices using Oslo calendar dates. Show only tasks from matching authorized projects. Milestones remain context. One task appears once despite multiple assignees, teams or agreement links. Preserve status validation, blocked reasons and existing assignment rights. |
| F-07 | All paths open existing `/projects/:projectId` and `/tasks/:taskId` records. An authorized edit is visible in every applicable view on refresh. Back restores the source filters, layout and focus. Keep the originating section active when known. A direct detail link defaults to Workspace Projects or My tasks. Saved view settings stay separate by account and route. Filters cannot widen scope. |
| F-08 | Render the tree above. Remove Your spaces, its reorder UI and sidebar Favorites once replacements work. Preserve old order and favorite data. Keep the desktop sidebar expanded. Workspace, Modules and Organization are fixed headings. Individual modules and Chats can collapse. Persist their choices by member and stable key on this device. Reveal a newly opened active destination without permanently changing unrelated choices. Keep deep links, unsaved editor guards and existing load recovery. |
| F-09 | Configuration changes only explicit module associations. Browsing, switching layouts and changing filters leave projects, tasks, team access, budgets, awards and audit histories intact. Preserve one responsible team per existing budget. No duplication of expenditure, purchases, mandatory obligations, delivery tasks or invoices. |
| F-10 | New and changed controls have English and Bokmål copy, localized accessible names, theme support and visible focus. Keyboard and pointer users can navigate, dismiss overlays, retry failures and recover from empty filters. Keep the member viewport usable at 768 px and preserve drafts when the gate closes and reopens. Preserve independent CV language and user-entered content. |
| F-11 | The bilingual User Guide matches the integrated routes and permitted tools. Preserve topic links and searchable recovery. Replace instructions about space reordering and sidebar favorites. Record integrated evidence for each requirement and a tested rollback procedure. |

## Data and interaction contracts

Use stable module keys `production` and `business`. Derive a read-only `moduleKeys` array for each accessible project in both workspace and project-management responses, including responses after edits and the loopback repositories. Compute it over already authorized current-season projects. Clients must never submit this derived field as project data. Evaluate the project permission and the task permission independently on the server.

Production includes area `production`. Business includes `marketing` and `partnership-deliverables`. Other areas have no default membership. An explicit include or exclude for one project and module takes precedence for that pair. Changing the area recalculates defaults. A manual override persists until explicitly removed. Neither team names nor vehicle links determine membership. Project creation uses the existing authorized composer, with the corresponding default area for each module. Preserve a deliberate valid selection. If the saved project falls outside the view, provide a route to its detail through Workspace.

Add a restricted Neon association table with a project foreign key and a unique constraint on the project and module pair. The referenced project determines the season. Restrict keys and decisions to the values above. Remove orphan associations on an otherwise permitted project deletion. Do not change project deletion safeguards. Use one resolver in both reads. Create the empty association table on fresh installs and upgrades. Provide a separate operator procedure that previews the season, exact project IDs, proposed decisions and resulting membership. Validate all input before one atomic application. Repeat safely, document removal and preserve the prior mapping for rollback. Do not expose a new browser write API or management interface.

### Acceptance fixture

The 20 December read-only S27 review found 25 projects, 93 tasks excluding milestones, four shared projects and 16 project budgets. These are fixture references. Refresh live counts only for an authorized migration. A member sees their permitted subset. Reconcile by ID under the same status filters before and after.

| Case | Expected result for full access |
| --- | --- |
| Production | All 13 Production projects qualify, including Integrate and Test the Car. Only nine currently have catalogue links. Count the shared integration project once. |
| Business & Marketing | Three Marketing projects plus two proposed Operations inclusions, Prepare the Business Plan Presentation and Secure Funding and Build Support. Configure by reviewed ID. Keep both classified as Operations. |
| Other Operations | Roll Out the Team's Internal Tools stays reachable through its team and Workspace. Its feedback destination still works. Deliver the Cost Report and Judging Binder stays with its participating teams. |
| Synthetic cases | Exercise a partnership deliverable with a linked task, a project in both modules, an explicit exclusion, a project without a budget, a different season and a viewer who loses access during loading. |

### Exclusions

Retain the modular monolith, the existing team model, budget package approvals, Finance safeguards, the sponsor handoff, recruitment restrictions and the Drive invoice exception. Exclude new permission grants, arbitrary team administration, historical browsing, new grant stages, My work aggregation, internal calendar overlays, project-detail timelines, general subtasks, competition and BOM tools. Keep the retired notification centre absent. Public, partner, exported CV and external communications remain outside scope.

## Ticket map

All seven briefs are published in Linear. The ticket files carry the acceptance checks, shared interfaces and verification steps.

| Ticket | Behavior | Requirements | Blocked by |
| --- | --- | --- | --- |
| [PAN-01](issues/pan-01-return-links.md) · [HELIX-105](https://linear.app/helixnmbu/issue/HELIX-105/pan-01-preserve-member-destinations-across-sign-in) | Preserve member destinations across sign-in | F-01, F-02, F-10 | None |
| [PAN-02](issues/pan-02-teams-members.md) · [HELIX-106](https://linear.app/helixnmbu/issue/HELIX-106/pan-02-keep-team-work-and-favorite-people-easy-to-find) | Keep team work and favorite people easy to find | F-02, F-03, F-10 | None |
| [PAN-03](issues/pan-03-module-scope.md) · [HELIX-107](https://linear.app/helixnmbu/issue/HELIX-107/pan-03-resolve-project-membership-in-each-module) | Resolve project membership in each module | F-02, F-04, F-09 | None |
| [PAN-04](issues/pan-04-module-projects.md) · [HELIX-108](https://linear.app/helixnmbu/issue/HELIX-108/pan-04-open-shared-project-lists-boards-and-timelines-by-module) | Open shared project lists, boards and timelines by module | F-01, F-02, F-04, F-05, F-07, F-10 | PAN-03 |
| [PAN-05](issues/pan-05-module-tasks.md) · [HELIX-109](https://linear.app/helixnmbu/issue/HELIX-109/pan-05-open-shared-task-lists-and-boards-by-module) | Open shared task lists and boards by module | F-01, F-02, F-04, F-06, F-07, F-10 | PAN-03 |
| [PAN-06](issues/pan-06-sidebar.md) · [HELIX-110](https://linear.app/helixnmbu/issue/HELIX-110/pan-06-switch-the-sidebar-to-workspace-modules-and-organization) | Switch the sidebar to Workspace, Modules and Organization | F-02, F-03, F-07, F-08, F-10 | PAN-02, PAN-04, PAN-05 |
| [PAN-07](issues/pan-07-guide-verification.md) · [HELIX-111](https://linear.app/helixnmbu/issue/HELIX-111/pan-07-update-the-user-guide-and-verify-the-complete-navigation) | Update the User Guide and verify the complete navigation | F-01, F-02, F-03, F-04, F-05, F-06, F-07, F-08, F-09, F-10, F-11 | PAN-01, PAN-06 |

## Execution handoff

**Tracker.** Use [P-HELIX-4](https://linear.app/helixnmbu/project/helix-member-platform-d4f6b360b4c0) in Helix NMBU. The 20 December tracker check found no matching active parent. Published on 20 December with native parent and blocking relationships. The parent stays open until merge. Verify each child on integration before closing it.

**Base and isolation.** GitHub confirmed `main` as default and `2b31c94fa00d2b3743462cb544f3acfb10602a97` as its tip. Refresh the remote and recheck changed contracts before starting. Start from the refreshed `origin/main`. Main mounts member routes in `src/features/MemberPlatform/MemberPlatform.tsx`. The current checkout has a different router and unrelated work. Transfer only the approved feature documents. After explicit branch authorization use `git worktree add` under `/Users/henrik.noteless/.codex/worktrees/<name>/helix-webpage` and attach each checkout. Proposed integration branch is `codex/platform-architecture-and-navigation`. Workers use `codex/pan-NN-<slug>` based on integration with prerequisites merged. No branches or worktrees have been created for this plan.

**Scheduling.** PAN-01, PAN-02 and PAN-03 are independent. PAN-04 and PAN-05 require the common resolver and fixture contract. Coordinate registrations in MemberPlatform, member-pages, MemberShell, MemberPagePreferences and language files. Merge the project and task registrations sequentially and test the combined routes. PAN-06 needs working team and favorites replacements and all four views. PAN-07 needs the integrated tree and both return paths. Shared files alone do not create blockers.

**Setup.** Follow the target branch instructions, [README](../../../README.md) and [CI workflow](https://github.com/Helix-NMBU/helix-webpage/blob/2b31c94fa00d2b3743462cb544f3acfb10602a97/.github/workflows/member-cv.yml). Use Node 24.19.0 and npm 11.17.0, `npm ci`, `npx playwright install --only-shell chromium`, untracked local configuration and `npm run dev:member` on loopback. Use distinct development ports for simultaneous worktrees. Run the browser suite sequentially on its configured port 54196. Use isolated fixtures for all writes. No hosted staging is needed. Keep member Google Workspace authentication separate from partner OTP. Reuse the existing API handlers, put API tests under `test/api` and stay within 11 Vercel functions.

**Implementation guidance.** Read the applicable repository instructions and local design and engineering references before isolating work. Use the mounted Helix shadcn controls, theme, Tabler icons, language helper and existing temporary error feedback. Preserve scoped overlays and shared BoardTransfer behavior. Check existing controls and installed SDK guidance before custom interaction code. Never copy unrelated local shell changes into main.

## Verification and completion

1. Record baseline evidence on the refreshed base. At 2b31c94 the earlier focused run passed 480 of 481 checks. The project access error assertion passed alone. Browser checks passed 40 of 42 on the first run. Finance access passed on retry and contact phone formatting failed again. Reproduce and track each separately. These results predate this feature.
2. Run focused Vitest tests with `npx vitest run <paths>` and browser walkthroughs for each slice. Test ordinary, multi-team and viewer accounts, team and project leads, a project manager, a recruiter outside Management, agreements-only and pipeline viewers, Finance reviewers, Head of Finance, an administrator and a revoked account. Check allowed and denied URLs, direct API reads and writes, stale responses and recovery. Compare shared IDs and financial totals using fixtures. Record before and after screenshots for representative access levels, both themes, both languages and short windows.
3. Test migrations on a clean database and a populated upgrade. Check filename ordering, privileges, retry, interrupted configuration and removal. Rehearse rollback to the prior UI with the additive schema intact. Restore the previous mapping only by reviewed IDs. No destructive down migration is required.
4. Review the full integrated diff independently and run `npm run verify` and `npm run verify:ui`. On branches providing them also run `npm run review:changes`, `npm run lint:ci`, `npm run check:ui` and `npm run check:architecture`. Main at review time lacks those four scripts. Record actual failures and reruns without changing baselines to clear findings.
5. Deliver requires evidence for F-01 through F-11, verified blockers, a clean integration review and passing applicable checks. For an authorized draft PR against main, inspect actual branch rules, required approvals and checks on the proposed head. Verify the `verify` and `ui` jobs and [Finance PostgreSQL concurrency](https://github.com/Helix-NMBU/helix-webpage/blob/2b31c94fa00d2b3743462cb544f3acfb10602a97/.github/workflows/finance-postgres.yml). A PR to an integration branch may omit these jobs. Record any outstanding gate as pending. No automatic merge, push, live migration or deployment.
