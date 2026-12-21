import { expect, test, type Page } from "@playwright/test";

async function seed(page: Page) {
  await page.goto("/production/bom");
  await expect(page.getByRole("button", { name: "New build" })).toBeVisible();
  const projectId = await page.evaluate(() => {
    const { components } = JSON.parse(localStorage.getItem("helix-local-vehicle-catalog-v1")!);
    const subsystemId = components.find((item: { code: string }) => item.code === "LV-DASH").id;
    const work = JSON.parse(localStorage.getItem("helix-member-local-projects-v1")!);
    const project = work.projects[0],
      projectId = project.id;
    const responsibleDepartmentId = work.departments.find((team: { name: string }) =>
      project.departments.includes(team.name),
    ).id;
    const buildId = crypto.randomUUID();
    const part = {
      id: crypto.randomUUID(),
      kind: "part",
      name: "Connector",
      partNumber: "PLUG",
      revision: "A",
      source: "buy",
      drawingUrl: null,
    };
    const placement = {
      id: crypto.randomUUID(),
      subsystemId,
      buildId,
      quantity: 6,
      ownerId: null,
      parentId: null,
      unit: "pcs",
      revisionId: part.id,
    };
    localStorage.setItem(
      "helix-local-bom-v1",
      JSON.stringify({
        S27: {
          version: 1,
          builds: [{ id: buildId, name: "Track car" }],
          revisions: [part],
          placements: [placement],
        },
      }),
    );
    localStorage.setItem(
      "helix-local-bom-projects-v1:S27",
      JSON.stringify({ [projectId]: { linkVersion: 1, placementIds: [placement.id] } }),
    );
    const budgetItemId = crypto.randomUUID(),
      systemId = "90000000-0000-4000-8000-000000000001";
    const entry = {
      budgetItemId,
      systemId,
      entryId: budgetItemId,
      publicRef: "BI-01",
      description: "Dash plugs",
      category: "material",
      plannedNok: "100.00",
      actualNok: "90.00",
      priority: "P2",
      ordinaryPriority: "P2",
      reuseStatus: "new",
      status: "active",
      completion: "complete",
    };
    const budget = {
      id: crypto.randomUUID(),
      projectId,
      projectName: project.name,
      responsibleDepartmentId,
      revision: 1,
      seasonCode: "S27",
      approvedTotalNok: "100.00",
      pendingTotalNok: "90.00",
      approvedVersionId: "v1",
      approvedVersion: { id: "v1", status: "approved", entries: [entry] },
      pendingStage: "draft",
      pendingVersion: { id: "v2", status: "draft", entries: [{ ...entry, description: "Restricted draft" }] },
    };
    localStorage.setItem(
      "helix-project-budgets-local-v1",
      JSON.stringify({ version: 1, budgets: [budget], requests: {} }),
    );
    const id = crypto.randomUUID();
    const purchase = {
      id,
      projectId,
      responsibleDepartmentId,
      publicRef: "2026-1001",
      purchase: {
        buyerName: "A Buyer",
        supplierName: "Vendor",
        paymentMethod: "team_account",
        documentKind: "receipt",
        purchaseDate: "2026-01-05",
        justification: "Dashboard parts",
        uploadIds: [crypto.randomUUID()],
        lines: ["Batch A", "Batch B"].map((description) => ({
          description,
          systemId,
          budgetItemId,
          unbudgeted: false,
          quantity: "4",
          amountNok: "45.00",
        })),
      },
    };
    localStorage.setItem("helix-project-purchases-local-v1", JSON.stringify({ records: { [id]: purchase } }));
    return projectId;
  });
  await page.goto("/projects/" + projectId + "?tab=bom&budgetRole=finance");
}

test("buyers allocate existing lines, recover a stale draft and expose only quantities to readers", async ({
  page,
}) => {
  test.setTimeout(75000);
  page.setDefaultTimeout(10000);
  await seed(page);
  const trigger = page.getByRole("button", { name: /Supply · PLUG/ });
  const dialog = page.getByRole("dialog", { name: "Supply", exact: true });
  const choose = async (name: string, option: string) => {
    await dialog.getByRole("combobox", { name, exact: true }).press("Enter");
    await expect(page.getByRole("option", { name: /Restricted draft/ })).toHaveCount(0);
    await page.getByRole("option", { name: new RegExp(option) }).click();
  };
  await trigger.press("Enter");
  await choose("Approved budget entry", "Dash plugs");
  await dialog.getByRole("button", { name: "Link budget entry", exact: true }).click();
  await choose("Purchase line", "Batch A");
  const quantity = dialog.getByRole("spinbutton");
  await quantity.fill("4");
  await page.evaluate(() => {
    const key = "helix-local-bom-v1";
    const saved = JSON.parse(localStorage.getItem(key)!);
    saved.S27.version++;
    localStorage.setItem(key, JSON.stringify(saved));
  });
  const allocate = dialog.getByRole("button", { name: "Allocate" });
  await allocate.click();
  await dialog.getByRole("button", { name: "Reload saved version" }).click();
  await expect(quantity).toHaveValue("4");
  await page.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "helix-local-bom-supply-v1:S27") {
        Storage.prototype.setItem = write;
        throw new TypeError("Connection lost");
      }
      return write.call(this, key, value);
    };
  });
  await allocate.press("Enter");
  await expect(quantity).toHaveValue("4");
  await page.getByRole("button", { name: "Try again", exact: true, includeHidden: true }).click();
  await expect(dialog.getByText("4 pcs")).toHaveCount(2);
  await page.setViewportSize({ width: 768, height: 760 });
  await choose("Purchase line", "Batch B");
  await quantity.fill("2");
  await allocate.click();
  await expect(dialog.getByText("6 pcs")).toHaveCount(2);
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await page.reload();
  await trigger.click();
  await expect(dialog.getByText("6 pcs")).toHaveCount(2);
  await dialog.getByRole("button", { name: /Release · .*Batch B/ }).click();
  await expect(dialog.getByText("4 pcs")).toHaveCount(2);
  await page.goto(page.url() + "&memberRole=project_member");
  await trigger.click();
  await expect(dialog.getByText("4 pcs")).toHaveCount(1);
  await expect(dialog).not.toContainText(/Dash plugs|Batch A|Release|Restricted draft|2026-1001/);
  await expect(dialog.getByRole("combobox")).toHaveCount(0);
});
