import { expect, test } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";

test.beforeEach(async ({ page, baseURL }) => {
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== baseURL) return route.abort();
    if (url.pathname === "/api/auth/get-session") return route.fulfill({ json: null });
    if (url.pathname.startsWith("/api/")) return route.abort();
    return route.continue();
  });
});

test("members can search projects and recover from empty results", async ({ page }) => {
  await page.goto("/projects");
  const rows = page.getByRole("table", { name: "Projects list" }).getByRole("row");
  await expect(rows.nth(1)).toBeVisible();
  const search = page.getByRole("textbox", { name: "Find projects" });
  await search.fill("no-results-2718");
  await expect(page.getByText("No projects to show.")).toBeVisible();
  await search.clear();
  await expect(rows.nth(1)).toBeVisible();
});

test("grouped projects share a header and count each project once across layouts", async ({ page }) => {
  await page.goto("/projects?group=department");
  const projects = page.getByRole("region", { name: "Projects", exact: true });
  const search = projects.getByRole("textbox", { name: "Find projects" });
  await search.fill("Chassis & assembly");
  await expect(projects.getByRole("columnheader", { name: "Name" })).toHaveCount(1);
  const links = projects.getByRole("link", { name: "Chassis & assembly", exact: true });
  await expect(links).toHaveCount(2);
  await projects.getByTitle("Chassis ready for assembly").first().hover();
  await expect(projects.getByText("1 project in current view", { exact: true })).toBeVisible();
  await projects.getByRole("button", { name: "Timeline", exact: true }).click();
  await expect(projects.getByRole("region", { name: "Project timeline calendar" })).toBeVisible();
  await expect(search).toHaveValue("Chassis & assembly");
  await projects.getByRole("button", { name: "List", exact: true }).click();
  await expect(links).toHaveCount(2);
  await links.first().press("Enter");
  await expect(page).toHaveURL(/\/projects\/[^/?]+/);
});

test("the timeline scrolls inside a short member window", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 480 });
  await page.goto("/projects?view=timeline");
  const calendar = page.getByRole("region", { name: "Project timeline calendar" });
  await expect(calendar).toBeInViewport({ ratio: 1 });
  await expect.poll(() => calendar.evaluate(element => element.scrollHeight > element.clientHeight)).toBe(true);
});

test("Bokmål project search works in dark mode", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("helix-member-language-v1:alex@example.invalid", "nb");
    localStorage.setItem("helix-member-theme", "dark");
  });
  await page.goto("/projects");
  await page.getByRole("textbox", { name: "Finn prosjekter" }).fill("no-results-2718");
  await expect(page.getByText("Ingen prosjekter å vise.")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-member-theme", "dark");
});

test("member viewport gate preserves an open project draft", async ({ page }) => {
  await page.goto("/projects");
  await page.getByRole("button", { name: "+ New project" }).click();
  const draft = page.getByRole("textbox", { name: "Project name" });
  await draft.fill("Rear suspension");
  await page.setViewportSize({ width: 767, height: 780 });
  await expect(page.getByRole("heading", { name: "Increase your window size" })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.setViewportSize({ width: 768, height: 780 });
  await expect(draft).toHaveValue("Rear suspension");
  await draft.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("partner sign-in remains accessible on a phone without a member session", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/sponsor");
  await expect(page.getByRole("heading", { name: "Partner portal" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Email" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const result = await new AxeBuilder({ page }).include(".partner-login-form")
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(result.violations).toEqual([]);
});

test("directory view settings have a named icon, a tooltip and keyboard focus recovery", async ({ page }) => {
  await page.goto("/companies");
  const settings = page.getByRole("button", { name: "View settings" });
  await expect(settings.locator('svg[aria-hidden="true"]')).toBeVisible();
  await expect(settings).toHaveText("");
  await settings.hover();
  await expect(page.getByRole("tooltip")).toHaveText("View settings");
  await page.mouse.move(0, 0);
  await settings.focus();
  await expect(page.getByRole("tooltip")).toHaveText("View settings");
  await settings.press("Enter");
  await expect(page.getByRole("menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(settings).toBeFocused();
});
