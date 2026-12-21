import { expect, test } from "@playwright/test";

test("switching from Finance to a project member removes financial controls", async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto("/finance?memberRole=platform_tester&testData=full");
  await expect(page.getByRole("button", { name: "Register income" })).toBeVisible();
  const sidebar = page.locator('[data-sidebar="content"]');
  await expect(sidebar.locator('[aria-current="page"]')).toHaveText("Income & Spend");
  await expect(sidebar.getByRole("link", { name: "Budgets" })).toBeVisible();
  await expect(sidebar.getByRole("link", { name: "Purchases", exact: true })).toBeVisible();
  await page.goto("/finance/budgets?memberRole=project_member");
  await expect(page).not.toHaveURL(/\/finance/);
  await expect(page.getByRole("link", { name: "Income & Spend" })).toHaveCount(0);
  await expect(sidebar.getByRole("button", { name: "Finance", exact: true })).toHaveCount(0);
  await expect(sidebar.getByRole("button", { name: "Recruiting" })).toHaveCount(0);
  await sidebar.getByRole("button", { name: "Business & Marketing" }).click();
  await expect(sidebar.locator('[data-sidebar="menu-sub-button"]')).toHaveText(["Projects", "Tasks"]);
  await page.goto("/finance/purchases");
  await expect(page).not.toHaveURL(/\/finance/);
  await expect(page.getByRole("button", { name: "Register a purchase" })).toHaveCount(0);
  await page.goto("/finance");
  await expect(page).not.toHaveURL(/\/finance/);
  await expect(page.getByRole("button", { name: "Update balance" })).toHaveCount(0);
  await page.goto("/finance/purchases?memberRole=platform_tester");
  await expect(page.getByRole("button", { name: "Register a purchase" })).toBeVisible();
});
