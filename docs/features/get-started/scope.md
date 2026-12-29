# Get started

Status is ready-for-prepare. The user also requested implementation in this chat.

A newly signed-in member needs to learn where to find work, teammates and help without changing shared records. The member shell already routes navigation through the editor guard. User Guide is a separate, searchable reference. See [research](research.md) and [the sidebar](../../../src/libs/components/app-sidebar.tsx).

## Confirmed behavior

- Offer the tour once to current and future members after sign-in. Put Get started immediately above User Guide until the member finishes. Finish removes the invitation, progress and entry. User Guide remains.
- Walk through real pages with highlighted controls, short explanations, progress, Back and Next. Respect the environment's Features settings.
- Stay within the member workspace. No public or partner onboarding, analytics, new grants or required changes to projects.

## Implementation choices and acceptance checks

- Offer a nonmodal introduction on the original destination. Let the member decline for now, start or resume from the sidebar. Save progress by verified member across sessions, independently of the season. Finishing remains final even when new areas become available. No reset or replay after completion.
- Use stable step IDs. Show the position and completed count among available steps. Remove disabled Calendar, Inbox and Report a bug steps, including their targets, as access changes. Only visit tasks and projects with project access and the bill of materials with build access. Hide the tour while access is unknown. If a step disappears, offer an available step without forcing a redirect.
- Show each step in a bubble that grows out of the highlighted control and points at it. The introduction, and any step away from its page, comes from Get started in the sidebar. The bubble never covers its control or traps keyboard focus, and it does not scale when reduced motion is requested.
- Use real controls on Home, My tasks, Projects, Bill of materials, Members and User Guide. Identify account settings and optional sidebar tools in place. Do not require connecting an app or opening mail. Preserve editor navigation checks. Let members explore, return to the step, or pause. Restore the original destination on Finish.
- Use the member theme, English and Bokmål. Keyboard users can reach each action. Keep the workspace usable at the existing 768 px minimum, without covering focused controls. Keep the existing phone gate.
- Test the first offer, persistence, disabled steps, access changes, completion and account isolation. A failed write must offer recovery and must not falsely show completion. Use local fixtures only on loopback. Test the additive preference migration in an isolated database. No live writes, publishing or deployment.

No open blocking questions. The user's decision to remove the completed entry supersedes the research suggestion to offer replay.
