# PAN-05 · Open shared task lists and boards by module

[Platform architecture and navigation, revision 1](../spec.md) · F-01, F-02, F-04, F-06, F-07, F-10

## Behavior

Mount both module task URLs. Scope the existing task list and board to authorized tasks whose projects resolve to the module. Preserve the task and milestone distinction and existing update rules.

## Acceptance criteria

- [ ] Project, team, assignee, status, priority and deadline filters narrow the same records in both layouts. A reset stays inside the module. A linked sponsor task and a multi-team task each count once.
- [ ] An allowed status change updates the same task in project, team and assigned personal views after reload. A blocked move still requires its reason. Cancel restores focus without saving.
- [ ] A denied direct open or stale update discloses no new protected work. Assignment, access loss and project moves refresh the affected views. Milestones remain context only.

## Blocked by

PAN-03

## Shared contracts and change areas

Reuse `Workspace/DepartmentViews.tsx`, `ProjectTaskList.tsx`, `project-task-view.ts`, `ProjectManagement/TaskBoard.tsx` and the current task detail. Coordinate route registry, filters, preload, shell and preferences with PAN-01 and PAN-04.

## Verification

Extend task-view and board tests and `tests/browser/member-work.pw.ts`. Include a task with several assignees, an unassigned task, a milestone, a linked deliverable, a revoked viewer, an expired revision and a deadline near the Oslo date boundary. Verify pointer, keyboard and retry behavior. Apply the parent verification matrix to changed behavior. Record results and integration evidence here and on the Linear issue.

## Status

Published as [HELIX-109](https://linear.app/helixnmbu/issue/HELIX-109/pan-05-open-shared-task-lists-and-boards-by-module) under HELIX-104. Blocked pending integration of PAN-03.
