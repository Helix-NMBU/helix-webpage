import { expect, test, type Page } from "@playwright/test";

async function openBuild(page: Page) {
  await page.goto("/production/bom");
  await expect(page.getByRole("button", { name: "New build" })).toBeVisible();
  await page.evaluate(() => {
    const { components } = JSON.parse(localStorage.getItem("helix-local-vehicle-catalog-v1")!);
    const subsystemId = components.find((item: { code: string }) => item.code === "LV-DASH").id;
    const buildId = crypto.randomUUID();
    const part = { id: crypto.randomUUID(), kind: "part", name: "Connector", partNumber: "PLUG", revision: "A", source: "buy", drawingUrl: null };
    const assembly = { ...part, id: crypto.randomUUID(), kind: "assembly", name: "Dashboard", partNumber: "DASH" };
    const panel = { id: crypto.randomUUID(), subsystemId, buildId, quantity: 2, ownerId: null, parentId: null, unit: "pcs", revisionId: assembly.id };
    const plug = { ...panel, id: crypto.randomUUID(), quantity: 3, parentId: panel.id, revisionId: part.id };
    localStorage.setItem("helix-local-bom-v1", JSON.stringify({ S27: {
      version: 5, builds: [{ id: buildId, name: "Car" }], revisions: [assembly, part, { ...part, id: crypto.randomUUID(), revision: "B" }],
      placements: [panel, plug, { ...plug, id: crypto.randomUUID(), parentId: null, quantity: 2 }],
    } }));
  });
  await page.reload();
}

async function choose(page: Page, label: string, option: string) {
  await page.getByRole("combobox", { name: label, exact: true }).click();
  await page.getByRole("option", { name: option }).click();
}

test("placement edits show affected uses, protect assemblies and confirm leaf removal", async ({ page }) => {
  test.setTimeout(60000);
  await openBuild(page);
  const panel = page.getByRole("button", { name: /^Edit placement · DASH/ });
  await panel.hover();
  await expect(page.getByRole("tooltip")).toContainText("Dashboard");
  // Leave completely first. A late pointer exit would close the tooltip opened by focus.
  await page.mouse.move(0,0);
  await page.mouse.move(1,1);
  await expect(page.getByRole("tooltip")).toHaveCount(0);
  await panel.focus();
  await expect(page.getByRole("tooltip")).toContainText("Dashboard");
  await panel.press("Enter");
  await expect(page.getByRole("button", { name: "Remove placement" })).toHaveCount(0);
  await expect(page.getByRole("combobox", { name: "Parent assembly" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(panel).toBeFocused();
  const plug = page.getByRole("row").filter({ hasText: "2 pcs" }).getByRole("button", { name: /^Edit placement · PLUG/ });
  await plug.click();
  await expect(page.getByText("Uses of this revision (2)")).toBeVisible();
  await choose(page, "Part or assembly", "PLUG · B");
  await choose(page, "Placement owner", "Sam Example");
  await page.getByLabel("Quantity per parent").fill("4");
  await page.getByLabel("Unit", { exact: true }).fill("pairs");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.reload();
  const changed = page.getByRole("row").filter({ hasText: "PLUG · B" });
  await expect(changed).toContainText("4 pairs");
  await expect(changed).toContainText("Sam Example");
  await expect(page.getByRole("row").filter({ hasText: "PLUG · A" })).toContainText("3 pcs");
  await changed.getByRole("button", { name: /^Edit placement/ }).click();
  await page.getByRole("button", { name: "Remove placement" }).click();
  await expect(page.getByRole("button", { name: "Cancel" })).toBeFocused();
  // The inner dialog takes over Escape on the render after it receives focus.
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Remove placement" })).toBeFocused();
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Confirm removal" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "Placements" })).toBeFocused();
  await page.reload();
  await expect(changed).toHaveCount(0);
  await expect(page.getByRole("row").filter({ hasText: "PLUG · A" })).toContainText("3 pcs");
});

test("moving the parent moves its contents while ordinary viewers have no edit actions", async ({ page }) => {
  await openBuild(page);
  await page.getByRole("button", { name: /^Edit placement · DASH/ }).click();
  await choose(page, "Subsystem", "Spaceframe");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.reload();
  await page.getByRole("row").filter({ hasText: "3 pcs" }).getByRole("button", { name: /^Edit placement · PLUG/ }).click();
  await expect(page.getByRole("combobox", { name: "Subsystem" })).toContainText("Spaceframe");
  await expect(page.getByRole("combobox", { name: "Parent assembly" })).toContainText("DASH");
  await choose(page, "Parent assembly", "Directly under subsystem");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.goto("/production/bom?memberRole=project_member");
  await expect(page.getByRole("table", { name: "Placements" })).toContainText("Connector");
  await expect(page.getByRole("button", { name: /^Edit placement/ })).toHaveCount(0);
});

test("concurrent placement edits retain the draft across moves and require a choice on conflicting fields", async ({ page, context }) => {
  await openBuild(page);
  const second = await context.newPage();
  await second.goto("/production/bom");
  for (const tab of [page, second]) await tab.getByRole("button", { name: /^Edit placement · DASH/ }).click();
  await page.getByLabel("Quantity per parent").fill("4");
  await choose(second, "Subsystem", "Spaceframe");
  await second.getByLabel("Quantity per parent").fill("5");
  await second.getByLabel("Unit", { exact: true }).fill("pairs");
  await second.getByRole("button", { name: "Save changes" }).click();
  await expect(second.getByRole("dialog")).toHaveCount(0);
  const save = page.getByRole("button", { name: "Save changes" });
  await save.click();
  await page.getByRole("dialog").getByRole("button", { name: "Reload saved version" }).click();
  await expect(page.getByLabel("Quantity per parent")).toHaveValue("4");
  await expect(page.getByLabel("Unit", { exact: true })).toHaveValue("pairs");
  await expect(page.getByRole("combobox", { name: "Subsystem" })).toContainText("Spaceframe");
  await expect(page.getByText(/Saved value · 5/)).toBeVisible();
  await expect(save).toBeDisabled();
  await page.getByRole("button", { name: "Keep mine" }).click();
  await save.click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("row").filter({ hasText: "DASH · A" })).toContainText("4 pairs");
});

async function draftPlug(page: Page) {
  await openBuild(page);
  await page.getByRole("button", { name: "Add placement" }).click();
  await choose(page, "Subsystem", "Dashboard");
  await choose(page, "Part or assembly", "PLUG · B");
  await page.getByLabel("Quantity per parent").fill("9");
}

test("reload keeps the original build and requires replacing a deleted parent", async ({ page }) => {
  await draftPlug(page);
  await choose(page, "Parent assembly", "DASH");
  await page.evaluate(() => {
    const records = JSON.parse(localStorage.getItem("helix-local-bom-v1")!);
    const build = records.S27;
    build.placements.shift();
    build.placements[0].parentId = null;
    build.builds.unshift({ id: crypto.randomUUID(), name: "A car" });
    build.version++;
    localStorage.setItem("helix-local-bom-v1", JSON.stringify(records));
  });
  const save = page.getByRole("button", { name: "Add to build" });
  await save.click();
  await page.getByRole("dialog").getByRole("button", { name: "Reload saved version" }).click();
  await expect(page.getByRole("combobox", { name: "Parent assembly" })).toContainText("Unavailable");
  await expect(save).toBeDisabled();
  await choose(page, "Parent assembly", "Directly under subsystem");
  await save.click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("combobox", { name: /Car build/ })).toContainText("Car");
  await expect(page.getByRole("row").filter({ hasText: "PLUG · B" })).toContainText("9 pcs");
});

async function interruptSave(page: Page, persisted: boolean) {
  await page.evaluate(committed => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key !== "helix-local-bom-v1") return write.call(this, key, value);
      Storage.prototype.setItem = write;
      write.call(sessionStorage, "interrupted", value);
      if (committed) write.call(this, key, value);
      throw new TypeError("Connection lost");
    };
  }, persisted);
  await page.getByRole("button", { name: "Add to build" }).click();
  const retry = page.locator("[data-sonner-toast] button").filter({ hasText: "Try again" });
  await expect(retry).toBeVisible();
  return retry;
}

for (const persisted of [true, false]) {
  test("retry uses the same placement after interruption " + (persisted ? "after commit" : "before commit"), async ({ page }) => {
    await draftPlug(page);
    const retry = await interruptSave(page, persisted);
    await retry.click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByRole("row").filter({ hasText: "PLUG · B" })).toContainText("9 pcs");
    expect(await page.evaluate(() => localStorage.getItem("helix-local-bom-v1") === sessionStorage.getItem("interrupted"))).toBe(true);
  });
}

for (const dismissed of [true, false]) {
  test("stale retry cannot replay a " + (dismissed ? "dismissed" : "modified") + " draft", async ({ page }) => {
    await draftPlug(page);
    const retry = await interruptSave(page, false);
    if (dismissed) await page.getByRole("button", { name: "Cancel" }).click();
    else await page.getByLabel("Quantity per parent").fill("7");
    await retry.click();
    await expect(retry).toHaveCount(0);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem("helix-local-bom-v1")!).S27.version)).toBe(5);
    if (!dismissed) await expect(page.getByLabel("Quantity per parent")).toHaveValue("7");
  });
}

test("an interrupted commit cannot be mistaken for a different draft", async ({ page }) => {
  await draftPlug(page);
  await interruptSave(page, true);
  await page.getByLabel("Quantity per parent").fill("7");
  const save = page.getByRole("button", { name: "Add to build" });
  await save.click();
  await page.getByRole("dialog").getByRole("button", { name: "Reload saved version" }).click();
  await expect(page.getByText(/An earlier version of this draft was saved/)).toBeVisible();
  await expect(save).toBeDisabled();
  await expect(page.getByLabel("Quantity per parent")).toHaveValue("7");
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("row").filter({ hasText: "PLUG · B" })).toContainText("9 pcs");
});

test("history navigation closes the placement editor when the build changes", async ({ page }) => {
  await openBuild(page);
  await page.evaluate(() => {
    const key = "helix-local-bom-v1";
    const records = JSON.parse(localStorage.getItem(key)!);
    const buildId = crypto.randomUUID();
    records.S27.builds.push({ id: buildId, name: "Spare" });
    records.S27.placements.push({ ...records.S27.placements[0], buildId, id: crypto.randomUUID(), quantity: 7 });
    localStorage.setItem(key, JSON.stringify(records));
  });
  await page.reload();
  const build = page.getByRole("combobox", { name: "Car build · S27" });
  await expect(build).toContainText("Car");
  await choose(page, "Car build · S27", "Spare");
  await page.getByRole("button", { name: /^Edit placement · DASH/ }).click();
  await page.getByLabel("Quantity per parent").fill("11");
  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(build).toContainText("Car");
  await page.goForward();
  await expect(build).toContainText("Spare");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("row").filter({ hasText: "DASH · A" })).toContainText("7 pcs");
});

test("reloading a different season discards a stale build draft", async ({ page }) => {
  await openBuild(page);
  const newBuild = page.getByRole("button", { name: "New build" });
  await newBuild.click();
  await page.getByLabel("Build name").fill("Car for S27");
  await page.evaluate(() => {
    const key = "helix-member-local-projects-v1";
    const data = JSON.parse(localStorage.getItem(key)!);
    localStorage.setItem(key, JSON.stringify({ ...data, season: "S28" }));
  });
  await page.getByRole("button", { name: "Create build" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Reload saved version" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("Car build · S28")).toBeVisible();
  await newBuild.click();
  await expect(page.getByLabel("Build name")).toHaveValue("");
});
