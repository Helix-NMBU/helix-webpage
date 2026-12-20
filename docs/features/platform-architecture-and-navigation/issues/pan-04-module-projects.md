# PAN-04 · Open shared project lists, boards and timelines by module

[Platform architecture and navigation, revision 1](../spec.md) · F-01, F-02, F-04, F-05, F-07, F-10

## Behavior

Mount both module project URLs with the existing Projects page and a fixed module scope. Keep the module scope separate from user filters, board grouping and permission checks.

## Acceptance criteria

- [ ] All layouts show the same authorized project set for the same filters. Shared groups can repeat a card while the overall total counts it once. Clearing filters stays inside the module.
- [ ] Open the existing detail, edit an allowed property and return. Workspace and the team reflect the same revision after refresh. The original view, focus and filters return.
- [ ] Existing inline editing, creation and board moves obey the current server checks. A layout change makes no record mutation. A denied edit offers recovery without stale private data.

## Blocked by

PAN-03

## Shared contracts and change areas

Check `Workspace/ProjectsPage.tsx`, `project-view.ts`, `ProjectBoard.tsx`, `ProjectTimeline.tsx` and `ProjectDetailPage.tsx`. Coordinate router, page preload, shell layout, translations and preference registrations with PAN-01 and PAN-05.

## Verification

Extend project-view tests and `tests/browser/platform.pw.ts` or `member-work.pw.ts`. Exercise filters, grouped counts, keyboard and pointer moves, read-only access, empty results, return from detail and reload. Check a change that moves work outside the view without deleting it. Apply the parent verification matrix to changed behavior. Record results and integration evidence here and on the Linear issue.

## Status

Published as [HELIX-108](https://linear.app/helixnmbu/issue/HELIX-108/pan-04-open-shared-project-lists-boards-and-timelines-by-module) under HELIX-104. Blocked pending integration of PAN-03.
