---
name: ship
description: Turn finished work into a reviewed, proven pull request without merging it. Use only when the user types /ship or asks to open, publish or prepare a PR.
---

# Ship

Asking for this authorizes a push and a PR. It does not authorize a merge, a release, a production migration or turning on auto-merge.

## 1. Check the scope

Read `git status` and the whole diff against `origin/main`.

- One outcome only. Move unrelated work out, and never include files you did not mean to change.
- No secrets, `.env` files, debugging code or temporary files.
- If another branch must merge first, say so in the PR.

## 2. Update and check

Fetch and rebase on `origin/main`. If the branch is shared or already reviewed, merge `main` in instead of rewriting its history.

Run `npm run verify`, plus the matching browser tests. Run the slow parts separately if the machine is short on memory: tests can time out when they compete with a build. Rerun a timed-out file alone before calling it a real failure or a passing one.

## 3. Review the diff

Read it as a reviewer who did not write it. Look for wrong behavior, missing server-side access checks, lost drafts, unhandled failures, untranslated text and code that repeats an existing helper. Use the [impact skill](../impact/SKILL.md) for money, access, migrations, email or shared code.

Fix what you find, and rerun the checks that the fix affects.

## 4. Prove the result

Use the [verify skill](../verify/SKILL.md) on the final code. Evidence from before the last change does not count.

## 5. Open the PR

Commit in small steps that each make sense alone. Title it `type(scope): what changed`, in words a member would recognize when the change is visible. Keep the body short:

- **Why:** the problem and who had it.
- **What changed:** behavior first, then anything a reviewer would not expect.
- **Risk:** what could break and why it should not. Name migrations, new environment variables and rollout steps.
- **Checks:** what ran, the result, and what was not verified.

Never describe a check as passed unless it ran on this code.

## 6. Hand back

Give the link, the result in one or two sentences, and what the user should look at most closely. Say which checks are still running. If CI fails, read the log and fix the cause. Rerun without a change only when the log shows an unrelated failure, and say that you did.
