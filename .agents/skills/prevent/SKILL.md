---
name: prevent
description: Turn a repeated mistake into something the repo catches by itself. Use when the user types /prevent, or corrects the same kind of mistake a second time.
---

# Prevent a repeated mistake

The goal is that the next person or agent cannot make the mistake, even without reading the instructions.

## 1. Find the pattern

With an example from the user, look for others in the code, fix commits, reverts and review comments. Without one, look through recent history for mistakes that happened at least twice. Handle the most frequent or costly first.

One occurrence is a bug: fix it and stop, unless it affects money, access or data.

## 2. Use the strongest fix that is worth its cost

1. **Remove the choice.** One shared component, helper or source of truth, with the old way deleted.
2. **Types.** The wrong value does not compile.
3. **Lint or a script.** Add rules to `eslint.config.js`, or follow `scripts/check-vercel-functions.mjs`. The message must say what to use instead.
4. **A test** of the behavior.
5. **A line in `AGENTS.md`**, only for judgment that nothing above can check.

When the pattern is already common, fail only on new cases. Do not silence new findings in `eslint-suppressions.json`.

## 3. Prove it

Put the real past mistake back, watch the check fail, then remove it and watch the check pass. Confirm that valid code nearby still passes. Make sure the check runs in `npm run verify`, so it also runs in CI.

If `AGENTS.md` already had a rule for this, shorten or remove it once the check covers it.

## Reply

The mistake, where it happened, what now catches it, and the failing and passing result. Say why a stronger fix was not worth it if you chose a weaker one.
