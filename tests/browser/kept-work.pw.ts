import { expect, test } from "@playwright/test";
import { returningMember } from "./returning-member";

test.beforeEach(async ({ page, baseURL }) => {
  test.setTimeout(90_000);
  await returningMember(page);
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== baseURL) return route.abort();
    if (url.pathname === "/api/auth/get-session") return route.fulfill({ json: null });
    if (url.pathname.startsWith("/api/")) return route.abort();
    return route.continue();
  });
});

test("an unsent task survives Escape and changing page, and Cancel discards it", async ({ page }) => {
  await page.goto("/tasks?memberRole=platform_tester&testData=full");
  const opener = page.getByRole("button", { name: "New task", exact: true });
  const title = page.getByLabel("Task title", { exact: true });
  await opener.press("Enter");
  await title.fill("Order brake discs");
  await page.keyboard.press("Escape");
  await expect(title).toHaveCount(0);
  await expect(opener).toBeFocused();
  await page.locator(".member-sidebar").getByText("Home", { exact: true }).click();
  await expect(opener).toHaveCount(0);
  await page.goBack();
  await opener.press("Enter");
  await expect(title).toHaveValue("Order brake discs");
  await page.getByRole("button", { name: "Cancel", exact: true }).press("Enter");
  await opener.press("Enter");
  await expect(title).toHaveValue("");
});

test("an unsent email survives Escape and can be discarded", async ({ page }) => {
  await page.goto("/mail?memberRole=platform_tester&testData=full");
  const opener = page.getByRole("button", { name: "New message", exact: true });
  const body = page.getByRole("textbox", { name: "Message", exact: true });
  await opener.press("Enter");
  await body.fill("A long message to a sponsor");
  await page.keyboard.press("Escape");
  await expect(body).toHaveCount(0);
  await opener.press("Enter");
  await expect(body).toHaveValue("A long message to a sponsor");
  await page.getByRole("button", { name: "Discard draft", exact: true }).press("Enter");
  await expect(body).toHaveCount(0);
  await opener.press("Enter");
  await expect(body).toHaveValue("");
});

test("applications keep their search and season after leaving the page", async ({ page }) => {
  await page.goto("/recruiting/applications?memberRole=platform_tester&testData=full");
  const search = page.getByLabel("Search applications", { exact: true });
  const all = page.getByRole("button", { name: "All applications", exact: true });
  await all.click();
  await search.fill("rObIn");
  await page.locator(".member-sidebar").getByText("Positions", { exact: true }).click();
  await expect(page.getByLabel("Search positions", { exact: true })).toHaveValue("");
  await page.locator(".member-sidebar").getByText("Applications", { exact: true }).click();
  await expect(search).toHaveValue("rObIn");
  await expect(all).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: /Robin Example/ })).toBeVisible();
  // The casing is unlike any fixture, so a match could only be the search itself.
  expect(page.url()).not.toContain("rObIn");
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).not.toContain("rObIn");
});
