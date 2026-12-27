import { test, expect, type Page } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";

const panel = (page: Page) => page.getByRole("region", { name: "Get started" });
const entry = (page: Page) => page.getByRole("button", { name: /^Get started/ });
const next = (page: Page) => panel(page).getByRole("button", { name: "Next" }).click();
const target = (page: Page, name: string) => page.locator(`[data-tour-current][data-tour-target="${name}"]`);

// The bubble must sit beside the highlighted control, point at it and never cover it.
async function expectAttached(page: Page, name: string) {
  await expect.poll(async () => {
    const bubble = await panel(page).boundingBox();
    const control = await target(page, name).boundingBox();
    if (!bubble || !control) return "missing";
    const x = Math.max(control.x - bubble.x - bubble.width, bubble.x - control.x - control.width);
    const y = Math.max(control.y - bubble.y - bubble.height, bubble.y - control.y - control.height);
    const gap = Math.max(x, y);
    return gap >= 0 && gap <= 30 && Math.min(x, y) < 0 ? "attached" : `gap ${x}, ${y}`;
  }).toBe("attached");
}

test.beforeEach(async ({ page, baseURL }) => {
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    return url.origin === baseURL && !url.pathname.startsWith("/api/") ? route.continue() : route.abort();
  });
});

test("offers once, resumes with the same member, visits live controls and hides on Finish", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 768 });
  await page.goto("/user-guide#language");
  await expect(page.getByRole("heading", { name: "Welcome to Helix" })).toBeVisible();
  await expect(page.locator('li:has(> button[aria-controls="get-started"]) + li a[href="/user-guide"]')).toHaveCount(1);
  await panel(page).getByRole("button", { name: "Not now" }).press("Enter");
  await expect(entry(page)).toBeFocused();
  await page.reload();
  await expect(entry(page)).toBeVisible();
  await expect(panel(page)).toHaveCount(0);
  await entry(page).press("Enter");
  await expect(target(page, "home")).toBeInViewport();
  await expectAttached(page, "home");
  await expect(panel(page)).toBeInViewport({ ratio: 1 });
  await expect(panel(page).getByRole("progressbar")).toHaveAttribute("aria-valuemax", "10");
  await next(page);
  await expect(target(page, "calendar")).toBeInViewport();
  await expectAttached(page, "calendar");
  await panel(page).getByRole("button", { name: "Back" }).click();
  await expect(target(page, "home")).toBeInViewport();
  await next(page);
  await next(page);
  await expect(target(page, "inbox")).toBeInViewport();
  await panel(page).getByRole("button", { name: "Pause tour" }).click();
  await page.goto("/user-guide?from=help#language");
  await expect(entry(page)).toContainText("2/10");
  await entry(page).click();
  await expect(target(page, "inbox")).toBeInViewport();
  for (const name of ["tasks", "projects", "bom", "members", "account", "feedback", "guide"]) {
    await next(page);
    await expect(target(page, name)).toBeInViewport();
    await expectAttached(page, name);
    await expect(panel(page)).toBeInViewport({ ratio: 1 });
    if (name === "tasks") {
      await panel(page).getByRole("button", { name: "Pause tour" }).click();
      await expect(panel(page)).toHaveCount(0);
      await expect(page).toHaveURL(/\/tasks$/);
      await entry(page).click();
      await expect(target(page, name)).toBeInViewport();
      await target(page, name).click();
      await expect(page.getByRole("group", { name: "Task display properties" })).toBeVisible();
      await page.keyboard.press("Escape");
    }
  }
  const result = await new AxeBuilder({ page }).include("#get-started").analyze();
  expect(result.violations.map(v => v.id)).toEqual([]);
  await panel(page).getByRole("button", { name: "Finish" }).click();
  await expect(page).toHaveURL(/\/user-guide\?from=help#language$/);
  await expect(entry(page)).toHaveCount(0);
  await expect(panel(page)).toHaveCount(0);
  await page.reload();
  await expect(page.locator('a[href="/user-guide"]').first()).toBeVisible();
  await expect(entry(page)).toHaveCount(0);
  await expect(page.locator("[data-tour-current]")).toHaveCount(0);
});

test("keeps progress when a save fails and lets the member retry", async ({ page }) => {
  await page.addInitScript(() => {
    const original = Storage.prototype.setItem;
    let blocked = true;
    Storage.prototype.setItem = function(key, data) {
      if (blocked && key.startsWith("helix-get-started-v1:") && JSON.parse(data).home) {
        blocked = false;
        throw new Error("Storage full");
      }
      return original.call(this, key, data);
    };
  });
  await page.goto("/");
  await panel(page).getByRole("button", { name: "Start tour" }).click();
  await next(page);
  await expect(page.getByText("Could not save tour progress")).toBeVisible();
  await expect(entry(page)).toContainText("0/10");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(target(page, "calendar")).toBeVisible();
  await expect(entry(page)).toContainText("1/10");
});

test("recalculates when Features change and does not visit disabled pages", async ({ page }) => {
  await page.goto("/calendar");
  await panel(page).getByRole("button", { name: "Start tour" }).click();
  await next(page);
  await expect(target(page, "calendar")).toBeVisible();
  await page.evaluate(() => {
    localStorage.setItem("helix-member-local-feature-toggles-v1", JSON.stringify({ calendar: false, inbox: false, feedback: false }));
    window.dispatchEvent(new Event("focus"));
  });
  await expect(panel(page).getByRole("progressbar")).toHaveAttribute("aria-valuemax", "7");
  await expect(panel(page)).toContainText("Step 2 of 7");
  await expect(panel(page)).not.toContainText(/Calendar|Gmail|Report a bug/);
  await panel(page).getByRole("button", { name: "Show me" }).click();
  await expect(target(page, "tasks")).toBeVisible();
  await panel(page).getByRole("button", { name: "Pause tour" }).press("Escape");
  await expect(entry(page)).toBeFocused();
  await expect(page.locator("[data-tour-current]")).toHaveCount(0);
  await entry(page).click();
  await expect(target(page, "tasks")).toBeVisible();
  for (const name of ["projects", "bom", "members", "account", "guide"]) {
    await next(page);
    await expect(target(page, name)).toBeVisible();
  }
  // Even a temporary visit would be a bug, since Calendar redirects to Home on denial.
  const visits: string[] = [];
  page.on("framenavigated", frame => {
    if (frame === page.mainFrame()) visits.push(new URL(frame.url()).pathname);
  });
  await panel(page).getByRole("button", { name: "Finish" }).click();
  await expect(page).toHaveURL("/");
  expect(visits).not.toContain("/calendar");
});

test("leaves a newly opened guide topic in place when Finish saves late", async ({ page }) => {
  // The loopback store normally completes synchronously. Hold its response until the topic opens.
  await page.route("**/MemberPlatform/get-started-storage.ts*", route => route.fulfill({
    contentType: "application/javascript",
    body: `
      export function readLocalTour() {
        return { offered: true, home: true, calendar: true, inbox: true, tasks: true, projects: true,
          bom: true, members: true, account: true, feedback: true };
      }
      export async function recordTourEvent(viewer, user, event) {
        if (event !== "finished") throw Error("Expected Finish");
        await new Promise(resolve => window.addEventListener("finish-saved", resolve, { once: true }));
        return { finished: true };
      }
    `,
  }));
  await page.goto("/");
  await entry(page).click();
  await expect(target(page, "guide")).toBeVisible();
  await panel(page).getByRole("button", { name: "Finish" }).click();
  await page.locator('a[href="/user-guide#language"]').click();
  await expect(panel(page).getByRole("button", { name: "Show me" })).toBeDisabled();
  await page.evaluate(() => window.dispatchEvent(new Event("finish-saved")));
  await expect(entry(page)).toHaveCount(0);
  await expect(page).toHaveURL(/\/user-guide#language$/);
});
