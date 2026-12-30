import { expect, type Locator, type Page } from "@playwright/test";

/** Chooses an item in the view settings on Parts. */
export async function partsView(page: Page, item: "Part" | "Vehicle system" | "Weight") {
  await page.getByRole("button", { name: "View settings", exact: true }).click();
  await page.getByRole(item === "Weight" ? "menuitemcheckbox" : "menuitemradio", { name: item, exact: true }).click();
}

const actions = (page: Page | Locator, record: RegExp | string) => page.getByRole("button", { name: new RegExp("^Actions for " + (typeof record === "string" ? record : record.source)) });
/** The "…" menu for a record on Parts. */
export { actions as recordActions };

/** Chooses from the "…" menu for a record. */
export async function recordAction(page: Page, record: RegExp | string, item: string) {
  await actions(page, record).click();
  await page.getByRole("menuitem", { name: item, exact: true }).click();
}

/** Starts a build, revision or placement. The first build has its own button, and after that they share a menu. */
export async function newEntry(page: Page, item: "New build" | "New revision" | "Add placement") {
  const menu = page.getByRole("button", { name: "New", exact: true });
  const direct = page.getByRole("button", { name: item, exact: true });
  await expect(menu.or(direct)).toBeVisible();
  if (await direct.isVisible()) return direct.press("Enter");
  await menu.click();
  await page.getByRole("menuitem", { name: item, exact: true }).click();
}
