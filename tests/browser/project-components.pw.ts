import { expect, test, type Locator, type Page } from "@playwright/test";
import { returningMember } from "./returning-member";

const project = "/projects/00000000-0000-4000-8000-000000000100";
/** The list of components in the project, or the page of one of them. */
const design = (page: Page) => page.getByRole("region", { name: /^(Design|Systems)$/ });
const dialog = (page: Page) => page.getByRole("dialog");
const field = (page: Page, name: string) => design(page).getByRole("textbox", { name, exact: true });
const view = (page: Page, name: "Concepts" | "Design" | "Production" | "Files") => design(page).getByRole("tab", { name: new RegExp(`^${name}`) });
const breadcrumb = (page: Page) => page.getByRole("navigation", { name: "breadcrumb" });
const toast = (page: Page) => page.locator("[data-sonner-toast]");

/** Locks the design after confirming it. */
async function lockDesign(page: Page) {
  await design(page).getByRole("button", { name: "Lock design" }).press("Enter");
  await page.getByRole("dialog", { name: "Lock design?" }).getByRole("button", { name: "Lock design" }).press("Enter");
  await expect(page.getByRole("dialog")).toHaveCount(0);
}
/** Opens a page of the subsystem, and waits for it. */
async function openView(page: Page, name: "Concepts" | "Design" | "Production" | "Files") {
  const tab = design(page).getByRole("tab", { name: new RegExp(`^${name}`) });
  await tab.click();
  await expect(tab).toHaveAttribute("aria-selected", "true");
}
/** Adds a subsystem from the systems of the car, which then opens. */
async function addComponent(page: Page, name: string) {
  await design(page).getByRole("button", { name: "Add subsystem" }).press("Enter");
  await expect(page.getByRole("combobox", { name: "Add subsystem" })).toBeFocused();
  await page.keyboard.type(name);
  await expect(page.getByRole("option")).toHaveText([name]);
  await page.keyboard.press("Enter");
  await expect(design(page).getByRole("heading", { name })).toBeFocused();
}
/** Fills the last row of the table. The row is ready for the next item afterwards. */
async function addItem(page: Page, name: string, quantity: string, price: string) {
  await field(page, "New item").fill(name);
  await field(page, "Quantity").fill(quantity);
  await field(page, "Price").fill(price);
  await page.keyboard.press("Enter");
}
async function act(page: Page, record: string, action: string, role: "menuitem" | "menuitemcheckbox" = "menuitem") {
  await design(page).getByRole("button", { name: `Actions for ${record}`, exact: true }).press("Enter");
  await page.getByRole(role, { name: action }).press("Enter");
  // Until it has closed, it takes the keys meant for the next menu.
  await expect(page.getByRole("menu")).toHaveCount(0);
}
async function paste(page: Page, text: string) {
  await field(page, "New item").evaluate((element, value) => {
    const data = new DataTransfer();
    data.setData("text/plain", value);
    element.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  }, text);
}

test.beforeEach(async ({ page }) => { await returningMember(page); });

test("a finished component reaches the project budget as one entry", async ({ page }) => {
  await page.goto(`${project}?tab=design&budgetRole=project_lead`);
  await addComponent(page, "Uprights");
  const finish = design(page).getByRole("button", { name: "Lock design" });
  await finish.press("Enter");
  await expect(toast(page)).toContainText("Add what the subsystem needs before locking the design.");

  // Refused text returns to the row, so it can be corrected.
  await addItem(page, "Billet", "2", "about 100");
  await expect(toast(page).filter({ hasText: "Enter a price of zero or more." })).toBeVisible();
  await expect(field(page, "New item")).toHaveValue("Billet");
  await field(page, "Price").fill("1 850,50");
  await page.keyboard.press("Enter");
  await expect(field(page, "New item")).toBeFocused();
  await expect(field(page, "Price for Billet")).toHaveValue(/1\s850,50/);

  // An item can wait for its price, but the component cannot be finished without it.
  await addItem(page, "Anodising", "", "");
  await expect(field(page, "Quantity for Anodising")).toHaveValue("1");
  await finish.press("Enter");
  await expect(toast(page).filter({ hasText: "Add the missing prices" })).toBeVisible();
  await field(page, "Price for Anodising").fill("1200");
  await page.keyboard.press("Tab");
  await act(page, "Anodising", "Possible extra", "menuitemcheckbox");

  await expect(design(page).getByRole("row", { name: /^Total/ })).toContainText(/3\s701/);
  await page.reload();
  await expect(design(page).getByRole("row", { name: /^Total/ })).toContainText(/3\s701/);
  await expect(design(page).getByRole("row", { name: /^Possible extra/ })).toContainText(/1\s200/);
  await lockDesign(page);
  await expect(finish).toHaveCount(0);
  await expect(design(page)).toContainText("Design locked");
  await expect(field(page, "New item")).toHaveCount(0);
  await expect(design(page).getByRole("button", { name: "Actions for Uprights" })).toBeVisible();

  await design(page).getByRole("link", { name: "Chassis & assembly" }).click();
  await page.getByRole("tab", { name: "Budget" }).click();
  const ready = page.getByRole("region", { name: "Ready for budget" });
  await expect(ready).toContainText("Create the budget first");
  await page.getByRole("button", { name: "Create budget" }).click();
  await dialog(page).getByRole("combobox", { name: "Responsible department" }).click();
  await page.getByRole("option").first().click();
  await dialog(page).getByRole("button", { name: "Create budget" }).click();
  await ready.getByRole("button", { name: "Add to budget" }).press("Enter");
  await dialog(page).getByRole("combobox", { name: "Priority for Uprights" }).click();
  await page.getByRole("option", { name: "P2" }).click();
  await dialog(page).getByRole("combobox", { name: "Priority for possible extra in Uprights" }).click();
  await page.getByRole("option", { name: "P3" }).click();
  await dialog(page).getByRole("button", { name: "Add to budget" }).press("Enter");
  await expect(dialog(page)).toHaveCount(0);
  await expect(ready).toHaveCount(0);

  await page.reload();
  await expect(page.getByRole("row", { name: /Uprights/ })).toHaveCount(2);
  await expect(page.getByRole("row", { name: /Uprights(?!:)/ })).toContainText(/P2.*3\s701,00/);
  await expect(page.getByRole("row", { name: /Uprights: possible extra/ })).toContainText(/P3.*1\s200,00/);

  // The entry menu opens the form and takes the focus back afterwards.
  const actions = page.getByRole("button", { name: "Actions for Uprights: possible extra" });
  await actions.press("Enter");
  await page.getByRole("menuitem", { name: "Edit" }).press("Enter");
  await expect(dialog(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(actions).toBeFocused();

  await page.getByRole("tab", { name: "Design" }).click();
  await expect(design(page).getByRole("row", { name: /Uprights/ })).toContainText("In budget");
  await design(page).getByRole("link", { name: "Uprights" }).click();
  await expect(design(page).getByRole("heading", { name: "Uprights" })).toBeVisible();
  // A component in the budget can no longer be deleted or reopened.
  await design(page).getByRole("button", { name: "Actions for Uprights" }).press("Enter");
  await expect(page.getByRole("menuitem")).toHaveText(["Edit name and owners"]);
  await page.keyboard.press("Escape");

  await page.goto("/");
  await page.getByRole("region", { name: "Your subsystems" }).getByRole("link", { name: /Uprights/ }).click();
  await expect(design(page).getByRole("heading", { name: "Uprights" })).toBeVisible();
});

test("several concepts are explored until one is chosen", async ({ page }) => {
  await page.goto(`${project}?tab=design`);
  await addComponent(page, "Uprights");
  await addItem(page, "Billet", "1", "1850");
  await expect(field(page, "Item name")).toHaveCount(1);
  await openView(page, "Concepts");
  await design(page).getByRole("button", { name: "Add concept" }).press("Enter");
  await expect(field(page, "Concept name")).toBeFocused();
  await page.keyboard.type("Welded steel");
  await page.keyboard.press("Enter");
  const concepts = design(page).getByRole("list", { name: "Concepts" });
  const card = (name: string) => concepts.getByRole("listitem").filter({ has: page.getByText(name, { exact: true }) });
  await expect(card("Welded steel")).toContainText("–");
  await expect(field(page, "Item name")).toHaveCount(0);
  await addItem(page, "Steel plate", "1", "420");
  await expect(card("Welded steel")).toContainText("420");
  // Each concept keeps its own list, and the design cannot be finished yet.
  await concepts.getByRole("link", { name: "Concept 1" }).press("Enter");
  await expect(field(page, "Item name")).toHaveValue("Billet");
  await expect(design(page).getByRole("button", { name: "Lock design" })).toHaveCount(0);

  await concepts.getByRole("link", { name: "Welded steel" }).press("Enter");
  await expect(field(page, "Concept name")).toHaveValue("Welded steel");
  const choose = design(page).getByRole("button", { name: "Choose concept", exact: true });
  await expect(view(page, "Concepts")).not.toHaveAccessibleName(/Chosen/);
  await choose.press("Enter");
  // The one that is open is suggested first.
  const option = (name: string) => dialog(page).getByRole("radio", { name });
  await expect(option("Welded steel")).toBeFocused();
  await expect(option("Welded steel")).toBeChecked();
  await page.keyboard.press("Escape");
  await expect(choose).toBeFocused();
  await choose.press("Enter");
  await expect(option("Welded steel")).toBeFocused();
  // The choice follows the arrow keys while they are held, as on a real keyboard.
  await page.keyboard.press("ArrowUp", { delay: 60 });
  await expect(option("Concept 1")).toBeChecked();
  await dialog(page).getByRole("button", { name: "Next" }).press("Enter");
  await expect(dialog(page)).toHaveAccessibleName("Make Concept 1 the design?");
  await expect(dialog(page).getByRole("button", { name: "Choose concept" })).toBeDisabled();
  await page.keyboard.type("Half the cost.");
  await dialog(page).getByRole("button", { name: "Back" }).press("Enter");
  await expect(option("Concept 1")).toBeFocused();
  await page.keyboard.press("ArrowDown", { delay: 60 });
  await expect(option("Welded steel")).toBeChecked();
  await dialog(page).getByRole("button", { name: "Next" }).press("Enter");
  await expect(dialog(page)).toHaveAccessibleName("Make Welded steel the design?");
  await expect(dialog(page).getByRole("textbox", { name: "Why this concept?" })).toHaveValue("Half the cost.");
  await dialog(page).getByRole("button", { name: "Choose concept" }).press("Enter");
  // Choosing leads on to the design.
  await expect(dialog(page)).toHaveCount(0);
  await expect(view(page, "Design")).toHaveAttribute("aria-selected", "true");
  await expect(view(page, "Concepts")).toHaveAccessibleName(/Chosen/);
  await openView(page, "Concepts");
  await page.reload();
  await expect(card("Welded steel")).toContainText("Chosen");
  await expect(card("Concept 1")).not.toContainText("Chosen");
  await expect(design(page)).toContainText("Chosen because Half the cost.");
  // The design is the chosen one.
  await openView(page, "Design");
  await expect(field(page, "Item name")).toHaveValue("Steel plate");
  await openView(page, "Concepts");
  // The other one can still be read.
  await concepts.getByRole("link", { name: "Concept 1" }).press("Enter");
  await expect(design(page).getByRole("table", { name: "Parts and materials" })).toContainText("Billet");
  await expect(field(page, "Item name")).toHaveCount(0);

  await act(page, "Uprights", "Reopen choice");
  await expect(field(page, "Item name")).toHaveValue("Billet");
  await act(page, "Concept 1", "Remove");
  await dialog(page).getByRole("button", { name: "Remove" }).press("Enter");
  // The one that is left needs no choice.
  await expect(concepts.getByRole("link")).toHaveCount(0);
  await expect(concepts).toContainText("Chosen");
  await expect(field(page, "Item name")).toHaveValue("Steel plate");
  await openView(page, "Design");
  await lockDesign(page);
  await expect(design(page)).toContainText("Design locked");
});

test("rows copied from a sheet become items", async ({ page }) => {
  await page.goto(`${project}?tab=design`);
  await addComponent(page, "Pedal box");
  await paste(page, "Del\tAntall\tPris per stk\tLeverandør\nBolt M6\t10\t2,50\tFastener shop\nWasher\t10\t1\t");
  await expect(field(page, "Item name")).toHaveCount(2);
  await expect(field(page, "Supplier for Bolt M6")).toHaveValue("Fastener shop");
  await expect(design(page).getByRole("row", { name: /^Total/ })).toContainText("35");

  // Rows with a mistake open for correction, and nothing is added before that.
  await paste(page, "Brake pedal\t1\tabout 50\nPedal pad\t2\t30\nSum\t\t110");
  const rows = dialog(page).getByRole("textbox", { name: "Pasted rows" });
  await expect(rows).toBeFocused();
  await expect(dialog(page).getByRole("list", { name: "Rows to add" })).toContainText("Enter a price of zero or more.");
  await expect(dialog(page).getByRole("button", { name: "Add item" })).toBeDisabled();
  await rows.fill("Brake pedal\t1\t\nPedal pad\t2\t30");
  await dialog(page).getByRole("button", { name: "Add 2 items" }).press("Enter");
  await expect(dialog(page)).toHaveCount(0);
  await page.reload();
  await expect(field(page, "Item name")).toHaveCount(4);
  await expect(field(page, "Price for Brake pedal")).toHaveValue("");
});

test("text is edited where it is shown", async ({ page }) => {
  await page.goto(`${project}?tab=design`);
  await addComponent(page, "Mechanical steering");
  await field(page, "Description").fill("Seven teeth.");
  await page.keyboard.press("Tab");
  await addItem(page, "Pinion", "1", "900");
  await act(page, "Pinion", "Edit");
  await expect(field(page, "Item name")).toBeFocused();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("Something else");
  await page.keyboard.press("Escape");
  await expect(field(page, "Item name")).toHaveValue("Pinion");
  await field(page, "Quantity for Pinion").fill("1.5");
  await page.keyboard.press("Enter");
  await expect(toast(page)).toContainText("Enter a whole quantity from 1 to 9999.");
  await expect(field(page, "Quantity for Pinion")).toHaveValue("1.5");
  await field(page, "Quantity for Pinion").fill("2");
  await field(page, "Supplier for Pinion").fill("https://www.gears.example/pinion");
  await page.keyboard.press("Enter");
  await expect(design(page).getByRole("link", { name: "Open gears.example" })).toHaveAttribute("href", "https://www.gears.example/pinion");

  await page.reload();
  await expect(design(page).getByRole("heading", { name: "Mechanical steering" })).toBeVisible();
  await expect(field(page, "Description")).toHaveValue("Seven teeth.");
  await expect(design(page).getByRole("row", { name: /^Total/ })).toContainText(/1\s800/);

  await act(page, "Mechanical steering", "Delete");
  await expect(dialog(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(design(page).getByRole("button", { name: "Actions for Mechanical steering" })).toBeFocused();
  await act(page, "Mechanical steering", "Delete");
  await dialog(page).getByRole("button", { name: "Delete" }).press("Enter");
  // Back in the list of the car, where the subsystem is there again without a design.
  await expect(page).not.toHaveURL(/component=/);
  await expect(design(page).getByRole("heading", { name: "Mechanical steering" })).toHaveCount(0);
});

test("a project member runs their own component but not the budget", async ({ page }) => {
  await page.goto(`${project}?tab=design&memberRole=project_member&budgetRole=member`);
  // Only the components they are responsible for are offered.
  await design(page).getByRole("button", { name: "Add subsystem" }).press("Enter");
  await expect(page.getByRole("option")).toHaveText(["Pedal box", "Uprights"]);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("option")).toHaveCount(0);
  await expect(design(page).getByRole("button", { name: "Add subsystem" })).toBeFocused();
  await addComponent(page, "Pedal box");
  await addItem(page, "Sheet metal", "1", "300");
  await expect(field(page, "Item name")).toHaveCount(1);
  await lockDesign(page);
  await act(page, "Pedal box", "Unlock design");
  await expect(design(page).getByRole("button", { name: "Lock design" })).toBeVisible();
  await lockDesign(page);
  const budget = page.getByRole("tab", { name: "Budget" });
  if (await budget.count()) await budget.click();
  await expect(page.getByRole("region", { name: "Ready for budget" })).toHaveCount(0);
});

test("the parts join the car when the design is finished, and keep their numbers when it is reopened", async ({ page }) => {
  await page.goto(`${project}?tab=design`);
  await addComponent(page, "Uprights");
  await addItem(page, "Upright", "2", "1850");
  await addItem(page, "Bearing", "4", "95");
  await addItem(page, "Spare upright", "1", "1850");
  await expect(field(page, "Item name")).toHaveCount(3);
  await act(page, "Upright", "Made in-house", "menuitemcheckbox");
  await act(page, "Spare upright", "Possible extra", "menuitemcheckbox");
  await lockDesign(page);
  // Nobody creates a car or moves the parts.
  await expect(design(page).getByRole("link", { name: /-002/ })).toBeVisible();
  await expect(design(page).getByRole("link", { name: /-003/ })).toHaveCount(0);
  const status = (scope: Locator) => scope.getByRole("combobox", { name: /^Status for .*Upright/ });
  await expect(status(design(page).getByRole("table", { name: "Parts and materials" }))).toHaveText(["Designed"]);
  const choose = async (scope: Locator, stage: string) => {
    await status(scope).press("Enter");
    await page.getByRole("option", { name: stage }).press("Enter");
    await expect(status(scope)).toHaveText(stage);
  };
  await choose(design(page).getByRole("table", { name: "Parts and materials" }), "In production");

  // The list of the car shows the same part and status.
  await design(page).getByRole("link", { name: /-001/ }).click();
  const parts = page.getByRole("table", { name: "Parts" });
  await expect(parts.getByRole("row").filter({ hasText: "Upright" }).filter({ hasText: "-001" })).toBeFocused();
  await choose(parts, "Done");
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Your subsystems" }).getByRole("link", { name: /Uprights/ })).toContainText("1/2");

  // Reopening takes the parts out of the car, after a warning when some are made.
  await page.goto(`${project}?tab=design`);
  await design(page).getByRole("link", { name: "Uprights" }).click();
  await act(page, "Uprights", "Unlock design");
  await expect(dialog(page)).toContainText("The status of made parts is lost.");
  await page.keyboard.press("Escape");
  await expect(design(page).getByRole("button", { name: "Actions for Uprights" })).toBeFocused();
  await act(page, "Uprights", "Unlock design");
  await dialog(page).getByRole("button", { name: "Unlock design" }).press("Enter");
  await expect(field(page, "Item name")).toHaveCount(3);
  await page.goto("/production/systems?view=list&parts=1");
  await expect(parts).toContainText("Uprights");
  await expect(parts).not.toContainText("-001");
  await page.goto(`${project}?tab=design`);
  await design(page).getByRole("link", { name: "Uprights" }).click();
  await lockDesign(page);
  await expect(design(page).getByRole("link", { name: /-001/ })).toBeVisible();
  await expect(design(page).getByRole("link", { name: /-003/ })).toHaveCount(0);
});

test("the item controls fit the narrowest supported window", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto(`${project}?tab=design`);
  await addComponent(page, "Mechanical steering");
  await addItem(page, "Machined 7075 aluminium bracket with inserts", "12", "125000");
  const menu = design(page).getByRole("button", { name: /^Actions for Machined/ });
  const [outer, control] = await Promise.all([design(page).boundingBox(), menu.boundingBox()]);
  expect(control!.x + control!.width).toBeLessThanOrEqual(outer!.x + outer!.width);
  await act(page, "Machined 7075 aluminium bracket with inserts", "Remove");
  await expect(field(page, "Item name")).toHaveCount(0);
  await expect(field(page, "New item")).toBeFocused();
  await addItem(page, "Bracket", "12", "125000");
  await expect(field(page, "Item name")).toHaveCount(1);
  await breadcrumb(page).getByRole("link", { name: "Chassis & assembly" }).click();
  // The amounts are the last column, so they are the first thing a table that is too wide would hide.
  const cost = design(page).getByRole("row", { name: /^Mechanical steering/ }).getByRole("cell").last();
  await expect(cost).toHaveText(/1\s500\s000/);
  const [list, amount] = await Promise.all([design(page).boundingBox(), cost.boundingBox()]);
  expect(amount!.x + amount!.width).toBeLessThanOrEqual(list!.x + list!.width + 1);
});

test("names and owners are edited under Edit systems", async ({ page }) => {
  await page.goto(`${project}?tab=design`);
  // The project's own vehicle system is listed first.
  await design(page).getByRole("button", { name: "Add subsystem" }).press("Enter");
  await expect(page.getByRole("option").first()).toHaveText("Spaceframe");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("option")).toHaveCount(0);
  await expect(design(page).getByRole("button", { name: "Add subsystem" })).toBeFocused();
  await addComponent(page, "Uprights");
  await act(page, "Uprights", "Edit name and owners");
  const system = page.getByRole("dialog", { name: "Suspension and running gear" });
  await system.getByRole("button", { name: "Actions for Uprights" }).press("Enter");
  await page.getByRole("menuitem", { name: "Delete" }).press("Enter");
  await page.getByRole("dialog", { name: "Delete Uprights?" }).getByRole("button", { name: "Delete" }).press("Enter");
  await expect(toast(page)).toContainText("Projects use this subsystem as a component.");
  await page.keyboard.press("Escape");
  await system.getByRole("button", { name: "Actions for Uprights" }).press("Enter");
  await page.getByRole("menuitem", { name: "Edit" }).press("Enter");
  const editor = page.getByRole("dialog", { name: "Edit subsystem" });
  await editor.getByRole("textbox", { name: "Name" }).fill("Front uprights");
  await editor.getByRole("button", { name: /^Save/ }).press("Enter");
  await expect(editor).toHaveCount(0);
  await page.goto(`${project}?tab=design`);
  await expect(design(page).getByRole("link", { name: "Front uprights" })).toBeVisible();
});

test("feedback is given on a concept and checked off by the owner", async ({ page }) => {
  await page.goto(`${project}?tab=design`);
  await addComponent(page, "Uprights");
  const feedback = page.getByRole("region", { name: /^Feedback/ });
  const composer = feedback.getByRole("textbox", { name: "Add a comment" });
  const open = feedback.getByRole("list", { name: "Open comments" }).getByRole("listitem");
  const resolved = feedback.getByRole("list", { name: "Resolved comments" }).getByRole("listitem");
  await expect(feedback).toContainText("No open comments");
  await composer.fill("Check the bearing clearance");
  await feedback.getByRole("button", { name: "Post comment" }).press("Enter");
  await expect(open).toHaveCount(1);
  await expect(composer).toBeFocused();
  await expect(composer).toHaveValue("");

  // A comment that is being written is kept on the way to the concepts. With several, it follows the one that is open.
  await composer.fill("Add drainage holes");
  await openView(page, "Files");
  await expect(feedback).toHaveCount(0);
  await openView(page, "Concepts");
  await expect(composer).toHaveValue("Add drainage holes");
  await design(page).getByRole("button", { name: "Add concept" }).press("Enter");
  await expect(field(page, "Concept name")).toBeFocused();
  await page.keyboard.type("Welded steel");
  await page.keyboard.press("Enter");
  await expect(feedback.getByRole("combobox", { name: "What the comment is about" })).toHaveText("Welded steel");
  await feedback.getByRole("button", { name: "Post comment" }).click();
  await expect(open.filter({ hasText: "drainage" })).toContainText("Welded steel");
  await expect(open.filter({ hasText: "bearing" })).toContainText("Concept 1");
  await feedback.getByRole("combobox", { name: "Show feedback on" }).click();
  await page.getByRole("option", { name: "Concept 1" }).click();
  await expect(open).toHaveText([/bearing/]);
  await feedback.getByRole("combobox", { name: "Show feedback on" }).click();
  await page.getByRole("option", { name: "All feedback" }).click();
  await expect(open).toHaveCount(2);

  // Notes from an event can be labelled afterwards.
  await open.filter({ hasText: "drainage" }).getByRole("button", { name: /^Actions for/ }).press("Enter");
  await page.getByRole("menuitemcheckbox", { name: "Concept Event" }).press("Enter");
  await expect(open.filter({ hasText: "drainage" })).toContainText("Concept Event");

  // Open comments are a reminder when choosing.
  await design(page).getByRole("button", { name: "Choose concept", exact: true }).press("Enter");
  await dialog(page).getByRole("button", { name: "Next" }).press("Enter");
  await expect(dialog(page)).toContainText("1 open comment");
  await page.keyboard.press("Escape");

  // Escape leaves the comment open, and Enter checks it off with the answer.
  const bearing = open.filter({ hasText: "bearing" }).getByRole("checkbox");
  await bearing.press("Space");
  await expect(feedback.getByRole("textbox", { name: "What did you change?" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(bearing).toBeFocused();
  await bearing.press("Space");
  await page.keyboard.type("Increased to 4 mm");
  await page.keyboard.press("Enter");
  await expect(open).toHaveText([/drainage/]);
  await expect(page.getByRole("heading", { name: /^Feedback/ })).toBeFocused();

  await page.reload();
  await expect(open).toHaveText([/drainage/]);
  await feedback.getByRole("button", { name: "1 resolved" }).press("Enter");
  await expect(resolved).toContainText("Increased to 4 mm");

  // The count follows the component to Home and Systems, where the same list is shown.
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Your subsystems" }).getByRole("link", { name: /Uprights/ })).toContainText("1 open comment");
  await page.goto("/production/systems?view=list");
  const row = page.getByRole("table", { name: "Parts" }).getByRole("row", { name: /Uprights/ });
  await expect(row).toContainText("1 open comment");
  await row.getByRole("link", { name: /Uprights/ }).click();
  await expect(feedback.getByRole("combobox", { name: "What the comment is about" })).toHaveText("Concept 1");
  await open.getByRole("button", { name: /^Actions for/ }).press("Enter");
  await page.getByRole("menuitem", { name: "Delete" }).press("Enter");
  await dialog(page).getByRole("button", { name: "Delete comment" }).press("Enter");
  await expect(feedback).toContainText("No open comments");
  await breadcrumb(page).getByRole("link", { name: "Systems", exact: true }).click();
  await expect(row).not.toContainText("open comment");
});

test("comments on production have their own page beside the steps", async ({ page }) => {
  await page.goto(`${project}?tab=design`);
  await addComponent(page, "Uprights");
  await addItem(page, "Billet", "1", "1850");
  const feedback = page.getByRole("region", { name: /^Feedback/ }), comments = page.getByRole("region", { name: /^Comments/ });
  const composer = (region: Locator) => region.getByRole("textbox", { name: "Add a comment" });
  await composer(feedback).fill("Draft about the design");
  await openView(page, "Production");
  await expect(feedback).toHaveCount(0);
  // There is nothing to make before the design is locked, but it can be discussed.
  await expect(design(page).getByRole("table", { name: "Steps" })).toHaveCount(0);
  await expect(composer(comments)).toHaveValue("");
  await composer(comments).fill("Use a slower feed");
  await comments.getByRole("button", { name: "Post comment" }).press("Enter");
  await expect(comments.getByRole("list", { name: "Open comments" })).toContainText("Use a slower feed");

  // It does not follow along to the design, or remind anybody there.
  await openView(page, "Design");
  await expect(composer(feedback)).toHaveValue("Draft about the design");
  await expect(feedback).toContainText("No open comments");
  await design(page).getByRole("button", { name: "Lock design" }).press("Enter");
  await expect(dialog(page)).not.toContainText("open comment");
  await dialog(page).getByRole("button", { name: "Lock design" }).press("Enter");
  await expect(dialog(page)).toHaveCount(0);
  await expect(design(page).getByRole("table", { name: "Steps" })).toHaveCount(0);

  await openView(page, "Production");
  await expect(design(page).getByRole("table", { name: "Steps" })).toBeVisible();
  await page.reload();
  await expect(view(page, "Production")).toHaveAttribute("aria-selected", "true");
  await comments.getByRole("checkbox").press("Space");
  await page.keyboard.type("Changed to 0.05 mm");
  await page.keyboard.press("Enter");
  await expect(comments).toContainText("No open comments");
  await comments.getByRole("button", { name: "1 resolved" }).press("Enter");
  await expect(comments).toContainText("Changed to 0.05 mm");
});

test("locking a design reminds about open comments without stopping it", async ({ page }) => {
  await page.goto(`${project}?tab=design`);
  await addComponent(page, "Uprights");
  await addItem(page, "Billet", "1", "1850");
  await expect(field(page, "Item name")).toHaveCount(1);
  await page.getByRole("textbox", { name: "Add a comment" }).fill("Could this be one block?");
  await page.getByRole("button", { name: "Post comment" }).click();
  await expect(page.getByRole("list", { name: "Open comments" }).getByRole("listitem")).toHaveCount(1);
  const finish = design(page).getByRole("button", { name: "Lock design" });
  await finish.press("Enter");
  await expect(dialog(page)).toContainText("1 open comment");
  await page.keyboard.press("Escape");
  await expect(finish).toBeFocused();
  await finish.press("Enter");
  await dialog(page).getByRole("button", { name: "Lock design" }).press("Enter");
  await expect(finish).toHaveCount(0);
  await expect(page.getByRole("list", { name: "Open comments" }).getByRole("listitem")).toHaveCount(1);
});

test("the owners write down last year's approach, and next season reads this year's design", async ({ page }) => {
  await page.goto(`${project}?tab=design`);
  await addComponent(page, "Wheel hubs");
  const section = design(page).getByRole("region", { name: "Last year's approach" });
  const toggle = design(page).getByRole("switch", { name: "Compare with last year" });
  await expect(toggle).toBeChecked();
  await section.getByRole("textbox", { name: "Notes about last year" }).fill("Stiff, but 200 g too heavy");
  await section.getByRole("textbox", { name: "Link to last year's files" }).fill("http://example.com");
  await expect(toast(page)).toHaveCount(0);
  await page.keyboard.press("Enter");
  await expect(toast(page)).toContainText("https://");
  await section.getByRole("textbox", { name: "Link to last year's files" }).fill("https://example.com/report");
  await page.keyboard.press("Enter");
  await expect(section.getByRole("link", { name: "Open last year's files" })).toHaveAttribute("href", "https://example.com/report");
  await field(page, "Description").fill("Milled from one billet");
  await addItem(page, "Billet", "2", "1850");
  await expect(field(page, "Item name")).toHaveCount(1);
  await page.getByRole("textbox", { name: "Add a comment" }).fill("Add drainage holes");
  await page.getByRole("button", { name: "Post comment" }).click();
  await expect(page.getByRole("list", { name: "Open comments" })).toContainText("drainage");
  await design(page).getByRole("button", { name: "Attach file to CAD" }).click();
  await dialog(page).getByRole("textbox", { name: "Google Drive link" }).fill("https://drive.google.com/file/d/hub-assembly/view");
  await dialog(page).getByRole("textbox", { name: "Name" }).fill("Hub assembly");
  await page.keyboard.press("Enter");
  await expect(design(page).getByRole("link", { name: "Hub assembly" })).toBeVisible();
  await page.reload();
  await expect(section.getByRole("textbox", { name: "Notes about last year" })).toHaveValue("Stiff, but 200 g too heavy");
  await toggle.press("Space");
  await expect(section).toHaveCount(0);

  // Someone who does not own it reads the notes.
  const address = page.url();
  await page.goto(`${address}&memberRole=project_member`);
  await expect(section).toContainText("200 g too heavy");
  await expect(section.getByRole("textbox")).toHaveCount(0);

  // The next season starts with a new project for the same subsystem.
  const next = "/projects/00000000-0000-4000-8000-000000000199";
  await page.evaluate(id => {
    const key = "helix-member-local-projects-v1";
    const data = JSON.parse(localStorage.getItem(key)!);
    const old = data.projects.find((item: { id: string }) => item.id.endsWith("000100"));
    localStorage.setItem(key, JSON.stringify({ ...data, season: "S28", projects: [...data.projects, { ...old, id, season: "S28", name: "S28 chassis" }],
      departments: data.departments.map((item: object) => ({ ...item, season: "S28" })) }));
  }, next.slice("/projects/".length));
  await page.goto(`${next}?tab=design&memberRole=default`);
  await addComponent(page, "Wheel hubs");
  await expect(section).toContainText("S27");
  await expect(section).toContainText("Milled from one billet");
  await expect(section).toContainText(/NOK\s3\s700/);
  await expect(section.getByRole("textbox", { name: "Notes about last year" })).toHaveValue("");
  const before = section.getByRole("list", { name: "Parts from S27" }).getByRole("listitem");
  await expect(before).toHaveText([/^Billet/]);
  await expect(section).not.toContainText("this year");
  // The parts of this year show what changed.
  await addItem(page, "Steel plate", "1", "420");
  await expect(before).toContainText("Not used this year");
  await expect(section).toContainText("New this year Steel plate");
  await expect(section).toContainText(/−3\s280 this year/);
  await addItem(page, "billet", "1", "1850");
  await expect(before).toContainText(/This year 1 × 1\s850/);
  // Files from both years are together.
  await openView(page, "Files");
  await expect(design(page).getByRole("table", { name: "All files" }).getByRole("row", { name: /Hub assembly/ })).toContainText("S27");
  await openView(page, "Design");
  await section.getByRole("button", { name: "1 file" }).press("Enter");
  await expect(section.getByRole("list", { name: "Files from S27" }).getByRole("link", { name: "Hub assembly" })).toHaveAttribute("href", "https://drive.google.com/file/d/hub-assembly/view");
  await section.getByRole("button", { name: "1 comment" }).press("Enter");
  await expect(section.getByRole("list", { name: "Feedback from S27" })).toContainText("Add drainage holes");
});

test("files are linked, marked as not needed and kept after the design is finished", async ({ page }) => {
  await page.goto(`${project}?tab=design`);
  await addComponent(page, "Uprights");
  const files = design(page).getByRole("region", { name: /^Files/ });
  const row = (name: string) => files.getByRole("listitem", { name, exact: true });
  await expect(files.getByRole("listitem")).toHaveCount(4);
  await expect(files.getByRole("heading")).toContainText("0/4");

  const attach = files.getByRole("button", { name: "Attach file to CAD" });
  await attach.press("Enter");
  const address = dialog(page).getByRole("textbox", { name: "Google Drive link" });
  await expect(address).toBeFocused();
  await address.fill("https://example.com/upright");
  await dialog(page).getByRole("textbox", { name: "Name" }).fill("Upright assembly");
  await page.keyboard.press("Enter");
  // Refused text stays in the form.
  await expect(toast(page)).toContainText("Paste a link to a file or folder in Google Drive.");
  await expect(address).toHaveValue("https://example.com/upright");
  await address.fill("https://drive.google.com/file/d/upright-assembly/view?usp=sharing");
  await page.keyboard.press("Enter");
  await expect(dialog(page)).toHaveCount(0);
  await expect(row("CAD").getByRole("link", { name: "Upright assembly" })).toHaveAttribute("href", "https://drive.google.com/file/d/upright-assembly/view");

  await act(page, "Design report", "Not needed", "menuitemcheckbox");
  await expect(row("Design report")).toContainText("Not needed");
  await expect(files.getByRole("heading")).toContainText("2/4");
  await page.reload();
  await expect(files.getByRole("heading")).toContainText("2/4");
  await act(page, "Design report", "Not needed", "menuitemcheckbox");
  await expect(files.getByRole("button", { name: "Attach file to Design report" })).toBeVisible();

  // A new item is bought until it is marked as made in-house.
  await addItem(page, "Billet", "1", "1850");
  await expect(files.getByRole("listitem")).toHaveCount(2);
  await act(page, "Billet", "Made in-house", "menuitemcheckbox");
  await expect(files.getByRole("listitem")).toHaveCount(4);
  await lockDesign(page);
  await expect(field(page, "New item")).toHaveCount(0);

  await files.getByRole("button", { name: "Attach file to Drawings" }).click();
  await address.fill("https://drive.google.com/file/d/upright-drawing/view");
  await dialog(page).getByRole("textbox", { name: "Name" }).fill("Upright.pdf");
  await dialog(page).getByRole("button", { name: "Attach file" }).click();
  await expect(row("Drawings").getByRole("img", { name: "PDF" })).toBeVisible();

  await act(page, "Upright.pdf", "Remove");
  await page.keyboard.press("Escape");
  await expect(files.getByRole("button", { name: "Actions for Upright.pdf" })).toBeFocused();
  await act(page, "Upright.pdf", "Remove");
  await dialog(page).getByRole("button", { name: "Remove file" }).press("Enter");
  await expect(files.getByRole("heading")).toBeFocused();
  await expect(files.getByRole("button", { name: "Attach file to Drawings" })).toBeVisible();
});

test("members who are not responsible for a component only open its files", async ({ page }) => {
  await page.goto(`${project}?tab=design`);
  await addComponent(page, "Wishbones");
  const files = design(page).getByRole("region", { name: /^Files/ });
  await files.getByRole("button", { name: "Attach file to CAD" }).click();
  await dialog(page).getByRole("textbox", { name: "Google Drive link" }).fill("https://drive.google.com/file/d/wishbone-frame/view");
  await dialog(page).getByRole("textbox", { name: "Name" }).fill("Frame");
  await page.keyboard.press("Enter");
  await expect(files.getByRole("link", { name: "Frame" })).toBeVisible();
  await page.goto(`${page.url()}&memberRole=project_member`);
  await expect(files.getByRole("link", { name: "Frame" })).toBeVisible();
  await expect(files.getByRole("listitem", { name: "Drawings" })).toContainText("Missing");
  await expect(files.getByRole("button")).toHaveCount(0);
});

test("Home leads the owners to the next step, from last year to the car", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto(`${project}?tab=design`);
  await addComponent(page, "Uprights");
  const onHome = page.getByRole("region", { name: "Your subsystems" }).getByRole("link", { name: /Uprights/ });
  const follow = async (step: string) => {
    await page.goto("/");
    await expect(onHome).toContainText(step);
    await onHome.click();
  };
  // Leaving at once would stop a save on its way.
  const saved = (text: string) => page.waitForFunction(value => Object.values(localStorage).some(item => String(item).includes(value)), text);
  await follow("Write down last year's approach");
  await expect(field(page, "Notes about last year")).toBeFocused();
  await page.keyboard.type("Stiff, but too heavy");
  await page.keyboard.press("Tab");
  await saved("Stiff, but too heavy");
  await follow("Describe your concept");
  await expect(field(page, "Description")).toBeFocused();
  await page.keyboard.type("Milled");
  await page.keyboard.press("Tab");
  await saved("Milled");
  // It leads there once, not every time the page is opened again.
  await page.reload();
  await expect(field(page, "Description")).toHaveValue("Milled");
  await expect(page.locator("textarea:focus")).toHaveCount(0);

  // Another concept that is not ready yet opens before its field gets the focus.
  await openView(page, "Concepts");
  await design(page).getByRole("button", { name: "Add concept" }).press("Enter");
  await expect(field(page, "Concept name")).toBeFocused();
  await follow("Describe your concept");
  await expect(field(page, "Concept name")).toHaveValue("Concept 2");
  await expect(field(page, "Description")).toBeFocused();
  await act(page, "Concept 2", "Remove");
  await dialog(page).getByRole("button", { name: "Remove" }).press("Enter");
  await expect(dialog(page)).toHaveCount(0);

  await follow("Add cost estimates");
  await expect(field(page, "New item")).toBeFocused();
  await addItem(page, "Billet", "1", "1850");
  await expect(field(page, "Item name")).toHaveCount(1);
  await follow("Lock design");
  await expect(design(page).getByRole("button", { name: "Lock design" })).toBeFocused();
  await lockDesign(page);

  await follow("Check which parts to order");
  const supply = design(page).getByRole("combobox", { name: "Order status for Billet" });
  await expect(supply).toBeFocused();
  await page.keyboard.press("Enter");
  await page.getByRole("option", { name: "In stock" }).press("Enter");
  await expect(supply).toHaveText("In stock");
  await follow("Confirm the plan");
  await expect(view(page, "Production")).toHaveAttribute("aria-selected", "true");
  const stages = design(page).getByRole("group", { name: "Confirm plan" }).getByRole("button");
  await expect(stages.first()).toBeFocused();
  await stages.first().press("Enter");
  await expect(stages).toHaveCount(1);
  await stages.first().press("Enter");
  await expect(stages).toHaveCount(0);
  await follow("Attach the missing files");
  await expect(design(page).getByRole("button", { name: "Attach file to CAD" })).toBeFocused();
  await act(page, "CAD", "Not needed", "menuitemcheckbox");
  await act(page, "Design report", "Not needed", "menuitemcheckbox");
  await expect(design(page).getByRole("listitem", { name: "Design report" })).toContainText("Not needed");
  // The rest follows the plan.
  await follow("Get parts for Uprights");
  await expect(design(page).getByRole("table", { name: "Steps" }).locator("textarea:focus")).toHaveValue("Get parts for Uprights");

  // Links from before components had their own page still work.
  await page.goto(`${project}?tab=design`);
  const address = await design(page).getByRole("link", { name: "Uprights" }).getAttribute("href");
  await page.goto(`${project}?tab=design&component=${address!.split("component=")[1]}`);
  await expect(page).toHaveURL(address!);
  // Others see how far it is, without anything to do.
  await page.goto(`${address}&memberRole=project_member`);
  await expect(design(page).getByRole("heading", { name: "Uprights" })).toBeVisible();
});

test("each concept has its own files, and Files shows all of them", async ({ page }) => {
  await page.goto(`${project}?tab=design`);
  await addComponent(page, "Uprights");
  const attach = async (row: string, id: string, name: string) => {
    await design(page).getByRole("button", { name: `Attach file to ${row}` }).click();
    await dialog(page).getByRole("textbox", { name: "Google Drive link" }).fill(`https://drive.google.com/file/d/${id}/view`);
    await dialog(page).getByRole("textbox", { name: "Name" }).fill(name);
    await page.keyboard.press("Enter");
    await expect(design(page).getByRole("link", { name })).toBeVisible();
  };
  await openView(page, "Files");
  await expect(design(page)).toContainText("No files yet");
  await openView(page, "Design");
  await attach("CAD", "milled-upright", "Milled upright");
  await openView(page, "Concepts");
  await design(page).getByRole("button", { name: "Add concept" }).press("Enter");
  await expect(field(page, "Concept name")).toBeFocused();
  await page.keyboard.type("Welded steel");
  await page.keyboard.press("Enter");
  await expect(design(page).getByRole("link", { name: "Milled upright" })).toHaveCount(0);
  await attach("Drawings", "steel-drawing", "Steel.pdf");

  // There is no design before a concept is chosen.
  await openView(page, "Design");
  await expect(design(page).getByRole("table", { name: "Parts and materials" })).toHaveCount(0);
  await design(page).getByRole("link", { name: "Choose a concept first" }).press("Enter");
  await expect(view(page, "Concepts")).toHaveAttribute("aria-selected", "true");

  await openView(page, "Files");
  await expect(view(page, "Files")).toContainText("2");
  await page.reload();
  const rows = design(page).getByRole("table", { name: "All files" }).getByRole("row");
  await expect(rows).toHaveText([/^Name/, /Milled upright.*CAD.*Concept 1/, /Steel\.pdf.*Drawings.*Welded steel/]);
  await rows.getByRole("link", { name: "Welded steel" }).click();
  await expect(field(page, "Concept name")).toHaveValue("Welded steel");
  await expect(breadcrumb(page)).toContainText("Uprights");
  await breadcrumb(page).getByRole("link", { name: "Chassis & assembly" }).click();
  await expect(page).toHaveURL(/tab=design/);
});
