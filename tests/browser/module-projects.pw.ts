import { expect, test, type Page } from "@playwright/test";

const chassis = "Chassis & assembly";
const projects = (page: Page) => page.locator(".project-directory");
const chassisLink = (page: Page) => projects(page).getByRole("link", { name: chassis, exact: true });

async function layout(page: Page, name: string) {
  const layouts = page.getByRole("group", { name: "Project layout" });
  const choice = layouts.getByRole("button", { name, exact: true });
  await choice.click();
  await expect(choice).toHaveAttribute("aria-pressed", "true");
}

test("module scope survives grouping, all layouts, search, filter resets and reload", async ({ page }) => {
  await page.goto("/production/projects?group=department&module=business");
  await expect(page).toHaveURL("/projects?group=department&module=business&area=production");
  await expect(chassisLink(page)).toHaveCount(2);
  await expect(projects(page).locator("header")).toContainText("1 project in current view");
  const records = () => page.evaluate(() => localStorage.getItem("helix-member-local-projects-v1"));
  const before = await records();
  for (const name of ["Board", "Timeline", "List"]) {
    await layout(page, name);
    await expect(chassisLink(page)).toHaveCount(2);
    await expect(projects(page).getByRole("link", { name: "Marketing", exact: true })).toHaveCount(0);
  }
  const search = projects(page).getByLabel("Find projects");
  await search.fill("Marketing");
  await expect(projects(page).getByText("No projects to show.")).toBeVisible();
  await search.clear();
  await expect(chassisLink(page)).toHaveCount(2);
  expect(await records()).toEqual(before);
  await page.goto("/business/projects?priority=urgent");
  await expect(projects(page).getByText("No projects to show.")).toBeVisible();
  await page.getByRole("button", { name: "Filter projects" }).click();
  await page.getByRole("button", { name: "Reset filters" }).click();
  await page.keyboard.press("Escape");
  await expect(projects(page).getByRole("link", { name: "Marketing", exact: true })).toBeVisible();
  await expect(projects(page).getByRole("link", { name: "Partnerships", exact: true })).toBeVisible();
  await expect(chassisLink(page)).toHaveCount(0);
  await page.goto("/production/projects");
  await expect(chassisLink(page)).toHaveCount(2);
  await page.reload();
  await expect(chassisLink(page)).toHaveCount(2);
});

test("inline, pointer, keyboard and detail edits change the same project and Back restores focus", async ({ page }) => {
  await page.goto("/production/projects?search=Chassis");
  const priority = page.getByLabel(`Change priority for ${chassis}`);
  await priority.click();
  await page.getByRole("menuitemradio", { name: "Urgent" }).click();
  await expect(priority.getByTitle("Urgent priority")).toBeVisible();
  await layout(page, "Board");
  const card = page.getByRole("article", { name: chassis });
  await card.focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Space");
  await expect(page.getByLabel("In progress cards").getByRole("article", { name: chassis })).toBeVisible();
  await page.reload();
  await card.getByRole("link").dragTo(page.getByLabel("Todo cards"));
  await expect(page.getByLabel("Todo cards").getByRole("article", { name: chassis })).toBeVisible();
  const from = page.url();
  await chassisLink(page).press("Enter");
  await page.getByRole("tab", { name: "Overview" }).click();
  expect(await page.evaluate(() => history.state.usr.from)).toEqual(new URL(from).pathname + new URL(from).search);
  await page.getByLabel("Project priority").click();
  await page.getByRole("menuitemradio", { name: "High" }).click();
  await expect(page.getByLabel("Project priority")).toContainText("High");
  await page.goBack();
  await expect(page).toHaveURL(from);
  await expect(chassisLink(page)).toBeFocused();
  for (const path of ["/projects", "/departments/mechanical-and-production/projects"]) {
    await page.goto(path);
    await expect(priority.getByTitle("High priority")).toBeVisible();
  }
});

test("uses module defaults, honors a different area and opens the saved Workspace detail", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto("/production/projects");
  await projects(page).getByText("+ New project").click();
  await expect(page.locator("#project-category")).toHaveText("Engineering");
  await page.keyboard.press("Escape");
  await page.goto("/business/projects");
  await projects(page).getByText("+ New project").click();
  const area = page.locator("#project-category");
  await expect(area).toHaveText("Marketing");
  await area.click();
  await page.getByRole("option", { name: "Operations" }).click();
  await page.locator("#project-name").fill("Outside module");
  await page.getByLabel("Choose project leads").click();
  await page.getByRole("checkbox", { name: "Assign Alex Example as lead" }).click();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Create project", exact: true }).click();
  await expect(page).toHaveURL(/\/projects\/[a-z0-9-]+$/);
  await expect(page.getByLabel("Project area")).toHaveText("Operations");
  await page.goto("/business/projects");
  await expect(projects(page).getByText("Marketing", { exact: true })).toBeVisible();
  await expect(projects(page).getByText("Outside module")).toHaveCount(0);
  await page.goto("/projects");
  const saved = projects(page).getByRole("link", { name: "Outside module" });
  const href = await saved.getAttribute("href");
  await saved.click();
  const projectArea = page.getByLabel("Project area");
  await projectArea.click();
  await page.getByRole("option", { name: "Marketing", exact: true }).click();
  await expect(projectArea).toHaveText("Marketing");
  await page.goto("/business/projects");
  await expect(saved).toHaveAttribute("href", href!);
  await saved.click();
  await projectArea.click();
  await page.getByRole("option", { name: "Engineering", exact: true }).click();
  await expect(projectArea).toHaveText("Engineering");
  await page.goBack();
  await expect(projects(page).getByRole("heading", { name: "Business & Marketing projects" })).toBeFocused();
  await expect(saved).toHaveCount(0);
  await page.goto("/production/projects");
  await expect(saved).toHaveAttribute("href", href!);
});

test("the Area filter shows Engineering projects and can be cleared", async ({ page }) => {
  await page.goto("/projects");
  const marketing = projects(page).getByRole("link", { name: "Marketing", exact: true });
  await expect(marketing).toBeVisible();
  const filter = page.getByRole("button", { name: "Filter projects" });
  await filter.press("Enter");
  await page.getByRole("option", { name: "Area" }).click();
  await page.getByRole("option", { name: "Engineering" }).click();
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL("/projects?area=production");
  await expect(chassisLink(page).first()).toBeVisible();
  await expect(marketing).toHaveCount(0);
  await expect(filter).toBeFocused();
  await filter.click();
  await page.getByRole("button", { name: "Reset filters" }).click();
  await page.keyboard.press("Escape");
  await expect(marketing).toBeVisible();
  // Business & Marketing keeps its own list, so the filter is not offered there.
  await page.goto("/business/projects");
  await filter.click();
  await expect(page.getByRole("option", { name: "Priority" })).toBeVisible();
  await expect(page.getByRole("option", { name: "Area" })).toHaveCount(0);
});
test("a read-only account can open a project without editing controls", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("helix-member-local-profile-v1", "project_member"));
  await page.goto("/production/projects");
  await expect(chassisLink(page)).toBeVisible();
  await expect(projects(page).getByText("+ New project")).toHaveCount(0);
  await expect(page.getByLabel(`Change priority for ${chassis}`)).toHaveCount(0);
  await chassisLink(page).click();
  await expect(page.getByRole("tab", { name: "Activity" })).toBeVisible();
  await expect(page.getByLabel("Project priority")).toHaveCount(0);
});

test("keeps the correct shared link focused after Back and supports Bokmål at 768 px", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.addInitScript(() => {
    localStorage.setItem("helix-member-language-v1:alex@example.invalid", "nb");
    localStorage.setItem("helix-member-theme", "dark");
  });
  await page.goto("/production/projects?group=department#team");
  await expect(projects(page).getByRole("heading", { name: "Prosjekter" })).toBeVisible();
  await chassisLink(page).nth(1).press("Enter");
  await expect(page).toHaveURL(/\/projects\/[a-z0-9-]+$/);
  expect(await page.evaluate(() => history.state.usr.from)).toBe("/projects?group=department&area=production#team");
  await page.goBack();
  await expect(chassisLink(page).nth(1)).toBeFocused();
  await expect(projects(page).getByLabel("Finn prosjekter")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-member-theme", "dark");
});

test("localizes project editors and timeline links without changing project names", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("helix-member-language-v1:alex@example.invalid", "nb"));
  await page.goto("/production/projects?view=list");
  const team = projects(page).getByRole("button", { name: `Endre avdelinger for ${chassis}` });
  await team.click();
  await expect(page.getByRole("button", { name: "Lagre", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Avbryt", exact: true }).click();
  await expect(team).toBeFocused();

  await page.goto("/production/projects?view=timeline&group=none");
  const row = page.getByLabel(`Tidslinje for ${chassis}`, { exact: true });
  await expect(row.getByLabel(`Endre status for ${chassis}`)).toBeVisible();
  await row.getByLabel(`Endre prioritet for ${chassis}`).click();
  await expect(page.getByRole("menuitemradio", { name: "Haster" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(row.getByRole("link", { name: `Åpne prosjektet ${chassis}` })).toHaveCount(1);
  await chassisLink(page).click();
  await page.getByRole("button", { name: `Rediger avdelinger for ${chassis}` }).click();
  await expect(page.getByRole("button", { name: "Lagre", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Avbryt", exact: true }).click();
});

test("the Workspace list drops expired private filters and retains the requested view", async ({ page }) => {
  await page.goto("/projects?department=expired&lead=removed&group=lead&collapsed=removed&view=list#scope");
  await expect(chassisLink(page).first()).toBeVisible();
  await expect(page).toHaveURL("/projects?group=lead&view=list#scope");
});

test("expired team and lead filters clear without leaving the project module", async ({ page }) => {
  await page.goto("/production/projects?department=expired&lead=removed&view=list#scope");
  await expect(chassisLink(page).first()).toBeVisible();
  await expect(page).toHaveURL("/projects?view=list&area=production#scope");
  await expect(projects(page).getByRole("columnheader", { name: /Department/ })).toBeVisible();
  await expect(projects(page).getByRole("link", { name: "Marketing", exact: true })).toHaveCount(0);
});

test("team names fit their cells for members and project editors at 768 px", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 740 });
  for (const role of ["project_member", "platform_tester"]) {
    await page.goto("/production/projects?memberRole=" + role);
    const team = projects(page).locator('td[data-column="department"]').first();
    await expect(team).toContainText("Mechanical & Production, Electronics");
    await expect(team.getByRole("button")).toHaveCount(role === "project_member" ? 0 : 1);
    await expect.poll(() => team.evaluate(cell => cell.scrollWidth - cell.clientWidth)).toBeLessThanOrEqual(1);
  }
});
