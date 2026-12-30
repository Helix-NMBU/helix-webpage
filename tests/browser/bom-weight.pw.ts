import { partsView } from "./parts-view";
import { finishTour } from "./finish-tour";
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
      placements: [panel, plug],
    } }));
  });
  await page.reload();
  await partsView(page, "Weight");
}

async function editWeight(page: Page, part: "PLUG" | "DASH") {
  await page.getByRole("button", { name: new RegExp("^Actions for " + part) }).click();
  await page.getByRole("menuitem", { name: "Edit weight" }).click();
}

test("weighs nested parts once, replaces them with measured assembly mass, and persists for readers", async ({ page }) => {
  test.setTimeout(90000);
  await openBuild(page);
  const build = page.getByRole("region", { name: "Build weight" });
  await expect(build).toContainText("1 unmeasured");
  const plug = page.getByRole("button", { name: /^Actions for PLUG/ });
  await plug.press("Enter");
  await page.getByRole("menuitem", { name: "Edit weight" }).press("Enter");
  await expect(page.getByLabel("Target weight")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(plug).toBeFocused();
  await editWeight(page, "PLUG");
  await page.getByLabel("Target weight").fill("9");
  await page.getByLabel("Measured weight").fill("10");
  await page.getByRole("combobox", { name: "Mass unit" }).click();
  await page.getByRole("option", { name: "kg" }).click();
  await expect(page.getByLabel("Measured weight")).toHaveValue("0.01");
  const submit = page.getByRole("button", { name: "Save changes" });
  await submit.click();
  await expect(build).toContainText("60 g");
  await expect(build).toContainText("+6 g");
  await editWeight(page, "DASH");
  await page.getByLabel("Measured weight").fill("35");
  await submit.click();
  await expect(build).toContainText("70 g");
  await expect(build).toContainText("+16 g");
  await expect(build).toContainText("0 unmeasured");
  // The column shows the same total for the assembly, and for each part wherever it sits.
  await expect(page.getByRole("row").filter({ hasText: "DASH · A" })).toContainText("70 g");
  await expect(page.getByRole("button", { name: /^Dashboard 2/ })).toContainText("70 g");
  await partsView(page, "Part");
  await expect(page.getByRole("table", { name: "Totals" }).getByRole("row").filter({ hasText: "PLUG · A" })).toContainText("60 g+6 g from target");
  await page.goto("/production/bom?memberRole=project_member");
  await expect(build).toHaveCount(0);
  await partsView(page, "Weight");
  await expect(build).toContainText("70 g");
  await expect(plug).toHaveCount(0);
});

test("retains a draft after stale writes and failed saves", async ({ page }) => {
  test.setTimeout(60000);
  await openBuild(page);
  await editWeight(page, "PLUG");
  const field = page.getByLabel("Measured weight");
  await field.fill("12");
  await page.evaluate(() => {
    const bom = JSON.parse(localStorage.getItem("helix-local-bom-v1")!).S27;
    const part = bom.placements[1];
    localStorage.setItem("helix-local-bom-weights-v1:S27:" + part.buildId, JSON.stringify([
      { revisionId: part.revisionId, unit: part.unit, version: 1, measuredMg: 11000, targetMg: null },
    ]));
  });
  const save = page.getByRole("button", { name: "Save changes" });
  await save.click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Reload saved version" }).click();
  await expect(dialog).toContainText("11 g");
  await expect(field).toHaveValue("12");
  async function interrupt() {
    await page.evaluate(() => {
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key.startsWith("helix-local-bom-weights-v1")) {
          Storage.prototype.setItem = set;
          throw new Error("Interrupted");
        }
        set.call(this, key, value);
      };
    });
    await save.click();
  }
  await interrupt();
  await field.fill("13");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(field).toHaveValue("13");
  await expect(page.getByRole("button", { name: "Try again" })).toHaveCount(0);
  await field.fill("12");
  await interrupt();
  await expect(field).toHaveValue("12");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Build weight" })).toContainText("72 g");
});

test("keeps Bokmål controls reachable on a narrow screen", async ({ page }) => {
  test.setTimeout(60000);
  await page.setViewportSize({ width: 768, height: 812 });
  await openBuild(page);
  await page.evaluate(() => localStorage.setItem("helix-member-language-v1:alex@example.invalid", "nb"));
  await page.reload();
  await expect(page.getByRole("region", { name: "Bilens vekt" })).toContainText("1 uten måling");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(768);
  await page.getByRole("button", { name: /^Handlinger for PLUG/ }).click();
  await page.getByRole("menuitem", { name: "Rediger vekt" }).click();
  await expect(page.getByLabel("Målt vekt")).toBeVisible();
});

test("a background refresh cannot advance the weight draft version", async ({ page }) => {
  test.setTimeout(60000);
  await openBuild(page);
  await editWeight(page, "PLUG");
  await page.getByLabel("Measured weight").fill("12");
  await page.evaluate(() => {
    const part = JSON.parse(localStorage.getItem("helix-local-bom-v1")!).S27.placements[1];
    localStorage.setItem("helix-local-bom-weights-v1:S27:" + part.buildId, JSON.stringify([
      { revisionId: part.revisionId, unit: part.unit, version: 1, measuredMg: 11000, targetMg: 9000 },
    ]));
    const key = "helix-member-language-v1:alex@example.invalid";
    localStorage.setItem(key, "nb");
    window.dispatchEvent(new StorageEvent("storage", { key }));
  });
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("11 g");
  const field = dialog.getByLabel("Målt vekt");
  await expect(field).toHaveValue("12");
  await field.press("Enter");
  await dialog.getByRole("button", { name: "Last inn lagret versjon" }).click();
  await expect(field).toHaveValue("12");
  await expect(dialog.getByLabel("Målvekt")).toHaveValue("9");
  await dialog.locator("button[type=submit]").click();
  await expect(dialog).toHaveCount(0);
  const build = page.getByRole("region", { name: "Bilens vekt" });
  await expect(build).toContainText("72 g");
  await expect(build).toContainText("54 g");
});

test("Get started restores the selected build and its weights after pause and resume", async ({ page }) => {
  test.setTimeout(60000);
  await openBuild(page);
  await expect(page.getByRole("region", { name: "Build weight" })).toBeVisible();
  const here = page.url();
  await finishTour(page);
  await expect(page).toHaveURL(here);
  await expect(page.getByRole("region", { name: "Build weight" })).toBeVisible();
});
