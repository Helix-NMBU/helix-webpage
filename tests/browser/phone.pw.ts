import { AxeBuilder } from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { returningMember } from "./returning-member";

const language = "helix-member-language-v1:alex@example.invalid";
const apiRequests: string[] = [];

test.beforeEach(async ({ page, baseURL }) => {
  test.setTimeout(90_000);
  apiRequests.length = 0;
  await returningMember(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== baseURL) return route.abort();
    if (url.pathname.startsWith("/api/")) apiRequests.push(url.pathname);
    if (url.pathname === "/api/auth/get-session") return route.fulfill({ json: null });
    if (url.pathname.startsWith("/api/")) return route.abort();
    return route.continue();
  });
});

async function addTask(page: Page, title: string) {
  await page.goto("/tasks?memberRole=project_member");
  await page.getByRole("button", { name: "New task", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Task title", { exact: true }).fill(title);
  await dialog.getByRole("combobox", { name: "Related project" }).click();
  await page.getByRole("option", { name: "Chassis & assembly", exact: true }).click();
  await dialog.getByRole("button", { name: "Create task", exact: true }).click();
  await expect(dialog).toHaveCount(0);
}

/** Visible controls smaller than a fingertip, and anything that makes the page scroll sideways. */
async function problems(page: Page) {
  // Dialogs open at 95% size.
  await page.evaluate(() => Promise.allSettled(document.getAnimations()
    .filter(animation => animation.effect?.getTiming().iterations !== Infinity).map(animation => animation.finished)));
  return page.evaluate(() => {
    const found: string[] = [];
    if (document.documentElement.scrollWidth > innerWidth) found.push(`page is ${document.documentElement.scrollWidth} px wide`);
    for (const node of document.querySelectorAll<HTMLElement>("button, a[href], input, textarea, [role=combobox], [role^=menuitem], [role=option]")) {
      const box = node.getBoundingClientRect();
      if (!box.width || !box.height || getComputedStyle(node).visibility === "hidden" || node.closest("[inert]")) continue;
      if (node.closest("[data-sonner-toaster]")) continue;
      const name = node.getAttribute("aria-label") ?? node.textContent?.trim() ?? node.id;
      if (box.width < 43.9 || box.height < 43.9) found.push(`${name}: ${Math.round(box.width)} × ${Math.round(box.height)}`);
      if (box.left < -0.5 || box.right > innerWidth + 0.5) found.push(`${name}: outside the screen`);
    }
    return found;
  });
}

for (const { width, height, lang } of [
  { width: 360, height: 740, lang: "en" }, { width: 360, height: 740, lang: "nb" },
  { width: 390, height: 844, lang: "en" }, { width: 390, height: 844, lang: "nb" },
]) {
  test(`the phone screens fit ${width} × ${height} in ${lang}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.addInitScript(([key, value]) => localStorage.setItem(key, value), [language, lang]);
    const nb = lang === "nb";
    const check = async (name: string) => expect(await problems(page), name).toEqual([]);

    await page.goto("/?memberRole=platform_tester&testData=full");
    await expect(page.getByRole("heading", { name: nb ? "Mine oppgaver" : "My tasks" })).toBeVisible();
    await expect(page.locator('#home-tasks, [aria-labelledby="home-tasks"]').getByRole("listitem").first()).toBeVisible();
    await check("Home");
    await page.getByRole("button", { name: nb ? "Kontomeny" : "Account menu" }).click();
    await expect(page.getByRole("menuitem", { name: nb ? "Logg ut" : "Sign out" })).toBeVisible();
    await check("Account menu");
    await page.keyboard.press("Escape");

    await page.getByRole("navigation").getByRole("link", { name: nb ? "Mine oppgaver" : "My tasks" }).click();
    await expect(page.locator("[data-record-open]").first()).toBeVisible();
    await check("My tasks");
    await page.getByRole("button", { name: nb ? "Ny oppgave" : "New task", exact: true }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await check("New task");
    await page.getByRole("combobox", { name: nb ? "Tilknyttet prosjekt" : "Related project" }).click();
    await expect(page.getByRole("option").first()).toBeVisible();
    await check("Project choices");
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").getByRole("button", { name: nb ? "Avbryt" : "Cancel" }).click();

    await page.locator("[data-record-open]").first().click();
    await expect(page.getByRole("region", { name: nb ? "Egenskaper" : "Properties" })).toBeVisible();
    await expect(page.getByRole("region", { name: nb ? "Kommentarer" : "Comments" }).getByRole("textbox")).toBeVisible();
    await check("Task details");
    await page.locator("article").getByRole("button").first().click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await check("Status");
    await page.getByRole("dialog").getByRole("button", { name: nb ? "Blokkert" : "Blocked" }).click();
    await expect(page.getByRole("dialog").getByRole("textbox")).toBeFocused();
    await check("Blocked reason");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: nb ? "Rediger beskrivelse" : "Edit description" }).click();
    await expect(page.getByRole("dialog").getByRole("textbox")).toBeFocused();
    await check("Description");
  });
}

test("sign-in fits a phone and opens the task that was requested", async ({ page }) => {
  await addTask(page, "Weigh the pedal box");
  await page.getByRole("button", { name: "Weigh the pedal box", exact: true }).click();
  const task = new URL(page.url()).pathname;
  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto(task);
  await expect(page).toHaveURL(/\/login$/);
  await page.setViewportSize({ width: 360, height: 740 });
  const google = page.getByRole("button", { name: "Sign in with Google" });
  await expect(google).toBeEnabled();
  expect(await problems(page)).toEqual([]);
  await google.click();
  await expect(page).toHaveURL(new RegExp(task));
  await expect(page.getByRole("heading", { level: 1, name: "Weigh the pedal box" })).toBeVisible();
});

test("a member blocks, comments on, describes and finishes a task on a phone", async ({ page }) => {
  await addTask(page, "Measure the uprights");
  const dialog = page.getByRole("dialog");
  await page.getByRole("button", { name: "Change status for Measure the uprights" }).click();
  await dialog.getByRole("button", { name: "Blocked" }).click();
  await dialog.getByRole("textbox", { name: "Blocked reason" }).fill("The caliper is missing");
  await dialog.getByRole("button", { name: "Save status" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("The caliper is missing")).toBeVisible();

  await page.getByRole("button", { name: "Measure the uprights", exact: true }).click();
  await expect(page).toHaveURL(/\/tasks\/[0-9a-f-]{36}/);
  const edit = page.getByRole("button", { name: "Edit description" });
  await edit.click();
  await dialog.getByLabel("Description", { exact: true }).fill("Use the calibrated caliper");
  await dialog.getByRole("button", { name: "Save description" }).click();
  await expect(dialog).toHaveCount(0);
  const comments = page.getByRole("region", { name: "Comments" });
  await comments.getByRole("textbox", { name: "Add a comment" }).fill("Left side is done");
  await comments.getByRole("button", { name: "Post comment" }).click();
  await expect(comments.getByRole("article")).toContainText("Left side is done");

  // Title, status, description, comments, then the rest.
  const order = await page.getByRole("article", { name: "Task content" }).evaluate(article => {
    const at = (selector: string) => article.querySelector(selector)!.getBoundingClientRect().top;
    return [at("h1"), at('[aria-label^="Change status"]'), at('[aria-label="Edit description"]'), at('[aria-label="Comments"]'), at('[aria-label="Properties"]'), at('[aria-label="Files"]')];
  });
  expect(order).toEqual([...order].sort((a, b) => a - b));
  await expect(page.getByRole("button", { name: "Attach file" })).toHaveCount(0);
  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(axe.violations.map(({ id, nodes }) => [id, nodes.map(node => node.html)])).toEqual([]);

  // The same record on a computer.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.reload();
  await expect(page.getByRole("button", { name: "Attach file" })).toBeVisible();
  await expect(page.getByRole("complementary", { name: "Task properties" })).toContainText("The caliper is missing");
  await expect(page.getByText("Use the calibrated caliper", { exact: true })).toBeVisible();
  await expect(comments.getByRole("article")).toContainText("Left side is done");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Change status for Measure the uprights" }).click();
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(dialog).toHaveCount(0);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/tasks");
  await expect(page.getByRole("button", { name: "Change status for Measure the uprights" })).toHaveAttribute("title", "Done");
});

test("a phone opens the files attached to a task but does not change them", async ({ page }) => {
  await addTask(page, "Measure the uprights");
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByRole("button", { name: "Measure the uprights", exact: true }).click();
  await page.getByRole("button", { name: "Attach file" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Google Drive link").fill("https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz012345/view");
  await dialog.getByLabel("Name", { exact: true }).fill("Upright drawing.pdf");
  await dialog.getByRole("button", { name: "Attach file" }).click();
  await expect(dialog).toHaveCount(0);

  await page.setViewportSize({ width: 360, height: 740 });
  const files = page.getByRole("region", { name: "Files" });
  await expect(files.getByRole("link", { name: "Upright drawing.pdf" })).toHaveAttribute("href", /^https:\/\/drive\.google\.com\/file\/d\//);
  await expect(files.getByRole("button")).toHaveCount(0);
  expect(await problems(page)).toEqual([]);
});

test("other addresses show the desktop message without loading their page", async ({ page }) => {
  for (const path of ["/finance", "/recruiting", "/production/systems", "/calendar", "/projects", "/settings"]) {
    apiRequests.length = 0;
    const modules: string[] = [];
    const record = (request: { url: () => string }) => { modules.push(new URL(request.url()).pathname); };
    page.on("request", record);
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "Increase your window size" })).toBeVisible();
    await page.waitForLoadState("networkidle");
    page.off("request", record);
    expect(apiRequests, path).toEqual([]);
    expect(modules.filter(url => /FinanceEntry|RecruitmentPortal|BomPage|CalendarPage|ProjectsPage/.test(url)), path).toEqual([]);
    await expect(page.locator("[data-member-viewport-content]")).toBeEmpty();
  }
  expect(await problems(page)).toEqual([]);
  await page.getByRole("link", { name: "My tasks" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "My tasks" })).toBeVisible();
});

test("My tasks is a list on phones and keeps the board on wider screens", async ({ page }) => {
  await page.goto("/tasks?view=board&memberRole=platform_tester&testData=full");
  await expect(page.locator("[data-record-open]").first()).toBeVisible();
  await expect(page.locator('[data-slot="board-transfer"]')).toHaveCount(0);
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.locator('[data-slot="board-transfer"]')).toBeVisible();
});

test("a window made narrow and wide again keeps unsaved text", async ({ page }) => {
  const narrow = () => page.setViewportSize({ width: 390, height: 844 });
  const wide = () => page.setViewportSize({ width: 1280, height: 800 });
  await addTask(page, "Measure the uprights");
  await wide();
  await page.getByRole("button", { name: "Measure the uprights", exact: true }).click();
  const comment = page.getByRole("textbox", { name: "Add a comment" });
  await comment.fill("Half a comment");
  await narrow();
  await expect(comment).toHaveValue("Half a comment");
  await wide();
  await expect(comment).toHaveValue("Half a comment");

  await page.getByRole("button", { name: "Change status for Measure the uprights" }).click();
  await page.getByRole("option", { name: "Blocked" }).click();
  const reason = page.getByRole("textbox", { name: "Blocked reason" });
  await reason.fill("Waiting for");
  await narrow();
  await expect(reason).toHaveValue("Waiting for");
  await wide();
  await expect(reason).toHaveValue("Waiting for");
  await page.keyboard.press("Escape");

  await page.getByRole("heading", { level: 1 }).getByRole("button").click();
  const description = page.getByRole("dialog").getByLabel("Description", { exact: true });
  await description.fill("Half a description");
  await narrow();
  await expect(description).toHaveValue("Half a description");
  await wide();
  await expect(description).toHaveValue("Half a description");
  await page.keyboard.press("Escape");

  await page.goto("/tasks?view=board");
  await page.getByRole("button", { name: "New task", exact: true }).click();
  const title = page.getByRole("dialog").getByLabel("Task title", { exact: true });
  await title.fill("Half a title");
  await narrow();
  await expect(title).toHaveValue("Half a title");
  await wide();
  await expect(title).toHaveValue("Half a title");
});

test("the active field and its submit button stay above an on-screen keyboard", async ({ page }) => {
  // Chromium has no on-screen keyboard here. Shrink the visual viewport the way iOS and Android do.
  await page.addInitScript(() => {
    const viewport = Object.assign(new EventTarget(), { offsetTop: 0, offsetLeft: 0, scale: 1, width: innerWidth, height: innerHeight });
    Object.defineProperty(window, "visualViewport", { value: viewport });
    Object.assign(window, { keyboard: (height: number) => { viewport.height = innerHeight - height; viewport.dispatchEvent(new Event("resize")); } });
  });
  const keyboard = (height: number) => page.evaluate(value => (window as unknown as { keyboard: (height: number) => void }).keyboard(value), height);
  const visible = 844 - 336;
  const above = async (...names: ReturnType<Page["locator"]>[]) => {
    for (const control of names) await expect.poll(async () => {
      const box = (await control.boundingBox())!;
      return box.y >= 0 && box.y + box.height <= visible;
    }).toBe(true);
  };
  await addTask(page, "Measure the uprights");
  const dialog = page.getByRole("dialog");
  await page.getByRole("button", { name: "New task", exact: true }).click();
  await dialog.getByLabel("Description", { exact: true }).focus();
  await keyboard(336);
  await above(dialog.getByLabel("Description", { exact: true }), dialog.getByRole("button", { name: "Create task" }));
  await keyboard(0);
  await dialog.getByRole("button", { name: "Cancel" }).click();

  await page.getByRole("button", { name: "Change status for Measure the uprights" }).click();
  await dialog.getByRole("button", { name: "Blocked" }).click();
  await keyboard(336);
  await above(dialog.getByRole("textbox"), dialog.getByRole("button", { name: "Save status" }));
  await keyboard(0);
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Measure the uprights", exact: true }).click();
  const comment = page.getByRole("textbox", { name: "Add a comment" });
  await comment.click();
  await keyboard(336);
  await above(comment, page.getByRole("button", { name: "Post comment" }));
});
