import { expect, type Locator, type Page } from "@playwright/test";

/** Chooses an item in the view settings of the list. */
export async function partsView(page: Page, item: "Part" | "System" | "Weight") {
  await page.getByRole("button", { name: "View settings", exact: true }).click();
  await page.getByRole(item === "Weight" ? "menuitemcheckbox" : "menuitemradio", { name: item, exact: true }).click();
}

const actions = (page: Page | Locator, record: RegExp | string) => page.getByRole("button", { name: new RegExp("^Actions for " + (typeof record === "string" ? record : record.source)) });
/** The "…" menu for a record in the list. */
export { actions as recordActions };

/** Chooses from the "…" menu for a record. */
export async function recordAction(page: Page, record: RegExp | string, item: string) {
  await actions(page, record).click();
  await page.getByRole("menuitem", { name: item, exact: true }).click();
}

/** Every list of parts has this menu once the car is loaded. */
export const systemsMenu = (page: Page) => page.getByRole("button", { name: "Actions for Systems", exact: true });

/** Adds a part to the car, or defines a new one. */
export const newEntry = (page: Page, item: "New part or version" | "Add part to the car") => recordAction(page, "Systems", item);

/** Opens what belongs to the car beside its parts. */
export async function openPage(page: Page, name: "Cost & CO₂e" | "Deliveries and serial numbers" | "Test history" | "Part versions") {
  const inventory = name === "Deliveries and serial numbers" || name === "Test history";
  if (inventory) await page.goto("/production/inventory");
  await recordAction(page, inventory ? "Inventory" : "Systems", name);
  await expect(page.getByRole("heading", { name, exact: true, level: 2 })).toBeVisible();
}
/** Goes back to the list with every part shown. */
export async function openParts(page: Page) {
  if (new URL(page.url()).pathname === "/production/inventory") await page.goto("/production/systems?view=list");
  else await page.getByRole("region", { name: "Systems", exact: true }).getByRole("link", { name: "Systems", exact: true }).click();
  await page.getByRole("button", { name: "View settings", exact: true }).click();
  await page.getByRole("menuitemcheckbox", { name: "Show all parts" }).click();
}
