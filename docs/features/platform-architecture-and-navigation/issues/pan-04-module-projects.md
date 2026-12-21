# PAN-04 · Open shared project lists, boards and timelines by module

[Platform architecture and navigation, revision 1](../spec.md) · F-01, F-02, F-04, F-05, F-07, F-10

## Behavior

Mount both module project URLs with the existing Projects page and a fixed module scope. Keep the module scope separate from user filters, board grouping and permission checks.

## Acceptance criteria

- [x] All layouts show the same authorized project set for the same filters. Shared groups can repeat a card while the overall total counts it once. Clearing filters stays inside the module.
- [x] Open the existing detail, edit an allowed property and return. Workspace and the team reflect the same revision after refresh. The original view, focus and filters return.
- [x] Existing inline editing, creation and board moves obey the current server checks. A layout change makes no record mutation. A denied edit offers recovery without stale private data.

## Blocked by

PAN-03

## Shared contracts and change areas

Check `Workspace/ProjectsPage.tsx`, `project-view.ts`, `ProjectBoard.tsx`, `ProjectTimeline.tsx` and `ProjectDetailPage.tsx`. Coordinate router, page preload, shell layout, translations and preference registrations with PAN-01 and PAN-05.

## Verification

Extend project-view tests and `tests/browser/platform.pw.ts` or `member-work.pw.ts`. Exercise filters, grouped counts, keyboard and pointer moves, read-only access, empty results, return from detail and reload. Check a change that moves work outside the view without deleting it. Apply the parent verification matrix to changed behavior. Record results and integration evidence here and on the Linear issue.

## Status

[HELIX-108](https://linear.app/helixnmbu/issue/HELIX-108/pan-04-open-shared-project-lists-boards-and-timelines-by-module) was verified on the feature branch. Worker `3c49383` integrated at `cde3189`. Combined verification at `f523cac` passed 316 focused tests and 16 Chromium scenarios. List, board and timeline preserve authorized scope and count shared IDs once. Tests covered creation outside scope, a read-only account, cleared stale filters and Back focus. All four module URLs restored signed-out visits with query and fragment. Type checks and lint passed.

## Local evidence

- The 262 focused Vitest checks passed, including shared IDs, explicit exclusions and inclusions, independent season and module filters, denied navigation, and permission loss during an edit. Application and browser TypeScript checks and the repository lint command passed.
- Five Chromium tests in `tests/browser/module-projects.pw.ts` passed on loopback. They cover grouped counts, layout changes without record writes, search and filter reset, separate route preferences, inline priority, keyboard and pointer status moves, reload, Workspace and team reads after editing, and the read-only fixture.
- Production defaults to Production and Business & Marketing defaults to Marketing. Creating an Operations project from Business opened its Workspace detail. Moving it to Marketing and then Production retained its ID. Back focused the original shared link or the page heading when the project had moved.
- Inspected the English light board and Bokmål dark timeline at 768 px height. The read-only browser fixture selects its local role before navigation. Integrated checks should include direct role selection, cleared private filters after revocation, module breadcrumbs and the active sidebar item.

## Independent review and repair

Worker `df2f088` integrated at `dfe2aee`. Workspace and module views remove stale filters and localize project timeline and team controls. Saved tabs no longer hide a directly opened milestone. See [the delivery log](../delivery.md) for the combined checks.
