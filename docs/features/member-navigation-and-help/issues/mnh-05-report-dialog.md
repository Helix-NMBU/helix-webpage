# MNH-05 · Submit bugs and requests from the current page

Parent: [Member navigation, help and directories](../spec.md) (member-navigation-and-help, revision 1)
Requirements: F-07, F-08, F-09, F-10
Blocked by: MNH-04

## What to build

Replace the Support mail link with Report a bug. Use the shared dialog, form controls and notifications and the receipt contract from MNH-04.

## Acceptance criteria

- [x] Offer both report types, title and description, type-specific prompts, recipient and creator disclosure, input limits and accessible validation. Do not gather page contents or attachments.
- [x] Opening, cancelling, escaping or completing preserves the current route and underlying work. Return focus to the opener. Respect the viewport gate during resize.
- [x] Disable repeat submission. Confirm only on receipt. Preserve input and reuse the submission key on uncertain retry. A missing destination offers recovery without redirect. No restricted task link.

## Shared contracts and change areas

AppSidebar, member feedback feature, MemberNotifications, platform-copy and MemberPlatform.test.tsx. Coordinate footer and translation edits with MNH-01 and MNH-06. Use the same typed action and loopback fixture as MNH-04. Recheck paths on the integration base.

## Verification

Run mounted dialog tests with deferred responses, errors and retry. In the local browser submit each type from a nonrecipient account, switch to an authorized viewer and verify one persisted task per submission in Backlog. Test triage, keyboard, pointer, both locales, both themes and resize with a draft. Follow the parent verification matrix and record evidence before closing.

## Status

Approved revision 1. [HELIX-102](https://linear.app/helixnmbu/issue/HELIX-102/mnh-05-submit-bugs-and-requests-from-the-current-page). All dependencies verified.

Closed on integration. 01b350b integrated at 25da4e3. The 89-test run passed. In Chromium, submissions from Members and Home produced single Backlog tasks after reload. Verified both types, access denial, keyboard focus, receipt, triage and Bokmål at 768 px.

48323ad integrated at 6467a25. Tested the 15-second deadline, restored dismissal, retry focus, retained submission and suppressed referrer.
