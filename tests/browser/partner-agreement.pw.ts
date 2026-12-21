import { expect, test } from "@playwright/test";

test("a won sponsor agreement exposes its contribution and linked work", async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto("/partner-deals?memberRole=platform_tester&testData=full");
  const agreement = page.getByRole("link", { name: /View agreement for Atlas mobility/ });
  const directory = page.locator(".people-directory");
  const search = directory.getByRole("textbox", { name: "Search agreements" });
  await expect(directory.getByRole("heading", { name: "Agreements", exact: true })).toBeVisible();
  await search.fill("no matching agreement");
  await expect(directory.getByText("No agreements match your search.")).toBeVisible();
  await search.fill("atlas");
  await expect(directory.locator(".people-directory-heading")).toHaveText("Agreements1");
  await agreement.press("Enter");
  await expect(page.getByRole("heading", { name: "Atlas mobility" })).toBeVisible();
  await page.getByRole("tab", { name: "Contributions" }).click();
  await expect(page.getByRole("tabpanel")).toContainText(/165\s?000/);
  await page.getByRole("tab", { name: "Tasks" }).click();
  await expect(page.getByRole("tabpanel")).toContainText(/invoice/i);
  await page.goBack();
  await expect(agreement).toBeFocused();
  await expect(search).toHaveValue("atlas");
  await agreement.click();
  const back = page.getByRole("button", { name: "Back to agreements" });
  await expect(back).toBeFocused();
  await back.press("Enter");
  await expect(agreement).toBeFocused();
  await expect(search).toHaveValue("atlas");
});
