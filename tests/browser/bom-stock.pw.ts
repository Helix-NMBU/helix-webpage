import { test, expect, type Page } from "@playwright/test";

async function seed(page: Page, installed = false) {
  await page.goto("/production/bom");
  await expect(page.getByRole("button", { name: "New build" })).toBeVisible();
  const ids = await page.evaluate(installed => {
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
    const key = "helix-local-bom-stock-v1:S27:" + buildId;
    const second = crypto.randomUUID();
    if (installed) {
      const data = JSON.parse(localStorage.getItem("helix-local-bom-v1")!);
      data.S27.placements.push({ ...data.S27.placements[0], id: second });
      localStorage.setItem("helix-local-bom-v1", JSON.stringify(data));
      const batchId = crypto.randomUUID(), componentId = crypto.randomUUID();
      const base = { placementId, revisionId, unit: "pcs", at: "2026-01-01T12:00:00.000Z", quantity: 1,
        location: null, serial: null, batchId: null, componentId: null, receiptId: null };
      localStorage.setItem(key, JSON.stringify([
        { ...base, action: "add", id: batchId, location: "Shelf A" },
        { ...base, action: "register", id: componentId, batchId, serial: "H1" },
        { ...base, action: "install", id: crypto.randomUUID(), componentId },
      ]));
    }
    return { key, first: placementId, second };
  }, installed);
  await page.reload();
  await page.getByRole("tab", { name: "Inventory", exact: true }).press("Enter");
  return ids;
}

test("tracks one receipt, bulk use and a serialized hub swap after reload", async ({ page }) => {
  test.setTimeout(75000);
  await seed(page);
  const tab = page.getByRole("tab", { name: "Inventory", exact: true });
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
  await expect(page.getByRole("heading", { name: "Increase your window size" })).toBeVisible();
  await page.setViewportSize({ width: 768, height: 844 });
  await tab.click();
  const batch = page.getByRole("article").filter({ hasText: "Shelf B" });
  await expect(batch.locator("li").filter({ hasText: "H1" })).toContainText("Retired");
  await expect(batch.locator("li").filter({ hasText: "H2" })).toContainText("Installed");
  await expect(button("Accept delivery")).toHaveCount(0);
  await button("Movement history (9)").press("Enter");
  await expect(page.getByText(/Remove component · HUB/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const memberUrl = new URL(page.url());
  memberUrl.searchParams.set("memberRole", "project_member");
  await page.goto(memberUrl.toString());
  await tab.click();
  await expect(batch).toBeVisible();
  await expect(button("Remove component")).toHaveCount(0);
  await expect(button("Add existing stock")).toHaveCount(0);
});

test("requires explicit review when a fitted serial moves during removal", async ({ page }) => {
  const { key, first, second } = await seed(page, true);
  const dialog = page.getByRole("dialog");
  await page.getByRole("button", { name: "Remove component" }).click();
  await expect(dialog).toContainText(first.slice(0, 8));
  await page.evaluate(({ key, second }) => {
    const rows = JSON.parse(localStorage.getItem(key)!);
    const fitted = rows[2];
    rows.push({ ...fitted, id: crypto.randomUUID(), action: "remove" },
      { ...fitted, id: crypto.randomUUID(), placementId: second });
    localStorage.setItem(key, JSON.stringify(rows));
    window.dispatchEvent(new Event("focus"));
  }, { key, second });
  await expect(dialog).toContainText("This component moved from " + first.slice(0, 8) + " to " + second.slice(0, 8));
  await expect(dialog.getByRole("button", { name: "Remove component" })).toHaveCount(0);
  await dialog.getByRole("button", { name: "Use new placement" }).press("Enter");
  await expect(dialog).toContainText(second.slice(0, 8));
  await expect(dialog).not.toContainText(first.slice(0, 8));
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).length, key)).toBe(5);
  await dialog.getByRole("button", { name: "Remove component" }).click();
  await expect(dialog).toHaveCount(0);
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).at(-1), key))
    .toMatchObject({ action: "remove", placementId: second });
});

test("blocks outdated BOM options and requires a new choice after revision changes", async ({ page }) => {
  await seed(page);
  const changeRevision = (revision: string) => page.evaluate(revision => {
    const key = "helix-local-bom-v1";
    const data = JSON.parse(localStorage.getItem(key)!);
    const bom = data.S27;
    const id = crypto.randomUUID();
    bom.version++;
    bom.revisions.push({ ...bom.revisions[0], id, revision });
    bom.placements[0].revisionId = id;
    localStorage.setItem(key, JSON.stringify(data));
    window.dispatchEvent(new Event("focus"));
  }, revision);
  const add = page.getByRole("button", { name: "Add existing stock" });
  await expect(add).toBeEnabled();
  await changeRevision("B");
  await expect(page.getByRole("button", { name: "Reload saved version" })).toBeVisible();
  await expect(add).toBeDisabled();
  await page.getByRole("button", { name: "Reload saved version" }).click();
  await add.click();
  const dialog = page.getByRole("dialog");
  const placement = dialog.getByRole("combobox", { name: "Placement" });
  await expect(placement).toContainText("HUB · B");
  await dialog.getByLabel("Storage location").fill("Shelf C");
  await changeRevision("C");
  await dialog.getByRole("button", { name: "Reload saved version" }).click();
  await dialog.getByRole("button", { name: "Use current details" }).click();
  await expect(dialog.getByLabel("Storage location")).toHaveValue("Shelf C");
  await expect(dialog.getByRole("button", { name: "Add existing stock" })).toBeDisabled();
  await placement.click();
  await page.getByRole("option", { name: /HUB · C/ }).click();
  await dialog.getByRole("button", { name: "Add existing stock" }).click();
  await expect(page.getByRole("article").filter({ hasText: "Shelf C" })).toContainText("HUB · C");
});

for (const duringWrite of [false, true]) {
  test("reloads the parent when the build disappears during " + (duringWrite ? "conflict recovery" : "refresh"), async ({ page }) => {
    await seed(page, true);
    const remove = page.getByRole("button", { name: "Remove component" });
    await expect(remove).toBeVisible();
    if (duringWrite) await remove.click();
    await page.evaluate(() => {
      localStorage.setItem("helix-local-bom-v1", JSON.stringify({ S27: {
        version: 0, builds: [], placements: [], revisions: [],
      } }));
    });
    if (duringWrite) await page.getByRole("dialog").getByRole("button", { name: "Remove component" }).click();
    else await page.getByRole("button", { name: "Refresh inventory" }).click();
    await expect(page.getByText("No builds in this season yet.")).toBeVisible();
    await expect(page.getByText("H1", { exact: true })).toHaveCount(0);
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
}
