import { expect, test } from "@playwright/test";

test("members can recover a guide search and submit feedback without losing their place", async ({ page }) => {
  // Only the dedicated loopback fixture may handle reports in this test.
  await page.route("**/api/**", route => route.abort());
  await page.goto("/user-guide?memberRole=project_member");
  const search = page.getByRole("searchbox", { name: "Search the guide" });
  await search.fill("no-results-2718");
  await expect(page.getByText("No matching topics.")).toBeVisible();
  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(search).toBeFocused();
  await search.fill("language");
  await page.getByRole("link", { name: /Change the workspace language/ }).click();
  await expect(page).toHaveURL(/\/user-guide#language$/);

  const report = page.getByRole("button", { name: "Report a bug" });
  await report.click();
  await page.keyboard.press("Escape");
  await expect(report).toBeFocused();
  await report.press("Enter");
  const dialog = page.getByRole("dialog");
  const submit = dialog.getByRole("button", { name: "Submit report" });
  await submit.click();
  await expect(dialog.getByText("Enter a title.")).toBeVisible();
  await dialog.getByLabel("Title", { exact: true }).fill("A missing label");
  await dialog.getByLabel("Description", { exact: true }).fill("The field needs a label.");
  await submit.click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("Report submitted", { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/user-guide#language$/);
});
