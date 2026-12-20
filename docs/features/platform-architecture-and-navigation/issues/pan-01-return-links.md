# PAN-01 · Preserve member destinations across sign-in

[Platform architecture and navigation, revision 1](../spec.md) · F-01, F-02, F-10

## Behavior

Use the same safe destination rules in router state and the Google callback. Cover the four proposed module URLs in the matcher before their pages land. Keep each mounted route responsible for checking access.

## Acceptance criteria

- [x] A signed-out visit to an allowed deep link returns to the same path, query and fragment through either sign-in flow. Legacy destinations still resolve.
- [x] External, malformed or unrecognized targets return home. A disabled or unauthorized destination cannot reveal protected content, including on Back.
- [x] Capture the existing allowed and denied results for the role matrix in the spec. Keep the same server checks when pages move.

## Blocked by

None

## Shared contracts and change areas

Coordinate route patterns with PAN-04 and PAN-05. Check `MemberCV/session.ts`, `MemberCV/repository.ts`, `ProjectManagement/routes.ts`, `Finance/routes.ts` and the mounted member router.

## Verification

Exercise both sign-in paths in `session.test.ts`, `repository.test.ts` and member routing tests. Include nested team pages, task detail, vehicle systems, enabled and disabled Calendar and Inbox, Finance reviews, funding applications, encoded external targets and unknown paths. Test direct denied reads with existing handler fixtures. Use a local callback fixture without live Google writes. Apply the parent verification matrix to changed behavior. Record results and integration evidence here and on the Linear issue.

## Status

[HELIX-105](https://linear.app/helixnmbu/issue/HELIX-105/pan-01-preserve-member-destinations-across-sign-in) was verified on the feature branch. Worker `80e28f7` integrated at `4d3c498`. All 221 checks across six integrated suites passed. Local Chromium covered keyboard sign-in, an existing session and unsafe return fallback. The access matrix in PAN-01 lists the allow and deny fixtures. Module destinations passed both matchers and will be exercised in the mounted app after PAN-04 and PAN-05.

## Access baseline for integration

These results use the existing mounted routes and server fixtures on `2b31c94` plus the planning documents. The sign-in matcher accepts a destination independently of its current permissions. No server grants changed.

| Viewer | Allowed | Denied or limited | Fixture |
| --- | --- | --- | --- |
| Ordinary member or member of several teams | Directory, own team resources, status updates for assigned tasks | Other teams’ private resources, unassigned updates and role edits | `workspace-database`, `department-access-database`, `MemberPlatform` |
| Viewer | Read assigned team work | Editing tasks even when assigned | `department-access-database` |
| Team lead | Create projects and assign work in the team | Editing another team through the lead role | `department-access-database` |
| Project lead | Read the project’s private budget and adopt eligible proposals | Approving a draft through the lead role | `project-budget-member-read`, `project-budget-funding-applications` |
| Project manager | Manage projects and assignments | Editing platform member accounts through that role | `workspace-database` |
| Recruiter outside Management | Recruiting with the feature and the authenticated recruiter check | Applications and positions when either check fails | `MemberPlatform`, `RecruitmentAccess`, `website-service` |
| Agreements viewer | Shared agreements | Pipeline and prospect data | `partner-finance-review` |
| Pipeline viewer | Pipeline and agreements, directory when separately enabled | Finance review through Pipeline alone | `partner-finance-review`, `partner-deals-foundation` |
| Finance reviewer | Requested Finance review | Pipeline through review access alone, stale review decisions | `partner-finance-review` |
| Head of Finance | Limited funding application projection and authorized release with a reason | Release without a reason, Pipeline classification through Finance alone | `project-budget-funding-applications` |
| Administrator | Member and feature administration, project overrides | Finance through the administrator role alone | `member-access-service`, `finance-service`, `department-access-database` |
| Revoked account or grant | Unrelated features retain their own checks | Subsequent protected reads and writes, stale results after revocation | `project-management-database`, `partner-deals-foundation`, `RecruitmentAccess` |

The loopback Chromium check restored User Guide, Inbox, Calendar and team tasks from the sign-in button using the keyboard. An existing session restored Settings and sent an external target to Home. Mounted tests covered disabled Calendar and Inbox after sign-in and Back, plus denied Recruiting. The four new module paths have matcher coverage only until PAN-04 and PAN-05 mount them. No live Google account or hosted environment was used.
