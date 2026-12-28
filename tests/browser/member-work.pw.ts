import AxeBuilder from "@axe-core/playwright";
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
  await dialog.getByRole("button", { name: "Save" }).click();
  await page.getByRole("button", { name: /All day.*Frame review/ }).click();
  await dialog.getByRole("button", { name: "Delete" }).click();
  await dialog.getByRole("button", { name: "Delete event" }).click();
  await expect(page.getByText("No events")).toBeVisible();
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);
});

test("double-clicking a day adds a Google Meet event with guests beside it", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-14T10:20:00"));
  await page.goto("/calendar");
  page.setDefaultTimeout(10_000);
  const grid = page.getByRole("grid");
  const cell = (day: string) => grid.getByRole("gridcell").filter({ has: page.getByText(day, { exact: true }) });
  const editor = page.getByRole("dialog", { name: "New event" });
  const title = editor.getByLabel("Title");
  const schedule = page.getByRole("complementary", { name: "Schedule" });

  // A click elsewhere closes an untouched event, and Escape returns to the day.
  await cell("16").dblclick();
  await expect(title).toBeFocused();
  await expect(editor.getByRole("button", { name: /^Start date/ })).toContainText("16 Dec");
  await page.keyboard.press("Escape");
  await expect(cell("16")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(title).toBeFocused();
  await cell("15").dblclick();
  await expect(editor.getByRole("button", { name: /^Start date/ })).toContainText("15 Dec");

  // Typed work survives a stray click. Moving the start keeps the length.
  await title.fill("Sponsor call");
  await cell("9").first().dblclick();
  await expect(title).toHaveValue("Sponsor call");
  await editor.getByLabel("Start time").fill("13:30");
  await expect(editor.getByLabel("End time")).toHaveValue("14:30");
  // An end before the start runs past midnight, and typing on brings it back.
  await editor.getByLabel("End time").fill("01:00");
  await expect(editor.getByRole("button", { name: /^End date/ })).toContainText("16 Dec");
  await editor.getByLabel("End time").fill("14:30");
  await expect(editor.getByRole("button", { name: /^End date/ })).toHaveCount(0);
  // The date picker closes on its own and keeps the event open.
  for (const date of ["14 December", "15 December"]) {
    await editor.getByRole("button", { name: /^Start date/ }).click();
    await page.getByRole("dialog", { name: "Start date calendar" }).getByRole("gridcell", { name: new RegExp(date) }).click();
    await expect(page.getByRole("dialog", { name: "Start date calendar" })).toHaveCount(0);
    await expect(editor.getByRole("button", { name: /^Start date/ })).toContainText(date.slice(0, 6));
  }
  await expect(title).toHaveValue("Sponsor call");
  await editor.getByRole("switch", { name: "Google Meet video call" }).click();
  const guests = editor.getByRole("combobox", { name: "Add guests by email" });
  await guests.fill("ada");
  await guests.press("Enter");
  await expect(page.locator("[data-sonner-toast]")).toContainText("full email address");
  await guests.fill("ada@example.invalid");
  await guests.press("Enter");
  await expect(editor.getByRole("list", { name: "Guests" })).toContainText("ada@example.invalid");
  await editor.getByRole("button", { name: "Create event" }).click();
  await expect(editor).toHaveCount(0);
  await expect(schedule.getByRole("link", { name: "Join Google Meet for Sponsor call" })).toHaveAttribute("href", /^https:\/\/meet\.google\.com\//);

  // The event opens from the month, and its call can be removed.
  await page.reload();
  await cell("15").getByRole("button", { name: /Sponsor call\s*13:30/ }).click();
  const edit = page.getByRole("dialog", { name: "Edit event" });
  await expect(edit.getByRole("link", { name: "Join Google Meet" })).toBeVisible();
  await edit.getByRole("switch", { name: "Google Meet video call" }).click();
  await edit.getByRole("button", { name: "Save" }).click();
  await expect(edit).toHaveCount(0);
  await expect(schedule.getByRole("button", { name: /Sponsor call/ })).toBeVisible();
  await expect(schedule.getByRole("link")).toHaveCount(0);

  // A neighboring month's day opens on that day without turning the page.
  await grid.getByRole("gridcell").last().dblclick();
  await expect(editor.getByRole("button", { name: /^Start date/ })).toContainText("10 Jan 2027");
  await expect(page.getByRole("heading", { name: "December 2026" })).toBeVisible();
});

test("the week view adds events at an hour, keeps the day between layouts and is remembered", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-16T10:20:00"));
  await page.goto("/calendar");
  page.setDefaultTimeout(10_000);
  await page.getByRole("tab", { name: "Week" }).click();
  await expect(page).toHaveURL(/view=week/);
  await expect(page.getByRole("heading", { name: "14 – 20 December 2026 Week 51" })).toBeVisible();
  const week = page.getByRole("region", { name: "Week" });
  const slot = (at: string) => week.locator(`[data-slot-time="${at}"]`);
  const editor = page.getByRole("dialog", { name: "New event" });
  const thursday = week.getByRole("button", { name: "Thu 17" });
  await expect(slot("2026-12-17T13:30")).toBeInViewport();

  await slot("2026-12-17T13:30").dblclick();
  await expect(editor.getByLabel("Title")).toBeFocused();
  await expect(editor.getByLabel("Start time")).toHaveValue("13:30");
  await expect(editor.getByLabel("End time")).toHaveValue("14:30");
  // Focus returns to the day, where Enter adds an event from the keyboard.
  await page.keyboard.press("Escape");
  await expect(thursday).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(editor.getByRole("button", { name: /^Start date/ })).toContainText("17 Dec");
  await page.keyboard.press("Escape");
  await slot("2026-12-17T13:30").dblclick();
  await editor.getByLabel("Title").fill("Frame review");
  await editor.getByLabel("Title").press("Enter");
  const event = week.getByRole("button", { name: /Frame review\s*13:30 – 14:30/ });
  await expect(event).toBeVisible();

  await week.locator('[data-all-day="2026-12-18"]').dblclick();
  await expect(editor.getByRole("checkbox", { name: "All day" })).toBeChecked();
  await editor.getByLabel("Title").fill("Test day");
  await editor.getByLabel("Title").press("Enter");
  await expect(week.locator('[data-all-day="2026-12-18"]').getByRole("button", { name: "Test day" })).toBeVisible();
  const result = await new AxeBuilder({ page }).include('[data-slot="member-page-content"]').analyze();
  expect(result.violations.map(violation => violation.id)).toEqual([]);

  // Returning to Calendar restores the week. The month shows the same events.
  await page.goto("/tasks");
  await page.goto("/calendar");
  await expect(event).toBeVisible();
  await event.click();
  await expect(page.getByRole("dialog", { name: "Edit event" }).getByLabel("Title")).toHaveValue("Frame review");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Next week" }).click();
  await page.getByRole("button", { name: "Next week" }).click();
  await expect(page.getByRole("heading", { name: "28 Dec 2026 – 3 Jan 2027 Week 53" })).toBeVisible();
  await page.getByRole("button", { name: "Today" }).click();
  await page.getByRole("tab", { name: "Month" }).click();
  await expect(page).not.toHaveURL(/view=/);
  await expect(page.getByRole("gridcell").getByRole("button", { name: /Frame review/ })).toBeVisible();
});

test("an invitation shows its details in Bokmål without editing controls", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.clock.setFixedTime(new Date("2026-12-14T10:20:00"));
  await page.addInitScript(() => {
    localStorage.setItem("helix-member-language-v1:alex@example.invalid", "nb");
    localStorage.setItem("helix-member-local-calendar", JSON.stringify([{
      id: "invite", etag: "1", summary: "Partnermøte", description: "<p>Agenda<br>Neste steg</p>",
      start: { dateTime: new Date("2026-12-14T12:00").toISOString() }, end: { dateTime: new Date("2026-12-14T13:00").toISOString() },
      organizer: { email: "ada@example.invalid", displayName: "Ada" }, hangoutLink: "https://meet.google.com/abc-defg-hij",
      attendees: [{ email: "bo@example.invalid", responseStatus: "accepted" }],
    }]));
  });
  await page.goto("/calendar");
  await page.getByRole("gridcell").getByRole("button", { name: /Partnermøte/ }).click();
  const details = page.getByRole("dialog", { name: "Avtaledetaljer" });
  await expect(details).toContainText("Arrangert av Ada");
  await expect(details.getByRole("list", { name: "Gjester" })).toContainText("Akseptert");
  await expect(details.getByRole("link", { name: "Bli med i Google Meet" })).toBeVisible();
  await expect(details.getByRole("textbox")).toHaveCount(0);
  await expect(page.getByRole("tooltip")).toHaveCount(0);
  // Contrast is only meaningful once the popover has faded in.
  const settled = () => page.locator('[data-slot="popover-content"]').evaluate(async element => { await Promise.all(element.getAnimations().map(animation => animation.finished)); });
  await settled();
  const popover = await new AxeBuilder({ page }).include('[data-slot="popover-content"]').analyze();
  expect(popover.violations.map(violation => violation.id)).toEqual([]);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Ny avtale" }).click();
  await expect(page.getByLabel("Tittel")).toBeFocused();
  await settled();
  const form = await new AxeBuilder({ page }).include('[data-slot="popover-content"]').analyze();
  expect(form.violations.map(violation => violation.id)).toEqual([]);
});

test("a member answers an invitation by keyboard and the answer is kept", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-14T10:20:00"));
  await page.addInitScript(() => {
    if (localStorage.getItem("helix-member-local-calendar")) return;
    localStorage.setItem("helix-member-local-calendar", JSON.stringify([{
      id: "invite", etag: "1", summary: "Design review", recurringEventId: "series",
      start: { dateTime: new Date("2026-12-14T12:00").toISOString() }, end: { dateTime: new Date("2026-12-14T13:00").toISOString() },
      organizer: { email: "ada@example.invalid", displayName: "Ada Example" },
      attendees: [
        { email: "ada@example.invalid", displayName: "Ada Example", organizer: true, responseStatus: "accepted" },
        { email: "alex@example.invalid", displayName: "Alex Example", self: true, responseStatus: "needsAction" },
        { email: "bo@example.invalid", displayName: "Bo Example", responseStatus: "declined" },
      ],
    }]));
  });
  await page.goto("/calendar");
  const entry = page.getByRole("complementary", { name: "Schedule" }).getByRole("button", { name: /Design review/ });
  await expect(entry).toContainText("No reply");
  await entry.focus();
  await page.keyboard.press("Enter");
  const details = page.getByRole("dialog", { name: "Event details" });
  await expect(details.getByRole("list", { name: "Guests" }).getByRole("listitem")).toHaveCount(3);
  const answers = details.getByRole("group", { name: "Are you going?" });
  await answers.getByRole("button", { name: "Accept" }).focus();
  await expect(page.getByRole("tooltip", { name: "Accept" })).toBeVisible();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  const decline = answers.getByRole("button", { name: "Decline" });
  await expect(decline).toHaveAttribute("aria-pressed", "true");
  await expect(decline).toBeFocused();
  await page.locator('[data-slot="popover-content"]').evaluate(async element => { await Promise.all(element.getAnimations().map(animation => animation.finished)); });
  const popover = await new AxeBuilder({ page }).include('[data-slot="popover-content"]').analyze();
  expect(popover.violations.map(violation => violation.id)).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(details).toHaveCount(0);
  await expect(entry).toBeFocused();
  await page.reload();
  await expect(entry).toContainText("Declined");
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
