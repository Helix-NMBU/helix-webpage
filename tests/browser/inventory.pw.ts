import { expect, test, type Page } from "@playwright/test";
import { recordAction } from "./parts-view";
import { seedWheelHub } from "./wheel-hub";

const table = (page: Page) => page.getByRole("table", { name: "Inventory" });
const row = (page: Page, name: string) => table(page).getByRole("row").filter({ has: page.getByText(name, { exact: true }) });
const search = (page: Page) => page.getByRole("searchbox", { name: "Search inventory" });

test("one search finds parts, materials, bolts and tools from every season", async ({ page }) => {
  await page.goto("/production/inventory");
  for (const name of ["Car parts 2", "Materials 2", "Bolts and fasteners 2", "Tools 2"]) await expect(table(page).getByRole("button", { name })).toBeVisible();
  await search(page).fill("m6 drawer");
  await expect(row(page, "Bolt M6 × 20")).toBeVisible();
  await expect(row(page, "Lock nut M8")).toHaveCount(0);
  await expect(page).toHaveURL(/q=m6\+drawer/);
  await page.reload();
  await expect(search(page)).toHaveValue("m6 drawer");
  await search(page).fill("nothing like it");
  await expect(page.getByText("No results found.")).toBeVisible();
  await search(page).fill("");
  await page.getByRole("button", { name: "View settings" }).click();
  await page.getByRole("menuitemradio", { name: "Location" }).click();
  await expect(table(page).getByRole("button", { name: "Material rack 2" })).toBeVisible();
  // What nobody can find comes first.
  await expect(table(page).locator("tbody").first()).toContainText("No location");
  const group = table(page).getByRole("button", { name: "Drawer 4 1" });
  await group.press("Enter");
  await expect(row(page, "Bolt M6 × 20")).toHaveCount(0);
  await page.getByRole("button", { name: "View settings" }).click();
  await page.getByRole("menuitemradio", { name: "Season" }).click();
  await expect(table(page).locator("tbody").first()).toContainText("S26");
});

test("a new grouping keeps a search that was changed just before it", async ({ page }) => {
  await page.goto("/production/inventory?q=nothing");
  await expect(page.getByText("No results found.")).toBeVisible();
  await page.getByRole("button", { name: "View settings" }).click();
  await expect(page.getByRole("menuitemradio", { name: "Location" })).toBeVisible();
  // Both changes come before the page has shown the first one.
  const typed = await page.evaluate(() => {
    const input = document.querySelector<HTMLInputElement>('input[type="search"]')!;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "m6");
    input.dispatchEvent(new Event("input", { bubbles: true }));
    [...document.querySelectorAll<HTMLElement>('[role="menuitemradio"]')].find(item => item.textContent === "Location")!.click();
    return input.value;
  });
  expect(typed).toBe("m6");
  await expect(page).toHaveURL("/production/inventory?q=m6&group=location");
  await expect(search(page)).toHaveValue("m6");
  await expect(table(page).getByRole("button", { name: "Drawer 4 1" })).toBeVisible();
});

test("members add, move, count and remove items", async ({ page }) => {
  await page.goto("/production/inventory?q=drill");
  const add = page.getByRole("button", { name: "Add to inventory" }), dialog = page.getByRole("dialog");
  await add.press("Enter");
  await page.keyboard.press("Escape");
  await expect(add).toBeFocused();
  await add.press("Enter");
  await dialog.getByRole("combobox", { name: "Type" }).click();
  await page.getByRole("option", { name: "Tools" }).click();
  await dialog.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("Enter a name.")).toBeVisible();
  await dialog.getByLabel("Name").fill("Rivet gun");
  await dialog.getByLabel("Location").fill("Tool wall");
  await dialog.getByLabel("Quantity").fill("2");
  await dialog.getByLabel("Name").press("Enter");
  // The search would have hidden it.
  await expect(search(page)).toHaveValue("");
  await expect(row(page, "Rivet gun")).toContainText("pcs");

  const location = page.getByRole("textbox", { name: "Location of Rivet gun" }), quantity = page.getByRole("textbox", { name: "Quantity for Rivet gun" });
  await location.fill("Drawer 9");
  await location.press("Enter");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("helix-local-inventory-v1"))).toContain("Drawer 9");
  await quantity.fill("many");
  await quantity.press("Enter");
  await expect(page.getByText("Enter a quantity of zero or more.")).toBeVisible();
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem("helix-local-inventory-v1")!).find((item: { name: string }) => item.name === "Rivet gun").quantity);
  // A large number is edited as it is shown.
  await quantity.fill("12500.5");
  await quantity.press("Enter");
  await expect.poll(saved).toBe(12500.5);
  await expect(quantity).toHaveValue("12500.5");
  await quantity.press("End");
  await page.keyboard.press("Backspace");
  await page.keyboard.type("25");
  await page.keyboard.press("Enter");
  await expect.poll(saved).toBe(12500.25);
  await quantity.fill("0");
  await quantity.press("Enter");
  await expect.poll(saved).toBe(0);
  await page.reload();
  await expect(location).toHaveValue("Drawer 9");
  await expect(quantity).toHaveValue("0");

  await recordAction(page, "Rivet gun", "Edit");
  await dialog.getByLabel("Season").fill("next");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Write the season like S27.")).toBeVisible();
  await dialog.getByLabel("Season").fill("s27");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Actions for Rivet gun" })).toBeFocused();
  await expect(row(page, "Rivet gun")).toContainText("S27");
  await recordAction(page, "Rivet gun", "Remove");
  await dialog.getByRole("button", { name: "Remove" }).click();
  await expect(row(page, "Rivet gun")).toHaveCount(0);
  await expect(search(page)).toBeFocused();
});

test("many items come from a sheet at once", async ({ page }) => {
  await page.goto("/production/inventory");
  await recordAction(page, "Inventory", "Paste from a sheet");
  const dialog = page.getByRole("dialog"), rows = dialog.getByRole("textbox", { name: "Pasted rows" });
  await rows.fill("Item\tQty\tLocation\nWasher M6\tlots\tDrawer 6\nWasher M8\t90\tDrawer 6");
  await expect(dialog.getByRole("list", { name: "Rows to add" })).toContainText("Enter a quantity of zero or more.");
  await expect(dialog.getByRole("button", { name: "Add 1 item" })).toBeDisabled();
  await rows.fill("Item\tQty\tLocation\nWasher M6\t200\tDrawer 6\nWasher M8\t90\tDrawer 6");
  await dialog.getByRole("button", { name: "Add 2 items" }).click();
  await expect(table(page).getByRole("button", { name: "Bolts and fasteners 4" })).toBeVisible();
  await expect(row(page, "Washer M8")).toBeVisible();
});

test("stock of this season's car follows its deliveries", async ({ page }) => {
  const { buildId, placementId, revisionId } = await seedWheelHub(page);
  await page.evaluate(({ buildId, placementId, revisionId }) => {
    const batchId = crypto.randomUUID(), componentId = crypto.randomUUID();
    const base = { placementId, revisionId, unit: "pcs", at: "2026-01-01T12:00:00.000Z", quantity: 1, location: null, serial: null, batchId: null, componentId: null, receiptId: null };
    localStorage.setItem("helix-local-bom-stock-v1:S27:" + buildId, JSON.stringify([
      { ...base, action: "add", id: batchId, quantity: 3, location: "Shelf A" }, { ...base, action: "register", id: componentId, batchId, serial: "H1" }, { ...base, action: "install", id: crypto.randomUUID(), componentId },
    ]));
  }, { buildId, placementId, revisionId });
  await page.goto("/production/inventory?q=shelf+a");
  const hub = table(page).getByRole("row").filter({ hasText: "HUB · A" });
  await expect(hub).toContainText("1 on the car");
  await expect(hub.getByRole("textbox")).toHaveCount(0);
  await hub.getByRole("button", { name: /^Actions for/ }).click();
  await expect(page.getByRole("menuitem")).toHaveText(["Deliveries and serial numbers"]);
  await page.getByRole("menuitem").press("Enter");
  await expect(page.getByRole("heading", { name: "Deliveries and serial numbers", level: 2 })).toBeVisible();
  await recordAction(page, "HUB", "Move stock");
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Storage location").fill("Shelf C");
  await dialog.getByRole("button", { name: "Move stock" }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole("region", { name: "Inventory" }).getByRole("link", { name: "Inventory" }).click();
  await expect(hub).toContainText("Shelf C");
});

test("viewers search without changing anything", async ({ page }) => {
  await page.goto("/production/inventory?memberRole=project_member");
  await expect(page.getByRole("button", { name: "Add to inventory" })).toBeVisible();
  await page.evaluate(() => {
    const key = "helix-member-local-projects-v1", data = JSON.parse(localStorage.getItem(key)!);
    for (const team of data.departments) Object.assign(team, { viewerIds: team.memberIds, leadId: null, leadIds: [] });
    localStorage.setItem(key, JSON.stringify(data));
  });
  await page.reload();
  await expect(row(page, "Torque wrench")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add to inventory" })).toHaveCount(0);
  await expect(table(page).getByRole("textbox")).toHaveCount(0);
  await expect(table(page).getByRole("button", { name: /^Actions for/ })).toHaveCount(0);
});
