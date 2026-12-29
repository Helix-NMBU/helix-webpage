import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page, baseURL }) => {
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== baseURL) return route.abort();
    if (url.pathname === "/api/auth/get-session") return route.fulfill({ json: null });
    if (url.pathname.startsWith("/api/")) return route.abort();
    return route.continue();
  });
});

test("the first click after reading an email opens the next message during the refresh", async ({ page }) => {
  // The local inbox answers at once. Slow its list so the click lands mid-refresh, as it does with Gmail.
  await page.addInitScript(() => {
    const json = Response.json;
    Response.json = (body, init) => {
      const response = json.call(Response, body, init);
      if (body?.messages) {
        const read = response.json.bind(response);
        response.json = async () => { await new Promise(resolve => setTimeout(resolve, 1500)); return read(); };
      }
      return response;
    };
  });
  await page.goto("/mail");
  const list = page.locator(".mail-inbox-scroll");
  await page.getByRole("button", { name: /Team update/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Team update" })).toBeVisible();
  await expect(list).toHaveAttribute("aria-busy", "false");
  await page.frameLocator("iframe").getByText("Hi Alex,").click();
  await page.getByRole("button", { name: /Workshop notes/ }).click();
  await expect(list).toHaveAttribute("aria-busy", "true");
  await expect(page.getByRole("heading", { level: 1, name: "Workshop notes" })).toBeVisible();
  await expect(list).toHaveAttribute("aria-busy", "false");
  await expect(page.getByRole("button", { name: /Workshop notes/ })).toHaveAttribute("aria-current", "true");
});

for (const [path, module, label] of [
  ["/companies", "PartnerDirectory", "Loading Companies"],
  ["/sponsor-pipeline", "Pipeline", "Loading Pipeline"],
  ["/production/bom", "BomPage", "Loading Bill of materials"],
  ["/production/schedule", "SchedulePage", "Loading schedule"],
  ["/calendar", "CalendarPage", "Loading calendar"],
]) {
  test(`${path} shows its own layout while a slow page loads`, async ({ page }) => {
    let release!: () => void;
    const held = new Promise<void>(resolve => { release = resolve; });
    await page.route(url => url.pathname.endsWith(`/${module}.tsx`), async route => { await held; await route.continue(); });
    await page.goto(path, { waitUntil: "commit" });
    const skeleton = page.getByRole("status", { name: label });
    await expect(skeleton).toBeVisible();
    await expect(skeleton.locator('[data-slot="skeleton"]').first()).toHaveCSS("animation-name", "none");
    release();
    await expect(skeleton).toHaveCount(0);
  });
}
