import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page, baseURL }) => {
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    return url.origin === baseURL && !url.pathname.startsWith("/api/") ? route.continue() : route.abort();
  });
});

test("a delayed guide leaves focus on Get started after Not now", async ({ page }) => {
  const modulePath = "**/MemberPlatform/UserGuide.tsx*";
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route(modulePath, async route => {
    await gate;
    await route.fallback();
  });
  const entry = page.getByRole("button", { name: /^Get started/ });
  try {
    await Promise.all([
      page.waitForRequest(modulePath),
      page.goto("/user-guide#language", { waitUntil: "commit" }),
    ]);
    await page.getByRole("button", { name: "Not now" }).press("Enter");
    await expect(entry).toBeFocused();
  } finally {
    release();
  }

  const heading = page.getByRole("article").getByRole("heading", { level: 1 });
  await expect(heading).toBeVisible();
  await expect(entry).toBeFocused();
  await page.getByRole("link", { name: "All topics" }).press("Enter");
  await page.locator('a[href="/user-guide#language"]').press("Enter");
  await expect(heading).toBeFocused();
});

test("Calendar keeps its keyboard focus ring during the tour", async ({ page }) => {
  await page.goto("/");
  const panel = page.getByRole("region", { name: "Get started" });
  const calendar = page.getByRole("link", { name: "Calendar", exact: true });
  const shadow = () => calendar.evaluate(link => getComputedStyle(link).boxShadow);
  const tabToCalendar = async () => {
    await calendar.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect(calendar).toBeFocused();
  };

  await expect(panel).toBeVisible();
  await tabToCalendar();
  const focusRing = await shadow();
  expect(focusRing).not.toBe("none");

  await panel.getByRole("button", { name: "Start tour" }).click();
  await panel.getByRole("button", { name: "Next" }).click();
  await expect(calendar).toHaveAttribute("data-tour-current", "");
  expect(await shadow()).not.toBe(focusRing);
  await tabToCalendar();
  await expect(calendar).toHaveCSS("box-shadow", focusRing);
});
