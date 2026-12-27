import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("Home summarizes work and events, and New chat has its own address", async ({ page }) => {
  await page.goto("/?memberRole=platform_tester&testData=full");
  const attention = page.getByRole("region", { name: "Needs your attention" });
  await expect(attention.getByText(/^Partner request ·/).first()).toBeVisible();
  const calendar = page.getByRole("region", { name: "Calendar" });
  await expect(calendar.getByRole("heading", { name: "Upcoming events" })).toBeVisible();
  await expect(page.getByLabel("Ask Helix")).toHaveCount(0);
  // The whole page fits the window, even with the welcome prompt open: the calendar spans the top, with two equal panels below it.
  for (const viewport of [{ width: 1440, height: 900 }, { width: 1280, height: 720 }]) {
    await page.setViewportSize(viewport);
    const content = page.locator('[data-slot="member-page-content"]');
    await expect.poll(() => content.evaluate(element => element.scrollHeight - element.clientHeight)).toBeLessThanOrEqual(0);
    const [top, left, right] = await Promise.all([calendar, attention, page.getByRole("region", { name: "My tasks" })].map(async item => (await item.boundingBox())!));
    expect(left.y).toBeGreaterThanOrEqual(top.y + top.height);
    expect([right.y, right.width, right.height].map(Math.round)).toEqual([left.y, left.width, left.height].map(Math.round));
    expect(Math.abs(right.x + right.width - left.x - top.width)).toBeLessThanOrEqual(1);
    if (viewport.height === 900) {
      // Panels end where the longer list ends, instead of stretching to the bottom of the window.
      const rows = await Promise.all([attention, page.getByRole("region", { name: "My tasks" })].map(async item => (await item.getByRole("listitem").last().boundingBox())!));
      expect(left.y + left.height - Math.max(...rows.map(row => row.y + row.height))).toBeLessThanOrEqual(16);
    }
    const [month, agenda] = [(await calendar.getByRole("grid").boundingBox())!, (await calendar.getByRole("heading", { name: "Upcoming events" }).boundingBox())!];
    expect(agenda.x).toBeGreaterThan(month.x + month.width);
    expect(month.y + month.height).toBeLessThanOrEqual(top.y + top.height);
  }
  const today = calendar.locator("[data-today]").first();
  await today.focus();
  await page.keyboard.press("Enter");
  await expect(calendar.getByRole("heading", { name: "Today" })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(calendar.getByRole("heading", { name: "Upcoming events" })).toBeVisible();

  const newChat = page.getByRole("button", { name: "New chat" });
  await newChat.press("Enter");
  await expect(page).toHaveURL("/chats");
  await page.getByLabel("Ask Helix").fill("What needs approval?");
  await page.getByLabel("Ask Helix").press("Enter");
  await expect(page).toHaveURL(/\/chats\/[^/]+$/);
  await page.getByRole("button", { name: "Chat options" }).click();
  await page.getByRole("menuitem", { name: "Delete chat" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(page).toHaveURL("/chats");

  await page.locator('[data-slot="sidebar"]').getByRole("link", { name: "Home", exact: true }).click();
  await expect(page).toHaveURL("/");
  await page.getByRole("region", { name: "My tasks" }).getByRole("link", { name: "My tasks" }).press("Enter");
  await expect(page).toHaveURL("/tasks");
});

test("Home shows a new calendar event and fits a tablet in Bokmål", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.addInitScript(() => {
    localStorage.setItem("helix-member-language-v1:alex@example.invalid", "nb");
    const at = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();
    localStorage.setItem("helix-member-local-calendar", JSON.stringify([
      { id: "a", etag: "a", summary: "Designgjennomgang", start: { dateTime: at(48) }, end: { dateTime: at(49) } },
      { id: "b", etag: "b", summary: "Om en måned", start: { dateTime: at(720) }, end: { dateTime: at(721) } },
    ]));
  });
  await page.goto("/?memberRole=platform_tester&testData=full");
  const events = page.getByRole("region", { name: "Kalender" });
  await expect(events.getByText("Designgjennomgang")).toBeVisible();
  await expect(events.getByText("Om en måned")).toBeVisible();
  await expect(page.getByRole("region", { name: "Trenger oppfølging" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  for (const colorScheme of ["light", "dark"] as const) {
    await page.evaluate(theme => localStorage.setItem("helix-member-theme", theme), colorScheme);
    await page.reload();
    await expect(events.getByText("Designgjennomgang")).toBeVisible();
    const result = await new AxeBuilder({ page }).include('[data-slot="member-page-content"]').analyze();
    expect(result.violations.map(violation => violation.id)).toEqual([]);
  }
});
