# Member platform design

- Keep user-facing interfaces in English and use the existing shadcn/ui components and theme.
- In the member platform use shared temporary, rounded red error toasts with recovery actions where useful. Do not store messages, show success notices, add status banners or use status-only dialogs. Inbox is for mail.
- A board is another layout of the same records. Preserve scope, filters, ordering and editing permissions when changing layout. Use shared BoardTransfer behavior, stable workflow columns with counts, empty drop targets, independent scrolling, pointer and keyboard moves, and the same validation and persistence as inline changes. Never substitute milestones for tasks. Grouped lists use collapsible, keyboard-operable headings with counts.
- Never add environment labels or banners such as "demo preview", "local preview", "mockup", or "fictional local demo" to the product interface. Put development setup details in documentation and terminal output.
- Use icons only when they help navigation, convey useful status, or identify an icon-only control. Avoid decorative icons in headings and text buttons.
- Keep member views compact and quiet, like Linear and Attio. Sizes come from the density tokens in [member-theme.css](src/features/MemberPlatform/member-theme.css), so change them there and not per screen. Use one short label over a sentence, and leave out text that repeats what the page already shows.
- Edit text where it is shown. Put edit, remove and other actions for one record in a "…" menu with [MemberActionsMenu](src/features/MemberPlatform/MemberActionsMenu.tsx), with destructive actions last. Do not add a pencil or a row of buttons to a record. Older screens change when you work on them.
- In signed-in member views, prefer icon-only buttons when the action and its target are clear without a tooltip. Use sliders for view settings, refresh above a list and an X beside a draft attachment. Keep visible labels for selected values, distinct creation choices, form submissions, recovery and consequential decisions.
- Use [MemberIconButton](src/features/MemberPlatform/MemberIconButton.tsx) for these actions. Give it a specific English label and Bokmål translation, including the target on repeated rows. Preserve the hit area, focus, disabled state and keyboard behavior. Check the tooltip on hover and focus.
- Keep local test accounts and data restricted to the dedicated development mode on loopback. Production must continue to require real authentication and authorization.

## Reuse UI behavior

- Before adding or changing an interaction, look for an existing Helix implementation in `src/libs/components/ui` and related features. Reuse suitable shared shadcn components and Radix behavior first.
- When a shared control does not cover the interaction, use `node_modules/@ui-sdk/react/docs/llms.txt` to find the SDK's components and behaviors before writing custom keyboard navigation, focus, selection, dismissal, or drag and drop. Reuse the smallest component or behavior that fits. For custom composition, use the component authoring guidance in `node_modules/@ui-sdk/core/skills/ui-sdk/SKILL.md`.
- Use Helix components and theme tokens for presentation. Keep workflow rules and persistence in the feature. Verify the affected keyboard and pointer flows, including focus and dismissal where applicable.

## Branch names

- Name branches `<type>/<short-name>`, for example `feat/calendar-week-view`. Use the same type as the PR title: `feat`, `fix`, `docs`, `test`, `refactor`, `perf`, `style`, `build`, `ci` or `chore`.
- Write the short name in English as two to five lowercase words joined by hyphens. Describe the outcome. When there is a Linear issue, put its ID first: `feat/helix-148-phone-tasks`.
- Never use an agent, tool or person as the prefix, such as `codex/`, `claude/`, `copilot/`, `cursor/` or `t3/`. If a tool created the branch with such a name, rename it with `git branch -m` before the first push. Do not rename a branch that is already pushed.

## Local validation and delivery

- Use the [verify skill](.agents/skills/verify/SKILL.md) before calling a visible change done. It runs `npm run verify:quick`, opens the affected screen with `npm run verify:screen`, and shows the evidence.
- `eslint-suppressions.json` records findings that predate TypeScript linting. Fix new findings instead of adding them.
- Validate changes locally using an untracked `.env` or `.env.local` file. Hosted staging is no longer part of the delivery workflow.
- Keep Hobby deployments below Vercel's 12-function cap: target at most 11 functions and consolidate API entrypoints before adding another. `scripts/check-vercel-functions.mjs` enforces this budget against both source routes and generated deployment functions.
- Keep real people, partner deals and internal notes out of scripts, seeds, tests and docs. Run one-off imports from files outside the repository. `npm run check:secrets` blocks credentials in commits and CI, but it cannot recognize personal data.
- Use Neon for application data, authentication, and object storage. Do not add Supabase dependencies or import legacy Supabase records.
- Keep partner email OTP access separate from Google Workspace member authorization. A valid authentication session alone does not grant partner, recruiter, or administrator permissions.
- Run relevant checks and inspect changed interfaces locally before a production release. Publishing and deploying require the user's authorization.
