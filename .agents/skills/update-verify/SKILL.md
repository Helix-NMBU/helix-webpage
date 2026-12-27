---
name: update-verify
description: Check that the verify skill and its feature map still match the app, and correct what has drifted.
disable-model-invocation: true
---

# Update verify

Keep the [verify skill](../verify/SKILL.md) and its [feature map](../verify/features.md) true. Change only those files, `scripts/verify-screen.mjs` and `scripts/verify-quick.mjs`. Do not change product code.

1. **Find candidates.** Compare the map with the routes, the sidebar and `tests/browser/`. Read what changed in `src` since the map was last edited:

   ```bash
   git log --oneline "$(git log -1 --format=%H -- .agents/skills/verify/features.md)"..HEAD -- src tests/browser
   ```

2. **Open every mapped path** as `tester` and as `member`. One steps module can visit them all in a single run by calling `open(path, role)`. Compare the main controls and the address where each role ends up.
3. **Run the example** in the verify skill exactly as written, and `npm run verify:quick`.
4. **Sort the differences:**
   - The map is wrong or incomplete: correct it.
   - The scripts cannot reach something that works: fix the script.
   - The app is broken, or a role sees something it should not: report it to the user. Never change the map to make it look intended.
5. **Repeat the corrected parts** to prove them.

## Reply

Say whether it was accurate, corrected or blocked. List the corrections, possible product problems, and any area that was not opened. Do not commit or open a PR unless asked.
