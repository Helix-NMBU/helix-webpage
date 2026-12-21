import { expect, test } from "@playwright/test";

test("Calendar keeps its keyboard focus ring during the tour", async ({ page, baseURL }) => {
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    return url.origin === baseURL && !url.pathname.startsWith("/api/") ? route.continue() : route.abort();
  });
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
