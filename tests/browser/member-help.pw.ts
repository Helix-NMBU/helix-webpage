import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page, baseURL }) => {
  // Only the dedicated loopback fixture may handle reports. Block API and external requests.
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== baseURL || url.pathname.startsWith("/api/")) return route.abort();
    return route.continue();
  });
});

test("members can recover a guide search and submit feedback without losing their place", async ({ page }) => {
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
  await page.setViewportSize({ width: 767, height: 768 });
  await expect(page.locator("#member-screen-title")).toBeVisible();
  await expect(dialog).toBeHidden();
  await page.setViewportSize({ width: 768, height: 768 });
  await expect(dialog.getByLabel("Title", { exact: true })).toHaveValue("A missing label");
  await expect(dialog.getByLabel("Description", { exact: true })).toHaveValue("The field needs a label.");
  await submit.click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("Report submitted", { exact: true })).toHaveCount(0);
  await expect(page).toHaveURL(/\/user-guide#language$/);
});

for (const theme of ["light", "dark"] as const) {
  test(`guide index and article meet accessibility checks in ${theme} mode`, async ({ page }) => {
    await page.addInitScript((theme) => {
      localStorage.setItem("helix-member-theme", theme);
      localStorage.setItem("helix-member-language-v1:alex@example.invalid", theme === "dark" ? "nb" : "en");
    }, theme);
    await page.goto("/user-guide?memberRole=project_member");
    await expect(page.locator("html")).toHaveAttribute("data-member-theme", theme);
    const link = page.locator('a[href="/user-guide#language"]');
    await expect(link).toBeVisible();

    async function checkAccessibility(selector: string) {
      await expect(page.locator(selector)).toBeVisible();
      const result = await new AxeBuilder({ page }).include(selector)
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
      expect(result.violations).toEqual([]);
    }

    await checkAccessibility("main section > nav");
    await link.press("Enter");
    const title = theme === "dark" ? "Bytt språk i arbeidsområdet" : "Change the workspace language";
    await expect(page.getByRole("article").getByRole("heading", { name: title })).toBeVisible();
    await checkAccessibility("article");
  });
}

for (const language of ["en", "nb"] as const) {
  test(`guide links follow module permissions and preserve older topics in ${language}`, async ({ page }) => {
    const nb = language === "nb";
    await page.addInitScript(language => {
      localStorage.setItem("helix-member-language-v1:alex@example.invalid", language);
    }, language);
    await page.setViewportSize({ width: 900, height: 768 });
    await page.goto("/user-guide?memberRole=project_member");
    const search = page.getByRole("searchbox", { name: nb ? "Søk i brukerveiledningen" : "Search the guide" });
    await search.fill(nb ? "produksjon oppgaver" : "production tasks");
    await page.locator('a[href="/user-guide#production-work"]').press("Enter");
    const guide = page.getByRole("article");
    await expect(guide.getByRole("heading", { level: 1 })).toBeFocused();
    await expect(guide.getByRole("link", { name: nb ? "Tekniske oppgaver" : "Engineering tasks" })).toHaveAttribute("href", "/production/tasks");
    await guide.locator('a[href="/projects?area=production"]').click();
    await expect(page).toHaveURL(/\/projects\?area=production$/);
    await expect(page.getByRole("link", { name: "Chassis & assembly", exact: true })).toBeVisible();
    await page.goBack();
    await expect(guide.getByRole("heading", { level: 1 })).toContainText(nb ? "Teknisk" : "Engineering");

    await page.goto("/user-guide#business-work");
    await expect(guide.locator('a[href="/business/tasks"]')).toBeVisible();
    await expect(guide.locator('a[href="/sponsor-pipeline"]')).toHaveCount(0);
    await page.goto("/user-guide#pipeline");
    await expect(guide.getByRole("heading", { level: 1 })).toHaveText(nb ? "Dette emnet er ikke tilgjengelig." : "This topic is unavailable.");
    await expect(guide.getByRole("link")).toHaveCount(0);
    await page.getByRole("link", { name: nb ? "Alle emner" : "All topics" }).click();
    await expect(page.locator('a[href="/user-guide#business-work"]')).toBeVisible();
    for (const topic of ["pipeline", "directory", "agreements", "vehicles", "recruiting", "membership"]) {
      await expect(page.locator(`a[href="/user-guide#${topic}"]`)).toHaveCount(0);
    }
    await search.fill("Pipeline");
    await expect(page.getByText(nb ? "Ingen emner passer til søket." : "No matching topics.")).toBeVisible();
    await page.getByRole("button", { name: nb ? "Tøm søket" : "Clear search" }).press("Enter");
    await expect(search).toBeFocused();

    await page.goto("/user-guide#departments");
    await expect(guide.getByRole("link", { name: nb ? "Avdelinger" : "Departments", exact: true })).toHaveAttribute("href", "/departments");
    await page.goto("/user-guide#members");
    await guide.getByRole("link", { name: nb ? "Favoritter" : "Favorites" }).press("Enter");
    await expect(page.getByRole("button", { name: nb ? "Favoritter" : "Favorites", exact: true })).toHaveAttribute("aria-pressed", "true");
  });
}

test("the same guide grants specialist links to an authorized account", async ({ page }) => {
  await page.goto("/user-guide?memberRole=platform_tester#pipeline");
  const guide = page.getByRole("article");
  await expect(guide.getByRole("link", { name: "Pipeline" })).toHaveAttribute("href", "/sponsor-pipeline");
  await expect(guide).toContainText("Grants");
  await page.goto("/user-guide#vehicles");
  await expect(guide.getByRole("link", { name: "Vehicle systems" })).toHaveAttribute("href", "/departments/management/vehicle-systems");
  await page.goto("/user-guide#agreements");
  await expect(guide.getByRole("link", { name: "Agreements" })).toHaveAttribute("href", "/partner-deals");
});
