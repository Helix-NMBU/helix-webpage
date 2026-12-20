# Independent review

The reviewers inspected the changes from main `2b31c94` to `d3faac1` on 20 December. They reviewed code, test cases and the integration log. The coordinator ran the suites. The findings below refer to that first pass.

## Standards

The Standards reviewer identified five documented issues and two judgment calls.

1. **High.** Refocusing after season rollover replaces the directory while the open Access form retains old team IDs. In `MembersPage.tsx:328` and `MemberAccessEditor.tsx:31,55–57,79–82`, the non-null assertions allow `departmentAccess(undefined, …)` or `choice.access` to throw. F-02 requires clearing stale data.
2. **Medium.** Saving Blocked with only In progress visible removes the triggering card. `BlockedTaskDropDialog.tsx:56–59` and `TaskBoard.tsx:280–282` cancel default focus restoration with no remaining target. The interaction guide requires a logical successor.
3. **Medium.** English counts, controls or errors remain in Bokmål in `TaskBoard.tsx:160`, `ProjectSidebar.tsx:147`, `ProjectTimelineProperties.tsx:104,132,238–247` and `DepartmentViews.tsx:117`. The module views also expose English priority, date and assignment controls in `MilestoneTableControls.tsx` and `TaskAssignees.tsx`. AGENTS.md and F-10 require localization.
4. **Low.** `nav-main.tsx:65` and `MemberShell.tsx:203–219` use buttons for destinations. The interaction guide specifies links. Preserve editor guards on ordinary clicks.
5. **Low.** `MembersPage.tsx:229,232,304–313` and `ProjectTaskViewMenu.tsx:44–53` rely on native title hints. The target branch specifies MemberIconButton and keyboard and hover tooltips.
6. **Judgment call.** Repeated URL updates in `ProjectTaskList`, `ListGroup`, `ProjectsPage` and `ModuleTasksPage` preserve the same path, state and hash.
7. **Judgment call.** Multiple route owners match `(?:business|production)`. Consider sharing the definitions.

## Spec

1. **High, F-02.** “A late response cannot restore them.” The profile retains assigned and created tasks and milestone names after losing one team while retaining another or changing season. `WorkspaceContext.tsx:25` and `MemberProfile.tsx:49,90–117,156–159` need to invalidate the old snapshot.
2. **Medium, F-02.** “Revocation, sign-out, account or season change clears inaccessible data, filters derived from private records and links.” Old team IDs can crash an open access editor. `MemberPagePreferences.tsx:9–14` restores stale project, milestone and team IDs and hides current work.
3. **Medium, F-07.** “Back restores the source filters, layout and focus. Keep the originating section active when known.” Project and milestone links on module task boards lose the module origin and keyboard focus. `sidebar-destination.ts:42–47` accepts only matching kinds. Season Overview opens projects without an origin. Personal and team task openers lack focus restoration.
4. **Low, F-10.** “English and Bokmål copy, localized accessible names”. The team popover displays English Save and Cancel. Module timelines and task editors expose English-only accessible names.

The Spec reviewer found no material scope creep.

## Correctness and regressions

The complete-feature reviewer reported four findings.

- **P1.** Member profiles retain inaccessible tasks and milestones after partial revocation or rollover.
- **P1.** A team task save rejected by the server leaves protected data and controls available on screen.
- **P2.** Adding an unrelated project changes the key for a mounted editor, discarding drafts on focus.
- **P2.** Project and milestone chips from module tasks lose their origin and Back focus. A saved Budget tab can hide the selected milestone.

## Repair verification

The original implementation branches for PAN-02, PAN-04 and PAN-05 advanced to the reviewed commit before repairs. PAN-02, PAN-04, PAN-05, PAN-06 and PAN-07 reopened. The existing implementation workers handled their assigned changes. The coordinator handled shared navigation, history and visibility.

- `311a659` covers the original location, validation, keyboard focus, real links with guarded clicks, safe preferences, and draft retention when project access expands.
- `df182e3` covers denied team changes, profile access, access editor rollover and Members tooltips.
- `48236b3` covers task control copy, keyboard hints, filtered moves and announcements. The shared board wrapper forwards an optional announcement callback. Existing boards keep their default.
- `dfe2aee` covers Workspace filter cleanup and timeline and sidebar translations.

At `dfe2aee` the Spec reviewer found no new material issue. The Standards and Correctness reviewers confirmed the first repairs but found one further medium draft-loss case. The nested profile key still changed on any new project, bypassing the shell’s retention rule. A regression test reproduced the lost input. Commit `7c8b078` keeps the editor mounted on additions. The shell still invalidates the snapshot on lost rights. All 20 scope and context tests passed, including a mock draft input and a late response test.

All three reviewers confirmed the final code at `7c8b07840da8fff1f6862ad6e026cd24c15aea25`. A test-only adjustment at `6cc9378` changed the Projects preload test to select its anchor and URL. The Correctness reviewer independently confirmed that the hover cancellation and preload assertions were intact. The Correctness reviewer also confirmed that `e133e87` and `2ac5552` added focus assertions to existing Pipeline browser scenarios without reducing coverage. The two optional refactors are deferred. Each route currently owns distinct persistence and access rules, with explicit tests for the four paths. No baseline was changed.

**Summary** · Standards had seven initial findings, highest severity High for the access editor crash, plus one resolved medium follow-up. Spec had four, highest severity High for stale profile tasks. Correctness had four, highest severity P1 for stale profile and team work, plus the same resolved draft follow-up. No unresolved material finding.
