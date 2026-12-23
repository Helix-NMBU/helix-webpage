import { test, expect } from "@playwright/test";

test("member directory actions show keyboard tooltips and return focus on Escape", async ({ page }) => {
  await page.goto("/members?search=Sam");
  const main = page.getByRole("main");
  for (const [name, role] of [
    ["Add filter", "menu"],
    ["Display options", "dialog"],
    ["Edit Sam Example", "dialog"],
  ] as const) {
    const trigger = main.getByRole("button", { name, exact: true });
    await trigger.focus();
    await expect(page.getByRole("tooltip", { name })).toBeVisible();
    await expect(trigger).not.toHaveAttribute("title", name);
    await trigger.press("Enter");
    await expect(page.getByRole(role)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
  }
});
