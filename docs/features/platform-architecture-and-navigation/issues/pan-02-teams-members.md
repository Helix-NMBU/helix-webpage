# PAN-02 · Keep team work and favorite people easy to find

[Platform architecture and navigation, revision 1](../spec.md) · F-02, F-03, F-10

## Behavior

Give members replacement paths before removing shortcuts. Keep the existing team directory order and access behavior. Place Projects and Tasks within easy reach from a team header. Add a Favorites filter to Members using existing profile preferences.

## Acceptance criteria

- [x] A member can open their team, reach its project board, task list, documents, members and permitted budget, then return without losing the selected view. Existing view-only and denied states still apply.
- [x] The Favorites filter combines with search and can be cleared after the last favorite is removed. Switching accounts shows the correct favorites. No saved order or favorite is deleted.
- [x] The access editor says Team access and Feature access. Saving unchanged choices preserves existing access keys, role names, team assignments and the rule that Pipeline access includes Agreements.

## Blocked by

None

## Shared contracts and change areas

Check `Workspace/DepartmentsPage.tsx`, `DepartmentWorkspace.tsx`, `MembersPage.tsx`, `MemberAccessEditor.tsx`, `profile-preferences.ts` and member view preferences. Coordinate shared labels with PAN-06 and preference patterns with PAN-04 and PAN-05.

## Verification

Use directory component tests and `tests/browser/platform.pw.ts`. Exercise an ordinary member, a multi-team viewer, a lead and an authorized project manager. Try a denied direct link and an account switch. Check keyboard focus on the filter, team shortcuts and Back. Apply the parent verification matrix to changed behavior. Record results and integration evidence here and on the Linear issue.

## Status

[HELIX-106](https://linear.app/helixnmbu/issue/HELIX-106/pan-02-keep-team-work-and-favorite-people-easy-to-find) was verified on the feature branch. Worker `83e7538` integrated at `f2cc0c6`. The integrated suite passed 214 tests and four browser scenarios. Team links returned to the selected tab. Favorites stayed clearable after removing the last star. Keyboard, pointer, Bokmål, dark mode and the 768 px viewport passed. Sidebar labels follow in PAN-06.

The focused suite passed 158 tests across the member platform, loading layouts, team members, budget overview and member view. It covers joined-first ordering, lead and viewer access across teams, project manager access, denied routes, account changes, clearing the final star and unchanged access choices. The access editor retains the existing service keys and checks the Pipeline and Agreements dependency in both directions.

Four Playwright scenarios passed on loopback with English and Bokmål, light and dark themes, keyboard and pointer use, and the 768 px boundary. They cover navigating to the project board and task list, returning to Documents, and clearing an empty Favorites filter after visiting a profile. Application and browser type checks, repository lint and diff checks passed. This branch has no `review:changes` script. The integrated verification matrix remains with PAN-07.

## Independent review and repair

Worker `7ded7e3` integrated at `df182e3`. Denied team saves now invalidate the old snapshot and recheck access. Profiles intersect records with current visibility. A changed viewer, season or team set closes the stale access form. The profile draft regression failed before `7c8b078` and passed after it. All 20 scope and context checks passed together. See [the delivery log](../delivery.md) for the combined checks.
