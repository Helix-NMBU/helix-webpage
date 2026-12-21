# Get started research

## What the sources support

- Apple recommends a short, optional introduction after launch. Let people explore safely, explain controls in context and keep the tutorial available after dismissal without prompting again. [Apple Human Interface Guidelines, Onboarding](https://developer.apple.com/design/human-interface-guidelines/onboarding?changes=_7)
- Microsoft recommends explaining the outcome of an important control in a few words. A tour should avoid asking someone to use an inactive control. [Business Central, Teaching tips and in-app tours](https://learn.microsoft.com/en-us/dynamics365/business-central/dev-itpro/administration/onboarding-teaching-tips-tours)
- VS Code gives each walkthrough step an ID and can record completion when the user visits a view. Completed steps persist until the user clears them. [VS Code, Walkthroughs and completion events](https://code.visualstudio.com/api/references/contribution-points#contributes.walkthroughs)
- W3C recommends showing completed, current and remaining steps. A heading with the current position and total helps users regain their place. [WAI, Make each step clear](https://www.w3.org/WAI/WCAG2/supplemental/patterns/o1p04-clear-steps/) and [WAI, Indicating progress](https://www.w3.org/WAI/tutorials/forms/multi-page/#indicating-progress)
- A modal makes the rest of the page inert. Keep focus inside it, support Escape and return focus to its trigger or a logical next control after closing. [WAI, Modal dialog pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/)
- Ordinary text and actions should fit a 320 CSS pixel viewport without horizontal scrolling. Floating elements must leave the focused control at least partially visible. [WCAG 2.2, Reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html) and [Focus not obscured](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html)

## Application to Helix

[Features](../../../src/features/MemberPlatform/feature-toggles.ts) defines Calendar, Inbox and Report a bug. The [sidebar](../../../src/libs/components/app-sidebar.tsx) also checks membership, workspace data and permissions for individual destinations. [Member access](../../../src/features/MemberPlatform/MemberFeatureAccess.tsx) distinguishes loading, ready and unavailable states.

Recommendations for this workspace follow from those constraints.

- Offer the introduction once after member access resolves. Preserve an incoming link when the member skips or finishes. Keep Get started available above User Guide for resuming and replay.
- Give each step a plain-language goal, the precise location of a control and a safe action. For instance, explain where My tasks lists assigned work without requiring a status change. Keep detailed instructions in User Guide.
- Build the visible steps from the same checks as navigation. Omit disabled references, links and counts. Save completed IDs per member separately from first-run dismissal. If a step disappears, keep the remaining progress and move to an available step. Re-enabling a feature should never reopen the introduction automatically.
- Show position and completion in text. On small screens, let actions wrap and explain how to open navigation. If the tour opens a live page for exploration, close any modal first. Verify keyboard navigation, focus after dismissal, a narrow viewport and a toggle change during an unfinished tour.
