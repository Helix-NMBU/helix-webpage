# PAN-05 · Open shared task lists and boards by module

[Platform architecture and navigation, revision 1](../spec.md) · F-01, F-02, F-04, F-06, F-07, F-10

## Behavior

Mount both module task URLs. Scope the existing task list and board to authorized tasks whose projects resolve to the module. Preserve the task and milestone distinction and existing update rules.

## Acceptance criteria

- [x] Project, team, assignee, status, priority and deadline filters narrow the same records in both layouts. A reset stays inside the module. A linked sponsor task and a multi-team task each count once.
- [x] An allowed status change updates the same task in project, team and assigned personal views after reload. A blocked move still requires its reason. Cancel restores focus without saving.
- [x] A denied direct open or stale update discloses no new protected work. Assignment, access loss and project moves refresh the affected views. Milestones remain context only.

## Blocked by

PAN-03

## Shared contracts and change areas

Reuse `Workspace/DepartmentViews.tsx`, `ProjectTaskList.tsx`, `project-task-view.ts`, `ProjectManagement/TaskBoard.tsx` and the current task detail. Coordinate route registry, filters, preload, shell and preferences with PAN-01 and PAN-04.

## Verification

Extend task-view and board tests and `tests/browser/member-work.pw.ts`. Include a task with several assignees, an unassigned task, a milestone, a linked deliverable, a revoked viewer, an expired revision and a deadline near the Oslo date boundary. Verify pointer, keyboard and retry behavior. Apply the parent verification matrix to changed behavior. Record results and integration evidence here and on the Linear issue.

## Status

[HELIX-109](https://linear.app/helixnmbu/issue/HELIX-109/pan-05-open-shared-task-lists-and-boards-by-module) was verified on the feature branch. Worker `c67d293` integrated at `8706c7f`. Combined verification at `f523cac` passed 316 focused tests and 16 Chromium scenarios. List and board filters, assignment restrictions, blocked reasons, edit propagation and Back focus passed. Rollover cleared the visible task and its project filter. All four module URLs restored signed-out visits with query and fragment. Type checks and lint passed.

### Verification evidence

- Workspace, ProjectManagement and page-preference tests passed across 30 suites and 305 tests. Cases cover both authorized snapshots, member and season mismatch, duplicate task IDs, empty scopes, multi-team filters, unassigned tasks, stale updates, access revocation during a pending read, blocked moves, and seven Oslo calendar dates across the spring clock change.
- The five Chromium checks in `tests/browser/module-tasks.pw.ts` passed on a dedicated loopback server. Keyboard Back restored filters, fragment, layout and focus. A blocked move required its reason and cancellation returned focus to the card. A pointer move persisted the reason on the project and team views. A shared delivery appeared once and its status reached My tasks. A regular member saw only permitted controls.
- Inspected the English list and board and the Bokmål dark list at a 768 px viewport height. View preferences are scoped to account and path. Project, team, assignee and search terms stay in the history entry so browser Back restores the view without saving private filters to local storage.
- See PAN-06 and PAN-07 for integrated navigation and verification. No production writes or remote changes were made for this implementation.

## Independent review and repair

Worker `635991c` integrated at `48236b3`. A filtered move returns focus to the board if its card disappears. The transfer announcement omits private titles. The priority, date and assignee controls have localized labels. Tasks use the shared return-focus logic. See [the delivery log](../delivery.md) for the combined checks.
