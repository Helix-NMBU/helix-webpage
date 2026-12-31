import { expect, test, type Page } from "@playwright/test";
import { systemsMenu } from "./parts-view";

async function seed(page: Page) {
  await page.goto("/production/bom");
  await expect(systemsMenu(page)).toBeVisible();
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

async function prepareAllocation(page: Page) {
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
  const quantity = dialog.getByRole("spinbutton", { name: "Quantity", exact: true });
  await quantity.fill("4");
  return { trigger, dialog, choose, quantity };
}

test("buyers allocate existing lines, recover a stale draft and expose only quantities to readers", async ({
  page,
}) => {
  test.setTimeout(75000);
  page.setDefaultTimeout(10000);
  const { trigger, dialog, choose, quantity } = await prepareAllocation(page);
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
  // The form is disabled until the saved version has loaded.
  await expect(allocate).toBeEnabled();
  await allocate.press("Enter");
  await expect(quantity).toHaveValue("4");
  await page.getByRole("button", { name: "Try again", exact: true, includeHidden: true }).click();
  await expect(dialog.getByText("4 pcs")).toHaveCount(2);
  await page.setViewportSize({ width: 768, height: 760 });
  await choose("Purchase line", "Batch B");
  await quantity.fill("2");
  await allocate.click();
  await expect(dialog.getByText("6 pcs")).toHaveCount(3);
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await page.reload();
  await trigger.click();
  await expect(dialog.getByText("6 pcs")).toHaveCount(3);
  await dialog.getByRole("button", { name: /Release · .*Batch B/ }).click();
  await expect(dialog.getByText("4 pcs")).toHaveCount(2);
  await page.goto(page.url() + "&memberRole=project_member");
  await trigger.click();
  await expect(dialog.getByText("4 pcs")).toHaveCount(1);
  await expect(dialog).not.toContainText(/Dash plugs|Batch A|Release|Restricted draft|2026-1001/);
  await expect(dialog.getByRole("combobox")).toHaveCount(0);
});

test("sponsored and split receipts survive lost responses and voided supply stays in history", async ({ page }) => {
  test.setTimeout(75000);
  page.setDefaultTimeout(10000);
  await seed(page);
  const trigger = page.getByRole("button", { name: /Supply · PLUG/ });
  const dialog = page.getByRole("dialog", { name: "Supply", exact: true });
  const summary = (label: string) => dialog.locator("dl div").filter({ hasText: label }).locator("dd");
  await trigger.click();
  await dialog.getByRole("button", { name: "Add sponsored supply" }).press("Enter");
  await dialog.getByLabel("Sponsored quantity").fill("2");
  await dialog.getByRole("button", { name: "Add commitment" }).click();
  await expect(summary("Received")).toHaveText("0 pcs");
  await dialog.getByLabel("Delivery quantity").fill("2");
  await dialog.getByRole("button", { name: /Record receipt · Sponsored/ }).click();
  await expect(summary("Received")).toHaveText("2 pcs");

  await dialog.getByRole("combobox", { name: "Approved budget entry" }).press("Enter");
  await page.getByRole("option", { name: /Dash plugs/ }).click();
  await dialog.getByRole("button", { name: "Link budget entry", exact: true }).click();
  await dialog.getByRole("combobox", { name: "Purchase line" }).click();
  await page.getByRole("option", { name: /Batch A/ }).click();
  await dialog.getByRole("spinbutton", { name: "Quantity", exact: true }).fill("3");
  await dialog.getByRole("button", { name: "Allocate" }).click();
  await expect(summary("Committed")).toHaveText("5 pcs");
  const purchase = dialog.getByRole("listitem").filter({ hasText: "Batch A" });
  const amount = purchase.getByLabel("Delivery quantity");
  const record = purchase.getByRole("button", { name: /Record receipt/ });
  await amount.fill("2");
  await page.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      write.call(this, key, value);
      if (key === "helix-local-bom-supply-v1:S27") {
        Storage.prototype.setItem = write;
        throw new TypeError("Response lost");
      }
    };
  });
  await record.press("Enter");
  await page.getByRole("button", { name: "Try again", exact: true, includeHidden: true }).click();
  await expect(summary("Received")).toHaveText("4 pcs");
  await dialog.getByRole("combobox", { name: "Purchase line" }).click();
  await page.getByRole("option", { name: /Batch A.*1 available/ }).click();
  await dialog.getByLabel("Additional quantity").fill("1");
  await dialog.getByRole("button", { name: "Increase allocation" }).click();
  await expect(summary("Committed")).toHaveText("6 pcs");
  await expect(purchase.getByRole("button", { name: /Receipts \(1\)/ })).toBeVisible();
  await amount.fill("1");
  await record.click();
  await expect(summary("Outstanding")).toHaveText("1 pcs");
  await page.reload();
  await page.setViewportSize({ width: 768, height: 760 });
  await trigger.click();
  await expect(summary("Received")).toHaveText("5 pcs");
  await purchase.getByRole("button", { name: /Receipts \(2\)/ }).press("Enter");
  await expect(purchase.locator("time")).toHaveCount(2);
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.evaluate(() => {
    const key = "helix-project-purchases-local-v1";
    const ledger = JSON.parse(localStorage.getItem(key)!);
    ledger.overrides = { [Object.keys(ledger.records)[0]]: { status: "voided" } };
    localStorage.setItem(key, JSON.stringify(ledger));
  });
  await page.reload();
  await trigger.click();
  await expect(summary("Outstanding")).toHaveText("4 pcs");
  await expect(dialog.getByText("Invalid allocation", { exact: true })).toBeVisible();
  await expect(dialog.getByRole("button", { name: /Receipts \(2\)/ })).toBeVisible();
  await expect(dialog.getByRole("button", { name: /Record receipt/ })).toHaveCount(0);
  await dialog.getByRole("button", { name: /Release remaining 1 pcs/ }).click();
  await expect(dialog.getByRole("button", { name: /Release remaining/ })).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: /Receipts \(2\)/ })).toBeVisible();
});

test("supply uses the current revision and requires confirmation when the target changes", async ({ page }) => {
  await seed(page);
  const trigger = page.getByRole("button", { name: /Supply · PLUG · A/ });
  const dialog = page.getByRole("dialog", { name: "Supply", exact: true });
  const confirm = dialog.getByRole("button", { name: "Confirm revision and unit" });
  const sponsor = dialog.getByRole("button", { name: "Add sponsored supply" });
  await expect(trigger).toBeVisible();
  await page.evaluate(() => {
    const key = "helix-local-bom-v1";
    const saved = JSON.parse(localStorage.getItem(key)!);
    const revision = { ...saved.S27.revisions[0], id: crypto.randomUUID(), revision: "B", name: "Replacement" };
    saved.S27.revisions.push(revision);
    saved.S27.placements[0].revisionId = revision.id;
    saved.S27.version++;
    localStorage.setItem(key, JSON.stringify(saved));
  });
  await trigger.click();
  await expect(dialog).toContainText("PLUG · B · Replacement");
  await expect(sponsor).toHaveCount(0);
  await confirm.press("Enter");
  await sponsor.click();
  await dialog.getByLabel("Sponsored quantity").fill("2");
  await page.evaluate(() => {
    const key = "helix-local-bom-v1";
    const saved = JSON.parse(localStorage.getItem(key)!);
    saved.S27.placements[0].unit = "sets";
    saved.S27.version++;
    localStorage.setItem(key, JSON.stringify(saved));
  });
  await dialog.getByRole("button", { name: "Add commitment" }).click();
  await dialog.getByRole("button", { name: "Reload saved version" }).click();
  await expect(dialog).toContainText("6 sets");
  await expect(sponsor).toHaveCount(0);
  await confirm.click();
  await sponsor.click();
  await expect(dialog.getByLabel("Sponsored quantity")).toHaveValue("");
  await expect(dialog).not.toContainText("PLUG · A");
});

test("failed focus refresh keeps supply drafts read-only until recovery and access loss clears them", async ({
  page,
}) => {
  await seed(page);
  await page.getByRole("button", { name: /Supply · PLUG/ }).click();
  const dialog = page.getByRole("dialog", { name: "Supply", exact: true });
  await dialog.getByRole("button", { name: "Add sponsored supply" }).click();
  const quantity = dialog.getByLabel("Sponsored quantity");
  const add = dialog.getByRole("button", { name: "Add commitment" });
  await quantity.fill("2");
  await page.evaluate(() => {
    const read = Storage.prototype.getItem;
    localStorage.setItem("simulate-project-read-failure", "yes");
    Storage.prototype.getItem = function (key) {
      if (key === "helix-local-bom-projects-v1:S27" && read.call(this, "simulate-project-read-failure")) {
        throw new TypeError("Connection lost");
      }
      return read.call(this, key);
    };
    window.dispatchEvent(new Event("focus"));
  });
  const reload = dialog.getByRole("button", { name: "Reload saved version" });
  await expect(reload).toBeEnabled();
  await expect(quantity).toHaveValue("2");
  await expect(add).toBeDisabled();
  await page.evaluate(() => localStorage.removeItem("simulate-project-read-failure"));
  await reload.press("Enter");
  await expect(add).toBeEnabled();
  await expect(quantity).toHaveValue("2");
  await page.evaluate(() => {
    localStorage.setItem("helix-local-bom-projects-v1:S27", "{}");
    window.dispatchEvent(new Event("focus"));
  });
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("No placements linked to this project.")).toBeVisible();
});

test("two buyers preserve unrelated drafts across focus refresh and conflict recovery", async ({ page, context }) => {
  test.setTimeout(75000);
  await seed(page);
  const openSupply = async (buyer: Page) => {
    await buyer.getByRole("button", { name: /Supply · PLUG/ }).click();
    return buyer.getByRole("dialog", { name: "Supply", exact: true });
  };
  const selectLine = async (buyer: Page, line: RegExp) => {
    await buyer.getByRole("combobox", { name: "Purchase line" }).click();
    await buyer.getByRole("option", { name: line }).click();
  };
  const draft = await openSupply(page);
  await draft.getByRole("combobox", { name: "Approved budget entry" }).click();
  await page.getByRole("option", { name: /Dash plugs/ }).click();
  await draft.getByRole("button", { name: "Link budget entry", exact: true }).click();
  await selectLine(page, /Batch B/);
  const line = draft.getByRole("combobox", { name: "Purchase line" });
  const quantity = draft.getByRole("spinbutton", { name: "Quantity", exact: true });
  await quantity.fill("2");
  await draft.getByRole("button", { name: "Add sponsored supply" }).click();
  const sponsored = draft.getByLabel("Sponsored quantity");
  await sponsored.fill("1");

  const buyer = await context.newPage();
  const url = new URL(page.url());
  url.searchParams.set("budgetRole", "head_of_finance");
  await buyer.goto(url.href);
  const other = await openSupply(buyer);
  await selectLine(buyer, /Batch A/);
  await other.getByRole("spinbutton", { name: "Quantity", exact: true }).fill("1");
  await other.getByRole("button", { name: "Allocate" }).click();
  await expect(other.locator("dl div").filter({ hasText: "Committed" })).toContainText("1 pcs");

  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  const committed = draft.locator("dl div").filter({ hasText: "Committed" });
  await expect(committed).toContainText("1 pcs");
  await expect(line).toContainText("Batch B");
  await expect(quantity).toHaveValue("2");
  await expect(sponsored).toHaveValue("1");

  await selectLine(buyer, /Batch A/);
  await other.getByLabel("Additional quantity").fill("1");
  await other.getByRole("button", { name: "Increase allocation" }).click();
  await expect(other.locator("dl div").filter({ hasText: "Committed" })).toContainText("2 pcs");
  // Submit the still-open tab without bringing it to the front first.
  const allocate = draft.getByRole("button", { name: "Allocate" });
  await expect(allocate).toBeEnabled();
  await allocate.dispatchEvent("click");
  await draft.getByRole("button", { name: "Reload saved version" }).press("Enter");
  await expect(committed).toContainText("2 pcs");
  await expect(line).toContainText("Batch B");
  await expect(quantity).toHaveValue("2");
  await expect(sponsored).toHaveValue("1");

  const amount = draft.getByRole("listitem").filter({ hasText: "Batch A" }).getByLabel("Delivery quantity");
  await amount.fill("1");
  await other.getByLabel("Delivery quantity").fill("1");
  await other.getByRole("button", { name: /Record receipt/ }).click();
  await expect(other.locator("dl div").filter({ hasText: "Received" })).toContainText("1 pcs");
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(draft.locator("dl div").filter({ hasText: "Received" })).toContainText("1 pcs");
  await expect(amount).toHaveValue("1");
  await allocate.click();
  await expect(committed).toContainText("4 pcs");
  await expect(quantity).toHaveValue("");
  await expect(sponsored).toHaveValue("1");
  await expect(amount).toHaveValue("1");
  await buyer.close();
});

test("a lost sponsorship response requires checking saved quantities and clears only that draft", async ({ page }) => {
  await seed(page);
  await page.getByRole("button", { name: /Supply · PLUG/ }).click();
  const dialog = page.getByRole("dialog", { name: "Supply", exact: true });
  const entry = dialog.getByRole("combobox", { name: "Approved budget entry" });
  await entry.click();
  await page.getByRole("option", { name: /Dash plugs/ }).click();
  await dialog.getByRole("button", { name: "Add sponsored supply" }).click();
  const sponsored = dialog.getByLabel("Sponsored quantity");
  await sponsored.fill("1");
  await page.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      write.call(this, key, value);
      if (key === "helix-local-bom-supply-v1:S27") {
        Storage.prototype.setItem = write;
        throw new TypeError("Response lost");
      }
    };
  });
  const submit = dialog.getByRole("button", { name: "Add commitment" });
  await submit.click();
  await dialog.getByRole("button", { name: "Reload saved version" }).press("Enter");
  await expect(dialog.getByRole("button", { name: "Keep draft" })).toBeVisible();
  await expect(submit).toBeDisabled();
  await expect(sponsored).toHaveValue("1");
  await dialog.getByRole("button", { name: "Clear draft" }).click();
  await expect(sponsored).toHaveCount(0);
  await expect(entry).toContainText("Dash plugs");
  await expect(dialog.locator("dl div").filter({ hasText: "Committed" })).toContainText("1 pcs");
});

for (const revokeProject of [false, true]) {
  test(`a denied supply write rechecks ${revokeProject ? "revoked" : "readable"} project access without focus`, async ({
    page,
  }) => {
    await seed(page);
    const trigger = page.getByRole("button", { name: /Supply · PLUG/ });
    await trigger.click();
    const dialog = page.getByRole("dialog", { name: "Supply", exact: true });
    await dialog.getByRole("combobox", { name: "Approved budget entry" }).click();
    await page.getByRole("option", { name: /Dash plugs/ }).click();
    await page.evaluate((revoked) => {
      localStorage.setItem("helix-member-local-profile-v1", "project_member");
      if (revoked) {
        const key = "helix-member-local-projects-v1";
        const work = JSON.parse(localStorage.getItem(key)!);
        work.projects[0].departments = ["Electronics"];
        localStorage.setItem(key, JSON.stringify(work));
      }
    }, revokeProject);
    await dialog.getByRole("button", { name: "Link budget entry", exact: true }).click();
    if (revokeProject) {
      await expect(page).toHaveURL("/projects");
      await expect(dialog).toHaveCount(0);
      await expect(page.getByText(/PLUG · A/)).toHaveCount(0);
    } else {
      await dialog.getByRole("button", { name: "Try again" }).click();
      await expect(dialog).toContainText("Outstanding");
      await expect(dialog).not.toContainText(/Dash plugs|Add sponsored supply/);
      await page.keyboard.press("Escape");
      await expect(trigger).toBeVisible();
      await expect(page.getByRole("button", { name: /Unlink placement/ })).toHaveCount(0);
    }
  });
}

test("a revision change lets a buyer release just the unreceived balance to another placement", async ({ page }) => {
  test.setTimeout(75000);
  page.setDefaultTimeout(10000);
  const { dialog, choose, quantity } = await prepareAllocation(page);
  await dialog.getByRole("button", { name: "Allocate" }).click();
  await dialog.getByRole("spinbutton", { name: "Delivery quantity" }).fill("1");
  await dialog.getByRole("button", { name: /Record receipt/ }).click();
  await expect(dialog.getByText(/Receipts \(1\)/)).toBeVisible();
  await page.keyboard.press("Escape");
  await page.evaluate(() => {
    const key = "helix-local-bom-v1",
      state = JSON.parse(localStorage.getItem(key)!),
      bom = state.S27,
      p = bom.placements[0];
    const rev = { ...bom.revisions[0], id: crypto.randomUUID(), revision: "B" };
    bom.revisions.push(rev);
    bom.placements.push({ ...p, id: crypto.randomUUID() });
    p.revisionId = rev.id;
    bom.version += 3;
    localStorage.setItem(key, JSON.stringify(state));
    const lkey = "helix-local-bom-projects-v1:S27",
      links = JSON.parse(localStorage.getItem(lkey)!);
    const link = Object.values(links)[0] as { linkVersion: number; placementIds: string[] };
    link.linkVersion++;
    link.placementIds.push(bom.placements[1].id);
    localStorage.setItem(lkey, JSON.stringify(links));
  });
  await page.reload();
  await page.getByRole("button", { name: /Supply · PLUG · B/ }).click();
  await expect(dialog.getByText("Invalid allocation", { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: /Release remaining 3 pcs/ }).click();
  await expect(dialog.getByRole("button", { name: /Release remaining/ })).toHaveCount(0);
  await expect(dialog.getByText(/Receipts \(1\)/)).toContainText("1 pcs");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /Supply · PLUG · A/ }).click();
  await choose("Approved budget entry", "Dash plugs");
  await dialog.getByRole("button", { name: "Link budget entry", exact: true }).click();
  await dialog.getByRole("combobox", { name: "Purchase line", exact: true }).click();
  await expect(page.getByRole("option", { name: /Batch B/ })).toBeVisible();
  await page.getByRole("option", { name: /Batch A.*3 available/ }).click();
  await quantity.fill("3");
  await dialog.getByRole("button", { name: "Allocate" }).click();
  await expect(dialog.getByText("3 pcs")).toHaveCount(2);
});

test("unlink after sponsored receipt", async ({ page }) => {
  await seed(page);
  await page.getByRole("button", { name: /Supply · PLUG/ }).click();
  const dialog = page.getByRole("dialog", { name: "Supply", exact: true });
  await dialog.getByRole("button", { name: "Add sponsored supply" }).click();
  await dialog.getByRole("spinbutton", { name: "Sponsored quantity" }).fill("1");
  await dialog.getByRole("button", { name: "Add commitment" }).click();
  await dialog.getByRole("spinbutton", { name: "Delivery quantity" }).fill("1");
  await dialog.getByRole("button", { name: /Record receipt/ }).click();
  await expect(dialog.getByText(/Receipts \(1\)/)).toBeVisible();
  await page.keyboard.press("Escape");
  const unlink = page.getByRole("button", { name: /Unlink placement · PLUG/ });
  await unlink.click();
  await expect(unlink).toHaveCount(0);
  await page.goto("/production/bom");
  const row = page.getByRole("row").filter({ hasText: "PLUG · A" });
  await expect(row).toContainText("Committed 1 · Received 1 · Outstanding 5 pcs");
  await expect(row.getByRole("list", { name: "Linked projects" })).toHaveCount(0);
  await expect(row).not.toContainText("Batch A");
  await page.goBack();
  await page.reload();
  await expect(page.getByText("No placements linked to this project.")).toBeVisible();
  await page.getByRole("combobox", { name: "Placement", exact: true }).click();
  await page.getByRole("option", { name: /PLUG · A/ }).click();
  await page.getByRole("button", { name: "Link placement", exact: true }).click();
  await page.getByRole("button", { name: /Supply · PLUG/ }).click();
  await expect(dialog.getByText(/Receipts \(1\)/)).toContainText("1 pcs");
});

test("a part with no allocations shows its quantity and status without purchase details", async ({ page }) => {
  await seed(page);
  await page.goto("/production/bom?memberRole=project_member");
  const row = page.getByRole("row").filter({ hasText: "PLUG · A" });
  await expect(row).toContainText("6 pcs");
  await expect(row).toContainText("Designed");
  await expect(row).not.toContainText("Committed");
  await expect(row).not.toContainText("Batch A");
});
