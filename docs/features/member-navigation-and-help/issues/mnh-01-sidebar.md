# MNH-01 · Simplify the sidebar and show the assigned position

Parent: [Member navigation, help and directories](../spec.md) (member-navigation-and-help, revision 1)
Requirements: F-01, F-02, F-10
Blocked by: None

## What to build

Use the existing viewer record and account menu. Leave authorization and mail behavior intact.

## Acceptance criteria

- [x] Settings appears only in the account menu. Direct links and editor guards work. Inbox has the inbox glyph and opens /mail with existing availability and folders.
- [x] The bell and New chat have 16 px glyphs, unchanged hit targets, labels and working actions. Keep unread state.
- [x] Match viewerId to WorkspaceMember.helixRole. Render the exact value, preserve long titles for inspection and hide blank or stale values. Multiple access grants never appear as the position.

## Shared contracts and change areas

AppSidebar, NavUser, MemberShell, WorkspaceContext, platform-copy and MemberPlatform.test.tsx. Coordinate footer tests and copy with MNH-05 and MNH-06. Avoid extra workspace requests. Recheck paths on the integration base.

## Verification

Run member platform and language tests. Exercise pointer and keyboard in both sidebar states, editor cancellation, distinct accounts, no position and a changed long position. Check both themes and locales. Follow the parent verification matrix and record evidence before closing.

## Status

Approved revision 1. [HELIX-97](https://linear.app/helixnmbu/issue/HELIX-97/mnh-01-simplify-the-sidebar-and-show-the-assigned-position). No ticket prerequisites.

Closed on integration. 2db4e4c integrated at d2c42c6. Mounted tests and local browser covered assignment refresh, absent positions, keyboard and pointer navigation, 16 px glyphs in 32 px targets, collapsed state, Settings and Inbox in Bokmål.

63216bb updated the connected Gmail destination. c0f043a added guarded link semantics and completed the Bokmål navigation and app descriptions.
