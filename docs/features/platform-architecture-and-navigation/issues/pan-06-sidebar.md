# PAN-06 · Switch the sidebar to Workspace, Modules and Organization

[Platform architecture and navigation, revision 1](../spec.md) · F-02, F-03, F-07, F-08, F-10

## Behavior

Apply the approved tree after Teams, favorite people and both shared views are available. Build each child from the current access flags and visible work. Retain the current shell, footer actions, loading recovery and account controls.

## Acceptance criteria

- [x] Workspace, Modules and Organization replace the previous grouping. Your spaces, its reorder control and sidebar Favorites disappear without erasing stored preferences. Empty parents disappear.
- [x] Verify the full tree and restricted variants. An agreements-only viewer, a recruiter outside Management and an engineer without catalogue access each see the correct links.
- [x] Keyboard and pointer expansion persists by member and stable key across reload and language changes. A direct link reveals the active child. Back and guarded navigation preserve the prior work.

## Blocked by

PAN-02, PAN-04, PAN-05

## Shared contracts and change areas

Own `src/libs/components/app-sidebar.tsx`, `nav-main.tsx`, `MemberPlatform/MemberShell.tsx` and active labels. Coordinate the destination matcher with PAN-01. Check existing `MemberFeatureAccess`, Finance and Recruiting gates. Preserve the always-expanded desktop shell and hover or focus preloading.

## Verification

Extend `MemberPlatform.test.tsx`, `tests/browser/platform.pw.ts`, `member-work.pw.ts`, `member-recovery.pw.ts` and `finance-access.pw.ts`. Capture before and after for full and limited viewers. Test disabled switches, slow access resolution, focus, account change, editor cancellation and a missing page module. Apply the parent verification matrix to changed behavior. Record results and integration evidence here and on the Linear issue.

## Status

[HELIX-110](https://linear.app/helixnmbu/issue/HELIX-110/pan-06-switch-the-sidebar-to-workspace-modules-and-organization) was verified on the feature branch. Worker `b37b187` integrated at `9398703`. All 194 integrated component checks and 13 browser scenarios passed. Six additional local access profiles confirmed the complete tree, agreements without Pipeline, a recruiter outside Management, a catalogue manager without projects, a member without management access and an empty Modules section hidden after access loss. Expansion, guarded navigation, Back and recovery passed in English and Bokmål.

## Independent review and repair

Commit `311a659` uses links for destinations, preserves guarded navigation and restores origin and keyboard focus from task, milestone, project and season links. Stale filters no longer hide My tasks. Adding a project preserves existing editor state. Losing access invalidates mounted work. See [the delivery log](../delivery.md) for the combined checks.
