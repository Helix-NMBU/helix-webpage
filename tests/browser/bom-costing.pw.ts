import { readFile } from "node:fs/promises";
import { recordAction } from "./parts-view";
import { expect, test, type Page } from "@playwright/test";

async function download(page: Page) {
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Export internal JSON" }).click(),
  ]);
  return readFile(await file.path(), "utf8");
}

async function openBuild(page: Page) {
  await page.goto("/production/bom");
  await expect(page.getByRole("button", { name: "New build" })).toBeVisible();
  await page.evaluate(() => {
    const { components } = JSON.parse(localStorage.getItem("helix-local-vehicle-catalog-v1")!);
    const subsystemId = components.find((item: { code: string }) => item.code === "CB-BODY").id;
    const buildId = crypto.randomUUID();
    const design = { id: crypto.randomUUID(), kind: "part", name: "Nose", partNumber: "BODY", revision: "A", source: "buy", drawingUrl: null };
    const parents = ["Left panel", "Right panel"].map((name, i) => ({
      ...design, name, partNumber: "PANEL-" + i, kind: "assembly", id: crypto.randomUUID(),
    }));
    const placements = parents.flatMap(parent => {
      const assembly = { id: crypto.randomUUID(), revisionId: parent.id, buildId, subsystemId, quantity: 1, ownerId: null, parentId: null, unit: "pcs" };
      return [assembly, { ...assembly, id: crypto.randomUUID(), revisionId: design.id, parentId: assembly.id, quantity: 2 }];
    });
    const spare = { ...design, id: crypto.randomUUID(), name: "Spare fastener", partNumber: "SPARE" };
    placements.push({ ...placements[0], id: crypto.randomUUID(), revisionId: spare.id, quantity: 30 });
    localStorage.setItem("helix-local-bom-v1", JSON.stringify({ S27: {
      version: 1, builds: [{ id: buildId, name: "Car" }], revisions: [design, ...parents, spare], placements,
    } }));
  });
  await page.reload();
  const tab = page.getByRole("tab", { name: "Cost & CO₂e" });
  await tab.press("Enter");
  return tab;
}

async function startReport(page: Page) {
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const fill = (label: string, value: string) => page.getByLabel(label, { exact: true }).fill(value);
  await button("New report").click();
  await fill("Competition event", "Autumn event");
  await fill("Rule version", "R2");
  await fill("Report currency (3 letters)", "EUR");
  await fill("Reporting scope", "Chassis and body");
  return { fill, button };
}

test("map a purchased part as made, freeze the event report and export the original calculation", async ({ page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 768, height: 720 });
  const tab = await openBuild(page);
  const { fill, button } = await startReport(page);
  await button("Create report").click();
  await expect(button("Freeze report")).toBeDisabled();
  const nose = page.getByRole("button", { name: /Actions for BODY.*Left panel/ });
  const review = page.getByRole("menuitem", { name: "Review costing" });
  const other = page.getByRole("button", { name: /Actions for BODY.*Right panel/ });
  await expect(other).toBeVisible();
  // The only action on a row has to fit at the narrowest supported width.
  await expect(nose).toBeInViewport({ ratio: 1 });
  await nose.press("Enter");
  await review.press("Enter");
  await expect(page.getByRole("dialog")).toContainText("Left panel");
  const add = button("Add input");
  await add.click();
  const remove = button("Remove input 2");
  await remove.hover();
  await expect(page.getByRole("tooltip")).toHaveText("Remove input 2");
  await page.getByText("Input 2", { exact: true }).hover();
  await page.getByLabel("Event system").hover();
  await expect(page.getByRole("tooltip")).toHaveCount(0);
  await remove.focus();
  await expect(page.getByRole("tooltip")).toHaveText("Remove input 2");
  await remove.press("Enter");
  await expect(remove).toHaveCount(0);
  await expect(add).toBeFocused();
  await fill("Event system", "Chassis");
  await fill("Event assembly", "Nose");
  await page.getByRole("combobox", { name: "Event classification" }).click();
  await page.getByRole("option", { name: "Make" }).click();
  await fill("Material, process or other input", "Modify nose");
  await fill("Amount per item", "0.5");
  await fill("Input unit", "h");
  await fill("Cost per input unit", "130");
  await fill("Source currency", "NOK");
  await fill("EUR per source currency unit", "0.1");
  await fill("kg CO₂e per input unit", "0,45");
  await button("Save placement").click();
  await expect(page.getByRole("dialog", { name: "Review placement" })).toBeVisible();
  await fill("Evidence for rates, conversion and emissions", "Workshop basis 2027");
  await button("Save placement").click();
  await expect(page.getByText("13 EUR · 0.45 kg CO₂e")).toBeVisible();
  const spare = page.getByRole("button", { name: /Actions for SPARE/ });
  for (const trigger of [spare, other, ...await page.getByRole("button", { name: /Actions for PANEL/ }).all()]) {
    await trigger.click();
    await review.click();
    await page.getByRole("switch", { name: "Include in report" }).click();
    await fill("Reason for exclusion", trigger === spare ? "Spare stock" : "Outside event scope");
    await button("Save placement").click();
  }
  await button("Freeze report").click();
  await page.keyboard.press("Escape");
  await expect(button("Freeze report")).toBeFocused();
  await button("Freeze report").click();
  await page.evaluate(() => {
    const key = "helix-local-vehicle-catalog-v1";
    const catalog = JSON.parse(localStorage.getItem(key)!);
    catalog.components.find((item: { code: string }) => item.code === "CB-BODY").name = "Revised bodywork";
    localStorage.setItem(key, JSON.stringify(catalog));
  });
  await button("Confirm freeze").click();
  await button("Reload saved version").click();
  await expect(page.getByRole("table", { name: "Costing" })).toContainText("Revised bodywork");
  await button("Freeze report").click();
  await button("Confirm freeze").click();
  const original = await download(page);
  expect(JSON.parse(original)).toMatchObject({ cost: "13", kgCO2e: "0.45",
    rows: expect.arrayContaining([expect.objectContaining({
      design: expect.objectContaining({ name: "Spare fastener" }), quantity: 30,
      mapping: { included: false, reason: "Spare stock" }, cost: "0", kgCO2e: "0",
    })]),
  });
  expect(JSON.parse(original).rows[1]).toMatchObject({ design: { source: "buy" }, mapping: { classification: "make" } });
  await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem("helix-local-bom-v1")!);
    state.S27.placements = [];
    state.S27.version++;
    localStorage.setItem("helix-local-bom-v1", JSON.stringify(state));
  });
  await page.reload();
  await tab.click();
  expect(await download(page)).toEqual(original);
  await expect(page.getByRole("row").filter({ hasText: /Nose.*Left panel/ })).toContainText("Chassis / Nose");
  await expect(page.getByRole("row").filter({ hasText: /Nose.*Right panel/ })).toContainText("Outside event scope");
  await page.goto("/production/bom?memberRole=project_member");
  await expect(page.getByRole("tab", { name: "Build" })).toBeVisible();
  await expect(tab).toHaveCount(0);
});

async function language(page: Page, value: string) {
  await page.evaluate(value => {
    const key = "helix-member-language-v1:alex@example.invalid";
    localStorage.setItem(key, value);
    window.dispatchEvent(new StorageEvent("storage", { key }));
  }, value);
}

test("keeps costing input on language changes and recovers only unrelated conflicts on explicit reload", async ({ page }) => {
  test.setTimeout(60000);
  await openBuild(page);
  const { fill, button } = await startReport(page);
  await language(page, "nb");
  await expect(page.getByLabel("Rapportens omfang")).toHaveValue("Chassis and body");
  await button("Opprett rapport").click();
  await page.getByRole("combobox", { name: "Intern rapport" }).click();
  await expect(page.getByRole("option")).toContainText("Utkast");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /^Handlinger for BODY.*Right panel/ }).click();
  await page.getByRole("menuitem", { name: "Vurder kostnad" }).click();
  await fill("System i konkurransen", "Chassis");
  await language(page, "en");
  await expect(page.getByLabel("Event system")).toHaveValue("Chassis");
  await expect(button("Discard edits and reload")).toHaveCount(0);
  await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem("helix-local-bom-v1")!);
    state.S27.version++;
    localStorage.setItem("helix-local-bom-v1", JSON.stringify(state));
  });
  await language(page, "nb");
  const reload = button("Last inn lagret versjon");
  await expect(reload).toBeVisible();
  await expect(page.getByLabel("System i konkurransen")).toHaveValue("Chassis");
  await reload.click();
  await expect(page.getByLabel("System i konkurransen")).toHaveValue("Chassis");
  await expect(reload).toHaveCount(0);
  await page.getByRole("switch", { name: "Ta med i rapporten" }).click();
  await fill("Grunn til utelatelse", "Outside scope");
  await page.evaluate(() => {
    const build = JSON.parse(localStorage.getItem("helix-local-bom-v1")!).S27.builds[0];
    const key = "helix-cost-reports-v1:S27:" + build.id;
    const reports = JSON.parse(localStorage.getItem(key)!);
    reports[0].version++;
    reports[0].rows[1].mapping = { included: false, reason: "Another member's note" };
    localStorage.setItem(key, JSON.stringify(reports));
  });
  await button("Lagre plassering").click();
  await expect(reload).toBeVisible();
  await language(page, "en");
  await button("Reload saved version").click();
  await expect(page.getByLabel("Reason for exclusion")).toHaveValue("Outside scope");
  await expect(button("Save placement")).toBeEnabled();
  await button("Save placement").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("row").filter({ hasText: /Nose.*Left panel/ })).toContainText("Another member's note");
  await expect(page.getByRole("row").filter({ hasText: /Nose.*Right panel/ })).toContainText("Outside scope");

  await recordAction(page, /BODY.*Right panel/, "Review costing");
  await fill("Reason for exclusion", "My second edit");
  await page.evaluate(() => {
    const build = JSON.parse(localStorage.getItem("helix-local-bom-v1")!).S27.builds[0];
    const key = "helix-cost-reports-v1:S27:" + build.id;
    const reports = JSON.parse(localStorage.getItem(key)!);
    reports[0].version++;
    reports[0].rows[3].mapping.reason = "Concurrent change";
    localStorage.setItem(key, JSON.stringify(reports));
  });
  await button("Save placement").click();
  await button("Reload saved version").click();
  await expect(page.getByLabel("Reason for exclusion")).toHaveValue("My second edit");
  await expect(button("Save placement")).toHaveCount(0);
  await button("Discard edits and reload").click();
  await expect(page.getByRole("row").filter({ hasText: /Nose.*Right panel/ })).toContainText("Concurrent change");
});

test("costing retries only the submitted draft while it is open and unchanged", async ({ page }) => {
  test.setTimeout(60000);
  await openBuild(page);
  const { button, fill } = await startReport(page);
  const retry = button("Try again");
  async function interrupt(submit = "Create report") {
    await page.evaluate(() => {
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key.startsWith("helix-cost-reports-v1:")) {
          Storage.prototype.setItem = set;
          throw new Error("Interrupted");
        }
        set.call(this, key, value);
      };
    });
    await button(submit).click();
    await expect(retry).toBeVisible();
  }
  await interrupt();
  await fill("Competition event", "Winter event");
  await retry.click();
  await expect(retry).toHaveCount(0);
  await expect(page.getByLabel("Competition event")).toHaveValue("Winter event");
  await interrupt();
  await page.keyboard.press("Escape");
  await retry.click();
  await expect(retry).toHaveCount(0);
  await expect(page.getByText("No event reports for this build.")).toBeVisible();
  await startReport(page);
  await interrupt();
  await retry.click();
  await expect(retry).toHaveCount(0);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(button("Freeze report")).toBeDisabled();
  const reports = await page.evaluate(() => {
    const build = JSON.parse(localStorage.getItem("helix-local-bom-v1")!).S27.builds[0];
    return JSON.parse(localStorage.getItem("helix-cost-reports-v1:S27:" + build.id)!);
  });
  expect(reports).toMatchObject([{ event: "Autumn event", version: 1 }]);

  await recordAction(page, "SPARE", "Review costing");
  await page.getByRole("switch", { name: "Include in report" }).click();
  await fill("Reason for exclusion", "Spare stock");
  await interrupt("Save placement");
  await page.evaluate(() => {
    const key = "helix-local-vehicle-catalog-v1";
    const catalog = JSON.parse(localStorage.getItem(key)!);
    catalog.components.find((item: { code: string }) => item.code === "CB-BODY").name = "Renamed bodywork";
    localStorage.setItem(key, JSON.stringify(catalog));
  });
  await retry.click();
  await button("Reload saved version").click();
  await expect(page.getByLabel("Reason for exclusion")).toHaveValue("Spare stock");
  await expect(button("Save placement")).toHaveCount(0);
  await button("Discard edits and reload").click();
  const spare = page.getByRole("row").filter({ hasText: "Spare fastener" });
  await expect(spare).toContainText("Renamed bodywork");
  await expect(spare).toContainText("Needs review");
});

test("a lost create response recovers only the matching report and keeps later edits visible", async ({ page }) => {
  test.setTimeout(60000);
  await openBuild(page);
  const { button, fill } = await startReport(page);
  await button("Create report").click();
  await expect(button("Freeze report")).toBeDisabled();

  async function loseResponse(event: string) {
    await startReport(page);
    await fill("Competition event", event);
    await fill("Report currency (3 letters)", "eur");
    await page.evaluate(() => {
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        set.call(this, key, value);
        if (key.startsWith("helix-cost-reports-v1:")) {
          Storage.prototype.setItem = set;
          throw new Error("Response lost after commit");
        }
      };
    });
    await button("Create report").click();
    await expect(button("Try again")).toBeVisible();
  }

  await loseResponse(" Winter event ");
  await button("Try again").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(button("Try again")).toHaveCount(0);
  const picker = page.getByRole("combobox", { name: "Internal report" });
  await expect(picker).toContainText("Winter event");

  await loseResponse("Spring event");
  await fill("Reporting scope", "Edited after submission");
  await button("Create report").click();
  await expect(button("Discard edits and reload")).toBeVisible();
  await expect(page.getByLabel("Reporting scope")).toHaveValue("Edited after submission");
  await expect(button("Create report")).toHaveCount(0);
  await button("Discard edits and reload").click();
  await expect(picker).toContainText("Spring event");
  const reports = await page.evaluate(() => {
    const build = JSON.parse(localStorage.getItem("helix-local-bom-v1")!).S27.builds[0];
    return JSON.parse(localStorage.getItem("helix-cost-reports-v1:S27:" + build.id)!);
  });
  expect(reports).toMatchObject([
    { event: "Autumn event", version: 1 },
    { event: "Winter event", currency: "EUR", version: 1 },
    { event: "Spring event", scope: "Chassis and body", version: 1 },
  ]);
});
