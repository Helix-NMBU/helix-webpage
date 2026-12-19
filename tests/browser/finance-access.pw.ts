import { expect, test } from "@playwright/test";

test("switching from Finance to a project member removes financial controls", async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto("/finance?memberRole=platform_tester&testData=full");
  await expect(page.getByRole("button", { name: "Register income" })).toBeVisible();
  await page.goto("/finance/budgets?memberRole=project_member");
  await expect(page).not.toHaveURL(/\/finance/);
  await expect(page.getByRole("link", { name: "Income & Spend" })).toHaveCount(0);
  await page.goto("/finance");
  await expect(page).not.toHaveURL(/\/finance/);
  await expect(page.getByRole("button", { name: "Update balance" })).toHaveCount(0);
});
