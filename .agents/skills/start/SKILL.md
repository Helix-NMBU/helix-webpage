---
name: start
description: Take a bug, feature, refactor or question from request to a proven result. Use when the user types /start or asks to begin a substantial piece of work in this repo.
---

# Start a piece of work

The user describes an outcome. You own everything between that and a result they can judge from evidence.

## 1. Agree on the outcome

Use the [clarify skill](../clarify/SKILL.md) in two or three sentences, then continue without waiting. Ask only when different answers would lead to different work and the code cannot settle it.

If the request holds several unrelated outcomes, name the split and begin with the first. One outcome per branch and PR.

## 2. Set up

- Read `AGENTS.md`, and `CONTEXT.md` for domain words such as "project lead" and "department budget".
- Continue on the current branch when it already belongs to this work. Otherwise leave it untouched and create a worktree from the latest `main`:

  ```bash
  git fetch origin
  git worktree add -b <type>/<short-name> ../helix-webpage-worktrees/<short-name> origin/main
  ```

  Follow "Branch names" in `AGENTS.md`. Run that from the main checkout, then `npm ci` in the new folder with the Node version in `.nvmrc`. Never put a worktree in a temporary folder.
- Branch from another open PR only when this work cannot function without it.

## 3. Choose the approach

**Bug.** Reproduce it first, with `npm run verify:screen` or a failing test. Narrow the cause with evidence, not guesses, and fix it where the wrong state begins. Run the same reproduction afterwards. Keep a test that fails without the fix when one is practical.

**Feature.** Find the closest existing feature and follow its patterns. Settle the data and who may see or change it before the interface. Build the smallest version that works end to end, prove it, then extend it. Add server checks for access; hiding a control is not a permission.

**Refactor.** Behavior must not change. Make sure tests cover the current behavior before moving code, and add them when they do not. Move in small steps, update every caller and delete the old path in the same change. Report bugs you find instead of fixing them silently.

**Performance.** Measure first, change one thing, and measure again the same way. Drop changes that do not help.

**Question.** Read and answer with file references. Do not change code.

## 4. Work

- Prefer the smallest change that fully solves the problem. Leave unrelated code alone.
- After two failed fixes, stop and test the assumption they shared.
- Use the [impact skill](../impact/SKILL.md) before finishing a change to money, access, migrations, email or code used by several features.
- When the user corrects something that has gone wrong before, use the [prevent skill](../prevent/SKILL.md).

## 5. Prove it

Use the [verify skill](../verify/SKILL.md). Work is not done while an outcome is unproven. Say plainly what could not be checked.

## 6. Hand back

Lead with what now works. Show the screenshots, then the checks and anything the user must decide. Stop before pushing. Suggest `/ship` when it is ready, unless the user already asked for a PR.
