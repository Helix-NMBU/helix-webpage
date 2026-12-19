# MNH-06 · Open and search a bilingual User Guide

Parent: [Member navigation, help and directories](../spec.md) (member-navigation-and-help, revision 1)
Requirements: F-05, F-06, F-10
Blocked by: None

## What to build

Replace MemberDocumentation with a guarded /user-guide route and a reusable topic catalog. Deliver a complete Settings language walkthrough in both languages.

## Acceptance criteria

- [x] Find the article through the index or search, clear no results, open a stable direct link, reload, switch language and go Back. Missing or unavailable IDs return safely to the index.
- [x] The same catalog returns readable localized text, topic ID and canonical link without a DOM or model call. Filter search, direct articles and links by availability.
- [x] Use normal shell navigation and the unsaved editor guard. Preserve the separate CV language setting.

## Shared contracts and change areas

Mounted member router, shell title, AppSidebar, MemberDocumentation, MemberLanguage and platform-copy. Coordinate shared footer tests with MNH-01 and MNH-05. Provide the catalog contract to MNH-07. Recheck paths on the integration base.

## Verification

Run route, catalog and language tests including unknown ID, restricted topic, empty search and navigation cancellation. Use only the keyboard to find language Settings and follow the steps. Repeat in Bokmål, both themes and collapsed navigation. Follow the parent verification matrix and record evidence before closing.

## Status

Approved revision 1. [HELIX-101](https://linear.app/helixnmbu/issue/HELIX-101/mnh-06-open-and-search-a-bilingual-user-guide). No ticket prerequisites.

Closed on integration. b771e03 integrated at 68ba8dd. 82 tests passed. Verified search, reset, direct reload, Back, unavailable topics, language switching, themes and viewport gate in Chromium. MNH-07 completed the catalog.

da549a7 preserved direct topic links through sign-in. Tested both return paths and the signed-out browser flow.
