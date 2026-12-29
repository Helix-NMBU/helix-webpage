import { expect, test } from "@playwright/test";

test("an administrator adds a partner, manages a contact and removes access", async ({ page }) => {
  await page.goto("/?memberRole=platform_tester&testData=full");
  const sidebar = page.locator('[data-slot="sidebar"]');
  await sidebar.getByRole("button", { name: "Business & Marketing" }).click();
  await sidebar.getByRole("link", { name: "Partner access" }).click();
  await expect(page).toHaveURL(/\/partner-access$/);

  await page.getByRole("button", { name: "Add partner" }).press("Enter");
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Partner name").fill("Fjord Robotics");
  await dialog.getByLabel("First day").fill("2026-08-01");
  await dialog.getByLabel("Last day").fill("2099-07-31");
  await dialog.getByRole("button", { name: "Add partner" }).click();
  await expect(dialog).toBeVisible(); // A tier is required while access is on.
  await dialog.getByLabel("Agreement tier").press("Enter");
  await page.getByRole("option", { name: "Bronze" }).press("Enter");
  await expect(dialog.getByText("Includes Engagement Requests.")).toBeVisible();
  await dialog.getByRole("button", { name: "Add partner" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Fjord Robotics/ }).first()).toHaveAttribute("aria-current", "true");

  await page.getByRole("button", { name: "Add contact" }).click();
  await dialog.getByLabel("Email").fill("kim@example.invalid");
  await dialog.getByLabel("Email").press("Enter");
  const edit = page.getByRole("button", { name: "Edit access for kim@example.invalid" });
  await edit.click();
  await page.keyboard.press("Escape");
  await expect(edit).toBeFocused();
  await edit.click();
  await dialog.getByRole("switch", { name: "Portal access" }).press("Space");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "kim@example.invalid" }).getByText("Access off")).toBeVisible();

  await page.getByRole("button", { name: "Edit access for Fjord Robotics" }).click();
  await dialog.getByRole("switch", { name: "Portal access" }).click();
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("button", { name: /Fjord Robotics Access off/ })).toBeVisible();
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);
});

test("partner access fits a tablet in Bokmål", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.addInitScript(() => localStorage.setItem("helix-member-language-v1:alex@example.invalid", "nb"));
  await page.goto("/partner-access?memberRole=platform_tester&testData=full");
  await page.getByRole("button", { name: /Northern Composites/ }).click();
  await page.getByRole("button", { name: "Rediger tilgang for Northern Composites" }).click();
  await expect(page.getByRole("dialog").getByLabel("Avtalenivå")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

test("a member without the grant cannot open partner access", async ({ page }) => {
  await page.goto("/partner-access?memberRole=project_member");
  await expect(page).not.toHaveURL(/partner-access/);
  await expect(page.locator('a[href="/partner-access"]')).toHaveCount(0);
});
