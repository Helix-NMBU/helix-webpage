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

test("task filter chips clear independently of layout and view settings", async ({ page }) => {
  await page.goto("/tasks?memberRole=platform_tester&testData=full");
  const settings = page.getByRole("button", { name: "Task filters and view", exact: true });
  await settings.hover();
  await expect(page.getByRole("tooltip", { name: "Task filters and view" })).toBeVisible();
  await settings.press("Enter");
  await page.locator("#personal-status").click();
  await page.getByRole("option", { name: "Blocked", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(settings).toBeFocused();
  const chip = page.getByRole("button", { name: "Remove Status filter" });
  await expect(chip).toHaveText("Status: Blocked");
  await page.getByRole("button", { name: "Board", exact: true }).click();
  await chip.press("Enter");
  await expect(chip).toHaveCount(0);
  await expect(settings).toBeFocused();
  expect(new URL(page.url()).searchParams.get("view")).toBe("board");

  await settings.click();
  await page.locator("#personal-status").click();
  await page.getByRole("option", { name: "Done", exact: true }).click();
  await page.getByRole("switch", { name: "Completed tasks" }).click();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "List", exact: true }).click();
  await expect(page.getByText("No matching tasks", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Clear filters", exact: true }).last().press("Enter");
  await expect(settings).toBeFocused();
  await expect(chip).toHaveCount(0);
  await expect(page.getByText("No matching tasks", { exact: true })).toHaveCount(0);

  await settings.click();
  await page.locator("#personal-status").click();
  await page.getByRole("option", { name: "Blocked", exact: true }).click();
  await page.getByRole("button", { name: "Reset view", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(chip).toBeVisible();
  const refresh = page.getByRole("button", { name: "Refresh tasks", exact: true });
  await refresh.focus();
  await expect(page.getByRole("tooltip", { name: "Refresh tasks" })).toBeVisible();
  await page.reload();
  await expect(chip).toBeVisible();
});

test("Home opens its request and funding review, and Finance confirmation survives focus", async ({ page }) => {
  await page.goto("/?memberRole=platform_tester&testData=full");
  const attention = page.getByRole("region", { name: "Needs your attention" });
  const request = attention.locator('a[href^="/partner-requests?request="]').first();
  const href = await request.getAttribute("href");
  await request.press("Enter");
  await expect(page).toHaveURL(href!);
  await expect(page.getByText("Select a request to view its conversation and progress.")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Conversation", exact: true })).toBeVisible();
  await page.goBack();
  const review = attention.locator('a[href^="/finance/sponsor-reviews?review="]').first();
  const reviewHref = await review.getAttribute("href");
  await review.click();
  await expect(page).toHaveURL(reviewHref!);
  const card = page.getByRole("region", { name: "Summit engineering · S27" });
  await expect(card).toBeFocused();
  const confirmation = card.getByRole("checkbox");
  await confirmation.press("Space");
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(confirmation).toBeChecked();
  await expect(card).toBeVisible();
  await card.getByRole("button", { name: "Approve separate funding" }).click();
  await expect(page.getByText("No reviews are waiting.")).toBeVisible();
  await page.reload();
  await expect(page.getByText("No reviews are waiting.")).toBeVisible();
});

test("Members remembers display choices through navigation and reload", async ({ page }) => {
  await page.goto("/members?memberRole=platform_tester&testData=full");
  await page.getByRole("button", { name: "Display options", exact: true }).click();
  await page.locator("#members-group").click();
  await page.getByRole("option", { name: "Department", exact: true }).click();
  await page.locator("#members-sort").click();
  await page.getByRole("option", { name: "Joined", exact: true }).click();
  await page.getByRole("button", { name: "Direction", exact: true }).click();
  await page.getByRole("group", { name: "Member display columns" }).getByRole("button", { name: "Department", exact: true }).click();
  await page.keyboard.press("Escape");
  await page.locator('[data-slot="sidebar"]').getByRole("link", { name: "Home", exact: true }).click();
  await page.locator('[data-slot="sidebar"]').getByRole("link", { name: "Members", exact: true }).click();
  await expect(page).toHaveURL(/group=department/);
  await page.reload();
  await expect(page.getByRole("columnheader", { name: "Department" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Joined" })).toHaveAttribute("aria-sort", "descending");
});

test("Members keeps display choices when the member returns before the next page appears", async ({ page }) => {
  await page.goto("/members?memberRole=platform_tester&testData=full");
  await page.getByRole("button", { name: "Order by Joined", exact: true }).click();
  const joined = page.getByRole("columnheader", { name: "Joined" });
  await expect(joined).toHaveAttribute("aria-sort", "ascending");
  const sidebar = page.locator('[data-slot="sidebar"]');
  const home = await sidebar.getByRole("link", { name: "Home", exact: true }).elementHandle();
  await sidebar.getByRole("link", { name: "Members", exact: true }).evaluate((members: HTMLElement, link) => {
    // Both clicks land before React can render Home.
    (link as HTMLElement).click();
    members.click();
  }, home);
  await expect(page).toHaveURL(/sort=joined/);
  await page.reload();
  await expect(joined).toHaveAttribute("aria-sort", "ascending");
});

test("search restores fresh results and updates after a company edit", async ({ page }) => {
  await page.goto("/companies?memberRole=platform_tester&testData=full");
  const search = page.getByRole("button", { name: "Search", exact: true });
  await search.click();
  const input = page.getByRole("dialog").getByRole("combobox");
  await input.fill("Summit engineering");
  const option = page.getByRole("option", { name: "Summit engineering", exact: true });
  await expect(option).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(search).toBeFocused();
  await search.click();
  await input.fill("Summit engineering");
  await expect(option).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Edit Company name for Summit engineering", exact: true }).click();
  const name = page.getByRole("textbox", { name: "Company name", exact: true });
  await name.fill("Summit engineering updated");
  await name.press("Enter");
  await search.click();
  await input.fill("Summit engineering updated");
  await expect(page.getByRole("option", { name: "Summit engineering updated", exact: true })).toBeVisible();
});

test("restricted members keep their work and cannot open request or Finance review links", async ({ page }) => {
  await page.goto("/tasks?memberRole=project_member");
  await expect(page.getByText("Ask your department lead or a project manager to create and assign tasks.")).toHaveCount(0);
  await expect(page.getByText("Select a status icon to update a task for all its assignees.")).toHaveCount(0);
  await page.goto("/partner-requests?request=unavailable");
  await expect(page).not.toHaveURL(/partner-requests/);
  await page.goto("/finance/sponsor-reviews?review=unavailable");
  await expect(page).not.toHaveURL(/sponsor-reviews/);
});

test("chat history stays quiet outside chats and remembers an explicit expansion", async ({ page }) => {
  await page.goto("/chats?memberRole=platform_tester");
  await page.getByLabel("Ask Helix").fill("Review priorities");
  await page.getByLabel("Ask Helix").press("Enter");
  await expect(page).toHaveURL(/\/chats\/[^/]+$/);
  const sidebar = page.locator('[data-slot="sidebar"]');
  const history = sidebar.getByRole("button", { name: "Toggle Chats" });
  await expect(history).toHaveAttribute("aria-expanded", "true");
  await sidebar.getByRole("link", { name: "Home", exact: true }).click();
  await expect(history).toHaveAttribute("aria-expanded", "false");
  await history.press("Enter");
  await sidebar.getByRole("link", { name: "Members", exact: true }).click();
  await expect(history).toHaveAttribute("aria-expanded", "true");
  await history.press("Space");
  await expect(history).toHaveAttribute("aria-expanded", "false");
});
