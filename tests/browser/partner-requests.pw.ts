import { expect, test } from "@playwright/test";

test("an administrator assigns, answers and completes a partner request", async ({ page }) => {
  await page.goto("/?memberRole=platform_tester&testData=full");
  const sidebar = page.locator('[data-slot="sidebar"]');
  await sidebar.getByRole("button", { name: "Business & Marketing" }).click();
  await sidebar.getByRole("link", { name: "Partner requests" }).click();
  await expect(page).toHaveURL(/\/partner-requests$/);

  await page.getByRole("button", { name: /Thesis on brake cooling/ }).click();
  await expect(page.getByText("Assign this request to yourself before replying or changing status.")).toBeVisible();
  await expect(page.getByLabel("Shared reply")).toHaveCount(0);
  await page.getByRole("button", { name: "Assign to me" }).press("Enter");
  await page.getByLabel("Shared reply").fill("Let us meet next week.");
  await page.getByRole("button", { name: "Refresh requests" }).click();
  await expect(page.getByLabel("Shared reply")).toHaveValue("Let us meet next week.");
  await page.getByRole("button", { name: "Send reply" }).click();
  await expect(page.getByRole("article").getByText("Let us meet next week.")).toBeVisible();
  await expect(page.getByLabel("Shared reply")).toHaveValue("");

  await page.getByLabel("Change status").click();
  await expect(page.getByRole("option", { name: "Completed" })).toHaveCount(0);
  await page.getByRole("option", { name: "Under review" }).click();
  await page.getByLabel("Change status").press("Enter");
  await page.getByRole("option", { name: "Completed" }).click();
  await expect(page.getByText("This request is closed.")).toBeVisible();
  await expect(page.getByLabel("Shared reply")).toHaveCount(0);
  await expect(page.getByText("Changed status to Completed")).toBeVisible();
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);

  await page.getByLabel("Status", { exact: true }).click();
  await page.getByRole("option", { name: "Completed" }).click();
  await expect(page.getByRole("button", { name: /Meet summer internship candidates/ })).toHaveCount(0);
});

test("partner requests fit a tablet in Bokmål", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto("/settings?memberRole=platform_tester&testData=full");
  await page.evaluate(() => localStorage.setItem("helix-member-language-v1:alex@example.invalid", "nb"));
  await page.goto("/partner-requests");
  await page.getByRole("button", { name: /Meet summer internship candidates/ }).click();
  await page.getByRole("button", { name: "Tildel til meg" }).click();
  await expect(page.getByLabel("Delt svar")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

test("a member without the grant cannot open partner requests", async ({ page }) => {
  await page.goto("/partner-requests?memberRole=project_member");
  await expect(page).not.toHaveURL(/partner-requests/);
  await expect(page.locator('a[href="/partner-requests"]')).toHaveCount(0);
});
