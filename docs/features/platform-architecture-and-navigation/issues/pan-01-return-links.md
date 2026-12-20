# PAN-01 · Preserve member destinations across sign-in

[Platform architecture and navigation, revision 1](../spec.md) · F-01, F-02, F-10

## Behavior

Use the same safe destination rules in router state and the Google callback. Cover the four proposed module URLs in the matcher before their pages land. Keep each mounted route responsible for checking access.

## Acceptance criteria

- [ ] A signed-out visit to an allowed deep link returns to the same path, query and fragment through either sign-in flow. Legacy destinations still resolve.
- [ ] External, malformed or unrecognized targets return home. A disabled or unauthorized destination cannot reveal protected content, including on Back.
- [ ] Capture the existing allowed and denied results for the role matrix in the spec. Keep the same server checks when pages move.

## Blocked by

None

## Shared contracts and change areas

Coordinate route patterns with PAN-04 and PAN-05. Check `MemberCV/session.ts`, `MemberCV/repository.ts`, `ProjectManagement/routes.ts`, `Finance/routes.ts` and the mounted member router.

## Verification

Exercise both sign-in paths in `session.test.ts`, `repository.test.ts` and member routing tests. Include nested team pages, task detail, vehicle systems, enabled and disabled Calendar and Inbox, Finance reviews, funding applications, encoded external targets and unknown paths. Test direct denied reads with existing handler fixtures. Use a local callback fixture without live Google writes. Apply the parent verification matrix to changed behavior. Record results and integration evidence here and on the Linear issue.

## Status

Published as [HELIX-105](https://linear.app/helixnmbu/issue/HELIX-105/pan-01-preserve-member-destinations-across-sign-in) under HELIX-104. Ready to start once delivery is authorized.
