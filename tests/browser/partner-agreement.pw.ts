import { expect, test } from "@playwright/test";

test("a won sponsor agreement exposes its contribution and linked work", async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto("/partner-deals?memberRole=platform_tester&testData=full");
  const agreement = page.getByRole("link", { name: /View agreement for Atlas mobility/ });
  await agreement.press("Enter");
  await expect(page.getByRole("heading", { name: "Atlas mobility" })).toBeVisible();
  await page.getByRole("tab", { name: "Contributions" }).click();
  await expect(page.getByRole("tabpanel")).toContainText(/165\s?000/);
  await page.getByRole("tab", { name: "Tasks" }).click();
  await expect(page.getByRole("tabpanel")).toContainText(/invoice/i);
  await page.goBack();
  await expect(agreement).toBeVisible();
});
