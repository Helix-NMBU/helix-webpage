import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

async function download(page: Page) {
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Export internal JSON" }).click(),
  ]);
  return readFile(await file.path(), "utf8");
}

test("map a purchased part as made, freeze the event report and export the original calculation", async ({ page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 768, height: 720 });
  await page.goto("/production/bom");
  await expect(page.getByRole("button", { name: "New build" })).toBeVisible();
  await page.evaluate(() => {
    const { components } = JSON.parse(localStorage.getItem("helix-local-vehicle-catalog-v1")!);
    const subsystemId = components.find((item: { code: string }) => item.code === "CB-BODY").id;
    const buildId = crypto.randomUUID();
    const design = { id: crypto.randomUUID(), kind: "part", name: "Nose", partNumber: "BODY", revision: "A", source: "buy", drawingUrl: null };
    localStorage.setItem("helix-local-bom-v1", JSON.stringify({ S27: {
      version: 1, builds: [{ id: buildId, name: "Car" }], revisions: [design],
      placements: [{ id: crypto.randomUUID(), revisionId: design.id, buildId, subsystemId, quantity: 2, ownerId: null, parentId: null, unit: "pcs" }],
    } }));
  });
  await page.reload();
  const tab = page.getByRole("tab", { name: "Costing" });
  await tab.press("Enter");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const fill = (label: string, value: string) => page.getByLabel(label, { exact: true }).fill(value);
  await button("New report").click();
  await fill("Competition event", "Autumn event");
  await fill("Rule version", "R2");
  await fill("Report currency (3 letters)", "EUR");
  await fill("Reporting scope", "Chassis and body");
  await button("Create report").click();
  await expect(button("Freeze report")).toBeDisabled();
  const pencil = page.getByRole("button", { name: /Review costing · BODY/ });
  await pencil.hover();
  await expect(page.getByRole("tooltip")).toContainText("Nose");
  await page.mouse.move(0,0);
  await pencil.focus();
  await expect(page.getByRole("tooltip")).toContainText("Nose");
  await pencil.press("Enter");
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
  await button("Freeze report").click();
  await page.keyboard.press("Escape");
  await expect(button("Freeze report")).toBeFocused();
  await button("Freeze report").click();
  await button("Confirm freeze").click();
  const original = await download(page);
  expect(JSON.parse(original)).toMatchObject({ cost: "13", rows: [{ design: { source: "buy" }, mapping: { classification: "make" } }] });
  await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem("helix-local-bom-v1")!);
    state.S27.placements = [];
    state.S27.version++;
    localStorage.setItem("helix-local-bom-v1", JSON.stringify(state));
  });
  await page.reload();
  await tab.click();
  expect(await download(page)).toEqual(original);
  await page.goto("/production/bom?memberRole=project_member");
  await expect(page.getByRole("tab", { name: "Placements" })).toBeVisible();
  await expect(tab).toHaveCount(0);
});
