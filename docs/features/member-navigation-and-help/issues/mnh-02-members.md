# MNH-02 · Restore scrolling in the Members list

Parent: [Member navigation, help and directories](../spec.md) (member-navigation-and-help, revision 1)
Requirements: F-03, F-10
Blocked by: None

## What to build

Fix the clipped Members list inside the existing shell. Keep the change local to the directory.

## Acceptance criteria

- [x] Wheel, trackpad and keyboard can reach the last row, focus its link and any allowed edit button and return to the top. The sidebar stays in place.
- [x] Keep a single vertical scroll region and constrain horizontal overflow to the table. Editing, search, filters, grouping, ordering, columns and returning from profiles preserve the view.
- [x] The individual profile and CV editor retain their current scroll behavior.

## Shared contracts and change areas

MembersPage, members-directory.css and the shell content boundary. Coordinate directory styles with MNH-03. Avoid changing the shared table for unrelated routes. Recheck paths on the integration base.

## Verification

Repeat the scope reproduction at 1280 × 300 with two members. Originally 245 px of content was clipped to 186 px. Test a roster taller than 1280 × 720, 768 px width, zoom, filters and empty results. Run member-view and mounted route tests. Capture the final row in the browser. Follow the parent verification matrix and record evidence before closing.

## Status

Approved revision 1. [HELIX-98](https://linear.app/helixnmbu/issue/HELIX-98/mnh-02-restore-scrolling-in-the-members-list). No ticket prerequisites.

Closed on integration. 7971b30 integrated at 3f79c4a. The last row and Edit were reachable at 1280 × 300 and with 52 rows at 1280 × 720. Checked search, clear and profile return at 768 px.
