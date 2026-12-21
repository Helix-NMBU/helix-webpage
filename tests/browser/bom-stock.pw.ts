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
      const serials = button("Serial numbers (1)");
      await serials.click();
      await expect(button("Consume stock")).toBeVisible();
      await expect(button("Register serial")).toBeVisible();
      await serials.click();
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
  const serials = batch.getByRole("heading", { name: "Serial numbers (2)" }).getByRole("button");
  await serials.press("Space");
  await expect(serials).toHaveAttribute("aria-expanded", "false");
  await expect(batch.locator("li")).toHaveCount(0);
  await expect(batch.locator("dl div").filter({ hasText: "Installed" })).toContainText("1 pcs");
  await serials.press("Enter");
  await expect(serials).toHaveAttribute("aria-expanded", "true");
  await expect(batch.locator("li")).toHaveCount(2);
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

test("revoked branch access hides pending receipts even if the stock refresh fails", async ({ page }) => {
  const { key } = await seed(page, true);
  const receipt = await page.evaluate(() => {
    const catalogKey = "helix-local-vehicle-catalog-v1";
    const catalog = JSON.parse(localStorage.getItem(catalogKey)!);
    const { viewerId } = JSON.parse(localStorage.getItem("helix-member-local-projects-v1")!);
    const { subsystemId } = JSON.parse(localStorage.getItem("helix-local-bom-v1")!).S27.placements[0];
    catalog.owners = { S27: { [subsystemId]: [viewerId] } };
    localStorage.setItem(catalogKey, JSON.stringify(catalog));
    const supplyKey = "helix-local-bom-supply-v1:S27";
    const supply = JSON.parse(localStorage.getItem(supplyKey)!);
    const allocation = supply[0].allocations[0];
    allocation.receipts[0].quantity = allocation.quantity = 37;
    localStorage.setItem(supplyKey, JSON.stringify(supply));
    return allocation.receipts[0].id.slice(0, 8);
  });
  const member = new URL(page.url());
  member.searchParams.set("memberRole", "project_member");
  await page.goto(member.toString());
  await page.getByRole("tab", { name: "Inventory", exact: true }).click();
  const inventory = page.getByRole("tabpanel", { name: "Inventory" });
  await expect(inventory).toContainText(receipt);
  await expect(inventory).toContainText("37 pcs");
  await expect(inventory.getByRole("button", { name: "Remove component" })).toBeVisible();
  await page.evaluate(stockKey => {
    const catalogKey = "helix-local-vehicle-catalog-v1";
    const catalog = JSON.parse(localStorage.getItem(catalogKey)!);
    catalog.owners.S27 = {};
    localStorage.setItem(catalogKey, JSON.stringify(catalog));
    const read = Storage.prototype.getItem;
    Storage.prototype.getItem = function (key) {
      if (key === stockKey) throw new TypeError("Failed to read stock");
      return read.call(this, key);
    };
  }, key);
  await page.getByRole("button", { name: "Refresh bill of materials" }).click();
  await expect(page.getByText("Could not load inventory", { exact: true })).toBeVisible();
  await expect(inventory).not.toContainText(receipt);
  await expect(inventory).not.toContainText("37 pcs");
  await expect(inventory.getByRole("button", { name: /Accept delivery|Remove component|Add existing stock/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Add placement" })).toHaveCount(0);
});

test("one shared receipt and its final unit can each be claimed by only one tab", async ({ page, context }) => {
  test.setTimeout(60000);
  const { key } = await seed(page);
  const other = await context.newPage();
  await other.goto(page.url());
  await other.getByRole("tab", { name: "Inventory", exact: true }).click();
  for (const action of ["Accept delivery", "Consume stock"]) {
    for (const tab of [page, other]) {
      await tab.getByRole("button", { name: action, exact: true }).click();
      if (action === "Accept delivery")
        await tab.getByRole("dialog").getByLabel("Storage location").fill(tab === page ? "Shelf A" : "Shelf B");
    }
    const first = page.getByRole("dialog");
    const second = other.getByRole("dialog");
    await second.getByRole("button", { name: action }).click();
    await expect(second).toHaveCount(0);
    // Submit the competing draft without a focus refresh in the first tab.
    await first.getByRole("button", { name: action }).dispatchEvent("click");
    await first.getByRole("button", { name: "Reload saved version" }).press("Enter");
    await expect(first).toHaveCount(0);
    await expect(page.getByRole("button", { name: action })).toHaveCount(0);
    await expect(page.getByRole("article")).toContainText("Shelf B");
  }
  await expect(page.getByRole("article").locator("dl div").filter({ hasText: "Available" })).toContainText("0 pcs");
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), key)).toMatchObject([
    { action: "accept", quantity: 1, location: "Shelf B" },
    { action: "consume", quantity: 1 },
  ]);
  await other.close();
});

test("rejects invalid dates, retired serial reuse and installation after the target revision changes", async ({ page }) => {
  test.setTimeout(60000);
  const { key, second } = await seed(page, true);
  const dialog = page.getByRole("dialog");
  const open = (name: string) => page.getByRole("button", { name, exact: true }).click();
  const submit = (name: string) => dialog.getByRole("button", { name, exact: true }).click();
  const confirm = async (name: string) => {
    await submit(name);
    await expect(dialog).toHaveCount(0);
  };
  await open("Remove component");
  const time = dialog.getByLabel(/Movement time/);
  await time.fill("2999-01-02T12:00");
  await submit("Remove component");
  await expect(page.getByText("Enter a valid movement time in the past.")).toBeVisible();
  await time.fill("2025-01-02T12:00");
  await submit("Remove component");
  await expect(page.getByText("Choose a time after the previous movement.")).toBeVisible();
  await time.fill("");
  await confirm("Remove component");
  await open("Retire component");
  await confirm("Retire component");
  await open("Accept delivery");
  await dialog.getByLabel("Storage location").fill("Shelf B");
  await confirm("Accept delivery");
  await open("Register serial");
  await dialog.getByLabel("Serial number").fill(" h1 ");
  await submit("Register serial");
  await expect(page.getByText("This serial number is already in use.")).toBeVisible();
  await dialog.getByLabel("Serial number").fill("H2");
  await confirm("Register serial");
  await open("Install component");
  const target = dialog.getByRole("combobox", { name: "Placement" });
  await target.click();
  await page.getByRole("option", { name: new RegExp(second.slice(0, 8)) }).click();
  await page.evaluate(id => {
    const key = "helix-local-bom-v1";
    const data = JSON.parse(localStorage.getItem(key)!);
    const bom = data.S27;
    const revisionId = crypto.randomUUID();
    bom.version++;
    bom.revisions.push({ ...bom.revisions[0], id: revisionId, revision: "B" });
    bom.placements.find((p: { id: string }) => p.id === id).revisionId = revisionId;
    localStorage.setItem(key, JSON.stringify(data));
  }, second);
  await submit("Install component");
  await expect(page.getByText("Inventory or placement changed. Reload before saving.")).toBeVisible();
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).at(-1), key))
    .toMatchObject({ action: "register", serial: "H2" });
  await page.keyboard.press("Escape");
  await page.reload();
  await page.getByRole("tab", { name: "Inventory", exact: true }).click();
  await open("Install component");
  await target.click();
  await expect(page.getByRole("option", { name: /HUB · A/ })).toBeVisible();
  await expect(page.getByRole("option", { name: /HUB · B/ })).toHaveCount(0);
});

test("preserves the original subsystem when a placement moves after removal", async ({ page }) => {
  const { first } = await seed(page, true);
  const remove = { name: "Remove component", exact: true };
  await page.getByRole("button", remove).click();
  await page.getByRole("dialog").getByRole("button", remove).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const history = page.getByRole("button", { name: /Movement history/ });
  await history.click();
  const removal = page.getByText(/Remove component · HUB/);
  await expect(removal).toContainText("Dashboard");
  const original = await removal.innerText();
  await page.getByRole("tab", { name: "Placements" }).click();
  await page.getByRole("button", { name: new RegExp("Edit placement · HUB.*" + first.slice(0, 8)) }).first().click();
  await page.getByRole("combobox", { name: "Subsystem", exact: true }).click();
  await page.getByRole("option", { name: "Spaceframe" }).click();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("tab", { name: "Inventory", exact: true }).click();
  await history.click();
  await expect(removal).toHaveText(original);
});
