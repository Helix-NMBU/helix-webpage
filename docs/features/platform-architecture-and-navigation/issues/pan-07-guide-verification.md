# PAN-07 · Update the User Guide and verify the complete navigation

[Platform architecture and navigation, revision 1](../spec.md) · F-01, F-02, F-03, F-04, F-05, F-06, F-07, F-08, F-09, F-10, F-11

## Behavior

Update the in-app instructions for the revised navigation. Verify the complete flow across the integrated ticket changes. Record evidence, remaining baseline findings and release instructions in the feature documents.

## Acceptance criteria

- [ ] English and Bokmål articles match visible navigation, show permitted links only and preserve valid topic anchors. Remove obsolete guidance for reordering spaces and point favorite users to Members.
- [ ] A browser walkthrough covers all role and data examples in the parent. Include direct sign-in returns, restricted APIs, task edits, cross-view counts, budget ownership and access revocation.
- [ ] Provide reproducible preflight, configuration and rollback steps, a per-requirement evidence index and the actual local and PR check results. Any unrun external step is explicitly pending.

## Blocked by

PAN-01, PAN-06

## Shared contracts and change areas

Own `MemberPlatform/guide-articles.ts`, `guide-access.ts`, the user-guide tests, integrated browser cases and handoff evidence. Use the current guide catalog and avoid duplicating individual ticket test coverage.

## Verification

Run the integrated checks from the spec. Use `tests/browser/member-help.pw.ts` for search, links and feedback with a draft open. Exercise both languages and themes, a narrow window and the viewport gate. Reconcile before and after fixture snapshots. Check all native blockers and the latest base before requesting review. Apply the parent verification matrix to changed behavior. Record results and integration evidence here and on the Linear issue.

## Status

Published as [HELIX-111](https://linear.app/helixnmbu/issue/HELIX-111/pan-07-update-the-user-guide-and-verify-the-complete-navigation) under HELIX-104. Blocked pending integration of PAN-01 and PAN-06.
