---
name: verify
description: Prove that a change works in the running member platform, with screenshots and relevant checks. Use after changing anything a member can see or do, before saying it is done, and when asked to verify, check or show a change.
---

# Verify a change

Finish with evidence that the requested behavior works, not only that the code compiles.

## 1. State what must be true

Write one to three observable outcomes before testing. Include who must not see or do it when access is involved. Example: "Finance can find a purchase by supplier. A project member opening the same address is sent away."

## 2. Run the quick checks

```bash
npm run verify:quick
```

It runs types, lint and the unit tests affected since `origin/main`. Fix failures caused by the change. Report failures that were already there instead of hiding them.

Do not silence a new lint error by adding it to `eslint-suppressions.json`. That file only records findings that predate TypeScript linting.

## 3. Drive the real screen

Find the area in [features.md](features.md), then open it:

```bash
npm run verify:screen -- --path /finance/purchases
```

Each run starts its own server on a free port and a fresh browser, then closes both. It blocks live services and uses synthetic data, so it is safe beside a running dev server.

| Option | Use |
|---|---|
| `--role` | `tester` (default) has every feature and full data. `member` is restricted. `admin` is the plain local account. |
| `--steps file.mjs` | Actions and assertions to run after the screen opens. |
| `--lang nb` | Check Bokmål. |
| `--size 390x844` | Check a phone, or `768x1024` for a tablet. |
| `--name` | Name the evidence folder, to keep a before and an after. |

Opening a page is enough only for static content. For behavior, write a steps module in a temporary folder and do what the member would do:

```js
export default async ({ page, shot, expect, open }) => {
  await page.getByRole("textbox", { name: "Search purchases" }).fill("Competition registration and insurance");
  await expect(page.getByRole("table", { name: "Purchases" }).locator("tbody tr")).toHaveCount(1);
  await shot("one result");
  await open("/finance/purchases", "member"); // the same address as another role
  await expect(page).not.toHaveURL(/\/finance/);
};
```

- Find controls by role and label. `outline.yml` in the evidence folder lists the labels on the final screen.
- Use the real controls. Do not write to browser storage to reach the result being tested.
- When something is saved, reload and assert that it is still there.
- For a changed interaction, test the keyboard and where focus goes after closing.
- For a bug, reproduce it before the fix and run the same steps afterwards.

## 4. Look at the evidence

Open the screenshots in `test-results/verify/<name>/`. A PASS means the page did not crash and your assertions held. It does not mean that the layout is right. Check for clipped text, wrong data, leftover loading states and unexpected redirects. Read any console errors in `result.json`.

## 5. Run the matching browser tests

```bash
npm run verify:ui -- tests/browser/purchases.pw.ts
```

When other browser tests are running, set a different port: `HELIX_UI_PORT=54200 npm run verify:ui -- <file>`. Add or extend a browser test when the change is behavior that should not break again.

CI runs the full suites. Run `npm run verify` locally for changes to finance, access, migrations, email or shared code.

## 6. Report

Keep it short: each outcome with how it was shown, the screenshots, the checks that ran and their result, and anything not verified. If an outcome was not shown, say so.

## Limits

This uses local adapters and synthetic data. It does not prove API handlers, SQL, permissions on the server, Google sign-in, Drive or email. Cover those with tests in `test/`, and name what remains. Partner-facing portal screens are not covered by this command.
