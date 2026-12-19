# MNH-03 · Match the Departments directory to Members

Parent: [Member navigation, help and directories](../spec.md) (member-navigation-and-help, revision 1)
Requirements: F-04, F-10
Blocked by: None

## What to build

Align only the appearance of /departments with the existing Members directory.

## Acceptance criteria

- [ ] Compare heading, spacing, typography, row height, alignment, focus and hover with Members. All five columns, avatars, badges, counts and joined-first order remain.
- [ ] Preserve loading and empty states, membership and manager access, denied direct links and existing controls. No filters, sorting, search, grouping, column controls or department detail changes.

## Shared contracts and change areas

DepartmentsPage, directory layout and scoped table styles. Coordinate with MNH-02 if extracting styles. Keep the Members overflow defect out of any shared rule. Recheck paths on the integration base.

## Verification

Run department membership and access tests. Compare before and after in both themes and languages at 768 and 1280 px with long names. Open an allowed department with keyboard and pointer, then test a restricted row and direct URL. Follow the parent verification matrix and record evidence before closing.

## Status

Approved revision 1. [HELIX-99](https://linear.app/helixnmbu/issue/HELIX-99/mnh-03-match-the-departments-directory-to-members). No ticket prerequisites.

Closed on integration. 70825ab integrated at 7a0af03. The 100-test directory and platform run passed. Checked seven rows, compact layout, allowed keyboard navigation, denied direct URL and Bokmål at 768 px in the dark theme.
