# PAN-07 · Update the User Guide and verify the complete navigation

[Platform architecture and navigation, revision 1](../spec.md) · F-01, F-02, F-03, F-04, F-05, F-06, F-07, F-08, F-09, F-10, F-11

## Behavior

Update the in-app instructions for the revised navigation. Verify the complete flow across the integrated ticket changes. Record evidence, remaining baseline findings and release instructions in the feature documents.

## Acceptance criteria

- [x] English and Bokmål articles match visible navigation, show permitted links only and preserve valid topic anchors. Remove obsolete guidance for reordering spaces and point favorite users to Members.
- [x] A browser walkthrough covers all role and data examples in the parent. Include direct sign-in returns, restricted APIs, task edits, cross-view counts, budget ownership and access revocation.
- [x] Provide reproducible preflight, configuration and rollback steps, a per-requirement evidence index and the actual local and PR check results. Any unrun external step is explicitly pending.

## Blocked by

PAN-01, PAN-06

## Shared contracts and change areas

Own `MemberPlatform/guide-articles.ts`, `guide-access.ts`, the user-guide tests, integrated browser cases and handoff evidence. Use the current guide catalog and avoid duplicating individual ticket test coverage.

## Verification

Run the integrated checks from the spec. Use `tests/browser/member-help.pw.ts` for search, links and feedback with a draft open. Exercise both languages and themes, a narrow window and the viewport gate. Reconcile before and after fixture snapshots. Check all native blockers and the latest base before requesting review. Apply the parent verification matrix to changed behavior. Record results and integration evidence here and on the Linear issue.

## Status

[HELIX-111](https://linear.app/helixnmbu/issue/HELIX-111/pan-07-update-the-user-guide-and-verify-the-complete-navigation) was verified on the feature branch. Worker `0c08cbe` integrated at `3bbf647`. All 199 integrated tests and six Chromium guide scenarios passed, including English and Bokmål, restricted topics, valid anchors, dark mode, empty search and draft recovery at 767 to 768 px. The 11 requirements, role walkthrough, S27 fixture totals and PostgreSQL 17 and UI rollback rehearsals are in verification.md. The module header fix at `800fccf` passed four browser scenarios and 182 tests. Both Linear prerequisites are Done. See the subsequent review and verification below.

## Guide verification

- English and Bokmål keep the existing topic anchors, including `#sidebar`, `#departments`, `#department-settings` and `#department-budget`. The new `#production-work` and `#business-work` topics use the sidebar’s current-season project checks. Each topic’s destination links inherit its visibility.
- `user-guide.test.ts`, `sidebar-destination.test.ts` and `MemberPlatform.test.tsx` passed all 199 checks. Coverage includes direct lookup and search after a grant or season change, a project shared by both modules, and independent permissions for the vehicle catalogue, directory, agreements, recruitment and Finance.
- All six `tests/browser/member-help.pw.ts` Chromium cases passed using the dedicated loopback server on port 5317. A restricted account opened Projects and filtered Members to Favorites, recovered from a denied topic and an empty search, and retained a feedback draft across the 767 to 768 px width change. A separate account saw its permitted specialist links. The suite blocked all external and API requests.
- Reviewed the light English Business article and dark Bokmål Members article at 768 px height. Automated accessibility checks covered the guide index and language article in both themes. Application and browser TypeScript checks and the configured lint command passed.

The guide checks do not exercise hosted services, live configuration, deployment or rollback. Release verification and the full role matrix are tracked with the integrated changes.

## Independent review and repair

The full feature was independently reviewed against `2b31c94`. Three reviewers checked the repairs through `7c8b078`, including the profile draft follow-up. See review.md, verification.md and delivery.md for coverage, test reruns and release steps. See [the delivery log](../delivery.md) for the combined checks.
