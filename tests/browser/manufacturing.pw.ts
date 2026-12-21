import { expect, test, type Page } from "@playwright/test";
import type { ProjectWorkspace } from "../../src/features/ProjectManagement/types";

const title = "Assemble suspension mounts";
const jig = "Make suspension arm jig";
const drawing = "https://example.invalid/arm-b";
async function seed(page: Page, assigned = true) {
  await page.goto("/production/bom");
  await expect(page.getByRole("button", { name: "New build" })).toBeVisible();
  return page.evaluate(({ title, jig, drawing, assigned }) => {
    const key = "helix-member-local-projects-v1";
    const work: ProjectWorkspace = JSON.parse(localStorage.getItem(key)!);
    const task = work.tasks.find(item => item.title === title)!;
    const tooling = work.tasks.find(item => item.title === "Confirm material delivery")!;
    task.taskType = "manufacturing";
    if (assigned) task.assigneeIds = [work.viewerId];
    Object.assign(tooling, { taskType: "manufacturing", title: jig, status: "in_progress", blockedReason: "" });
    localStorage.setItem(key, JSON.stringify(work));
    const { components } = JSON.parse(localStorage.getItem("helix-local-vehicle-catalog-v1")!);
    const subsystemId = components.find((item: { code: string }) => item.code === "LV-DASH").id;
    const buildId = crypto.randomUUID();
    const arm = { id: crypto.randomUUID(), kind: "part", name: "Suspension arm", partNumber: "ARM", revision: "B", source: "make", drawingUrl: drawing };
    const old = { ...arm, id: crypto.randomUUID(), revision: "A", drawingUrl: "https://example.invalid/arm-a" };
    const bracket = { ...arm, id: crypto.randomUUID(), partNumber: "MNT", name: "Mount", drawingUrl: null };
    const placements = [arm, bracket, arm].map(item => ({
      id: crypto.randomUUID(), buildId, subsystemId, quantity: 1, unit: "pcs", revisionId: item.id, ownerId: null, parentId: null,
    }));
    localStorage.setItem("helix-local-bom-v1", JSON.stringify({ S27: {
      version: 1, builds: [{ id: buildId, name: "S27" }], revisions: [old, arm, bracket], placements,
    } }));
    const placementIds = placements.map(item => item.id);
    localStorage.setItem("helix-local-bom-projects-v1:S27", JSON.stringify({
      [task.projectId!]: { placementIds, linkVersion: 1, byTask: { [task.id]: placementIds } },
    }));
    return { projectId: task.projectId!, taskId: task.id, jigId: tooling.id, owner: work.viewerId };
  }, { title, jig, drawing, assigned });
}

async function expectBlockedReason(page: Page, taskId: string, reason: string) {
  // The saved board preference is restored unless the link explicitly selects List.
  await page.goto("/production/tasks?type=manufacturing&view=list&status=blocked");
  const row = page.getByRole("region", { name: "Blocked tasks" }).getByRole("listitem");
  await expect(row.locator("[data-record-open]")).toHaveAttribute("data-record-open", taskId);
  await expect(row.getByText(reason, { exact: true })).toBeVisible();
}

test.beforeEach(() => test.setTimeout(90_000));

test("Production filters the same manufacturing records and exact drawings in both layouts at 768 px", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 820 });
  const { projectId, taskId, jigId, owner } = await seed(page);
  await page.goto("/production/tasks?sort=title&project=" + projectId + "&assignee=" + owner + "#work");
  const region = page.getByRole("region", { name: "Production tasks" });
  const settings = region.getByLabel("Project task filters and view");
  await settings.press("Enter");
  const type = page.getByRole("combobox", { name: "Task type", exact: true });
  await type.press("Enter");
  await page.keyboard.press("Escape");
  await expect(type).toBeFocused();
  await type.click();
  await page.getByRole("option", { name: "Manufacturing", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(settings).toBeFocused();
  const records = region.locator("[data-record-open]");
  const link = region.getByRole("link", { name: "Drawing for ARM · B · Suspension arm" });
  for (const view of ["list", "board"]) {
    if (view === "board") {
      await settings.click();
      await page.getByRole("button", { name: "Board", exact: true }).click();
      await page.keyboard.press("Escape");
      await expect(region.getByLabel("In progress cards").getByRole("article")).toHaveCount(2);
      await expect(region.getByLabel("Blocked cards")).toHaveText("No tasks");
    }
    await expect(records).toHaveCount(2);
    await expect(records.nth(0)).toHaveAttribute("data-record-open", taskId);
    await expect(records.nth(1)).toHaveAttribute("data-record-open", jigId);
    await expect(link).toHaveAttribute("href", drawing);
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
    await expect(region).not.toContainText("ARM · A");
    await expect(region).toContainText("MNT · B · Mount · No drawing linked");
    await expect(region).toContainText("No revision linked");
    // The directory header extends into the page padding. Check the page's
    // scroll boundary and each record, allowing horizontal travel inside the board.
    const pane = page.locator("[data-slot=member-page-content]");
    await expect.poll(() => pane.evaluate(node => node.scrollWidth - node.clientWidth)).toBe(0);
    const rows = region.getByRole(view === "board" ? "article" : "listitem");
    await expect(rows).toHaveCount(2);
    expect(await rows.evaluateAll(nodes => nodes.map(node => node.scrollWidth - node.clientWidth))).toEqual([0, 0]);
    expect(page.url()).toContain("sort=title&project=" + projectId + "&assignee=" + owner + "&type=manufacturing");
    expect(page.url()).toMatch(/#work$/);
  }
  await link.click({ trial: true });
  await link.focus();
  await expect(link).toBeFocused();
  const opener = region.getByRole("button", { name: title, exact: true });
  const source = page.url();
  await opener.press("Enter");
  await expect(page.getByRole("region", { name: "Task details" })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(source);
  await expect(opener).toBeFocused();
  await region.getByRole("button", { name: "Clear filters" }).click();
  await expect(records).toHaveCount(3);
  expect(page.url()).not.toContain("type=");
});

test("Manufacturing uses shared keyboard and pointer moves and preserves blocked reasons across views", async ({ page }) => {
  const { taskId, projectId } = await seed(page);
  await page.goto("/production/tasks?type=manufacturing&view=board");
  const card = page.getByRole("article", { name: title });
  await expect(card).toHaveAttribute("data-movable", "");
  await card.focus();
  for (const key of ["Space", "ArrowRight", "ArrowRight", "Space"]) await page.keyboard.press(key);
  const dialog = page.getByRole("dialog", { name: "Move task to Blocked" });
  await dialog.getByRole("button", { name: "Save status" }).click();
  await expect(dialog.getByLabel("Blocked reason")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(card).toBeFocused();
  for (const key of ["Space", "ArrowLeft", "Space"]) await page.keyboard.press(key);
  await expect(page.getByLabel("Todo cards").getByRole("article", { name: title })).toHaveCount(1);
  await page.reload();
  await expect(page.getByLabel("Todo cards").getByRole("article", { name: title })).toHaveAttribute("data-movable", "");
  await page.setViewportSize({ width: 1920, height: 960 });
  await card.getByRole("button", { name: title, exact: true }).dragTo(page.getByLabel("Blocked cards"));
  await dialog.getByLabel("Blocked reason").fill("Check the revision before machining");
  await dialog.getByRole("button", { name: "Save status" }).click();
  await expect(page.getByLabel("Blocked cards").getByRole("article", { name: title })).toHaveCount(1);
  for (const path of ["/tasks?", "/departments/electronics/tasks?", "/projects/" + projectId + "?tab=tasks&"]) {
    await page.goto(path + "view=board");
    const saved = page.getByLabel("Blocked cards").getByRole("article", { name: title });
    await expect(saved.locator("[data-record-open]")).toHaveAttribute("data-record-open", taskId);
    await expect(saved).toContainText("Manufacturing");
  }
  await expectBlockedReason(page, taskId, "Check the revision before machining");
});

test("a member cannot move another owner's manufacturing task", async ({ page }) => {
  await seed(page, false);
  await page.goto("/production/tasks?type=manufacturing&view=board&memberRole=project_member");
  const card = page.getByLabel("In progress cards").getByRole("article", { name: title });
  await expect(page.getByRole("article", { name: jig })).toHaveAttribute("data-movable", "");
  await expect(card.getByRole("button", { name: "Change status for " + title })).toBeDisabled();
  await expect(card).not.toHaveAttribute("data-movable", "");
  await card.getByRole("button", { name: title, exact: true }).dragTo(page.getByLabel("Todo cards"));
  await page.goto("/production/tasks?type=manufacturing&view=board");
  await expect(card).toHaveCount(1);
});

test("conflict reloads preserve blocked reasons and task types until the new revision is reviewed", async ({ page }) => {
  const { taskId } = await seed(page);
  async function revise(nextTitle: string) {
    await page.evaluate(({ taskId, nextTitle }) => {
      const key = "helix-member-local-projects-v1";
      const work: ProjectWorkspace = JSON.parse(localStorage.getItem(key)!);
      const task = work.tasks.find(item => item.id === taskId)!;
      task.title = nextTitle;
      task.revision++;
      localStorage.setItem(key, JSON.stringify(work));
    }, { taskId, nextTitle });
  }
  await page.goto("/production/tasks?type=manufacturing&view=board");
  const card = page.getByRole("article", { name: title });
  await expect(card).toHaveAttribute("data-movable", "");
  await card.focus();
  for (const key of ["Space", "ArrowRight", "ArrowRight", "Space"]) await page.keyboard.press(key);
  const blocking = page.getByRole("dialog", { name: "Move task to Blocked" });
  const reason = "Check the assembly drawing";
  await blocking.getByLabel("Blocked reason").fill(reason);
  await revise("Fit the revised suspension mounts");
  const move = blocking.getByRole("button", { name: "Save status" });
  await move.click();
  await expect(blocking).toContainText("Fit the revised suspension mounts");
  await expect(blocking.getByLabel("Blocked reason")).toHaveValue(reason);
  await expect(move).toBeDisabled();
  await expect(blocking.getByRole("checkbox")).toBeEnabled();
  await blocking.getByRole("checkbox").press("Space");
  await move.click();
  await expect(page.getByLabel("Blocked cards")).toContainText("Fit the revised suspension mounts");
  await page.goto("/tasks/" + taskId);
  await page.getByRole("article", { name: "Task content" }).getByRole("button", { name: "Fit the revised suspension mounts", exact: true }).click();
  const editor = page.getByRole("dialog", { name: "Edit task" });
  const type = editor.getByRole("combobox", { name: "Task type", exact: true });
  await type.click();
  await page.getByRole("option", { name: "Assembly", exact: true }).click();
  await revise("Install suspension mounts");
  const save = editor.getByRole("button", { name: "Save task" });
  await save.click();
  await page.locator("[data-sonner-toast] [data-button]").filter({ hasText: "Reload task" }).click();
  await expect(editor.getByLabel("Title", { exact: true })).toHaveValue("Install suspension mounts");
  await expect(type).toHaveText("Assembly");
  await expect(editor.getByLabel("Blocked reason")).toHaveValue(reason);
  await expect(save).toBeDisabled();
  await editor.getByRole("checkbox").check();
  await save.click();
  await expect(editor).toHaveCount(0);
  await page.evaluate(() => localStorage.setItem("helix-member-language-v1:alex@example.invalid", "nb"));
  await page.goto("/production/tasks?type=assembly");
  await expect(page.getByText("Install suspension mounts", { exact: true })).toBeVisible();
  await expect(page.getByText("Montering", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Filtre og visning for prosjektoppgaver" }).click();
  await expect(page.getByRole("combobox", { name: "Oppgavetype", exact: true })).toHaveText("Montering");
});

test("long competing blocked reasons leave the review and footer reachable in a short member window", async ({ page }) => {
  const { taskId } = await seed(page);
  await page.setViewportSize({ width: 768, height: 440 });
  await page.goto("/production/tasks?type=manufacturing&view=board");
  const card = page.getByRole("article", { name: title });
  await expect(card).toHaveAttribute("data-movable", "");
  await card.focus();
  for (const key of ["Space", "ArrowRight", "ArrowRight", "Space"]) await page.keyboard.press(key);
  const dialog = page.getByRole("dialog", { name: "Move task to Blocked" });
  await dialog.getByLabel("Blocked reason").fill("Waiting for bolts");
  await page.evaluate(taskId => {
    const key = "helix-member-local-projects-v1";
    const work: ProjectWorkspace = JSON.parse(localStorage.getItem(key)!);
    const task = work.tasks.find(item => item.id === taskId)!;
    task.revision++;
    task.title = "M".repeat(200);
    task.status = "blocked";
    task.blockedReason = "W".repeat(500);
    localStorage.setItem(key, JSON.stringify(work));
  }, taskId);
  const save = dialog.getByRole("button", { name: "Save status" });
  await save.click();
  await expect(dialog).toContainText("W".repeat(500));
  await expect(dialog.getByRole("checkbox")).toBeEnabled();
  expect(await dialog.evaluate(node => node.scrollHeight > node.clientHeight && node.scrollWidth <= node.clientWidth)).toBe(true);
  await dialog.getByRole("checkbox").check();
  await save.focus();
  await expect(save).toBeInViewport();
  await save.press("Enter");
  await expect(dialog).toHaveCount(0);
  await expectBlockedReason(page, taskId, "Waiting for bolts");
});

async function reviewMovedTask(page: Page, query: string) {
  const { taskId } = await seed(page);
  await page.goto("/production/tasks?type=manufacturing" + query);
  const review = page.getByRole("checkbox", { name: "I reviewed the updated record and my changes." });
  await page.getByRole("button", { name: "Change status for " + title }).click();
  await page.getByRole("option", { name: "Blocked", exact: true }).click();
  await page.getByLabel("Blocked reason", { exact: true }).fill("Check the jig");
  await page.evaluate(taskId => {
    const key = "helix-member-local-projects-v1";
    const work: ProjectWorkspace = JSON.parse(localStorage.getItem(key)!);
    const task = work.tasks.find(item => item.id === taskId)!;
    task.revision++;
    task.status = "blocked";
    task.blockedReason = "Check the material";
    localStorage.setItem(key, JSON.stringify(work));
  }, taskId);
  const status = page.getByRole("button", { name: "Save status" });
  await status.click();
  await expect(review).toBeEnabled();
  await expect(review).toBeFocused();
  await expect(page.getByRole("button", { name: "Change status for " + title })).toBeInViewport();
  await expect(review).toBeInViewport();
  await expect(status).toBeDisabled();
  await expect(page.locator("[data-slot=popover-content]")).toContainText("Check the material");
  await expect(page.getByLabel("Blocked reason", { exact: true })).toHaveValue("Check the jig");
  await review.press("Space");
  await status.click();
  await expect(status).toHaveCount(0);
  const trigger = page.getByRole("button", { name: "Assign " + title, exact: true });
  await trigger.click();
  await page.getByRole("checkbox", { name: "Assign Sam Example" }).check();
  await page.evaluate(taskId => {
    const key = "helix-member-local-projects-v1";
    const work: ProjectWorkspace = JSON.parse(localStorage.getItem(key)!);
    const task = work.tasks.find(item => item.id === taskId)!;
    task.revision++;
    task.status = "in_progress";
    task.blockedReason = "";
    task.assigneeIds = [];
    localStorage.setItem(key, JSON.stringify(work));
  }, taskId);
  const assign = page.getByRole("button", { name: "Save assignees", exact: true });
  await assign.click();
  await expect(review).toBeEnabled();
  await expect(review).toBeFocused();
  await expect(trigger).toBeInViewport();
  await expect(review).toBeInViewport();
  await expect(assign).toBeDisabled();
  await expect(page.locator("[data-slot=popover-content]")).toContainText("Unassigned");
  await expect(page.getByRole("checkbox", { name: "Assign Sam Example" })).toBeChecked();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveAccessibleDescription("Unassigned. Assign " + title);
  if (query === "&view=board") {
    await page.mouse.move(0, 0);
    await trigger.blur();
    await expect(page.getByRole("tooltip")).toHaveCount(0);
    await trigger.hover();
    await expect(page.getByRole("tooltip")).toContainText("Assign " + title);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("tooltip")).toHaveCount(0);
    await trigger.focus();
    await expect(page.getByRole("tooltip")).toContainText("Assign " + title);
  }
}

for (const [layout, query] of [["grouped list", ""], ["board", "&view=board"], ["ungrouped list", "&group=none"]]) {
  test("Production keeps inline drafts for review when tasks move in the " + layout, async ({ page }) => {
    await reviewMovedTask(page, query);
  });
}

for (const [scope, path] of [["Production", "/production/tasks?type=manufacturing"], ["My tasks", "/tasks?status=in_progress"]]) {
  for (const layout of ["board", "list"]) {
    test(scope + " preserves an authorized draft when a filter hides the task on the " + layout, async ({ page }) => {
      const { taskId } = await seed(page);
      await page.goto(path + "&view=" + layout);
      if (layout === "board") {
        const card = page.getByRole("article", { name: title });
        await expect(card).toHaveAttribute("data-movable", "");
        await card.focus();
        for (const key of ["Space", "ArrowRight", "ArrowRight", "Space"]) await page.keyboard.press(key);
      } else {
        await page.getByRole("button", { name: "Change status for " + title }).click();
        await page.getByRole("option", { name: "Blocked", exact: true }).click();
      }
      const reason = page.getByLabel("Blocked reason", { exact: true });
      await reason.fill("Check the assembly drawing");
      await page.evaluate(({ id, scope }) => {
        const key = "helix-member-local-projects-v1";
        const work: ProjectWorkspace = JSON.parse(localStorage.getItem(key)!);
        const task = work.tasks.find(item => item.id === id)!;
        if (scope === "My tasks") task.status = "todo";
        else task.taskType = "assembly";
        task.revision++;
        localStorage.setItem(key, JSON.stringify(work));
      }, { id: taskId, scope });
      const save = page.getByRole("button", { name: "Save status" });
      await save.click();
      if (scope === "My tasks") {
        await page.locator("[data-sonner-toast] [data-button]").filter({ hasText: "Reload tasks" }).click();
      }
      if (layout === "list") {
        await expect(page.getByRole("dialog")).toContainText("Check the assembly drawing");
        await page.getByRole("button", { name: "Clear filters and review" }).click();
      }
      const review = page.getByRole("checkbox", { name: "I reviewed the updated record and my changes." });
      await expect(review).toBeEnabled();
      await expect(reason).toHaveValue("Check the assembly drawing");
      await expect(save).toBeDisabled();
      await review.check();
      await save.click();
      await expect(reason).toHaveCount(0);
      if (layout === "board") await expect(page).toHaveURL(scope === "My tasks" ? /status=in_progress/ : /type=manufacturing/);
      await page.reload();
      expect(await page.evaluate(id => {
        const work: ProjectWorkspace = JSON.parse(localStorage.getItem("helix-member-local-projects-v1")!);
        return work.tasks.find(task => task.id === id);
      }, taskId)).toMatchObject({ taskType: scope === "My tasks" ? "manufacturing" : "assembly", status: "blocked", blockedReason: "Check the assembly drawing" });
    });
  }
}
