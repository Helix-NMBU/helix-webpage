import { readFile } from "node:fs/promises";
import { newEntry, partsView } from "./parts-view";
import { expect, test, type Page } from "@playwright/test";

const path = "/production/bom";
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

async function choose(page: Page, label: string, option: string) {
  await page.getByRole("combobox", { name: label, exact: true }).and(page.locator("button")).click();
  await page.getByRole("option", { name: option }).click();
}

/** Starts without anybody responsible for a subsystem. */
async function withoutOwners(page: Page) {
  await page.evaluate(() => {
    const key = "helix-local-vehicle-catalog-v1";
    localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)!), owners: {} }));
  });
}

async function build(page: Page, name: string) {
  await newEntry(page, "New build");
  await page.getByLabel("Build name").fill(name);
  await button(page, "Create build").click();
  await expect(page.getByRole("combobox", { name: /Car build/ })).toContainText(name);
}

async function revision(page: Page, name: string, rev: string, assembly = false) {
  await newEntry(page, "New revision");
  await choose(page, "Subsystem", "Dashboard");
  if (assembly) await choose(page, "Item type", "Assembly");
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel("Part number").fill(assembly ? "DASH" : "PLUG");
  await page.getByLabel("Revision", { exact: true }).fill(rev);
  await page.getByLabel("Drawing link (optional)").fill("https://example.org/drawing");
  await button(page, "Save revision").click();
  await expect(page.getByRole("tab", { name: "Season revisions" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

async function place(page: Page, name: string, quantity: string, parent?: string) {
  await newEntry(page, "Add placement");
  await choose(page, "Subsystem", "Dashboard");
  await choose(page, "Part or assembly", name);
  if (parent) await choose(page, "Parent assembly", parent);
  await choose(page, "Placement owner", "Sam Example");
  await page.getByLabel("Quantity per parent").fill("0");
  await button(page, "Add to build").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByLabel("Quantity per parent").fill(quantity);
  await button(page, "Add to build").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

test("shared revisions stay pinned per build and ordinary members can browse", async ({ page }) => {
  test.setTimeout(90000);
  await page.goto(path);
  await expect(page.locator('a[aria-current="page"][href="/production/bom"]')).toBeVisible();
  await build(page, "Track car");
  await withoutOwners(page);
  await build(page, "Prototype");
  await revision(page, "Instrument panel", "A", true);
  await place(page, "Instrument panel", "2");
  await revision(page, "Connector", "A");
  await place(page, "Connector", "3", "Instrument panel");
  await revision(page, "Connector", "B");
  await page.reload();
  await expect(page.getByRole("tab", { name: "Season revisions" })).toHaveAttribute("aria-selected", "true");
  await page.getByRole("tab", { name: "Build" }).click();
  const rows = page.getByRole("table", { name: "Placements" });
  await expect(rows).toContainText("PLUG · A · Connector");
  await expect(rows).not.toContainText("PLUG · B");
  await expect(rows).toContainText("Sam Example");
  await expect(rows.getByRole("link", { name: "Drawing" }).first()).toHaveAttribute("href", "https://example.org/drawing");
  await expect(rows).toContainText("3 pcs");
  await choose(page, "Car build · S27", "Track car");
  await expect(page.getByText("This build has no placements yet.")).toBeVisible();
  await choose(page, "Car build · S27", "Prototype");
  await expect(rows).toContainText("DASH · A · Instrument panel");
  await expect(page.getByRole("tab")).toHaveText(["Build", "Cost & CO₂e", "Season revisions", "Inventory", "Testing"]);
  await page.goto(page.url() + "&memberRole=project_member&tab=cost");
  await expect(page.getByRole("tab")).toHaveText(["Build", "Season revisions", "Inventory", "Testing"]);
  await expect(page.getByRole("tab", { name: "Build" })).toHaveAttribute("aria-selected", "true");
  await expect(rows).toContainText("Connector");
  for (const label of ["New", "New build"]) await expect(button(page, label)).toHaveCount(0);
  await button(page, "Download bill of materials").hover();
  await expect(page.getByRole("tooltip")).toHaveText("Download bill of materials");
  const [file] = await Promise.all([page.waitForEvent("download"), button(page, "Download bill of materials").press("Enter")]);
  expect(file.suggestedFilename()).toBe("bill-of-materials-s27-prototype.json");
  const bom = JSON.parse(await readFile(await file.path(), "utf8"));
  expect(bom).toMatchObject({
    season: "S27", build: { name: "Prototype" },
    placements: [{ partNumber: "DASH", buildQuantity: 2, parentId: null }, { partNumber: "PLUG", revision: "A", quantityPerParent: 3, buildQuantity: 6 }],
    totals: [{ partNumber: "DASH", quantity: 2 }, { partNumber: "PLUG", quantity: 6 }],
  });
  expect(bom.placements[1].parentId).toBe(bom.placements[0].id);
});

test("a stale build draft survives conflict and the user can dismiss it with the keyboard", async ({ page, context }) => {
  await page.goto(path);
  const second = await context.newPage();
  await second.goto(path);
  await newEntry(page, "New build");
  await page.getByLabel("Build name").fill("My car");
  await build(second, "Team car");
  await button(page, "Create build").click();
  await expect(page.getByText("Could not save the bill of materials")).toBeVisible();
  await expect(page.getByLabel("Build name")).toHaveValue("My car");
  await page.getByRole("dialog").getByRole("button", { name: "Reload saved version" }).click();
  await expect(page.getByLabel("Build name")).toHaveValue("My car");
  await expect(button(page, "Create build")).toBeEnabled();
  await page.keyboard.press("Escape");
  await expect(button(page, "New")).toBeFocused();
  await button(page, "Refresh parts").hover();
  await expect(page.getByRole("tooltip")).toContainText("Refresh parts");
  await button(page, "Refresh parts").focus();
  await expect(page.getByRole("tooltip")).toContainText("Refresh parts");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("combobox", { name: /Car build/ })).toContainText("Team car");
});

test("Bokmål labels and revision entry fit a narrow viewport", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 680 });
  await page.addInitScript(() => localStorage.setItem("helix-member-language-v1:alex@example.invalid", "nb"));
  await page.goto(path);
  await button(page, "Nytt bilbygg").click();
  await page.getByLabel("Navn på bilbygg").fill("   ");
  await button(page, "Opprett bilbygg").click();
  await expect(page.getByText("Oppgi et gyldig navn på bilbygget på opptil 120 tegn.")).toBeVisible();
  await page.getByLabel("Navn på bilbygg").fill("Prototype");
  await button(page, "Opprett bilbygg").click();
  await button(page, "Ny").click();
  await page.getByRole("menuitem", { name: "Ny revisjon" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(await page.getByRole("dialog").evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
});

test("a current subsystem owner can add a revision only within their assigned branch", async ({ page }) => {
  await page.goto(path);
  await build(page, "Test car");
  await withoutOwners(page);
  await page.goto("/departments/management/vehicle-systems");
  await button(page, "Open Electronics").click();
  await button(page, "Actions for Dashboard").click();
  await page.getByRole("menuitem", { name: "Edit" }).click();
  await button(page, "Choose responsible members").click();
  await page.getByRole("checkbox", { name: "Assign Alex Example responsibility" }).check();
  await button(page, "Done").click();
  await button(page, "Save").click();
  await expect(page.getByRole("dialog", { name: "Edit subsystem" })).toHaveCount(0);
  await page.goto(path + "?memberRole=project_member");
  await expect(button(page, "New revision")).toBeVisible();
  await expect(button(page, "New")).toHaveCount(0);
  await newEntry(page, "New revision");
  await page.getByRole("combobox", { name: "Subsystem" }).click();
  await expect(page.getByRole("option")).toHaveCount(1);
  await page.getByRole("option", { name: /Dashboard/ }).click();
  await expect(page.getByText("Responsible · Alex Example")).toBeVisible();
  await page.getByLabel("Name", { exact: true }).fill("Panel");
  await page.getByLabel("Part number").fill("PANEL-1");
  await page.getByLabel("Revision", { exact: true }).fill("A");
  await button(page, "Save revision").click();
  await expect(page.getByText("PANEL-1 · A · Panel")).toBeVisible();
});

test("collapse the assembly and trace its demand in the build totals", async ({ page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 768, height: 690 });
  await page.goto(path);
  await build(page, "Prototype");
  await revision(page, "Instrument panel", "A", true);
  await place(page, "Instrument panel", "2");
  await revision(page, "Connector", "A");
  await place(page, "Connector", "3", "Instrument panel");
  await place(page, "Connector", "2");
  const table = page.getByRole("table", { name: "Placements" });
  const assembly = table.getByRole("button", { name: /^DASH · A · Instrument panel/ });
  const uses = table.getByText("PLUG · A · Connector", { exact: true });
  await expect(uses).toHaveCount(2);
  await assembly.press("Space");
  await expect(assembly).toBeFocused();
  await expect(uses).toHaveCount(1);
  await assembly.click();
  await expect(uses).toHaveCount(2);
  const system = table.getByRole("button", { name: "Electronics 3" });
  await system.click();
  await expect(uses).toHaveCount(0);
  await system.press("Enter");
  await expect(table.getByText("6 pcs", { exact: true })).toBeVisible();
  expect(await table.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  await partsView(page, "Part");
  const totals = page.getByRole("table", { name: "Totals" });
  await expect(totals.getByText("8 pcs")).toBeVisible();
  const where = button(page, "Where used · PLUG · A · Connector (2)");
  await where.press("Enter");
  await expect(totals.getByText("Electronics / Dashboard / Instrument panel")).toBeVisible();
  await expect(totals.getByText("6 pcs")).toBeVisible();
  await where.click();
  await expect(totals.getByText("Electronics / Dashboard / Instrument panel")).toHaveCount(0);
});
