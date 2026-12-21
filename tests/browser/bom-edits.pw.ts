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
  await page.mouse.move(0,0);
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
