import { test, expect } from "@playwright/test";

test("tracks one receipt, bulk use and a serialized hub swap after reload", async ({ page }) => {
  test.setTimeout(75000);
  await page.goto("/production/bom");
  await expect(page.getByRole("button", { name: "New build" })).toBeVisible();
  await page.evaluate(() => {
    const { components } = JSON.parse(localStorage.getItem("helix-local-vehicle-catalog-v1")!);
    const subsystemId = components.find((item: { code: string }) => item.code === "LV-DASH").id;
    const buildId = crypto.randomUUID(), placementId = crypto.randomUUID(), revisionId = crypto.randomUUID();
    const projectId = JSON.parse(localStorage.getItem("helix-member-local-projects-v1")!).projects[0].id;
    localStorage.setItem("helix-local-bom-v1", JSON.stringify({ S27: {
      version: 1, builds: [{ id: buildId, name: "Track car" }],
      revisions: [{ id: revisionId, kind: "part", name: "Wheel hub", partNumber: "HUB", revision: "A", source: "make", drawingUrl: null }],
      placements: [{ id: placementId, buildId, revisionId, subsystemId, quantity: 1, unit: "pcs", ownerId: null, parentId: null }],
    } }));
    localStorage.setItem("helix-local-bom-projects-v1:S27", JSON.stringify({ [projectId]: { linkVersion: 1, placementIds: [placementId] } }));
    localStorage.setItem("helix-local-bom-supply-v1:S27", JSON.stringify([{
      projectId, placementId, version: 1, binding: null, allocations: [{
        id: crypto.randomUUID(), revisionId, quantity: 1, unit: "pcs", lineId: null, entryId: null,
        receipts: [{ id: crypto.randomUUID(), quantity: 1, receivedAt: "2026-01-01T12:00:00.000Z" }],
      }],
    }]));
  });
  await page.reload();
  const tab = page.getByRole("tab", { name: "Inventory", exact: true });
  await tab.press("Enter");
  const dialog = page.getByRole("dialog");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const submit = async (name: string) => {
    await dialog.getByRole("button", { name, exact: true }).click();
    await expect(dialog).toHaveCount(0);
  };
  await button("Accept delivery").click();
  await dialog.getByLabel("Storage location").fill("Shelf A");
  await submit("Accept delivery");
  await expect(button("Accept delivery")).toHaveCount(0);
  await button("Consume stock").click();
  await submit("Consume stock");
  await button("Add existing stock").press("Enter");
  await page.keyboard.press("Escape");
  await expect(button("Add existing stock")).toBeFocused();
  await button("Add existing stock").click();
  await dialog.getByLabel("Storage location").fill("Shelf B");
  await dialog.getByLabel("Quantity").fill("2");
  await page.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith("helix-local-bom-stock-v1:")) {
        Storage.prototype.setItem = write;
        throw new TypeError("Connection lost");
      }
      return write.call(this, key, value);
    };
  });
  await dialog.getByRole("button", { name: "Add existing stock" }).click();
  await expect(dialog.getByLabel("Storage location")).toHaveValue("Shelf B");
  await dialog.getByRole("button", { name: "Reload saved version" }).click();
  await submit("Add existing stock");
  for (const serial of ["H1", "H2"]) {
    await button("Register serial").click();
    await dialog.getByLabel("Serial number").fill(serial);
    await submit("Register serial");
    await button("Install component").click();
    await submit("Install component");
    if (serial === "H1") {
      await button("Remove component").click();
      await submit("Remove component");
      await button("Retire component").click();
      await submit("Retire component");
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await tab.click();
  const batch = page.getByRole("article").filter({ hasText: "Shelf B" });
  await expect(batch.locator("li").filter({ hasText: "H1" })).toContainText("Retired");
  await expect(batch.locator("li").filter({ hasText: "H2" })).toContainText("Installed");
  await expect(button("Accept delivery")).toHaveCount(0);
  await button("Movement history (9)").press("Enter");
  await expect(page.getByText(/Remove component · HUB/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.goto(page.url() + "&memberRole=project_member");
  await tab.click();
  await expect(batch).toBeVisible();
  await expect(button("Remove component")).toHaveCount(0);
  await expect(button("Add existing stock")).toHaveCount(0);
});
