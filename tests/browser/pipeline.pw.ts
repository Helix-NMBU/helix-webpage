import { expect, test } from "@playwright/test";
import { returningMember } from "./returning-member";

test.beforeEach(({ page }) => returningMember(page));

test("contact and nested company dialogs blur the layer behind them", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/contacts?memberRole=platform_tester&testData=full");
  const create = page.getByRole("button", { name: "New Contact", exact: true });
  await create.click();
  const overlays = page.locator('[data-slot="dialog-overlay"]');
  await expect(overlays).toHaveCSS("backdrop-filter", /blur\([1-9]/);
  await expect(page.getByRole("dialog", { name: "Create Contact" })).toHaveCSS("filter", "none");
  const addCompany = page.getByRole("button", { name: "New company", exact: true });
  await addCompany.press("Enter");
  await expect(overlays).toHaveCount(2);
  await expect(overlays.last()).toHaveCSS("backdrop-filter", /blur\([1-9]/);
  const company = page.getByRole("dialog", { name: "Create Company" });
  await expect(company.getByRole("textbox", { name: "Company name" })).toBeFocused();
  // Until the outer dialog knows it is covered, Escape would close it instead.
  await expect(page.locator('[data-slot="dialog-content"]').first()).toHaveCSS("pointer-events", "none");
  await page.keyboard.press("Escape");
  await expect(overlays).toHaveCount(1);
  await expect(addCompany).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(overlays).toHaveCount(0);
  await expect(create).toBeFocused();
});

test("the lead opens by keyboard and dismisses without changing stage", async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto("/sponsor-pipeline?memberRole=platform_tester&testData=full");
  const title = await page.getByRole("article", { name: /^Summit engineering #/ }).getAttribute("aria-label");
  const open = page.getByRole("button", { name: "Open deal " + title });
  await open.press("Enter");
  await expect(page.locator('[data-slot="sheet-overlay"]')).toHaveCSS("backdrop-filter", /blur\([1-9]/);
  const stage = page.getByLabel("Stage for " + title);
  await expect(stage).toContainText("Lead");
  await page.keyboard.press("Escape");
  await expect(stage).toHaveCount(0);
  await open.click();
  await expect(stage).toContainText("Lead");
});

test("a saved company website supplies one cached logo across directory and pipeline visits", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const requests: string[] = [];
  const backups: string[] = [];
  await page.route("https://www.google.com/s2/favicons**", async (route) => {
    const url = route.request().url();
    backups.push(url);
    const headers = { "Access-Control-Allow-Origin": "*" };
    if (url.includes("missing.no")) return route.fulfill({ status: 404, headers });
    await route.fulfill({
      contentType: "image/svg+xml",
      headers,
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" fill="red"/></svg>',
    });
  });
  await page.route("https://icon.horse/**", async (route) => {
    const request = route.request();
    requests.push(request.url());
    expect(request.headers().referer).toBeUndefined();
    const headers = { "Access-Control-Allow-Origin": "*" };
    if (request.url().includes("broken.no"))
      return route.fulfill({ contentType: "image/png", headers, body: "broken" });
    if (request.url().includes("missing.no") || request.url().includes("mhtech.no")) return route.fulfill({ status: 404, headers });
    await route.fulfill({
      contentType: "image/svg+xml",
      headers,
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><circle cx="32" cy="32" r="28" fill="green"/></svg>',
    });
  });
  await page.goto("/companies?memberRole=platform_tester&testData=full");
  const company = page.getByRole("button", { name: "Summit engineering", exact: true });
  await company.click();
  const record = page.getByRole("region", { name: "Summit engineering", exact: true });
  const avatar = record.locator("aside [data-slot=avatar]").first();
  const updateWebsite = async (value: string) => {
    await page.getByRole("button", { name: "Edit record" }).click();
    await page.getByLabel("Website").fill(value);
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  };
  await expect(avatar).toHaveText("S");
  await updateWebsite("https://NMBU.no/path?private=value");
  const logo = "https://icon.horse/icon/nmbu.no/128?fallback=404";
  await expect(avatar.locator("img")).toHaveAttribute("src", /^data:image\//);
  await page.getByRole("button", { name: "Close record" }).click();
  await expect(company.locator("img")).toHaveAttribute("src", /^data:image\//);
  await page.goto("/sponsor-pipeline");
  const card = page.getByRole("article", { name: /^Summit engineering #/ });
  const link = card.getByRole("link", { name: "Summit engineering" });
  await expect(link.locator("img")).toHaveAttribute("src", /^data:image\//);
  await expect(card.getByRole("link", { name: "nmbu.no" })).toHaveAttribute("href", "https://nmbu.no");
  await link.click();
  await expect(record).toBeVisible();
  await expect(avatar.locator("img")).toBeVisible();
  expect(requests).toEqual([logo]);
  await page.goto("/companies");
  await company.press("Enter");
  await expect(avatar.locator("img")).toBeVisible();
  expect(requests).toEqual([logo]);
  for (const domain of ["www.mhtech.no", "obos.no"]) {
    await updateWebsite(domain);
    const websiteIcon = `https://icon.horse/icon/${domain}/128?fallback=404`;
    await expect.poll(() => requests[requests.length - 1]).toBe(websiteIcon);
    await expect(avatar.locator("img")).toBeVisible();
    await expect(avatar.locator("img")).toHaveCSS("background-color", "rgb(255, 255, 255)");
  }
  expect(backups).toEqual(["https://www.google.com/s2/favicons?domain=www.mhtech.no&sz=128"]);
  await updateWebsite("broken.no");
  await expect(avatar.locator("img")).toBeVisible();
  expect(backups[backups.length - 1]).toContain("domain=broken.no");
  await updateWebsite("missing.no");
  await expect.poll(() => requests[requests.length - 1]).toContain("/missing.no/");
  await expect(avatar).toHaveText("S");
  await updateWebsite("");
  await expect(avatar).toHaveText("S");
  await expect(record.getByRole("link", { name: "missing.no" })).toHaveCount(0);
});

test("directory deletion protects links, confirms the target and returns focus to the list", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.goto("/companies?memberRole=platform_tester&testData=full");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await button("New Company").click();
  await page.getByLabel("Company name", { exact: true }).fill("Harbour Design");
  await button("Create record").click();
  await page.getByRole("link", { name: "New contact" }).click();
  await page.getByLabel("Contact name", { exact: true }).fill("Rory Lee");
  await page.getByLabel("Email", { exact: true }).fill("rory@example.test");
  await button("Create record").click();
  await expect(button("Delete contact")).toBeVisible();
  await page.goto("/companies");
  await button("Harbour Design").click();
  await button("Delete company").click();
  await expect(
    page.getByText("This company still has contacts. Review its contacts first.").first(),
  ).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.goto("/contacts");
  await page.getByRole("searchbox", { name: "Search contacts" }).fill("Rory Lee");
  await button("Rory Lee").click();
  const dialog = page.getByRole("dialog");
  await button("Delete contact").press("Enter");
  await expect(dialog).toHaveAccessibleName("Delete Rory Lee?");
  await expect(button("Cancel")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(button("Delete contact")).toBeFocused();
  await button("Delete contact").click();
  await dialog.getByRole("button", { name: "Delete contact" }).click();
  await expect(page.getByRole("searchbox")).toBeFocused();
  await expect(page.getByRole("searchbox")).toHaveValue("Rory Lee");
  await expect(page.getByText("No matches")).toBeVisible();
  await page.reload();
  await expect(page.getByText("No matches")).toBeVisible();

  await page.addInitScript(() => {
    localStorage.setItem("helix-member-language-v1:alex@example.invalid", "nb");
    localStorage.setItem("helix-member-theme", "dark");
  });
  await page.goto("/companies");
  await button("Harbour Design").click();
  await button("Slett selskap").click();
  await expect(dialog).toHaveAccessibleName("Slette Harbour Design?");
  await button("Avbryt").click();
  await expect(button("Slett selskap")).toBeFocused();
  await button("Slett selskap").click();
  await dialog.getByRole("button", { name: "Slett selskap" }).press("Enter");
  await expect(page.getByRole("table", { name: "Companies" })).toBeVisible();
  await expect(button("Harbour Design")).toHaveCount(0);
  await expect(page.locator("[data-record-id]:focus")).toHaveCount(1);
  await page.reload();
  await expect(button("Summit engineering")).toBeVisible();
  await expect(button("Harbour Design")).toHaveCount(0);
});

test("card shortcuts isolate the chosen section and return focus on Escape", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto("/sponsor-pipeline?memberRole=platform_tester&testData=full");
  const card = page.getByRole("article", { name: /^Summit engineering #/ });
  const panel = page.getByRole("dialog");
  for (const section of ["Agreement", "Tasks", "Comments"]) {
    const trigger = card.getByRole("button", { name: new RegExp("Open " + section + " for", "i") });
    if (section === "Agreement") {
      await trigger.hover();
      await expect(page.getByRole("tooltip")).toContainText("Open agreement for Summit engineering");
      await page.mouse.move(10, 10);
      await trigger.focus();
      await expect(page.getByRole("tooltip")).toContainText("Open agreement for Summit engineering");
    }
    await trigger.press("Enter");
    await expect(panel.getByRole("tablist")).toHaveCount(0);
    await expect(panel.getByRole("region", { name: section, exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);
    await expect(trigger).toBeFocused();
  }
  const amount = card.getByRole("textbox", { name: /^Edit Deal value/ });
  const initial = await amount.inputValue();
  const bounds = await card.boundingBox();
  const fieldBounds = await amount.boundingBox();
  await amount.click();
  await amount.fill("31000,75");
  await expect(card.getByText("Invoice date")).toHaveCount(0);
  await expect(card.getByLabel(/Season for contribution/)).toHaveCount(0);
  expect(await card.boundingBox()).toEqual(bounds);
  expect(await amount.boundingBox()).toEqual(fieldBounds);
  await amount.press("Escape");
  await expect(amount).toHaveValue(initial);
  await amount.fill("31000,75");
  await amount.press("Enter");
  await expect(amount).toHaveValue("31\u00a0000,75");
  await page.reload();
  await expect(amount).toHaveValue("31\u00a0000,75");
});

test("dragging the company link lifts the card and saves the stage without following it", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/sponsor-pipeline?memberRole=platform_tester&testData=full");
  const card = page.getByRole("article", { name: /^Summit engineering #/ });
  const link = card.getByRole("link", { name: "Summit engineering" });
  const target = page.locator('[data-pipeline-column][aria-label="Contacted"]');
  await page.getByRole("region", { name: "Pipeline board", exact: true }).waitFor();
  await expect(link).toBeVisible();
  const from = (await link.boundingBox())!;
  const to = (await target.boundingBox())!;
  await page.mouse.move(from.x + 20, from.y + 10);
  await page.mouse.down();
  await page.mouse.move(to.x + 70, to.y + 95, { steps: 10 });
  await expect(page.locator("[data-pipeline-card][data-drag-preview]")).toHaveCSS("scale", "1.025");
  await expect(target).toHaveAttribute("data-over", "");
  await page.mouse.up();
  await expect(target.getByRole("article", { name: /^Summit engineering #/ })).toBeVisible();
  await expect(page).toHaveURL(/sponsor-pipeline/);
  await card.press("Space");
  await card.press("ArrowLeft");
  await card.press("Space");
  await expect(
    page
      .locator('[data-pipeline-column][aria-label="Lead"]')
      .getByRole("article", { name: /^Summit engineering #/ }),
  ).toBeVisible();
});

test("deal comments survive reopening and the author can delete a post", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/sponsor-pipeline?memberRole=platform_tester&testData=full");
  const trigger = page.getByRole("button", { name: /^Open comments for Summit engineering/ });
  await trigger.click();
  const thread = page.getByRole("region", { name: "Comments", exact: true });
  const send = thread.getByRole("button", { name: "Post comment" });
  const composer = thread.getByRole("textbox", { name: "Add a comment" });
  await composer.fill("   ");
  await expect(send).toBeDisabled();
  await composer.fill("Check workshop availability.\nConfirm by Friday.");
  await send.hover();
  await expect(page.getByRole("tooltip")).toContainText("Post comment");
  await send.click();
  const post = thread.getByRole("article").filter({ hasText: "Check workshop availability." });
  await expect(post).toContainText("Alex Example");
  await expect(post.getByRole("img", { name: "Alex Example" })).toBeVisible();
  await expect(composer).toHaveValue("");
  await expect(page.locator('[aria-label^="Open comments for Summit engineering"]')).toHaveText("1");
  await page.reload();
  await trigger.press("Enter");
  await expect(post).toContainText("Confirm by Friday.");
  const remove = post.getByRole("button", { name: /Delete comment from/ });
  await remove.focus();
  await expect(page.getByRole("tooltip")).toContainText("Delete comment from");
  await remove.press("Enter");
  await page.getByRole("button", { name: "Delete comment", exact: true }).click();
  await expect(composer).toBeFocused();
  await expect(post).toHaveCount(0);
  await expect(page.locator('[aria-label^="Open comments for Summit engineering"]')).toHaveText("0");
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
});

test("company cells edit in place, cancel on Escape and filter together", async ({ page }) => {
  test.setTimeout(120_000);
  await page.route("https://icon.horse/**", (route) => route.abort());
  await page.route("https://www.google.com/s2/favicons**", (route) => route.abort());
  await page.goto("/companies?memberRole=platform_tester&testData=full");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const name = "Summit engineering";
  const edit = button("Edit Company name for " + name);
  await edit.hover();
  await expect(page.getByRole("tooltip")).toContainText("Edit Company name");
  await edit.press("Enter");
  const input = page.getByRole("textbox", { name: "Company name", exact: true });
  await input.fill("Changed");
  await input.press("Escape");
  await expect(edit).toBeFocused();
  await expect(button(name)).toBeVisible();
  await button("Edit Domain for " + name).click();
  const domain = page.getByRole("textbox", { name: "Domain" });
  await domain.fill("https://example.no/about");
  await domain.press("Enter");
  await expect(page.getByRole("link", { name: "example.no" })).toBeVisible();
  await button("Edit Description for " + name).click();
  await page.getByRole("textbox", { name: "Description" }).fill("Workshop partner");
  await button("Save").click();
  await page.reload();
  await expect(page.getByText("Workshop partner")).toBeVisible();
  await button("Filter").click();
  const option = (name: string) => page.getByRole("option", { name, exact: true });
  const menu = (name: string) => page.getByRole("menuitem", { name, exact: true });
  await option("Name").click();
  await option("contains").click();
  await expect(page.getByLabel("Value 1")).toBeFocused();
  await page.getByLabel("Value 1").fill("Summit");
  await button("Add filter").hover();
  await expect(page.getByRole("tooltip")).toContainText("Add filter");
  await button("Add filter").click();
  await option("Domain").click();
  await option("contains").click();
  await expect(page.getByLabel("Value 2")).toBeFocused();
  await page.getByLabel("Value 2").fill("other.no");
  await expect(page.getByText("No matches")).toBeVisible();
  await button("Combine conditions").click();
  await menu("Or").click();
  await expect(button(name)).toBeVisible();
  await button("Filter 2 options").click();
  await menu("Delete filter").click();
  await button("Add filter").press("Enter");
  await page.keyboard.press("Escape");
  await expect(button("Add filter")).toBeFocused();
  await button("Filter 1 options").press("Enter");
  await menu("Duplicate filter").press("Enter");
  await button("Filter 2 options").press("Enter");
  await menu("Delete filter").press("Enter");
  await expect(button("Filter 2 options")).toHaveCount(0);
  await expect(button("Add filter")).toBeFocused();
  await page.reload();
  await expect(button(name)).toBeVisible();
  await expect(button("Atlas mobility")).toHaveCount(0);
  await button("View settings").click();
  await menu("Reset view").click();
  await expect(button("Atlas mobility")).toBeVisible();
});

test("directory views expose sort order and editable sponsor filters", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/companies?memberRole=platform_tester&testData=full");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const option = (name: string) => page.getByRole("option", { name, exact: true });
  await button("View: All Companies").click();
  await page.getByRole("menuitemcheckbox", { name: "All Sponsors (Lifetime)", exact: true }).click();
  await expect(button("Field 1")).toHaveText("Seasons Sponsored");
  await expect(button("Operator 1")).toHaveText("not empty");
  await expect(button("Summit engineering")).toHaveCount(0);
  await button("Sorted by Lifetime Value").click();
  await button("Remove Lifetime Value sort").click();
  await expect(button("Sort")).toBeVisible();
  await button("Filter 1 options").click();
  await page.getByRole("menuitem", { name: "Delete filter" }).click();
  await expect(button("Summit engineering")).toBeVisible();
  await page.goto("/contacts");
  await button("Sort").press("Enter");
  await page.getByPlaceholder("Search attributes…").fill("name");
  await page.keyboard.press("Enter");
  await option("Descending").click();
  await expect(button("Sorted by Name")).toBeVisible();
  const names = await page.locator("[data-record-id]").allTextContents();
  expect(names.length).toBeGreaterThan(1);
  expect(names).toEqual([...names].sort((a, b) => b.localeCompare(a)));
  await button("Filter").click();
  await option("Company").click();
  await option("is").click();
  await page.getByLabel("Value 1", { exact: true }).click();
  await option("Atlas mobility").click();
  await expect(page.locator("[data-record-id]")).toHaveCount(1);
  await button("Import / Export").click();
  const file = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: "Export view to CSV" }).click();
  expect((await file).suggestedFilename()).toBe("contacts.csv");
  await button("New Contact").click();
  await expect(page.getByLabel("Contact name", { exact: true })).toBeVisible();
});

test("record pages share navigation, notes and task links across companies and contacts", async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1280, height: 820 });
  await page.goto("/companies?memberRole=platform_tester&testData=full");
  await page.getByRole("button", { name: "Atlas mobility", exact: true }).press("Enter");
  const record = page.getByRole("region", { name: "Atlas mobility", exact: true });
  await expect(record).toBeFocused();
  const tab = (name: string) => page.getByRole("tab", { name: new RegExp("^" + name) });
  const panel = page.getByRole("tabpanel");
  await expect(panel.getByText("Main sponsor")).toBeVisible();
  const details = record.getByRole("button", { name: "Record Details" });
  await details.press("Space");
  await expect(details).toHaveAttribute("aria-expanded", "false");
  await details.click();
  const edit = record.getByRole("button", { name: "Edit record", exact: true });
  await edit.hover();
  await expect(page.getByRole("tooltip")).toHaveText("Edit record");
  await page.mouse.move(0, 0);
  await tab("Overview").press("ArrowRight");
  await expect(tab("Activity")).toHaveAttribute("aria-selected", "true");
  await tab("Overview").click();
  await panel.getByRole("button", { name: "View all tasks" }).press("Enter");
  await expect(tab("Tasks")).toBeFocused();
  await expect(panel.getByRole("link").first()).toHaveAttribute("href", /^\/tasks\//);
  await tab("Notes").click();
  const add = page.getByRole("button", { name: "Add a deal note" });
  await add.focus();
  // The previous tooltip can still be fading out.
  await expect(page.getByRole("tooltip", { name: "Add a deal note" })).toBeVisible();
  await add.press("Enter");
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Add a comment").fill("Follow up with Casey");
  await dialog.getByRole("button", { name: "Post comment" }).click();
  await expect(dialog.getByText("Follow up with Casey")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(add).toBeFocused();
  await tab("Team").click();
  await panel.getByRole("link", { name: /Casey Example/ }).click();
  await expect(page.getByRole("heading", { name: "Casey Example" })).toBeVisible();
  await expect(tab("Overview")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("link", { name: "Compose email" })).toHaveAttribute("href", /^mailto:contact5@/);
  await tab("Notes").click();
  await panel.getByRole("button", { name: /1 comment/ }).click();
  await expect(dialog.getByText("Follow up with Casey")).toBeVisible();
  await page.keyboard.press("Escape");
  await tab("Company").click();
  await panel.getByRole("link", { name: /Atlas mobility/ }).click();
  await expect(record).toBeVisible();
});

test("company notes can be written, kept and deleted beside earlier notes", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/companies?memberRole=platform_tester&testData=full");
  await page.getByRole("button", { name: "Atlas mobility", exact: true }).press("Enter");
  const panel = page.getByRole("tabpanel");
  await expect(panel.getByText("Interested in a workshop visit.")).toBeVisible();
  await panel.getByRole("button", { name: "Add a note", exact: true }).press("Enter");
  const input = page.getByRole("textbox", { name: "Add a note" });
  await expect(input).toBeFocused();
  await input.fill("Called Casey.\nSend the proposal in January.");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  const notes = page.getByRole("region", { name: "Company notes" });
  await expect(notes.getByRole("article")).toHaveCount(3);
  await expect(notes.getByRole("article").first()).toContainText("Send the proposal in January.");
  await expect(input).toHaveValue("");
  await page.reload();
  await page.getByRole("tab", { name: /^Notes/ }).click();
  await expect(notes.getByRole("article").first()).toContainText("Send the proposal in January.");
  const remove = notes.getByRole("article").first().getByRole("button", { name: /^Delete note from/ });
  await remove.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Delete note?" });
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  // The delete button's tooltip takes Escape until it has finished closing.
  await expect(page.locator('[data-slot="tooltip-content"]')).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(remove).toBeFocused();
  await remove.press("Enter");
  await dialog.getByRole("button", { name: "Delete note", exact: true }).click();
  await expect(notes.getByRole("article")).toHaveCount(2);
  await expect(input).toBeFocused();
});

test("contact phone editors share a searchable country picker and national formatting", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/contacts?memberRole=platform_tester&testData=full");
  await page.getByRole("button", { name: "New Contact", exact: true }).click();
  const country = page.locator('button[aria-label="Phone country"]');
  const phone = page.locator('input[type="tel"]');
  const search = page.getByPlaceholder("Search countries...");
  await expect(country).toContainText("🇳🇴");
  await expect(country).toContainText("+47");
  await phone.pressSequentially("98765432");
  await expect(phone).toHaveValue("987-65-432");
  // Set the starting caret directly. Home and arrow shortcuts depend on the OS.
  await phone.evaluate((field: HTMLInputElement) => field.setSelectionRange(1, 1));
  await expect(phone).toHaveJSProperty("selectionStart", 1);
  await phone.press("Delete");
  await phone.press("8");
  await expect(phone).toHaveValue("987-65-432");
  await country.click();
  await search.fill("+44");
  await expect(page.getByRole("option", { name: /Angola/ })).toHaveCount(0);
  await page.getByRole("option", { name: /United Kingdom/ }).click();
  await expect(country).toContainText("+44");
  // Wait for the first picker to finish closing before moving focus to the phone field.
  await expect(search).toHaveCount(0);
  await expect(country).toBeFocused();
  await phone.fill("0047 41234567");
  await expect(phone).toHaveValue("412-34-567");
  await expect(country).toContainText("+47");
  await country.click();
  await expect(search).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(country).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(phone).toHaveCount(0);

  const edit = page.getByRole("button", { name: "Edit Phone for Casey Example", exact: true });
  await edit.click();
  await expect(phone).toBeFocused();
  await country.press("Enter");
  await search.fill("Denmark");
  await search.press("Enter");
  await expect(country).toContainText("+45");
  await phone.fill("23567890");
  await phone.press("Enter");
  await expect(page.getByRole("link", { name: "+45 235-67-890" })).toHaveAttribute("href", "tel:+4523567890");
  await edit.click();
  await expect(country).toContainText("+45");
  await phone.fill("+44 20 7946 0018");
  await page.getByRole("button", { name: "New Contact", exact: true }).focus();
  await expect(page.getByRole("link", { name: "+44 20 7946 0018" })).toHaveAttribute("href", "tel:+442079460018");
});

test("pipeline toolbar sorts within stages and keeps compact cards movable", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/sponsor-pipeline?memberRole=platform_tester&testData=full");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const contacted = page.locator('[data-pipeline-column][aria-label="Contacted"]');
  const card = page.getByRole("article", { name: /^Summit engineering #/ });
  await button("Sort").press("Enter");
  await page.getByRole("option", { name: "Name", exact: true }).click();
  await page.getByRole("option", { name: "Ascending" }).click();
  await expect(contacted.getByRole("article").first()).toHaveAttribute("aria-label", /^Cedar/);
  await button("Sorted by Name").click();
  await button("Ascending").click();
  await page.getByRole("menuitem", { name: "Descending" }).click();
  await page.keyboard.press("Escape");
  await expect(contacted.getByRole("article").first()).toHaveAttribute("aria-label", /^Fjord/);
  await button("Collapse cards").hover();
  await expect(page.getByRole("tooltip", { name: "Collapse cards" })).toBeVisible();
  await button("Collapse cards").click();
  await expect(card.getByText("Website")).toHaveCount(0);
  await expect(card.getByRole("button", { name: /^Open tasks/ })).toBeVisible();
  await button("Collapse columns").press("Enter");
  await expect(page.locator("[data-pipeline-column]")).toHaveCount(6);
  await expect(page.getByRole("article")).toHaveCount(0);
  await button("Lead").click();
  await card.press("Space");
  await card.press("ArrowRight");
  await card.press("Space");
  await expect(contacted.getByRole("article", { name: /^Summit engineering #/ })).toBeVisible();
  await button("Expand columns").press("Enter");
  await button("Expand cards").press("Enter");
  await expect(card.getByText("Website")).toBeVisible();
  await button("View settings").click();
  await page.getByRole("menuitemcheckbox", { name: "Website" }).click();
  await page.keyboard.press("Escape");
  await expect(card.getByText("Website")).toHaveCount(0);
});

test("season and type filters drive pipeline creation and CSV actions", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/sponsor-pipeline?memberRole=platform_tester&testData=full");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await button("All seasons").click();
  await page.getByRole("menuitemradio", { name: "S28 Pipeline" }).click();
  await expect(page.getByRole("article", { name: /^Summit engineering #/ })).toHaveCount(0);
  await button("New Deal").press("Enter");
  await expect(page.getByRole("dialog").getByLabel("Deal season")).toContainText("S28");
  await page.keyboard.press("Escape");
  await expect(button("New Deal")).toBeFocused();
  await page.getByLabel("Filter by type").click();
  await page.getByRole("option", { name: "Grants" }).click();
  await button("New Grant").click();
  await expect(page.getByRole("dialog", { name: "New grant" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(button("New Grant")).toBeFocused();
  await button("Import / Export").click();
  await page.getByRole("menuitem", { name: "Import from CSV" }).click();
  await page.getByLabel("CSV file").setInputFiles({
    name: "grants.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Company,Grant name,Season,Value (NOK)\nSummit engineering,Research fund,S28,12000"),
  });
  await button("Import 1 grant").click();
  await expect(page.getByRole("article", { name: /^Research fund/ })).toBeVisible();
  await button("Import / Export").click();
  const download = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: "Export view to CSV" }).click();
  expect((await download).suggestedFilename()).toBe("grants.csv");
  await button("Remove season filter").click();
  await expect(button("All seasons")).toBeVisible();
});

test("companies and contacts can be searched directly, and fast typing keeps every letter", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto("/companies?memberRole=platform_tester&testData=full");
  const rows = (name: string) => page.getByRole("table", { name }).locator("button[data-record-id]");
  const companies = page.getByRole("searchbox", { name: "Search companies" });
  await companies.focus();
  await page.keyboard.type("summit engineering");
  await expect(companies).toHaveValue("summit engineering");
  await expect(rows("Companies")).toHaveCount(1);
  await page.reload();
  await expect(companies).toHaveValue("summit engineering");
  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(companies).toHaveValue("");
  await expect(companies).toBeFocused();
  await expect(rows("Companies")).not.toHaveCount(1);

  await page.getByRole("button", { name: "Filter", exact: true }).click();
  await page.getByRole("option", { name: "Name", exact: true }).click();
  await page.getByRole("option", { name: "contains", exact: true }).click();
  await expect(page.getByLabel("Value 1")).toBeFocused();
  await page.keyboard.type("summit engineering");
  await expect(page.getByLabel("Value 1")).toHaveValue("summit engineering");
  await expect(rows("Companies")).toHaveCount(1);

  await page.goto("/contacts");
  await page.getByRole("searchbox", { name: "Search contacts" }).fill("summit");
  await expect(rows("Contacts").first()).toBeVisible();
  await page.getByRole("searchbox", { name: "Search contacts" }).fill("zzzz");
  await expect(page.getByText("No matches")).toBeVisible();
});
