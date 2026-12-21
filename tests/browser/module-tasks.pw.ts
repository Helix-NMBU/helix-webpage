import { expect, test } from "@playwright/test";

const task = "Assemble suspension mounts";
const other = "Deliver partner team photographs";

test.beforeEach(async ({ page }) => {
  test.setTimeout(90_000);
  await page.route("https://icon.horse/**", route => route.abort());
  await page.route("https://www.google.com/s2/favicons**", route => route.abort());
});

test("module filters, layout and task focus survive detail and Back", async ({ page }) => {
  await page.goto("/production/tasks?priority=normal&status=in_progress#review");
  const region = page.getByRole("region", { name: "Production tasks" });
  const opener = region.getByRole("button", { name: task, exact: true });
  await expect(opener).toBeVisible();
  await expect(region.getByRole("button", { name: other, exact: true })).toHaveCount(0);
  const settings = region.getByLabel("Project task filters and view");
  await settings.press("Enter");
  for (const [id, value] of [["project", "Chassis & assembly"], ["team", "Electronics"], ["assignee", "Sam Example"], ["deadline", "Next 7 days"]]) {
    await page.locator("#project-task-" + id).click();
    await page.getByRole("option", { name: value, exact: true }).click();
  }
  await page.getByRole("button", { name: "Board", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(settings).toBeFocused();
  await expect(region.getByRole("article")).toHaveCount(1);
  const source = page.url();
  expect(source).toContain("deadline=week");
  expect(source).toContain("#review");
  await opener.press("Enter");
  await expect(page.getByRole("region", { name: "Task details" })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(source);
  await expect(opener).toBeFocused();
  await region.getByRole("button", { name: "Clear filters" }).click();
  await expect(region.getByRole("article")).toHaveCount(3);
  await page.goto("/business/tasks");
  const business = page.getByRole("region", { name: "Business & Marketing tasks" });
  await expect(business.getByRole("button", { name: other, exact: true })).toHaveCount(1);
  await expect(business.getByRole("button", { name: task, exact: true })).toHaveCount(0);
  await expect(business.getByRole("article")).toHaveCount(0);
});

test("blocked board cancel retains work and returns focus, and a confirmed change reaches other views", async ({ page }) => {
  await page.goto("/production/tasks?view=board");
  const card = page.getByRole("article", { name: task });
  await card.focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Space");
  const dialog = page.getByRole("dialog", { name: "Move task to Blocked" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Save status" }).click();
  await expect(dialog.getByLabel("Blocked reason")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(card).toBeFocused();
  await expect(page.getByLabel("In progress cards").getByRole("article", { name: task })).toBeVisible();
  await card.getByRole("button", { name: task, exact: true }).dragTo(page.getByLabel("Blocked cards"));
  await dialog.getByLabel("Blocked reason").fill("Waiting on revised drawings");
  await dialog.getByRole("button", { name: "Save status" }).click();
  await expect(page.getByLabel("Blocked cards").getByRole("article", { name: task })).toBeVisible();
  for (const path of ["/production/tasks", "/departments/electronics/tasks", "/projects/00000000-0000-4000-8000-000000000100?tab=tasks"]) {
    await page.goto(path + (path.includes("?") ? "&" : "?") + "view=list&status=blocked");
    await expect(page.getByText("Waiting on revised drawings", { exact: true })).toBeVisible();
  }
});

test("a shared delivery appears once and edits reach the assigned personal task", async ({ page }) => {
  await page.goto("/business/tasks?view=board");
  const card = page.getByRole("article", { name: other });
  await expect(card).toHaveCount(1);
  await card.getByRole("button", { name: "Change status for " + other }).click();
  await page.getByRole("option", { name: "In progress" }).click();
  await expect(page.getByLabel("In progress cards").getByRole("article", { name: other })).toHaveCount(1);
  await page.goto("/tasks?view=board");
  await expect(page.getByLabel("In progress cards").getByRole("article", { name: other })).toHaveCount(1);
});

test("Bokmål task settings and empty filtering work in a short dark viewport", async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 768 });
  await page.addInitScript(() => {
    localStorage.setItem("helix-member-language-v1:alex@example.invalid", "nb");
    localStorage.setItem("helix-member-theme", "dark");
  });
  await page.goto("/production/tasks?deadline=none");
  await expect(page.getByText("Ingen oppgaver passer til filtrene")).toBeVisible();
  await page.getByRole("button", { name: "Fjern filtre" }).click();
  await page.getByRole("button", { name: "Filtre og visning for prosjektoppgaver" }).click();
  await page.getByRole("combobox", { name: "Frist", exact: true }).click();
  await page.getByRole("option", { name: "Forfalt" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Confirm material delivery", exact: true })).toHaveCount(1);
  await expect(page.getByRole("button", { name: task, exact: true })).toHaveCount(0);
});

test("a regular member can update their assigned task but cannot reassign work", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("helix-member-local-profile-v1", "project_member"));
  await page.goto("/production/tasks?view=board");
  const board = page.getByRole("region", { name: "Task board" });
  await expect(board.getByRole("button", { name: "Change status for " + task })).toBeDisabled();
  await expect(board.getByRole("button", { name: "Change status for Confirm material delivery" })).toBeEnabled();
  await expect(board.getByRole("button", { name: /^Assign / })).toHaveCount(0);
});

test("each module task page has a single 44 px title row", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 760 });
  for (const [route, title] of [["/production/tasks", "Production tasks"], ["/business/tasks?view=board", "Business & Marketing tasks"]]) {
    await page.goto(route);
    const main = page.getByRole("main");
    const region = main.getByRole("region", { name: title });
    await expect(region).toBeVisible();
    await expect(main.getByRole("navigation", { name: "breadcrumb" })).toHaveCount(0);
    const heading = region.getByRole("heading", { level: 1 });
    await expect(heading).toContainText(title);
    await expect(region.locator("header").filter({ has: page.locator("h1") })).toHaveCSS("height", "44px");
  }
});

test("saving a blocked reason restores board focus when the filter hides the moved task", async ({ page }) => {
  await page.goto("/production/tasks?view=board&status=in_progress");
  const board = page.getByRole("region", { name: "Task board" });
  const card = board.getByRole("article", { name: task });
  await card.focus();
  for (const key of ["Space", "ArrowRight", "ArrowRight", "Space"]) await page.keyboard.press(key);
  const dialog = page.getByRole("dialog", { name: "Move task to Blocked" });
  await dialog.getByLabel("Blocked reason").fill("Waiting on a revised drawing");
  await dialog.getByRole("button", { name: "Save status" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(card).toHaveCount(0);
  await expect(board).toBeFocused();
});

test("Bokmål lead controls localize task counts and editing without translating user content", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("helix-member-language-v1:alex@example.invalid", "nb"));
  await page.goto("/production/tasks?view=board");
  const board = page.getByRole("region", { name: "Oppgavetavle" });
  const card = board.getByRole("article", { name: task });
  await expect(board.getByRole("heading", { name: "Pågår 1 oppgave" })).toBeVisible();
  const settings = page.getByRole("button", { name: "Filtre og visning for prosjektoppgaver" });
  await settings.hover();
  await expect(page.getByRole("tooltip", { name: "Filtre og visning for prosjektoppgaver" })).toBeVisible();
  await card.getByRole("button", { name: "Endre prioritet for " + task }).click();
  await expect(page.getByRole("menuitemradio", { name: "Høy" })).toBeVisible();
  await page.keyboard.press("Escape");
  await card.getByRole("button", { name: "Endre måldato for " + task }).click();
  await expect(page.getByRole("button", { name: "Neste måned" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Lagre dato" })).toBeVisible();
  await page.keyboard.press("Escape");
  await card.getByRole("button", { name: "Tildel " + task }).click();
  await page.getByRole("textbox", { name: "Søk etter medlemmer som kan tildeles oppgaven" }).fill("Alex");
  await expect(page.getByRole("checkbox", { name: "Tildel til Alex Example" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Lagre ansvarlige" })).toBeVisible();
});
