# Member navigation, help and directories

Feature identifier: `member-navigation-and-help`

Status: `ready-for-prepare`, 19 December 2026. This scope covers the signed-in member workspace. It authorizes documentation only.

## What members need

Members need instructions for the tools they use and a way to report problems without leaving their work. The sidebar duplicates Settings and shows access groups where members expect their Helix position. A clipped directory prevents members from reaching people further down the list. Departments uses a different layout for a similar lookup task.

## User Guide

Replace the Documentation dialog with a User Guide page in the member shell. A member should be able to open the guide, find a feature, follow its instructions and return to their work. For example, someone looking for the language setting should learn to open the account menu, choose Settings and change their language. Preserve the profile editor's unsaved changes guard when navigating.

Cover each current member feature. Prepare should inventory the mounted workflows, including Home and chats, Inbox, notifications, tasks, projects, spaces, Members, Departments, season overview, vehicle systems, finance, partnerships, recruitment, Profile and CV, Settings and feedback. Check conditional features against what members can actually do. Explain who can use each workflow, where to start, the steps, the expected result and what to do when access or setup is missing. Use fictional examples without private records. Avoid promising planned functionality.

Keep one source for the page and future Home assistant answers. Each topic needs a stable identifier, language, title, readable instructions and a link back to the relevant section. Keep the text readable independently of the rendered page. A future assistant should be able to retrieve the same instructions and cite the topic under the member's access rules. Live model integration, indexing, provider setup and changes to chat are outside this scope. See the assistant draft (local reference `../member-assistant/spec.md`).

Proposed defaults for Prepare are a linked topic list with text search, a clear way to reset an empty search, and articles maintained alongside the app. No separate authoring interface is required by the request.

## Report a bug

Replace Support in the sidebar footer with "Report a bug". Open a dialog over the current page. A signed-in member from any department can file a bug or request a feature without losing work on that page. Each successful submission creates exactly one internal Helix task with status Backlog in Software & Autonomous. This decision supersedes the GitHub destination in the earlier feedback scope (local reference `../member-feedback-quickfix/scope.md`). Exclude GitHub issues, email delivery, a separate review queue and automated fixes.

For example, a Finance member reports a problem with Inbox. After submission, an authorized Software & Autonomous member can find the bug under Tasks in Backlog, reload the page and triage it using existing task controls. The reporter receives confirmation on the original page. Submitting must grant no additional access to projects, tasks or department pages. Only show a link to the task if the reporter already has access.

The server must limit this action to feedback and determine the current season, destination, task kind, initial status and creator. Reject attempts to redirect a report or set privileged task properties. Keep ordinary task creation and management rules intact. Preserve the report type, title and description so the team can distinguish bugs from requests. Proposed defaults are normal priority, no assignee and no deadline until triage.

Proposed form defaults are a type selector, title and description. Prompt for steps, expected and actual behavior for a bug, or the problem and desired outcome for a feature. Explain who will see the submission before sending. Collect no automatic screenshots, page contents, query strings, logs or attachments. Validate on the server and derive membership there. Reject public visitors, partner-only sessions and revoked members. Use the shared dialog and notifications. Prevent repeated submissions, keep input on recoverable failures, offer a safe retry and confirm only after receipt. Cancel and Escape return focus to the opener without sending.

## Sidebar

| Current behavior | Requested outcome |
| --- | --- |
| Settings appears in the footer and the account menu. | Remove the standalone item. Keep Settings in the account menu under the three dots, with the same navigation guard and direct route. |
| The identity line joins platform roles and falls back to an account role. | Show the viewer's "Assigned Helix Position" exactly as stored. Keep the name and avatar. Access checks stay unchanged. |
| Mail opens `/mail` with an envelope icon. | Label the destination "Inbox" with the Tabler inbox icon. Keep the URL, folders, connection and mail behavior. |
| The bell and New chat glyphs use size 5. | Reduce both glyphs. Keep the button targets, accessible names, tooltips, notification indicator and actions. |

Use the workspace member matching `viewerId` and the nullable `helixRole` field edited in Members. Preserve the full assigned text, including multiple positions in that field. Proposed defaults are to omit the line when empty or unavailable, expose truncated text in full on inspection, and use 16 px glyphs in the existing 32 px buttons. Check updates after editing a position and switching accounts.

## Members and Departments

Restore vertical scrolling in the Members list at `/members`. Individual profiles and the CV editor are outside the fix. Members must be able to reach the last row and any permitted actions by pointer and keyboard, then return to the top. Preserve search, filtering, grouping, ordering, column settings and navigation to profiles. Keep horizontal overflow inside the table. Avoid introducing a second vertical scrollbar or moving the sidebar.

Local reproduction on 19 December with `npm run dev:member` and `/members` used a 1280 × 300 window to force overflow with two fixture members. The section had 245 px of content in 186 px, computed vertical overflow was hidden and scrolling left its offset at zero. The table still ended below the window. Both rows fit at 1280 × 720. Repeat with a long roster at ordinary laptop height during delivery.

Limit the Departments change to appearance on `/departments`. Match the Members directory's compact heading, spacing, typography, table density and row states. Retain existing controls and behavior. Exclude new search, filtering, sorting, grouping, column controls and changes to individual department pages. Keep Name, Leads, Membership, Members and Active projects. Preserve joined departments first, existing icons and avatars, loading and empty states, and access restrictions. Members can open a department they belong to. The existing project management permission also allows entry. Verify denied rows and direct URLs remain restricted.

## Evidence and constraints for Prepare

- [MemberPlatform](../../../src/features/MemberPlatform/MemberPlatform.tsx) mounts the routes. [MemberShell](../../../src/features/MemberPlatform/MemberShell.tsx) owns navigation, headings and scroll boundaries. It handles individual profiles separately from the list.
- [AppSidebar](../../../src/libs/components/app-sidebar.tsx) originally opened four static tips and linked Support to `post@helixnmbu.no` via mailto. [NavUser](../../../src/libs/components/nav-user.tsx) already offers Settings. Update the [existing regression test](../../../src/features/MemberPlatform/MemberPlatform.test.tsx) that expects the old dialog, mail link and duplicate button.
- [Workspace service](../../../api/_lib/workspace-service.ts), [workspace types](../../../src/features/Workspace/types.ts) and [MembersPage](../../../src/features/Workspace/MembersPage.tsx) establish the position field. See the [glossary](../../../CONTEXT.md) for the distinction between positions and permissions.
- Compare [Members styles](../../../src/features/Workspace/people-directory.css) and [DepartmentsPage](../../../src/features/Workspace/DepartmentsPage.tsx). Check both directories with a short window, a long list, zoom, empty results and restricted access.
- [DepartmentViews](../../../src/features/Workspace/DepartmentViews.tsx) selects tasks through the department's projects. [Task types](../../../src/features/ProjectManagement/types.ts) define `task` and `backlog`. The [current-season rules](../../../db/migrations/041_project_current_season.sql) require a matching project and milestone and restrict ordinary task creation. [Creator attribution](../../../db/migrations/088_task_creator.sql) records the member. Test both report types, cross-department submission, normal access restrictions, missing destinations and duplicate retries.
- Follow the design system (local reference `../../design-system/README.md`), including shared controls, light and dark themes, English and Bokmål through the member language helper, and the [viewport gate](../project-management/responsive-access.md). Verify pointer and keyboard interaction, focus return, draft retention and collapsed navigation. Preserve member-entered text and separate CV language choices.
- Follow engineering guidance (local reference `../../engineering/README.md`) for server authorization, Neon, the 11-function limit, isolated local tests and verification. Test denied writes and uncertain retries without contacting a live destination. Preserve the existing working tree. No changes to public or partner pages, permission assignments, deployment or publication.

## Decisions and handoff

On 19 December Henrik confirmed the internal Software & Autonomous task backlog, appearance-only changes to Departments and scrolling on the Members list. No product questions block Prepare. Proposed defaults above remain recommendations.

Prepare must identify a current-season project and matching milestone for Software & Autonomous feedback. No specific pair has been verified. Prefer a dedicated feedback milestone in a project owned solely by that department. Document how to configure the destination at season rollover. If it is missing, invalid or ambiguous, preserve the draft and explain the failure through a notification. Never guess a project, silently create a project or send the report elsewhere. Check that Backlog tasks follow the [existing progress rules](../project-management/project-detail.md).
