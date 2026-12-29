import { expect, test } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { returningMember } from "./returning-member";

test.beforeEach(async ({ page, baseURL }) => {
  await returningMember(page);
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== baseURL) return route.abort();
    if (url.pathname === "/api/auth/get-session") return route.fulfill({ json: null });
    if (url.pathname.startsWith("/api/")) return route.abort();
    return route.continue();
  });
});

test("admins can switch features for all members from the profile menu", async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 768, height: 580 });
  await page.goto("/calendar");
  const trigger = page.getByRole("button", { name: "Feature toggles" });
  const toggles = page.getByRole("dialog", { name: "Feature toggles" });
  const calendar = toggles.getByRole("switch", { name: "Calendar" });
  const inbox = toggles.getByRole("switch", { name: "Inbox" });
  const feedback = toggles.getByRole("switch", { name: "Report a bug" });
  const report = page.getByRole("button", { name: "Report a bug" });
  const sidebar = page.locator('[data-slot="sidebar"]');
  const profile = page.getByRole("button", { name: /Profile menu/ });
  const account = page.getByRole("dialog", { name: "Account menu" });
  await expect(trigger).toHaveCount(0);
  await profile.press("Enter");
  await expect(account.getByRole("button", { name: "Feature toggles" })).toBeVisible();
  await trigger.press("Enter");
  await expect(calendar).toBeFocused();
  await expect(toggles).toBeInViewport({ ratio: 1 });
  await calendar.press("Space");
  await expect(page).toHaveURL("/");
  await expect(calendar).not.toBeChecked();
  await expect(sidebar.getByLabel("Calendar")).toHaveCount(0);
  await expect(sidebar.getByLabel("Inbox")).toBeVisible();
  await inbox.click();
  await expect(inbox).not.toBeChecked();
  await expect(feedback).toBeChecked();
  await expect(report).toBeVisible();
  await feedback.click();
  await expect(feedback).not.toBeChecked();
  await expect(report).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(profile).toBeFocused();
  await profile.click();
  await trigger.click();
  await expect(toggles).toBeVisible();
  await page.locator(".member-workspace-content").click({ position: { x: 12, y: 12 } });
  await expect(toggles).toBeHidden();
  await expect(account).toBeHidden();

  await page.goto("/mail?memberRole=project_member");
  await expect(page).toHaveURL("/");
  await profile.click();
  await expect(account).toBeVisible();
  await expect(trigger).toHaveCount(0);
  await expect(report).toHaveCount(0);
  await expect(sidebar.getByLabel("Inbox")).toHaveCount(0);
  await page.goto("/calendar?memberRole=default");
  await expect(page).toHaveURL("/");
  await profile.click();
  await trigger.click();
  await expect(calendar).not.toBeChecked();
  await calendar.click();
  await expect(sidebar.getByLabel("Calendar")).toBeVisible();
  await expect(inbox).not.toBeChecked();
  await expect(feedback).not.toBeChecked();
  await feedback.click();
  await expect(report).toBeVisible();
});

test("full navigation keeps explicit choices across reload, language and direct visits", async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const sidebar = page.locator('[data-slot="sidebar"]');
  const content = sidebar.locator('[data-sidebar="content"]');
  const button = (name: string) => content.getByRole("button", { name, exact: true });
  await page.goto("/?memberRole=platform_tester&testData=full");
  await expect(button("Recruiting")).toBeVisible();
  await expect(button("Finance")).toBeVisible();
  await expect(content.locator('[data-sidebar="group-label"]')).toHaveText(["Workspace", "Modules", "Organization"]);
  await page.getByRole("button", { name: "New chat", exact: true }).click();
  await page.getByRole("button", { name: "Team updates", exact: true }).click();
  await expect(content.locator('[data-sidebar="group-label"]')).toHaveText(["Workspace", "Modules", "Organization", "Chats"]);
  await content.getByRole("link", { name: "Home", exact: true }).click();
  await expect(content.locator('[data-sidebar="group"]:not(:last-child) [data-sidebar="menu-button"]')).toHaveText([
    "Home", "Calendar", "My tasks", "Season Overview", "Projects",
    "Production", "Business & Marketing", "Finance", "Recruiting", "Members", "Departments",
  ]);
  await expect(content.getByText("Your spaces")).toHaveCount(0);
  await expect(content.getByText("Favorites")).toHaveCount(0);
  await expect(content.locator("[aria-keyshortcuts]")).toHaveCount(0);
  await button("Production").press("Enter");
  await expect(button("Production")).toBeFocused();
  const links = content.locator('[data-sidebar="menu-sub-button"]');
  await expect(links).toHaveText(["Projects", "Tasks", "Bill of materials", "Vehicle systems"]);
  await button("Business & Marketing").click();
  await expect(button("Production")).toHaveAttribute("aria-expanded", "false");
  await expect(links).toHaveText(["Pipeline", "Companies", "Contacts", "Agreements", "Partner requests", "Partner access", "Deliverables"]);
  await button("Marketing").click();
  await expect(links).toHaveText(["Projects", "Tasks"]);
  await button("Recruiting").press("Enter");
  await expect(links).toHaveText(["Applications", "Positions"]);
  await button("Finance").press("Space");
  await expect(links).toHaveText(["Income & Spend", "Budgets", "Purchases", "Tasks"]);
  const labels = content.locator('h2[data-sidebar="group-label"]');
  await expect(labels).toHaveText(["Workspace", "Modules", "Organization"]);
  await expect(labels.locator("svg, button")).toHaveCount(0);
  await labels.getByText("Modules", { exact: true }).click();
  await expect(button("Finance")).toHaveAttribute("aria-expanded", "true");
  await page.reload();
  await expect(button("Production")).toHaveAttribute("aria-expanded", "false");
  await expect(button("Finance")).toHaveAttribute("aria-expanded", "true");
  await page.evaluate(() => {
    localStorage.setItem("helix-member-language-v1:alex@example.invalid", "nb");
    localStorage.setItem("helix-member-theme", "dark");
  });
  await page.setViewportSize({ width: 768, height: 540 });
  await page.goto("/production/tasks");
  await expect(labels).toHaveText(["Arbeidsområde", "Moduler", "Organisasjon"]);
  await expect(button("Produksjon")).toHaveAttribute("aria-expanded", "true");
  await expect(content.getByRole("link", { name: "Stykkliste", exact: true })).toHaveAttribute("href", "/production/bom");
  await expect(button("Økonomi")).toHaveAttribute("aria-expanded", "false");
  const active = content.locator('[aria-current="page"]');
  await expect(active).toHaveText("Oppgaver");
  await expect(active).toBeInViewport();
  await expect(sidebar.getByRole("link", { name: "Brukerveiledning" })).toBeInViewport();
  await content.getByRole("link", { name: "Hjem", exact: true }).click();
  await expect(content.getByRole("link", { name: "Avdelinger", exact: true })).toBeVisible();
  await expect(button("Produksjon")).toHaveAttribute("aria-expanded", "false");
  await expect(button("Økonomi")).toHaveAttribute("aria-expanded", "true");
});

test("recruiting pages and management purchase registration work from the sidebar", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto("/recruiting?memberRole=platform_tester&testData=full");
  const sidebar = page.locator('[data-sidebar="content"]');
  const current = sidebar.locator('[aria-current="page"]');
  await expect(current).toHaveText("Applications");
  await expect(page.getByLabel("Search applications")).toBeVisible();
  await expect(page.getByRole("tablist")).toHaveCount(0);
  await sidebar.getByRole("link", { name: "Positions", exact: true }).press("Enter");
  await expect(page).toHaveURL(/\/recruiting\/positions$/);
  await page.reload();
  await expect(current).toHaveText("Positions");
  await expect(page.getByRole("heading", { name: "Positions", exact: true })).toBeVisible();
  await page.goBack();
  await expect(current).toHaveText("Applications");
  await sidebar.getByRole("button", { name: "Finance", exact: true }).click();
  await sidebar.getByRole("link", { name: "Purchases", exact: true }).click();
  await expect(current).toHaveText("Purchases");
  const purchases = page.getByRole("table", { name: "Purchases" });
  await expect(purchases.locator("tbody tr")).toHaveCount(31);
  await page.setViewportSize({ width: 768, height: 900 });
  expect(await purchases.evaluate(table => table.clientWidth <= table.parentElement!.clientWidth)).toBe(true);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(purchases.getByText("Competition registration and insurance")).toBeVisible();
  await expect(purchases.getByText("Urgent delivery and handling")).toBeVisible();
  const register = page.getByRole("button", { name: "Register a purchase" });
  await register.click();
  const dialog = page.getByRole("dialog", { name: "Register a purchase" });
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(register).toBeFocused();
  await register.press("Enter");
  await dialog.getByLabel("What did you buy?").fill("Test fasteners");
  await dialog.getByLabel("Total (NOK)", { exact: true }).fill("125.50");
  await dialog.getByLabel("Supplier").fill("Test supplier");
  await dialog.getByLabel("What was it for?").fill("Assembly of the test frame");
  await dialog.getByLabel("Supporting files").setInputFiles({
    name: "receipt.png", mimeType: "image/png",
    buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64"),
  });
  await dialog.getByRole("button", { name: "Register purchase", exact: true }).click();
  await expect(purchases.getByText("Test fasteners")).toBeVisible();
  await page.goto("/finance/purchases?memberRole=platform_tester&testData=full");
  await expect(purchases.locator("tbody tr")).toHaveCount(32);
  await page.reload();
  await expect(purchases.locator("tbody tr")).toHaveCount(32);
  await expect(purchases.getByText("Test fasteners")).toBeVisible();
});

test("department shortcuts return to the selected tab at the member viewport boundary", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 900 });
  test.setTimeout(60_000);
  const team = "/departments/mechanical-and-production";
  await page.goto(team);
  const documents = page.getByRole("tab", { name: "Documents" });
  await documents.click();
  for (const label of ["Projects", "Tasks"]) {
    const shortcut = page.getByRole("navigation", { name: "Department work" }).getByRole("link", { name: label });
    await expect(shortcut).toBeInViewport({ ratio: 1 });
    await shortcut.focus();
    await expect(shortcut).toBeFocused();
    await shortcut.press("Enter");
    await expect(page).toHaveURL(team + "/" + label.toLowerCase());
    if (label === "Projects") {
      await page.getByRole("button", { name: "Project display settings" }).click();
      await page.getByRole("button", { name: "Board", exact: true }).click();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("region", { name: "Project board" }).getByRole("link", { name: "Chassis & assembly" })).toBeVisible();
      // Changing layout adds its own history entry.
      await page.goBack();
      await expect(page.getByRole("table", { name: "Projects list" })).toBeVisible();
    } else {
      await expect(page.getByRole("region", { name: "Project tasks" })).toBeVisible();
    }
    await page.goBack();
    await expect(documents).toHaveAttribute("aria-selected", "true");
  }
});

test("favorite members stay clearable after removing the last star", async ({ page }) => {
  await page.goto("/members?search=Sam");
  const main = page.getByRole("main");
  const sam = main.getByRole("link", { name: "Sam Example" });
  const favorites = main.getByRole("button", { name: "Favorites", exact: true });
  await sam.click();
  await main.getByRole("switch", { name: "Add to favorites" }).click();
  await page.goBack();
  await favorites.press("Space");
  await expect(favorites).toBeFocused();
  await expect(favorites).toHaveAttribute("aria-pressed", "true");
  await sam.click();
  await main.getByRole("switch", { name: "Remove from favorites" }).click();
  await main.getByRole("link", { name: "Members", exact: true }).click();
  await expect(main.getByText("No members match your search or filters.")).toBeVisible();
  await favorites.click();
  await expect(sam).toBeVisible();
  await expect(page).toHaveURL("/members?search=Sam");
});

test("department and Favorites controls use Bokmål in dark mode", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("helix-member-language-v1:alex@example.invalid", "nb");
    localStorage.setItem("helix-member-theme", "dark");
  });
  await page.setViewportSize({ width: 768, height: 900 });
  await page.goto("/departments");
  await expect(page.locator("html")).toHaveAttribute("data-member-theme", "dark");
  await page.getByRole("table", { name: "Avdelinger" }).getByRole("button", { name: "Mechanical & Production" }).click();
  const work = page.getByRole("navigation", { name: "Avdelingens arbeid" });
  await expect(work.getByRole("link", { name: "Prosjekter" })).toBeInViewport({ ratio: 1 });
  await expect(work.getByRole("link", { name: "Oppgaver" })).toBeInViewport({ ratio: 1 });
  await page.goto("/members");
  await page.getByRole("button", { name: "Favoritter" }).click();
  await expect(page.getByText("Ingen medlemmer samsvarer med søket eller filtrene.")).toBeVisible();
});

test("member directories have a single title and keep the sidebar expanded", async ({ page }) => {
  for (const title of ["Members", "Projects", "Departments"]) {
    await page.goto("/" + title.toLowerCase());
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { name: title, exact: true })).toBeVisible();
    await expect(main.getByText(title, { exact: true })).toHaveCount(1);
    await expect(main.locator('[aria-label="breadcrumb"]')).toHaveCount(0);
    await expect(page.locator('[data-slot="sidebar-trigger"], [data-slot="sidebar-rail"]')).toHaveCount(0);
    const sidebar = page.locator('[data-slot="sidebar"]');
    await expect(sidebar).toHaveAttribute("data-state", "expanded");
    await page.keyboard.press("Control+b");
    await expect(sidebar).toHaveAttribute("data-state", "expanded");
    await page.keyboard.press("Meta+b");
    await expect(sidebar).toHaveAttribute("data-state", "expanded");
  }
  await page.goto("/departments/mechanical-and-production/projects");
  const projects = page.getByRole("region", { name: "Projects", exact: true });
  await expect(projects.getByRole("heading", { name: "Projects", exact: true })).toBeVisible();
  await expect(projects.locator("header").getByText("Mechanical & Production", { exact: true })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "breadcrumb" })).toHaveCount(0);

  await page.goto("/departments/mechanical-and-production/tasks");
  await expect(page.getByRole("navigation", { name: "breadcrumb" }).getByRole("link", { name: "Mechanical & Production" })).toBeVisible();
});

test("season and finance pages fill the available pane at member widths", async ({ page }) => {
  test.setTimeout(90_000);
  for (const path of ["/season-overview", "/finance", "/finance/budgets"]) {
    await page.goto(path + "?memberRole=platform_tester&testData=full");
    const pane = page.locator('[data-slot="member-page-content"]');
    const content = pane.locator(":scope > section[aria-labelledby]");
    await expect(content).toBeVisible();
    for (const width of [1440, 1920, 768]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(page.locator(".member-workspace-content > header")).toHaveCSS("height", "44px");
      await expect(content).toHaveCSS("padding", "12px");
      await expect.poll(() => content.evaluate(section => {
        const pane = section.parentElement!;
        return [section.clientWidth - pane.clientWidth, pane.scrollWidth - pane.clientWidth,
          innerHeight - pane.closest(".member-workspace-content")!.getBoundingClientRect().bottom];
      })).toEqual([0, 0, 8]);
    }
  }
});

test("directory rows scroll independently of titles, filters and column headings", async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 768, height: 420 });
  for (const route of ["projects", "members", "finance/purchases", "recruiting/applications", "recruiting/positions", "tasks"]) {
    await page.goto(`/${route}?memberRole=platform_tester&testData=full`);
    const pane = page.locator(".member-workspace-content");
    const table = pane.getByRole("table");
    await expect(table.locator("tbody tr").first()).toBeVisible();
    const fixed = pane.locator("header, .people-directory-toolbar, #my-tasks-title + div, thead");
    const positions = () => fixed.evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().top));
    const before = await positions();
    const scroller = table.locator("..");
    await page.mouse.move(555, 288);
    await page.mouse.wheel(0, 550);
    await expect.poll(() => scroller.evaluate(el => el.scrollTop), { message: route }).toBeGreaterThan(0);
    await expect.poll(positions, { message: route }).toEqual(before);
    await expect(table.locator("thead")).toBeInViewport();
    if (route === "projects") {
      await page.mouse.wheel(320, 0);
      await expect.poll(() => scroller.evaluate(el => el.scrollLeft)).toBeGreaterThan(0);
      await expect.poll(positions).toEqual(before);
      await pane.getByRole("button", { name: "Filter projects" }).click();
      await expect(page.getByRole("dialog", { name: "Filter projects" })).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(pane.getByRole("button", { name: "Filter projects" })).toBeFocused();
    }
  }
});

test("module task search stays visible while scrolling a long list", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 480 });
  await page.goto("/production/tasks?memberRole=platform_tester&testData=full");
  const region = page.getByRole("region", { name: "Production tasks", exact: true });
  const search = region.getByRole("textbox", { name: "Search project tasks" });
  const first = region.getByRole("listitem").first();
  await expect(first).toBeInViewport();
  await page.mouse.move(630, 320);
  await page.mouse.wheel(0, 550);
  await expect(first).not.toBeInViewport();
  await expect(search).toBeInViewport({ ratio: 1 });
  await expect(region.getByRole("heading", { level: 1 })).toBeInViewport({ ratio: 1 });
});

test("workspace and partner page headers match Projects", async ({ page }) => {
  test.setTimeout(120_000);
  for (const route of [
    "projects", "members", "departments", "contacts", "companies", "sponsor-pipeline", "tasks",
    "production/tasks", "business/tasks", "finance/tasks", "business/partner-deliverables", "season-overview", "calendar", "user-guide", "settings", "profile",
    "partner-deals", "partner-requests", "partner-access", "finance/funding-applications", "finance/sponsor-reviews", "departments/management/vehicle-systems",
    "finance", "finance/budgets", "finance/purchases", "recruiting/applications", "recruiting/positions",
  ]) {
    await page.goto(`/${route}?memberRole=platform_tester&testData=full`);
    const header = page.locator(".member-workspace-content > header, .people-directory-heading");
    for (const width of [1440, 768]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(header, `${route} at ${width}px`).toHaveCSS("height", "44px");
    }
  }
});

test("recruiters can filter applications, inspect a row and return from confirmation", async ({ page }) => {
  await page.goto("/recruiting/applications?memberRole=platform_tester&testData=full");
  const table = page.getByRole("table", { name: "Applications" });
  const search = page.getByRole("textbox", { name: "Search applications" });
  await expect(table.getByRole("columnheader", { name: "Study program" })).toBeVisible();
  const display = page.getByRole("button", { name: "Application display settings" });
  await display.click();
  await page.getByRole("combobox", { name: "Grouping" }).click();
  await page.getByRole("option", { name: "Position", exact: true }).click();
  await page.keyboard.press("Escape");
  const group = table.getByRole("button", { name: /Mechanical design engineer 3/ });
  await group.press("Enter");
  await expect(table.getByText("Avery Example")).toHaveCount(0);
  await group.press("Enter");
  await expect(table.getByText("Avery Example")).toBeVisible();
  const filter = page.getByRole("button", { name: "Filter applications" });
  await page.keyboard.press("f");
  const picker = page.getByRole("dialog", { name: "Filter applications" });
  await picker.getByRole("option", { name: "Position", exact: true }).click();
  await picker.getByRole("combobox").fill("Embedded");
  await picker.getByRole("combobox").press("Enter");
  await expect(filter).toBeFocused();
  await expect(page.locator(".people-directory-heading span")).toHaveText("2");
  await expect(table.locator(".project-group-row")).toHaveCount(1);
  await filter.click();
  await picker.getByRole("option", { name: "Season", exact: true }).click();
  await picker.getByRole("option", { name: "All seasons" }).click();
  await expect(table.getByRole("cell", { name: "S26", exact: true }).first()).toBeVisible();
  await expect(page.locator(".people-directory-heading span")).toHaveText("3");
  await page.getByRole("button", { name: "Remove filter for Embedded electronics engineer" }).click();
  await expect(table.locator(".project-group-row")).toHaveCount(7);
  await search.fill("no matching applicant");
  await expect(table.getByText("No applications found.")).toBeVisible();
  await search.fill("Avery");
  await expect(page.locator(".people-directory-heading span")).toHaveText("1");
  const applicant = table.getByRole("button", { name: "Avery Example" });
  await applicant.press("Enter");
  await expect(applicant).toHaveAttribute("aria-expanded", "true");
  await expect(table.getByText("Motivation")).toBeVisible();
  await expect(table.getByRole("button", { name: "Download CV" })).toBeVisible();
  const reject = table.getByRole("button", { name: "Reject application" });
  await reject.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(reject).toBeFocused();
  await applicant.click();
  await expect(table.getByText("Motivation")).toHaveCount(0);
});

test("the positions directory keeps row actions accessible with a department filter", async ({ page }) => {
  await page.goto("/recruiting/positions?memberRole=platform_tester&testData=full");
  const table = page.getByRole("table", { name: "Positions" });
  const display = page.getByRole("button", { name: "Position display settings" });
  await display.click();
  await page.getByRole("combobox", { name: "Grouping" }).click();
  await page.getByRole("option", { name: "Department", exact: true }).click();
  await page.keyboard.press("Escape");
  const group = table.getByRole("button", { name: /Electronics 2/ });
  await group.click();
  await expect(table.getByText("Battery validation engineer", { exact: true })).toHaveCount(0);
  await group.click();
  const filter = page.getByRole("button", { name: "Filter positions" });
  await filter.click();
  await page.getByRole("option", { name: "Department", exact: true }).click();
  await page.getByRole("option", { name: "Electronics", exact: true }).click();
  await expect(table.locator(".project-group-row")).toHaveCount(1);
  await expect(page.locator(".people-directory-heading span")).toHaveText("2");
  const search = page.getByRole("textbox", { name: "Search positions" });
  await search.fill("Battery");
  await expect(page.locator(".people-directory-heading span")).toHaveText("1");
  const edit = table.getByRole("button", { name: "Edit Battery validation engineer" });
  await edit.press("Enter");
  await expect(page.getByRole("dialog", { name: "Edit position" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(edit).toBeFocused();
  const visible = table.getByRole("switch");
  await expect(visible).not.toBeChecked();
  await visible.click();
  await expect(visible).toBeChecked();
  await search.fill("Mechanical");
  await expect(table.getByText("No positions match your filters or search.")).toBeVisible();
  await search.clear();
  await expect(edit).toBeVisible();
  await filter.click();
  await page.getByRole("button", { name: "Reset filters" }).click();
  await page.keyboard.press("Escape");
  await expect(page.locator(".people-directory-heading span")).toHaveText("8");
  await display.click();
  await page.getByRole("button", { name: "Reset view settings" }).click();
  await page.keyboard.press("Escape");
  await expect(table.locator(".project-group-row")).toHaveCount(0);
});

test("members can search projects and recover from empty results", async ({ page }) => {
  await page.goto("/projects");
  const rows = page.getByRole("table", { name: "Projects list" }).getByRole("row");
  await expect(rows.nth(1)).toBeVisible();
  await expect(page.getByRole("button", { name: "Projects I lead", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "All projects", exact: true })).toBeVisible();
  const search = page.getByRole("textbox", { name: "Find projects" });
  await search.fill("no-results-2718");
  await expect(page.getByText("No projects to show.")).toBeVisible();
  await search.clear();
  await expect(rows.nth(1)).toBeVisible();
});

test("grouped projects share a header and count each project once across layouts", async ({ page }) => {
  await page.goto("/projects?group=department");
  const projects = page.getByRole("region", { name: "Projects", exact: true });
  const search = projects.getByRole("textbox", { name: "Find projects" });
  await search.fill("Chassis & assembly");
  await expect(projects.getByRole("columnheader", { name: "Name" })).toHaveCount(1);
  const links = projects.getByRole("link", { name: "Chassis & assembly", exact: true });
  await expect(links).toHaveCount(2);
  await projects.getByTitle("Chassis ready for assembly").first().hover();
  await expect(projects.getByText("1 project in current view", { exact: true })).toBeVisible();
  await projects.getByRole("button", { name: "Project display settings" }).click();
  await page.getByRole("button", { name: "Timeline", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(projects.getByRole("region", { name: "Project timeline calendar" })).toBeVisible();
  await expect(search).toHaveValue("Chassis & assembly");
  await projects.getByRole("button", { name: "Project display settings" }).click();
  await page.getByRole("button", { name: "List", exact: true }).click();
  await page.keyboard.press("Escape");
  // Closing the settings moves focus. Wait for it before using the keyboard on a link.
  await expect(projects.getByRole("button", { name: "Project display settings" })).toBeFocused();
  await expect(links).toHaveCount(2);
  await links.first().press("Enter");
  await expect(page).toHaveURL(/\/projects\/[^/?]+/);
});

test("project lead bars collapse independently of their prefilled create action", async ({ page }) => {
  await page.goto("/projects?group=lead");
  const table = page.getByRole("table", { name: "Projects list" });
  const group = table.getByRole("button", { name: "Alex Example 4" });
  const create = table.getByRole("button", { name: "Create project in Alex Example" });
  const project = table.getByRole("link", { name: "Chassis & assembly" });
  await expect(group.locator('[data-slot="avatar"]')).toBeVisible();
  await group.click();
  await expect(group).toHaveAttribute("aria-expanded", "false");
  await expect(project).toHaveCount(0);
  await create.press("Enter");
  const leads = page.getByRole("dialog").getByRole("button", { name: "Choose project leads" });
  await expect(leads.getByRole("img", { name: "Alex Example" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(create).toBeFocused();
  await expect(group).toHaveAttribute("aria-expanded", "false");
  await group.press("Space");
  await expect(project).toBeVisible();
});

test("project ordering, filters and layout settings are independent", async ({ page }) => {
  await page.goto("/projects");
  const display = page.getByRole("button", { name: "Project display settings" });
  const filter = page.getByRole("button", { name: "Filter projects" });
  const tasks = page.getByRole("columnheader", { name: "Tasks" });
  await tasks.getByRole("button").click();
  await expect(tasks).toHaveAttribute("aria-sort", "ascending");
  await tasks.getByRole("button").press("Enter");
  await expect(tasks).toHaveAttribute("aria-sort", "descending");
  await filter.click();
  await page.getByRole("option", { name: "Completion" }).click();
  await page.getByRole("option", { name: "No tasks yet" }).click();
  await expect(filter).toHaveAttribute("data-active", "true");
  await expect(filter).toBeFocused();
  await display.click();
  await page.getByRole("button", { name: "Board", exact: true }).click();
  await page.keyboard.press("Escape");
  const board = page.getByRole("region", { name: "Project board" });
  await expect(board.getByRole("link")).toHaveCount(1);
  await expect(board.getByRole("link", { name: "Operations" })).toBeVisible();
  await page.reload();
  await expect(board.getByRole("link")).toHaveCount(1);
  await filter.click();
  await page.getByRole("button", { name: "Reset filters" }).click();
  await page.keyboard.press("Escape");
  await expect(board.getByRole("link")).toHaveCount(4);
  await display.click();
  await page.getByRole("button", { name: "Reset view settings" }).click();
  const properties = page.getByRole("group", { name: "Project display properties" });
  await properties.getByRole("button", { name: "Start date", exact: true }).click();
  await properties.getByRole("button", { name: "Lead", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(display).toBeFocused();
  await expect(page.getByRole("columnheader", { name: "Start date" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Lead" })).toHaveCount(0);
  await expect(page.getByRole("columnheader", { name: "Target date" })).toHaveAttribute("aria-sort", "ascending");
  // Undo only the Lead toggle, then apply another change from that history entry.
  await page.goBack();
  await expect(page.getByRole("columnheader", { name: "Lead" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Start date" })).toBeVisible();
  await page.getByRole("columnheader", { name: "Tasks" }).getByRole("button").click();
  await expect(tasks).toHaveAttribute("aria-sort", "ascending");
  await expect(page.getByRole("columnheader", { name: "Lead" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Start date" })).toBeVisible();
});

test("project filter search supports keyboard selection, back and dismissal", async ({ page }) => {
  await page.goto("/projects");
  const filter = page.getByRole("button", { name: "Filter projects" });
  await expect(filter).toBeVisible();
  await page.keyboard.press("f");
  const picker = page.getByRole("dialog", { name: "Filter projects" });
  const input = picker.getByRole("combobox");
  await expect(input).toBeFocused();
  await input.fill("prio");
  await input.press("Enter");
  await expect(picker.getByRole("option", { name: "Medium" })).toBeVisible();
  await picker.getByRole("button", { name: "Back to filters" }).click();
  await expect(input).toBeFocused();
  await input.fill("status");
  await input.press("Enter");
  await expect(picker.getByRole("option", { name: "Blocked" })).toBeVisible();
  await input.fill("blocked");
  await input.press("Enter");
  await expect(page.getByText("No projects to show.")).toBeVisible();
  await expect(filter).toBeFocused();
  await filter.click();
  await picker.getByRole("button", { name: "Reset filters" }).click();
  await page.keyboard.press("Escape");
  await expect(filter).toBeFocused();
  await expect(filter).toHaveAttribute("data-active", "false");
  await expect(page.getByRole("table", { name: "Projects list" })).toBeVisible();
  const search = page.getByRole("textbox", { name: "Find projects" });
  await search.press("f");
  await expect(search).toHaveValue("f");
  await expect(picker).toHaveCount(0);
});

test("project details follow the filtered list and return focus on dismissal", async ({ page }) => {
  await page.goto("/projects");
  await page.getByRole("textbox", { name: "Find projects" }).fill("Chassis & assembly");
  const details = page.getByRole("button", { name: "Project details" });
  await details.press("Enter");
  const sheet = page.getByRole("dialog", { name: "Project details" });
  await expect(sheet.getByRole("combobox", { name: "Name" })).toBeFocused();
  await expect(sheet.getByText("Chassis ready for assembly")).toBeVisible();
  await expect(sheet.getByText("1 / 3")).toBeVisible();
  await expect(sheet.getByRole("link", { name: "Open project" })).toHaveAttribute("href", /\/projects\/.+/);
  await page.keyboard.press("Escape");
  await expect(details).toBeFocused();
});

for (const view of ["list", "board", "timeline"]) {
  test(`the projects ${view} has readable text and accessible labels`, async ({ page }) => {
    await page.goto(`/projects?view=${view}`);
    await expect(page.getByRole("link", { name: "Chassis & assembly", exact: true }).first()).toBeVisible();
    const result = await new AxeBuilder({ page }).include(".project-directory").analyze();
    expect(result.violations).toEqual([]);
  });
}

test("horizontal gestures over card lists scroll the board within the workspace", async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1150, height: 760 });
  for (const [path, name] of [
    ["/departments/management/projects?view=board", "Project board"],
    ["/tasks?view=board", "Task board"],
    ["/sponsor-pipeline", "Pipeline board"],
  ]) {
    await page.goto(path + (path.includes("?") ? "&" : "?") + "memberRole=platform_tester&testData=full");
    const board = page.getByRole("region", { name, exact: true });
    const cards = board.getByRole("region", { name: / cards$/ }).first();
    await cards.hover();
    await page.mouse.wheel(320, 0);
    await expect.poll(() => board.evaluate(el => el.scrollLeft)).toBeGreaterThan(0);
    expect(await cards.evaluate(el => el.scrollTop)).toBe(0);
    expect(await page.evaluate(() => window.scrollX)).toBe(0);
  }
});

test("the timeline scrolls inside a short member window", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 480 });
  await page.goto("/projects?view=timeline");
  const calendar = page.getByRole("region", { name: "Project timeline calendar" });
  await expect(calendar).toBeInViewport({ ratio: 1 });
  await expect.poll(() => calendar.evaluate(element => element.scrollHeight > element.clientHeight)).toBe(true);
});

test("Bokmål project search works in dark mode", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("helix-member-language-v1:alex@example.invalid", "nb");
    localStorage.setItem("helix-member-theme", "dark");
  });
  await page.goto("/projects");
  await page.getByRole("textbox", { name: "Finn prosjekter" }).fill("no-results-2718");
  await expect(page.getByText("Ingen prosjekter å vise.")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-member-theme", "dark");
});

test("member viewport gate preserves an open project draft", async ({ page }) => {
  await page.goto("/projects");
  await page.getByRole("button", { name: "+ New project" }).click();
  const draft = page.getByRole("textbox", { name: "Project name" });
  await draft.fill("Rear suspension");
  await page.setViewportSize({ width: 767, height: 780 });
  await expect(page.getByRole("heading", { name: "Increase your window size" })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.setViewportSize({ width: 768, height: 780 });
  await expect(draft).toHaveValue("Rear suspension");
  await draft.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("partner sign-in remains accessible on a phone without a member session", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/sponsor");
  await expect(page.getByRole("heading", { name: "Partner portal" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Email" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const result = await new AxeBuilder({ page }).include(".partner-login-form")
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(result.violations).toEqual([]);
});

test("directory view settings have a visible label and restore keyboard focus after dismissal", async ({ page }) => {
  await page.goto("/companies");
  const settings = page.getByRole("button", { name: "View settings", exact: true });
  await settings.waitFor();
  await expect(settings).toHaveText("View settings");
  await expect(settings).toHaveAttribute("aria-haspopup", "menu");
  await settings.click();
  await expect(page.getByRole("menu").getByText("Visible columns")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(settings).toBeFocused();
  await settings.press("Enter");
  await expect(page.getByRole("menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(settings).toBeFocused();
});

test("a direct Projects visit selects the local member before clearing setup parameters", async ({ page }) => {
  await page.goto("/projects?memberRole=project_member");
  await expect(page.getByRole("link", { name: "Chassis & assembly" }).first()).toBeVisible();
  await expect(page).toHaveURL("/projects");
  await expect(page.getByRole("button", { name: "+ New project", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: /Profile menu/ }).click();
  await expect(page.getByRole("dialog", { name: "Account menu" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Feature toggles" })).toHaveCount(0);
});
