import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  test.setTimeout(120_000);
  await page.route("https://icon.horse/**", (route) => route.abort());
  await page.route("https://www.google.com/s2/favicons**", (route) => route.abort());
});

test("calendar supports keyboard navigation and event changes without inbox updates", async ({ page }) => {
  await page.goto("/calendar");
  const header = page.locator('[data-sidebar="header"]');
  await expect(header.getByLabel("Notifications")).toHaveCount(0);
  await header.getByLabel("New chat").hover();
  await expect(page.getByRole("tooltip", { name: "New chat" })).toBeVisible();
  await page.mouse.move(10, 10);
  await header.getByLabel("Inbox").focus();
  await expect(page.getByRole("tooltip", { name: "Inbox" })).toBeVisible();
  await page.getByRole("gridcell", { selected: true }).focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Today" }).click();
  await page.getByRole("button", { name: "New event" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Title").fill("Design review");
  await dialog.getByText("All day").click();
  await dialog.getByRole("button", { name: "Create event" }).click();
  const entry = page.getByRole("button", { name: /All day.*Design review/ });
  await expect(entry).toBeVisible();
  await page.reload();
  await entry.click();
  await dialog.getByLabel("Title").fill("Frame review");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await page.getByRole("button", { name: /All day.*Frame review/ }).click();
  await dialog.getByRole("button", { name: "Delete" }).click();
  await dialog.getByRole("button", { name: "Delete event" }).click();
  await expect(page.getByText("No events")).toBeVisible();
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);
});

test("project changes persist across grouped lists, board moves and reloads", async ({ page }) => {
  await page.goto("/projects?group=status");
  const link = page.getByRole("link", { name: "Chassis & assembly", exact: true });
  const group = page.getByRole("button", { name: /Todo 4/ });
  await group.press("Enter");
  await expect(link).toHaveCount(0);
  await group.press("Space");
  await expect(link).toBeVisible();
  await page.getByLabel("Change priority for Chassis & assembly").click();
  await page.getByRole("option", { name: /Urgent/ }).click();
  await expect(
    page.getByLabel("Change priority for Chassis & assembly").getByTitle("Urgent priority"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Project display settings" }).click();
  await page.getByRole("button", { name: "Board", exact: true }).click();
  await page.keyboard.press("Escape");
  const card = page.getByRole("article", { name: "Chassis & assembly" });
  await card.focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Space");
  await expect(
    page.getByLabel("In progress cards").getByRole("article", { name: "Chassis & assembly" }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByLabel("In progress cards").getByRole("article", { name: "Chassis & assembly" }),
  ).toBeVisible();
  await card.getByRole("link").dragTo(page.getByLabel("Todo cards"));
  await expect(
    page.getByLabel("Todo cards").getByRole("article", { name: "Chassis & assembly" }),
  ).toBeVisible();
  await link.click();
  const tasks = page.getByRole("region", { name: "Project tasks" });
  await tasks.getByLabel("Project task filters and view").click();
  await page.getByRole("button", { name: "Board", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(tasks.getByRole("article")).toHaveCount(3);
});

test("directory edits keep links, support cancel and save individual object attributes", async ({ page }) => {
  await page.goto("/contacts?memberRole=platform_tester&testData=full");
  const name = page.getByRole("button", { name: "Edit Contact name for Avery Example" });
  await name.press("Enter");
  await expect(page.getByRole("textbox", { name: "Contact name" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(name).toBeFocused();
  const title = page.getByRole("button", { name: "Edit Job title for Avery Example" });
  await title.press("Enter");
  await page.getByLabel("Job title", { exact: true }).fill("Director");
  await page.keyboard.press("Escape");
  await expect(title).toBeFocused();
  await expect(title).not.toHaveText("Director");
  await title.click();
  await page.getByLabel("Job title", { exact: true }).fill("Director");
  await page.keyboard.press("Enter");
  await expect(title).toHaveText("Director");
  await page.reload();
  await expect(title).toHaveText("Director");
  await expect(page.locator('a[href^="mailto:"]').first()).toBeVisible();
  await page.getByRole("button", { name: "Avery Example", exact: true }).click();
  const record = page.getByRole("region", { name: "Avery Example" });
  await record.getByRole("button", { name: "Edit Job title for Avery Example" }).click();
  await expect(page.getByRole("textbox", { name: "Job title" })).toHaveValue("Director");
  await page.keyboard.press("Escape");
  await page.goto("/companies");
  await page.getByRole("button", { name: "Edit Domain for Summit engineering" }).click();
  const domain = page.getByLabel("Domain", { exact: true });
  await domain.fill("bad domain");
  await domain.press("Enter");
  await expect(page.locator('[data-sonner-toast][data-type="error"]')).toContainText("website");
  await expect(page.locator('[data-sonner-toast][data-type="error"]')).toHaveCSS("border-radius", "14px");
  await expect(domain).toHaveValue("bad domain");
  await domain.fill("https://example.org/path");
  await domain.press("Enter");
  await expect(page.getByRole("link", { name: "example.org" })).toBeVisible();
});

test("project and task breadcrumbs return to the filtered module and direct details use a safe fallback", async ({ page }) => {
  const current = page.locator('[data-sidebar="content"] [aria-current="page"]');
  const breadcrumb = page.getByRole("navigation", { name: "breadcrumb" });
  for (const kind of ["projects", "tasks"]) {
    const project = kind === "projects";
    const path = "/production/" + kind;
    const target = path + (project ? "?search=Chassis#review" : "?priority=normal#review");
    await page.goto(target);
    const trigger = project ? page.getByRole("link", { name: "Chassis & assembly", exact: true })
      : page.getByRole("button", { name: "Assemble suspension mounts", exact: true });
    await trigger.press("Enter");
    await expect(current).toHaveAttribute("href", path);
    const back = breadcrumb.getByRole("link", { name: "Production " + kind });
    await expect(back).toBeVisible();
    const detail = page.url();
    await back.click();
    await expect(page).toHaveURL(target);
    await expect(trigger).toBeVisible();
    await page.goto(detail);
    await expect(current).toHaveText(project ? "Projects" : "My tasks");
    await expect(current).toHaveAttribute("data-sidebar", "menu-button");
  }
});

test("keyboard Back returns to task and season openers", async ({ page }) => {
  for (const [path, title] of [
    ["/tasks?view=list#mine", "Deliver partner team photographs"],
    ["/departments/electronics/tasks?view=board", "Assemble suspension mounts"],
    ["/season-overview", "Chassis & assembly"],
  ]) {
    await page.goto(path);
    const opener = page.getByRole("button", { name: title, exact: true }).first();
    await opener.press("Enter");
    await expect(page).toHaveURL(/\/(tasks|projects)\/[^/]+/);
    if (path === "/season-overview") {
      await expect(page.locator('[data-sidebar="content"] [aria-current="page"]')).toHaveText("Season Overview");
    }
    await page.goBack();
    await expect(page).toHaveURL(path);
    await expect(opener).toBeFocused();
  }
});

test("module project and milestone chips restore board focus and override a saved Budget tab", async ({ page }) => {
  const path = "/production/tasks?view=board#work";
  await page.goto(path);
  const card = page.getByRole("article", { name: "Assemble suspension mounts" });
  for (const kind of ["project", "milestone"]) {
    const chip = card.getByRole("link", { name: new RegExp("^Open " + kind) });
    const href = await chip.getAttribute("href");
    await page.evaluate(url => localStorage.setItem("helix-member-view-preferences:alex%40example.invalid:" + url.split("?")[0], "tab=budget"), href!);
    await chip.press("Enter");
    await expect(page.locator('[data-sidebar="content"] [aria-current="page"]')).toHaveAttribute("href", "/production/tasks");
    if (kind === "milestone") await expect(page.getByRole("tab", { name: /^Tasks/ })).toHaveAttribute("aria-selected", "true");
    await page.goBack();
    await expect(page).toHaveURL(path);
    await expect(chip).toBeFocused();
  }
});

test("My tasks clears stale IDs after losing access to a project", async ({ page }) => {
  await page.goto("/tasks?project=stale&milestone=gone&view=board#mine");
  await expect(page.getByRole("article", { name: "Deliver partner team photographs" })).toBeVisible();
  await expect(page).toHaveURL("/tasks?view=board#mine");
});
