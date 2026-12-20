import { expect, test } from "@playwright/test";

test("a missing project module leaves the sidebar usable and offers a keyboard reload", async ({ page }) => {
  test.setTimeout(90_000);
  const missing = "**/Workspace/ProjectDetailPage.tsx*";
  await page.route(missing, route => route.fulfill({ status: 404, body: "" }));
  await page.goto("/projects");
  const project = page.getByRole("link", { name: "Chassis & assembly", exact: true });
  await project.click();
  const reload = page.getByRole("button", { name: "Reload page", exact: true });
  await expect(reload).toBeVisible();
  await expect(page.locator('[data-sidebar="content"] [aria-current="page"]')).toHaveText("Projects");
  await page.locator('[data-sidebar="menu-button"][aria-label="Projects"]').click();
  await expect(project).toBeVisible();
  await project.click();
  await page.unroute(missing);
  await expect(page.getByRole("heading", { name: "Could not load this page" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(reload).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Chassis & assembly" })).toBeVisible();
});

test("a new build recovers on navigation, never on sidebar preload", async ({ page }) => {
  test.setTimeout(90_000);
  let documents = 0;
  let checks = 0;
  // Give the dev server's entry a versioned URL as it would have in a build.
  // Change it while the initial tab is open, then retire the old calendar file.
  await page.route("**/assets/index-*.js", route =>
    route.fulfill({ contentType: "application/javascript", body: 'import "/src/main.tsx"' }));
  await page.route("**/*", async route => {
    if (!route.request().isNavigationRequest()) return route.fallback();
    documents++;
    const response = await route.fetch();
    const body = (await response.text()).replace('src="/src/main.tsx"', `src="/assets/index-${documents}.js"`);
    await route.fulfill({ response, body });
  });
  await page.route("**/index.html", route => {
    checks++;
    return route.fulfill({ contentType: "text/html", body: '<script type="module" src="/assets/index-2.js"></script>' });
  });
  await page.route("**/MemberPlatform/CalendarPage.tsx*", route => documents === 1
    ? route.fulfill({ status: 404, body: "" })
    : route.continue());
  await page.goto("/projects");
  const calendar = page.locator('[data-sidebar="menu-button"][aria-label="Calendar"]');
  const preload = page.waitForResponse(response => response.url().includes("/CalendarPage.tsx") && response.status() === 404);
  await calendar.focus();
  await preload;
  await expect(page.getByRole("table", { name: "Projects list" })).toBeVisible();
  expect(checks).toBe(0);
  await calendar.press("Enter");
  await expect(page.getByRole("button", { name: "Today", exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(page).toHaveURL(/\/calendar$/);
  expect(documents).toBe(2);
  expect(checks).toBe(1);
});
