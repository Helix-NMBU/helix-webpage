import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("search opens from the sidebar and the keyboard, and finds pages, work and people", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto("/?memberRole=platform_tester&testData=full");
  const header = page.locator('[data-sidebar="header"]');
  const trigger = header.getByRole("button", { name: "Search" });
  await expect(header).not.toContainText("Helix NMBU");
  await expect(header.getByRole("button", { name: "New chat" })).toBeVisible();

  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Search" });
  const input = dialog.getByRole("combobox");
  await expect(input).toBeFocused();
  await expect(dialog.getByRole("group", { name: "Pages" }).getByRole("option", { name: /Season Overview/ })).toBeVisible();
  const accessibility = await new AxeBuilder({ page }).include('[role="dialog"]').analyze();
  expect(accessibility.violations).toEqual([]);

  await input.fill("chassis");
  await expect(dialog.getByRole("group", { name: "Projects" }).getByRole("option", { name: /Chassis & assembly/ })).toBeVisible();
  await expect(dialog.getByRole("group", { name: "Tasks" }).getByRole("option").first()).toBeVisible();
  // Systems holds the documents, so their names lead there too.
  for (const name of ["BOM", "CCBOM", "cost report", "bill of materials"]) {
    await input.fill(name);
    await expect(dialog.getByRole("group", { name: "Pages" }).getByRole("option", { name: /^Systems/ })).toBeVisible();
  }
  await input.fill("zzzz");
  await expect(dialog.getByText("No results found.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();

  // The shortcut works from anywhere, starts empty and toggles the dialog.
  await page.getByRole("link", { name: "Calendar" }).first().focus();
  await page.keyboard.press("ControlOrMeta+k");
  await expect(input).toHaveValue("");
  // Ctrl K must close it too. The result list would otherwise use it to move up.
  await page.keyboard.press("Control+k");
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Calendar" }).first()).toBeFocused();
  await page.keyboard.press("ControlOrMeta+k");
  await input.fill("chassis & assembly");
  await dialog.getByRole("group", { name: "Projects" }).getByRole("option").first().waitFor();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/projects\/[^/]+$/);
  await expect(dialog).toHaveCount(0);

  await page.keyboard.press("ControlOrMeta+k");
  await input.fill("purchases");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/finance/purchases");
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);
});

test("search does not open over another dialog and fits a tablet in Bokmål", async ({ page }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.addInitScript(() => localStorage.setItem("helix-member-language-v1:alex@example.invalid", "nb"));
  await page.goto("/calendar");
  await page.getByRole("button", { name: "Ny avtale" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await page.keyboard.press("ControlOrMeta+k");
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await expect(page.getByRole("dialog", { name: "Søk" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.locator('[data-sidebar="header"]').getByRole("button", { name: "Søk" }).click();
  const box = (await page.getByRole("dialog", { name: "Søk" }).boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(768);
  await expect(page.getByRole("option", { name: "Mine oppgaver" })).toBeVisible();
});
