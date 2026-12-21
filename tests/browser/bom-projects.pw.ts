import { expect, test, type Page } from "@playwright/test";

async function seed(page: Page) {
  await page.goto("/production/bom");
  await expect(page.getByRole("button", { name: "New build" })).toBeVisible();
  return page.evaluate(() => {
    const { components } = JSON.parse(localStorage.getItem("helix-local-vehicle-catalog-v1")!);
    const subsystemId = components.find((item: { code: string }) => item.code === "LV-DASH").id;
    const key = "helix-member-local-projects-v1";
    const work = JSON.parse(localStorage.getItem(key)!);
    const first = { ...work.projects[0], name: "Chassis and Body" };
    const second = { ...first, id: crypto.randomUUID(), name: "Integrate and Test the Car", departments: ["Electronics"] };
    work.projects[0] = first;
    work.projects.push(second);
    localStorage.setItem(key, JSON.stringify(work));
    const buildId = crypto.randomUUID();
    const part = { id: crypto.randomUUID(), kind: "part", name: "Connector", partNumber: "PLUG", revision: "A", source: "buy", drawingUrl: null };
    const assembly = { ...part, id: crypto.randomUUID(), kind: "assembly", name: "Dashboard", partNumber: "DASH" };
    const panel = { id: crypto.randomUUID(), subsystemId, buildId, quantity: 2, ownerId: null, parentId: null, unit: "pcs", revisionId: assembly.id };
    const plug = { ...panel, id: crypto.randomUUID(), quantity: 3, parentId: panel.id, revisionId: part.id };
    localStorage.setItem("helix-local-bom-v1", JSON.stringify({ S27: {
      version: 5, builds: [{ id: crypto.randomUUID(), name: "Prototype" }, { id: buildId, name: "Track car" }],
      revisions: [assembly, part], placements: [panel, plug],
    } }));
    return { a: "/projects/" + first.id, b: "/projects/" + second.id, source: "/production/bom?build=" + buildId + "&placement=" + plug.id };
  });
}

async function choosePlug(page: Page) {
  await page.getByRole("region", { name: "Bill of materials" }).getByRole("combobox", { name: "Placement", exact: true }).press("Enter");
  await page.getByRole("option", { name: /PLUG · A/ }).click();
}

async function linkPlug(page: Page) {
  await choosePlug(page);
  await page.getByRole("button", { name: "Link placement", exact: true }).click();
  await expect(page.getByRole("link", { name: /PLUG · A/ })).toBeVisible();
}

test("two projects share the exact build placement and preserve demand when unlinked", async ({ page }) => {
  test.setTimeout(60000);
  const { a, b, source } = await seed(page);
  await page.goto(a);
  await page.getByRole("tab", { name: "Bill of materials" }).press("Enter");
  await expect(page).toHaveURL(a + "?tab=bom");
  await linkPlug(page);
  await expect(page.getByText("Track car / Electronics / Dashboard / Dashboard")).toBeVisible();
  await expect(page.getByText("6 pcs")).toBeVisible();
  await page.goto(b + "?tab=bom");
  await linkPlug(page);
  await page.getByRole("link", { name: /PLUG · A/ }).click();
  await expect(page).toHaveURL(source);
  const plug = page.getByRole("row").filter({ hasText: "PLUG · A" });
  await expect(plug).toBeFocused();
  await expect(plug.getByRole("link")).toHaveText(["Chassis and Body", "Integrate and Test the Car"]);
  await page.getByRole("tab", { name: "Totals" }).click();
  await expect(plug).toContainText("6 pcs");
  await page.getByRole("tab", { name: "Placements" }).click();
  await plug.getByRole("link", { name: "Chassis and Body" }).click();
  await expect(page).toHaveURL(a + "?tab=bom");
  const unlink = page.getByRole("button", { name: /Unlink placement · PLUG/ });
  await unlink.hover();
  await expect(page.getByRole("tooltip")).toContainText("Connector");
  await page.mouse.move(0,0);
  await unlink.focus();
  await expect(page.getByRole("tooltip")).toContainText("Connector");
  await unlink.press("Enter");
  await expect(page.getByText("No placements linked to this project.")).toBeVisible();
  await page.goto(source);
  await expect(plug.getByRole("link")).toHaveText(["Integrate and Test the Car"]);
  await expect(plug).toContainText("6 pcs");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("helix-local-bom-v1")!).S27.version)).toBe(5);
});

test("members can read their project's links without seeing unrelated references", async ({ page }) => {
  test.setTimeout(60000);
  const { a, b, source } = await seed(page);
  for (const project of [a, b]) {
    await page.goto(project + "?tab=bom");
    await linkPlug(page);
  }
  await page.setViewportSize({ width: 768, height: 720 });
  await page.goto(source + "&memberRole=project_member");
  const plug = page.getByRole("row").filter({ hasText: "PLUG · A" });
  await expect(plug.getByRole("link")).toHaveText(["Chassis and Body"]);
  await plug.getByRole("link").press("Enter");
  await expect(page.getByRole("link", { name: /PLUG · A/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Unlink placement|Link placement/ })).toHaveCount(0);
  expect(await page.getByRole("region", { name: "Project content" }).evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  const tab = await page.getByRole("tab", { name: "Bill of materials" }).boundingBox();
  const heading = await page.getByRole("heading", { name: "Bill of materials · S27" }).boundingBox();
  expect(heading!.y).toBeGreaterThan(tab!.y + tab!.height);
  await page.goto(b + "?tab=bom&memberRole=project_member");
  await expect(page.getByRole("tab", { name: "Tasks" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Bill of materials" })).toHaveCount(0);
});

test("stale project links reload without losing the selection and interrupted requests retry", async ({ page }) => {
  const { a } = await seed(page);
  await page.goto(a + "?tab=bom");
  await choosePlug(page);
  await page.evaluate(() => {
    const key = "helix-local-bom-v1";
    const saved = JSON.parse(localStorage.getItem(key)!);
    saved.S27.version++;
    saved.S27.placements[0].quantity = 3;
    localStorage.setItem(key, JSON.stringify(saved));
  });
  const link = page.getByRole("button", { name: "Link placement", exact: true });
  await link.click();
  await expect(link).toBeDisabled();
  await page.getByRole("region", { name: "Bill of materials" }).getByRole("button", { name: "Reload saved version" }).click();
  await expect(link).toBeEnabled();
  await page.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key === "helix-local-bom-projects-v1:S27") {
        Storage.prototype.setItem = write;
        throw new TypeError("Connection lost");
      }
      return write.call(this, key, value);
    };
  });
  await link.click();
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(page.getByRole("link", { name: /PLUG · A/ })).toBeVisible();
  await expect(page.getByText("9 pcs")).toBeVisible();
});

async function seedTask(page: Page) {
  const paths = await seed(page);
  const taskId = await page.evaluate(projectId => {
    const key = "helix-member-local-projects-v1";
    const work = JSON.parse(localStorage.getItem(key)!);
    const item = work.tasks.find((task: { title: string }) => task.title === "Confirm material delivery");
    const milestone = work.tasks.find((task: { id: string }) => task.id === item.milestoneId);
    work.tasks.push({ ...milestone, id: crypto.randomUUID(), projectId, title: "Ready for testing" });
    localStorage.setItem(key, JSON.stringify(work));
    return item.id as string;
  }, paths.b.split("/").pop()!);
  await page.goto(paths.a + "?tab=bom");
  await linkPlug(page);
  return { ...paths, task: "/tasks/" + taskId };
}

async function linkPanel(page: Page) {
  await page.getByRole("region", { name: "Bill of materials" }).getByRole("combobox", { name: "Placement", exact: true }).click();
  await page.getByRole("option", { name: /DASH · A/ }).click();
  await page.getByRole("button", { name: "Link placement", exact: true }).click();
  await expect(page.getByRole("link", { name: /DASH · A/ })).toBeVisible();
}

test("a task shares project placements and links back from both the build and the project", async ({ page }) => {
  test.setTimeout(90000);
  const { a, source, task } = await seedTask(page);
  await linkPanel(page);
  await page.goto(task);
  const original = await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem("helix-member-local-projects-v1")!);
    return { tasks: data.tasks, events: data.progressEvents };
  });
  await linkPlug(page);
  await linkPanel(page);
  await page.getByRole("link", { name: /PLUG · A/ }).click();
  await expect(page).toHaveURL(source);
  const plug = page.getByRole("row").filter({ hasText: "PLUG · A" });
  await plug.getByRole("link", { name: "Confirm material delivery" }).press("Enter");
  await expect(page).toHaveURL(task);
  await page.getByRole("link", { name: "Open project bill of materials" }).click();
  await expect(page).toHaveURL(a + "?tab=bom");
  await expect(page.getByRole("link", { name: "Confirm material delivery" })).toHaveCount(2);
  await page.getByRole("button", { name: /Unlink placement · PLUG/ }).click();
  await expect(page.getByText("Unlink this placement from its tasks first.")).toBeVisible();
  await page.getByRole("link", { name: "Confirm material delivery" }).first().click();
  await expect(page).toHaveURL(task);
  await page.getByRole("button", { name: /Unlink placement · PLUG/ }).press("Enter");
  await expect(page.getByRole("link", { name: /PLUG · A/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /DASH · A/ })).toBeVisible();
  expect(await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem("helix-member-local-projects-v1")!);
    return { tasks: data.tasks, events: data.progressEvents };
  })).toEqual(original);
  await page.setViewportSize({ width: 768, height: 780 });
  await page.goto(task + "?memberRole=project_member");
  await expect(page.getByRole("link", { name: /DASH · A/ })).toBeVisible();
  expect(await page.getByRole("article", { name: "Task content" }).evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await expect(page.getByRole("button", { name: /Unlink placement|Link placement/ })).toHaveCount(0);
});

test("task links are project-scoped and block reassignment until unlinked", async ({ page }) => {
  test.setTimeout(60000);
  const { task } = await seedTask(page);
  await page.goto(task);
  await choosePlug(page);
  await page.getByRole("region", { name: "Bill of materials" }).getByRole("combobox", { name: "Placement", exact: true }).click();
  await expect(page.getByRole("option", { name: /PLUG · A/ })).toBeVisible();
  await expect(page.getByRole("option", { name: /DASH · A/ })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Link placement", exact: true }).click();
  await expect(page.getByRole("link", { name: /PLUG · A/ })).toBeVisible();
  await page.getByRole("button", { name: "Confirm material delivery", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Edit task" });
  await dialog.getByRole("combobox", { name: "Project" }).click();
  await page.getByRole("option", { name: "Integrate and Test the Car" }).click();
  await dialog.getByRole("combobox", { name: "Milestone" }).click();
  await page.getByRole("option", { name: "Ready for testing" }).click();
  await dialog.getByRole("button", { name: "Save task" }).click();
  await expect(page.getByText(/Unlink the task's BOM placements/)).toBeVisible();
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await page.reload();
  await expect(page.getByRole("link", { name: /PLUG · A/ })).toBeVisible();
});
