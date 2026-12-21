import { expect, test, type Page } from "@playwright/test";

async function seed(page: Page) {
  await page.goto("/production/bom");
  await expect(page.getByRole("button", { name: "New build" })).toBeVisible();
  await page.evaluate(() => {
    const { components } = JSON.parse(localStorage.getItem("helix-local-vehicle-catalog-v1")!);
    const subsystemId = components.find((item: { code: string }) => item.code === "LV-DASH").id;
    const buildId = crypto.randomUUID(), placementId = crypto.randomUUID(), revisionId = crypto.randomUUID();
    localStorage.setItem("helix-local-bom-v1", JSON.stringify({ S27: {
      version: 1, builds: [{ id: buildId, name: "Track car" }],
      revisions: [{ id: revisionId, kind: "part", name: "Wheel hub", partNumber: "HUB", revision: "A", source: "make", drawingUrl: null }],
      placements: [{ id: placementId, buildId, revisionId, subsystemId, quantity: 1, unit: "pcs", ownerId: null, parentId: null }],
    } }));
    const batchId = crypto.randomUUID(), first = crypto.randomUUID(), second = crypto.randomUUID();
    const row = { placementId, revisionId, unit: "pcs", at: "2026-01-01T00:00:00.000Z", quantity: 1,
      location: null, serial: null, batchId: null, componentId: null, receiptId: null };
    const at = "2026-01-03T00:00:00.000Z";
    localStorage.setItem("helix-local-bom-stock-v1:S27:" + buildId, JSON.stringify([
      { ...row, action: "add", id: batchId, location: "Shelf A", quantity: 2 },
      { ...row, action: "register", id: first, batchId, serial: "H1" },
      { ...row, action: "register", id: second, batchId, serial: "H2" },
      { ...row, action: "install", id: crypto.randomUUID(), componentId: first },
      { ...row, action: "remove", id: crypto.randomUUID(), componentId: first, at },
      { ...row, action: "install", id: crypto.randomUUID(), componentId: second, at },
    ]));
    const key = "helix-member-local-projects-v1";
    const work = JSON.parse(localStorage.getItem(key)!);
    const projectId = crypto.randomUUID(), milestoneId = crypto.randomUUID();
    work.projects.push({ ...work.projects[0], id: projectId, name: "Bench", departments: ["Electronics"] });
    work.tasks.push({ ...work.tasks[1], id: milestoneId, projectId, title: "Workshop review",
      kind: "milestone", milestoneId: null, status: "todo", assigneeIds: [] });
    work.tasks.push({ ...work.tasks[1], id: crypto.randomUUID(), projectId, title: "Inspect hub",
      milestoneId, status: "todo", assigneeIds: [] });
    localStorage.setItem(key, JSON.stringify(work));
  });
  await page.reload();
  await page.getByRole("tab", { name: "Testing", exact: true }).press("Enter");
}

async function draft(page: Page, day: string, setup: string, km: string) {
  await page.getByRole("button", { name: "Record run" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Run time").fill("2026-01-" + day + "T12:00");
  await dialog.getByLabel("Setup").fill(setup);
  await dialog.getByLabel("Distance (km)").fill(km);
  await dialog.getByLabel("Result").fill("Completed");
  await dialog.getByLabel("Feedback").fill("Check bearing");
}

test("preserves mileage by serial and keeps issues open after a linked task is completed", async ({ page }) => {
  test.setTimeout(60000);
  await seed(page);
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const dialog = page.getByRole("dialog");
  const submit = async (name: string) => {
    await dialog.getByRole("button", { name, exact: true }).click();
    await expect(dialog).toHaveCount(0);
  };
  await button("Record run").press("Enter");
  await page.keyboard.press("Escape");
  await expect(button("Record run")).toBeFocused();
  await draft(page, "02", "Dry", "12");
  await submit("Record run");
  await draft(page, "04", "Wet", "5");
  await submit("Record run");
  const first = page.getByRole("article", { name: /Dry/ });
  await expect(first).toContainText("Fitted components · H1");
  const usage = (serial: string) => page.locator("li").filter({ hasText: serial + " · HUB" });
  await expect(usage("H1")).toContainText("12 km");
  await expect(usage("H2")).toContainText("5 km");
  const pencil = first.getByRole("button", { name: /Correct distance/ });
  await pencil.hover();
  await expect(page.getByRole("tooltip")).toContainText("Dry");
  await page.mouse.move(0, 0);
  await pencil.focus();
  await expect(page.getByRole("tooltip")).toContainText("Dry");
  await pencil.press("Enter");
  await dialog.getByLabel("Distance (km)").fill("10");
  await submit("Correct distance");
  await first.getByRole("button", { name: "Report issue" }).click();
  await dialog.getByLabel("Blocking issue").fill("Inspect wear");
  await dialog.getByRole("combobox", { name: /Follow-up/ }).click();
  await expect(page.getByRole("option", { name: /Workshop review/ })).toHaveCount(0);
  await page.getByRole("option", { name: /Inspect hub/ }).click();
  await submit("Report issue");
  await page.evaluate(() => {
    const key = "helix-member-local-projects-v1";
    const work = JSON.parse(localStorage.getItem(key)!);
    const task = work.tasks.find((t: { title: string }) => t.title === "Inspect hub");
    task.status = "done";
    task.completedAt = new Date().toISOString();
    task.revision++;
    localStorage.setItem(key, JSON.stringify(work));
  });
  await page.setViewportSize({ width: 768, height: 844 });
  await page.reload();
  await expect(usage("H1")).toContainText("10 km");
  await expect(usage("H2")).toContainText("5 km");
  const open = button("Open issues (1)");
  const link = page.getByRole("link", { name: "Inspect hub" });
  await expect(link).toBeVisible();
  await open.press("Space");
  await expect(link).toBeHidden();
  await expect(open).toBeFocused();
  await open.press("Enter");
  await expect(link).toHaveAttribute("href", /^\/tasks\//);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const url = new URL(page.url());
  url.searchParams.set("memberRole", "project_member");
  await page.goto(url.toString());
  await expect(page.getByText("Inspect wear")).toBeVisible();
  await expect(link).toHaveCount(0);
  await expect(button("Resolve issue")).toHaveCount(0);
  await expect(button("Record run")).toHaveCount(0);
  url.searchParams.set("memberRole", "default");
  await page.goto(url.toString());
  await button("Resolve issue").click();
  await submit("Resolve issue");
  await page.reload();
  await expect(page.getByText("Open issues (0)")).toBeVisible();
  await expect(page.getByText("Resolved", { exact: true })).toBeVisible();
  const resolved = button("Resolved issues (1)");
  await resolved.click();
  await expect(page.getByText("Inspect wear")).toBeHidden();
  await resolved.press("Enter");
  await expect(page.getByText("Inspect wear")).toBeVisible();
});

test("reconciles one run after losing its response and preserves the entered values", async ({ page }) => {
  await seed(page);
  await draft(page, "02", "Dry", "12");
  await page.evaluate(() => {
    const save = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      save.call(this, key, value);
      if (key.startsWith("helix-local-bom-testing-v1:")) {
        Storage.prototype.setItem = save;
        throw new TypeError("Response lost");
      }
    };
  });
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Record run" }).click();
  await expect(dialog.getByLabel("Setup")).toHaveValue("Dry");
  await page.locator("[data-sonner-toast] button").filter({ hasText: "Try again" }).click();
  await expect(dialog).toHaveCount(0);
  await page.reload();
  await expect(page.getByText("Test runs (1)")).toBeVisible();
  await expect(page.getByRole("article")).toContainText("12 km");
});

// Hold the same local lock as the adapter so focus can replace the directory
// while the original write or access recheck is waiting for its transaction.
async function pauseHistory(page: Page) {
  await page.evaluate(() => new Promise<void>(ready => {
    void navigator.locks.request("helix-local-bom", () => new Promise<void>(release => {
      window.addEventListener("release-history", () => release(), { once: true });
      ready();
    }));
  }));
}

test("a focus refresh waits for the original save, then reads the committed run", async ({ page }) => {
  await seed(page);
  await draft(page, "02", "Dry", "12");
  await pauseHistory(page);
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Record run" }).click();
  await expect(dialog.getByLabel("Setup")).toBeDisabled();
  await page.evaluate(async () => {
    const read = Storage.prototype.getItem;
    Storage.prototype.getItem = function (key) {
      const value = read.call(this, key);
      if (key.startsWith("helix-local-bom-testing-v1:") && value) {
        sessionStorage.setItem("test-history-reloaded", value);
        Storage.prototype.getItem = read;
      }
      return value;
    };
    window.dispatchEvent(new Event("focus"));
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    window.dispatchEvent(new Event("release-history"));
  });
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => JSON.parse(sessionStorage.getItem("test-history-reloaded") ?? "[]")))
    .toMatchObject([{ setup: "Dry", metres: 12000 }]);
  await expect(page.getByText("Test runs (1)")).toBeVisible();
  await draft(page, "04", "Wet", "5");
  await dialog.getByRole("button", { name: "Record run" }).click();
  await expect(page.getByText("Test runs (2)")).toBeVisible();
  await expect(page.getByRole("article", { name: /Wet/ })).toContainText("5 km");
});

test("clears test controls on directory permission loss before history reload completes", async ({ page }) => {
  await seed(page);
  await draft(page, "02", "Dry", "12");
  await pauseHistory(page);
  await page.evaluate(() => {
    localStorage.setItem("helix-member-local-profile-v1", "project_member");
    window.dispatchEvent(new Event("focus"));
  });
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Record run" })).toHaveCount(0);
  await page.evaluate(() => window.dispatchEvent(new Event("release-history")));
  await expect(page.getByRole("button", { name: "Refresh test history" })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Record run" })).toHaveCount(0);
});
