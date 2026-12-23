import { expect, test } from "@playwright/test";

test("a dated zero balance and the season totals survive navigation", async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto("/finance?memberRole=platform_tester&testData=full");
  const edit = page.getByRole("button", { name: "Update balance" });
  await edit.press("Enter");
  const amount = page.getByLabel("Combined balance (NOK)");
  await expect(amount).toBeFocused();
  await amount.fill("0.00");
  await page.getByLabel("As of date").fill("2026-10-05");
  await page.getByRole("button", { name: "Save balance" }).click();
  await expect(edit).toBeVisible();
  await expect(page.getByText(/As of 2026-10-05/)).toBeVisible();
  await page.goto("/season-overview");
  await expect(page.getByText("Manually entered · As of 5. Oct 2026")).toBeVisible();
  await expect(page.getByText("Bank balance", { exact: true }).locator("..").locator("..")).toContainText("NOK 0,00");
  await expect(page.getByRole("group", { name: "Income and Spend" }).getByRole("button", { name: /Sponsor cash received/ })).toHaveCount(11);
  const systems = page.getByRole("button", { name: "Management systems" });
  await systems.press("Enter");
  await expect(systems).toHaveAttribute("aria-expanded", "true");
  await systems.click();
  await expect(systems).toHaveAttribute("aria-expanded", "false");
});
