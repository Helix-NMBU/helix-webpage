import { expect, test, type Page } from "@playwright/test";
import { returningMember } from "./returning-member";

const project = "/projects/00000000-0000-4000-8000-000000000100";
/** The list of components in the project, or the page of one of them. */
const design = (page: Page) => page.getByRole("region", { name: /^(Design|Systems)$/ });
const breadcrumb = (page: Page) => page.getByRole("navigation", { name: "breadcrumb" });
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
/** Systems with the page of a subsystem, or the schedule. */
const schedule = (page: Page) => page.getByRole("region", { name: /^(Systems|Schedule)$/ });
const step = (page: Page, title: string) => schedule(page).getByRole("table", { name: "Steps" }).getByRole("row").filter({ has: page.getByRole("button", { name: `${title} waits for`, exact: true }) });
const slack = (page: Page, title: string) => step(page, title).getByRole("cell").nth(9);
const toast = (page: Page) => page.locator("[data-sonner-toast]");

/** Designs a component with one item that Helix makes, and finishes the design. */
async function readyComponent(page: Page, name: string) {
  await page.goto(`${project}?tab=design&memberRole=default`);
  await design(page).getByRole("button", { name: "Add subsystem" }).press("Enter");
  await page.keyboard.type(name);
  await expect(page.getByRole("option")).toHaveText([name]);
  await page.keyboard.press("Enter");
  await design(page).getByRole("textbox", { name: "New item" }).fill("Billet");
  await design(page).getByRole("textbox", { name: "Price", exact: true }).fill("100");
  await page.keyboard.press("Enter");
  await design(page).getByRole("button", { name: "Actions for Billet" }).press("Enter");
  await page.getByRole("menuitemcheckbox", { name: "Made in-house" }).press("Enter");
  await expect(design(page).getByRole("cell", { name: /Made in-house/ })).toBeVisible();
  await lockDesign(page);
  await expect(design(page)).toContainText("Design locked");
  // Production is planned once every part is in stock or on its way.
  await setSupply(page, "Billet", "Ordered");
  // Ten working days, which is also what getting parts usually takes.
  await setDelivery(page, "Billet", "2027-01-15");
  await openView(page, "Production");
}
async function setSupply(page: Page, item: string, status: string) {
  const field = schedule(page).getByRole("combobox", { name: `Order status for ${item}` });
  await field.press("Enter");
  await page.getByRole("option", { name: status, exact: true }).press("Enter");
  await expect(field).toHaveText(status);
}
async function setDelivery(page: Page, item: string, date: string) {
  const field = schedule(page).getByRole("button", { name: `Delivery date for ${item}` });
  await field.press("Enter");
  await page.getByRole("dialog").getByLabel(`Delivery date for ${item}`, { exact: true }).fill(date);
  await page.keyboard.press("Escape");
  await expect(field).toBeFocused();
  await expect(field).toContainText(String(Number(date.slice(8))));
}
/** Makes the suggested steps of every stage into tasks, on the page of the component. */
async function confirmPlan(page: Page) {
  const stages = schedule(page).getByRole("group", { name: "Confirm plan" }).getByRole("button");
  await expect(stages.first()).toBeVisible();
  for (let left = await stages.count(); left; left--) {
    await stages.first().click();
    await expect(stages).toHaveCount(left - 1);
  }
}
async function setDays(page: Page, title: string, days: string) {
  const field = schedule(page).getByRole("textbox", { name: `Working days for ${title}` });
  await field.fill(days);
  await field.press("Enter");
}
async function setMachine(page: Page, title: string, machine: string) {
  await schedule(page).getByRole("button", { name: `Machine for ${title}` }).press("Enter");
  await page.getByRole("combobox", { name: "Machine" }).fill(machine);
  await page.keyboard.press("Enter");
  await expect(schedule(page).getByRole("button", { name: `Machine for ${title}` })).toHaveText(machine);
}

test.beforeEach(async ({ page }) => {
  await returningMember(page);
  // A Monday, five weeks before the project's target date.
  await page.clock.setFixedTime(new Date("2027-01-04T09:00:00Z"));
});

test("a ready component gets steps whose dates follow the plan", async ({ page }) => {
  await readyComponent(page, "Uprights");
  await expect(schedule(page).getByRole("heading", { name: "Uprights" })).toBeVisible();
  // The project has to be finished on 8 February, 26 working days away. The usual steps after the design take 19.
  for (const title of ["Get parts for Uprights", "Prepare to make Uprights", "Make Uprights", "Inspect Uprights", "Assemble Uprights"]) await expect(slack(page, title)).toHaveText("7 days");
  await expect(step(page, "Assemble Uprights")).toContainText("8 Feb");

  await setDays(page, "Make Uprights", "0");
  await expect(toast(page)).toContainText("Enter from 1 to 260 working days.");
  await setDays(page, "Make Uprights", "12");
  await expect(slack(page, "Make Uprights")).toHaveText("0 days");

  // A step beside the others also starts after the delivery, and has more time to spare until something waits for it.
  const adding = schedule(page).getByRole("textbox", { name: "New step" });
  await adding.fill("Heat treatment");
  await adding.press("Enter");
  await expect(slack(page, "Heat treatment")).toHaveText("15 days");
  await expect(adding).toBeFocused();
  await schedule(page).getByRole("button", { name: "Heat treatment waits for" }).press("Enter");
  await page.getByRole("option", { name: /^\d+ Make Uprights$/ }).click();
  await page.keyboard.press("Escape");
  await expect(schedule(page).getByRole("button", { name: "Heat treatment waits for" })).toBeFocused();
  await expect(slack(page, "Heat treatment")).toHaveText("1 day");
  // Steps that already wait for this one are not offered.
  await schedule(page).getByRole("button", { name: "Get parts for Uprights waits for" }).press("Enter");
  await expect(page.getByRole("option")).toHaveText([/Design Uprights/, /Review Uprights design/]);
  await page.keyboard.press("Escape");

  // The page says where the component is, and leaves the network to the overview.
  await expect(schedule(page).getByText("Current stage").locator("..")).toContainText("Prepare");
  await expect(schedule(page).getByRole("group", { name: "Activity network" })).toHaveCount(0);
  const names = schedule(page).getByRole("table", { name: "Steps" }).getByRole("textbox", { name: "Step name" });
  await expect(names).toHaveCount(8);

  await schedule(page).getByRole("button", { name: "Actions for Make Uprights" }).press("Enter");
  await page.getByRole("menuitem", { name: "Remove" }).press("Enter");
  await expect(names).toHaveCount(7);
  await expect(schedule(page).getByRole("button", { name: "Inspect Uprights waits for" })).toHaveText("4");
  await page.reload();
  await expect(names).toHaveCount(7);

  // My tasks shows the same dates once the plan is confirmed, and only the schedule changes them.
  await page.goto("/tasks");
  await expect(page.getByRole("row").filter({ hasText: "Confirm material delivery" })).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Assemble Uprights" })).toHaveCount(0);
  await page.goBack();
  await confirmPlan(page);
  await page.goto("/tasks");
  const task = page.getByRole("row").filter({ hasText: "Assemble Uprights" });
  await expect(task).toContainText("8 Feb");
  await expect(task.getByRole("button", { name: /Change target date/ })).toHaveCount(0);
  await task.getByText("Assemble Uprights").click();
  await page.getByRole("link", { name: "Open schedule" }).click();
  await expect(schedule(page).getByRole("heading", { name: "Uprights" })).toBeVisible();
  await expect(step(page, "Assemble Uprights").getByRole("textbox", { name: "Step name" })).toBeFocused();
  // The other tabs are about the same subsystem.
  for (const name of ["Design", "Concepts", "Production"] as const) {
    await openView(page, name);
    await expect(schedule(page).getByRole("heading", { name: "Uprights", exact: true })).toBeVisible();
  }
  await expect(page).toHaveURL(/[?&]component=/);
});

test("a subsystem is not done while its production is too early to plan", async ({ page }) => {
  await readyComponent(page, "Uprights");
  await schedule(page).getByRole("group", { name: "Confirm plan" }).getByRole("button", { name: "Prepare" }).click();
  for (const title of ["Get parts for Uprights", "Prepare to make Uprights"]) {
    const status = schedule(page).getByRole("combobox", { name: `Status for ${title}` });
    await status.press("Enter");
    await page.getByRole("option", { name: "Done", exact: true }).press("Enter");
    await expect(status).toHaveText("Done");
  }
  await openView(page, "Design");
  await setSupply(page, "Billet", "To order");
  await openView(page, "Production");
  await expect(schedule(page).getByRole("table", { name: "Steps" })).not.toContainText("Make Uprights");
  await expect(schedule(page).getByText("Current stage").locator("..")).toContainText("Production");
  await page.goto("/production/systems");
  const row = page.getByRole("table", { name: "Parts" }).getByRole("row").filter({ hasText: "Uprights" });
  await expect(row).toContainText("Production");
  await expect(row).not.toContainText("Done");
});

test("the plan puts the tightest component first and shows who waits for a machine", async ({ page }) => {
  await readyComponent(page, "Uprights");
  await setMachine(page, "Make Uprights", "CNC mill");
  await readyComponent(page, "Pedal box");
  await setMachine(page, "Make Pedal box", "CNC mill");
  await setDays(page, "Make Pedal box", "15");
  await expect(slack(page, "Make Pedal box")).toHaveText("3 days late");

  await page.goto("/production/schedule?view=plan");
  const rows = schedule(page).getByRole("table", { name: "Subsystems" }).getByRole("row");
  await expect(rows.nth(1)).toContainText(/Pedal box.*3 days late/);
  await expect(rows.nth(2)).toContainText(/Uprights.*7 days/);

  await schedule(page).getByRole("button", { name: "Machines" }).press("Enter");
  const queue = schedule(page).getByRole("region", { name: /^CNC mill/ }).getByRole("row");
  await expect(queue.nth(1)).toContainText(/Make Pedal box.*3 days late/);
  // Uprights has slack of its own, but not enough to wait for the mill.
  await expect(queue.nth(2)).toContainText(/Make Uprights.*8 days late/);
  await queue.nth(2).getByRole("link").press("Enter");
  await expect(schedule(page).getByRole("button", { name: "Machine for Make Uprights" })).toHaveAccessibleDescription("CNC mill, 8 days late");
});

test("the components are grouped by vehicle system", async ({ page }) => {
  await readyComponent(page, "Uprights");
  await readyComponent(page, "Pedal box");
  await page.goto("/production/schedule?view=plan");
  const table = schedule(page).getByRole("table", { name: "Subsystems" });
  const settings = schedule(page).getByRole("button", { name: "View settings" });
  await expect(table.getByRole("button", { expanded: true })).toHaveCount(0);
  await settings.press("Enter");
  await page.getByRole("menuitemradio", { name: "System" }).press("Enter");
  await expect(settings).toBeFocused();
  const groups = table.getByRole("button", { expanded: true });
  await expect(groups).toHaveCount(2);
  const heading = groups.first(), name = (await heading.textContent())!;
  await heading.press("Enter");
  await expect(table.getByRole("link")).toHaveCount(1);
  // Both the grouping and the closed group are kept after a component has been open.
  await table.getByRole("link").press("Enter");
  await expect(breadcrumb(page)).toContainText("Uprights");
  await breadcrumb(page).getByRole("link", { name: "Schedule", exact: true }).click();
  await expect(table.getByRole("button", { expanded: false })).toHaveText(name);
  await expect(table.getByRole("link")).toHaveCount(1);
  await settings.press("Enter");
  await page.getByRole("menuitemradio", { name: "Project" }).press("Enter");
  await expect(groups).toHaveCount(1);
  await expect(table.getByRole("link")).toHaveCount(2);
});

test("finishing steps moves the parts on, and other members only read", async ({ page }) => {
  await readyComponent(page, "Uprights");
  const part = design(page).getByRole("combobox", { name: "Status for Billet", exact: true });
  await openView(page, "Design");
  await expect(part).toHaveText("Designed");
  await openView(page, "Production");
  await expect(schedule(page).getByRole("table", { name: "Steps" })).toContainText("Suggested");
  await expect(schedule(page).getByRole("combobox", { name: "Status for Make Uprights" })).toHaveCount(0);
  await confirmPlan(page);
  await schedule(page).getByRole("combobox", { name: "Status for Make Uprights" }).press("Enter");
  await page.getByRole("option", { name: "In progress" }).press("Enter");
  await expect(schedule(page).getByRole("combobox", { name: "Status for Make Uprights" })).toHaveText("In progress");
  await openView(page, "Design");
  await expect(part).toHaveText("In production");

  // Somebody else is responsible for the hubs.
  await readyComponent(page, "Wheel hubs");
  await page.goto("/production/schedule?view=plan&memberRole=project_member");
  await schedule(page).getByRole("link", { name: /^Wheel hubs/ }).click();
  await expect(schedule(page).getByRole("table", { name: "Steps" })).toContainText("Make Wheel hubs");
  // They can only comment.
  const comment = schedule(page).getByRole("textbox");
  await expect(comment).toHaveCount(1);
  await expect(schedule(page).getByRole("combobox")).toHaveCount(0);
  await expect(schedule(page).getByRole("button", { name: "Finish by" })).toHaveCount(0);
  await comment.fill("Leave room for the brake disc");
  await schedule(page).getByRole("button", { name: "Post comment" }).press("Enter");
  // The comment shows once it is saved.
  await expect(schedule(page).getByRole("list", { name: "Open comments" })).toContainText("Leave room for the brake disc");
  await page.reload();
  await expect(schedule(page).getByRole("list", { name: "Open comments" })).toContainText("Leave room for the brake disc");
  await expect(schedule(page).getByRole("checkbox")).toHaveCount(0);
});

test("the network leads every component through its stages to the car", async ({ page }) => {
  await readyComponent(page, "Uprights");
  await readyComponent(page, "Pedal box");
  await page.goto("/production/schedule?memberRole=default");
  const network = schedule(page).getByRole("group", { name: "Activity network" });
  await expect(network.getByRole("button")).toHaveCount(10);
  await expect(network.getByRole("region", { name: "S27 car" })).toContainText("4 of 14 steps");

  // A stage opens in place to show its steps, and closes again.
  const production = network.getByRole("button", { name: /^Uprights, Production/ });
  await expect(production).toHaveAccessibleName(/Suggested/);
  await production.click();
  await expect(production).toHaveAttribute("aria-expanded", "true");
  const steps = network.getByRole("list", { name: "Steps" }).getByRole("listitem");
  await expect(steps).toHaveCount(2);
  await production.press("Enter");
  await expect(production).toHaveAttribute("aria-expanded", "false");
  await expect(steps).toHaveCount(0);
  await production.press("Enter");

  // The plan is edited in the card. Keys that move the canvas write text in a field.
  const names = network.getByRole("textbox", { name: "Step name" });
  await names.first().fill("Mill 2+0");
  await names.first().press("Enter");
  await expect(names.first()).toHaveValue("Mill 2+0");
  await names.first().press("ArrowLeft");
  await expect(names.first()).toBeFocused();
  const adding = network.getByRole("textbox", { name: "New step" });
  await adding.fill("Deburr");
  await adding.press("Enter");
  await expect(steps).toHaveCount(3);
  await expect(names.nth(2)).toHaveValue("Deburr");
  await expect(adding).toBeFocused();
  await network.getByRole("button", { name: "Actions for Deburr" }).press("Enter");
  await expect(page.getByRole("menuitem")).toHaveText(["Remove"]);
  await page.getByRole("menuitem", { name: "Remove" }).press("Enter");
  await expect(steps).toHaveCount(2);

  // Nobody can start before the plan is confirmed. The other stages stay suggested.
  await expect(network.getByRole("combobox")).toHaveCount(0);
  await network.getByRole("button", { name: "Confirm plan" }).click();
  await expect(network.getByText("Confirmed by Alex Example")).toBeVisible();
  await expect(production).toBeFocused();
  await expect(production).toHaveAccessibleName(/Todo/);
  await expect(network.getByRole("button", { name: /^Uprights, Assembly/ })).toHaveAccessibleName(/Suggested/);
  await network.getByRole("combobox", { name: "Status for Mill 2+0" }).press("Enter");
  await page.getByRole("option", { name: "Done" }).press("Enter");
  await expect(network.getByRole("region", { name: "S27 car" })).toContainText("5 of 14 steps");
  await expect(network.getByRole("combobox", { name: "Status for Mill 2+0" })).toBeFocused();

  // Work in progress ripples while the card is closed, unless the member prefers less motion.
  const rings = () => production.evaluate(node => getComputedStyle(node.parentElement!, "::after").animationName);
  await production.click();
  expect(await rings()).toBe("none");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  expect(await rings()).toBe("activity-ripple");
  await page.emulateMedia({ reducedMotion: "reduce" });

  // One tab stop, and the arrow keys follow the network.
  await production.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(network.getByRole("button", { name: /^Uprights, Prepare/ })).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  const uprights = network.getByRole("button", { name: /^Uprights/ }).first();
  await expect(uprights).toBeFocused();
  await page.keyboard.press("Enter");
  const details = schedule(page).getByRole("region", { name: "Uprights", exact: true });
  await expect(details).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(details).toHaveCount(0);

  await schedule(page).getByRole("button", { name: "Show the whole car" }).click();
  // Dragging from a box moves the canvas without selecting it, and scrolling with Ctrl zooms.
  const before = (await uprights.boundingBox())!;
  await page.mouse.move(before.x + 20, before.y + 20);
  await page.mouse.down();
  await page.mouse.move(before.x + 80, before.y + 60, { steps: 5 });
  await page.mouse.up();
  await expect(uprights).toHaveAttribute("aria-pressed", "false");
  const moved = (await uprights.boundingBox())!;
  expect(moved.x - before.x).toBeCloseTo(60, 0);
  expect(moved.y - before.y).toBeCloseTo(40, 0);
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -40);
  await page.keyboard.up("Control");
  await expect.poll(async () => (await uprights.boundingBox())!.width).toBeGreaterThan(before.width * 1.2);

  // The canvas is where it was after a component has been open.
  await uprights.click();
  const zoomed = (await uprights.boundingBox())!;
  await details.getByRole("link", { name: "Open subsystem" }).click();
  await expect(schedule(page).getByRole("heading", { name: "Uprights", exact: true })).toBeVisible();
  await expect(breadcrumb(page)).toContainText("Uprights");
  await breadcrumb(page).getByRole("link", { name: "Schedule", exact: true }).click();
  await expect(uprights).toHaveAttribute("aria-pressed", "true");
  expect((await uprights.boundingBox())!.x).toBeCloseTo(zoomed.x, 0);
  await schedule(page).getByRole("button", { name: "Show the whole car" }).click();
  await expect.poll(async () => (await uprights.boundingBox())!.width).toBeCloseTo(before.width, 0);

  // Others see the plan without the fields.
  await page.goto("/production/schedule?memberRole=project_member");
  await network.getByRole("button", { name: /^Pedal box, Production/ }).click();
  await expect(steps).toHaveCount(2);
});

test("nothing is ordered before a concept is chosen", async ({ page }) => {
  await page.goto(`${project}?tab=design&memberRole=default`);
  await design(page).getByRole("button", { name: "Add subsystem" }).press("Enter");
  await page.keyboard.type("Uprights");
  await page.keyboard.press("Enter");
  await openView(page, "Concepts");
  await design(page).getByRole("button", { name: "Add concept" }).press("Enter");
  await expect(design(page).getByRole("textbox", { name: "Concept name" })).toBeFocused();
  await page.goto("/production/schedule");
  const network = schedule(page).getByRole("group", { name: "Activity network" });
  const stage = network.getByRole("button", { name: /^Uprights, Concept/ }), designing = network.getByRole("button", { name: /^Uprights, Design/ });
  await expect(stage).toContainText("2 concepts");
  await stage.click();
  await expect(network.getByRole("textbox", { name: "Step name" })).toHaveCount(3);
  // Concepts are added on the page of the subsystem.
  await expect(network.getByRole("textbox", { name: "New step" })).toHaveCount(0);
  await expect(network.getByText("Choose by")).toBeVisible();
  await network.getByRole("button", { name: "Confirm plan" }).click();
  // The concept and the design are confirmed together.
  await expect(stage).toHaveAccessibleName(/Todo/);
  await expect(designing).toHaveAccessibleName(/Todo/);
  // What comes after the design is not shown yet.
  await expect(network.getByRole("button", { name: /^Uprights, / })).toHaveCount(2);

  // The schedule starts with the finished design, and names what was chosen.
  const row = schedule(page).getByRole("table", { name: "Subsystems" }).getByRole("row", { name: /^Uprights/ });
  await page.goto("/production/schedule?view=plan");
  await expect(schedule(page)).toContainText("No locked designs yet");
  await expect(row).toHaveCount(0);
  await schedule(page).getByRole("link", { name: "Open systems" }).press("Enter");
  await expect(page).toHaveURL(/\/production\/systems/);
  await expect(schedule(page)).toContainText("Uprights");

  // A confirmed stage waits again when the choice is reopened, also in My tasks.
  const concept = async (press: () => Promise<void>) => { await page.goto(`${project}?tab=design`); await design(page).getByRole("link", { name: "Uprights" }).click(); await press(); };
  await concept(async () => {
    await design(page).getByRole("button", { name: "Choose concept", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Next" }).click();
    await page.getByRole("dialog").getByRole("textbox").fill("Lighter");
    await page.getByRole("dialog").getByRole("button", { name: "Choose concept" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
  // Choosing leads to the design, which has to be locked as well.
  await expect(design(page).getByRole("tab", { name: /^Design/ })).toHaveAttribute("aria-selected", "true");
  await expect(schedule(page).getByRole("button", { name: /^Steps/ })).toHaveCount(0);
  await design(page).getByRole("textbox", { name: "New item" }).fill("Billet");
  await design(page).getByRole("textbox", { name: "Price", exact: true }).fill("100");
  await page.keyboard.press("Enter");
  await lockDesign(page);
  await setSupply(page, "Billet", "In stock");
  await openView(page, "Production");
  await confirmPlan(page);
  await page.goto("/production/schedule?view=plan");
  await expect(row.getByRole("cell").nth(1)).toHaveText(/^Chosen\s*Concept [12]$/);
  // The check is only visible with a colour behind it.
  expect(await row.getByTitle("Chosen").evaluate(node => getComputedStyle(node).backgroundColor)).not.toBe("rgba(0, 0, 0, 0)");
  await page.goto("/production/schedule");
  await expect(stage).toContainText("Chosen");
  await expect(stage).toHaveAccessibleName(/Done/);
  await network.getByRole("button", { name: /^Uprights/ }).first().click();
  await expect(schedule(page).getByRole("list", { name: "Concepts" }).getByRole("listitem").filter({ hasText: "Chosen" })).toHaveCount(1);
  await concept(async () => {
    for (const action of ["Unlock design", "Reopen choice"]) {
      await design(page).getByRole("button", { name: "Actions for Uprights" }).press("Enter");
      await page.getByRole("menuitem", { name: action }).press("Enter");
    }
    await design(page).getByRole("link", { name: "Choose a concept first" }).click();
    await expect(design(page).getByRole("button", { name: "Choose concept", exact: true })).toBeVisible();
  });
  await page.goto("/tasks");
  await page.getByRole("button", { name: "Change status for Get parts for Uprights" }).press("Enter");
  await page.getByRole("option", { name: "In progress" }).click();
  await expect(toast(page)).toContainText("Choose a concept before starting this.");
});

test("production is planned after the parts are ordered and have a delivery date", async ({ page }) => {
  await page.goto(`${project}?tab=design&memberRole=default`);
  await design(page).getByRole("button", { name: "Add subsystem" }).press("Enter");
  await page.keyboard.type("Uprights");
  await page.keyboard.press("Enter");
  for (const [name, price] of [["Billet", "1850"], ["Bearing", "300"]]) {
    await design(page).getByRole("textbox", { name: "New item" }).fill(name);
    await design(page).getByRole("textbox", { name: "Price", exact: true }).fill(price);
    await page.keyboard.press("Enter");
    await expect(design(page).getByRole("textbox", { name: `Price for ${name}` })).toBeVisible();
  }
  await design(page).getByRole("button", { name: "Actions for Billet" }).press("Enter");
  await page.getByRole("menuitemcheckbox", { name: "Made in-house" }).press("Enter");
  // While it is designed, there is no schedule and nothing to order.
  const steps = schedule(page).getByRole("button", { name: /^Steps/ });
  const finishBy = schedule(page).getByRole("button", { name: "Finish by" });
  const status = (item: string) => schedule(page).getByRole("combobox", { name: `Order status for ${item}` });
  await expect(design(page).getByRole("button", { name: "Lock design" })).toBeVisible();
  for (const hidden of [steps, finishBy, status("Billet")]) await expect(hidden).toHaveCount(0);
  await lockDesign(page);
  await expect(finishBy).toBeVisible();

  // Only what is needed to get the parts can be planned at first.
  await setSupply(page, "Billet", "In stock");
  await setSupply(page, "Bearing", "To order");
  const stages = schedule(page).getByRole("group", { name: "Confirm plan" }).getByRole("button");
  await openView(page, "Production");
  await expect(steps).toHaveAttribute("aria-expanded", "true");
  await expect(stages).toHaveText(["Prepare"]);
  await stages.first().press("Enter");
  await expect(stages).toHaveCount(0);
  await openView(page, "Design");
  await setSupply(page, "Bearing", "Ordered");
  await openView(page, "Production");
  await expect(schedule(page).getByRole("table", { name: "Steps" })).toBeVisible();
  await expect(schedule(page).getByRole("table", { name: "Steps" })).not.toContainText("Make Uprights");
  await openView(page, "Design");
  const delivery = schedule(page).getByRole("button", { name: "Delivery date for Bearing" });
  await delivery.press("Enter");
  // Typed one key at a time, as on a real keyboard. The date is the same with the month first.
  await page.getByRole("dialog").getByLabel("Delivery date for Bearing", { exact: true }).focus();
  await page.keyboard.type("02022027");
  await expect(toast(page)).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(delivery).toContainText("2 Feb");

  // Production opens, and starts when the parts are here and two days of preparation are done.
  await openView(page, "Production");
  await expect(stages).toHaveText(["Production", "Assembly"]);
  await expect(step(page, "Make Uprights")).toContainText("5 Feb");
  await openView(page, "Design");
  await page.reload();
  await expect(delivery).toContainText("2 Feb");
  // Others see what is on its way.
  await page.evaluate(() => {
    const key = "helix-local-vehicle-catalog-v1";
    localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)!), owners: {} }));
  });
  await page.goto(`${page.url().split("&memberRole")[0]}&memberRole=project_member`);
  await expect(design(page).getByRole("table", { name: "Parts and materials" })).toContainText("2 Feb");
  await expect(schedule(page).getByRole("button", { name: /^Delivery date/ })).toHaveCount(0);
  await openView(page, "Production");
  await expect(schedule(page).getByRole("table", { name: "Steps" })).toContainText("Make Uprights");
});

test("everything to order is in one list", async ({ page }) => {
  await readyComponent(page, "Uprights");
  await readyComponent(page, "Pedal box");
  await page.goto("/production/schedule");
  await schedule(page).getByRole("button", { name: "Orders", exact: true }).press("Enter");
  const orders = schedule(page).getByRole("table", { name: "Orders" });
  const row = orders.getByRole("row").filter({ hasText: "Uprights" });
  await expect(orders.getByRole("button", { name: "Ordered 2" })).toBeVisible();
  await expect(row).toContainText("15 Jan");

  // A part moves to its new group, and keeps the focus.
  const status = row.getByRole("combobox", { name: "Order status for Billet" });
  await status.press("Enter");
  await page.getByRole("option", { name: "In stock", exact: true }).press("Enter");
  await expect(orders.getByRole("button", { name: "In stock 1" })).toBeVisible();
  await expect(orders.getByRole("button", { name: "Ordered 1" })).toBeVisible();
  await expect(status).toBeFocused();
  await page.reload();
  await expect(status).toHaveText("In stock");

  // The page of the subsystem shows the same, and leads back.
  await row.getByRole("link", { name: "Uprights" }).press("Enter");
  await expect(schedule(page).getByRole("heading", { name: "Uprights" })).toBeVisible();
  await expect(schedule(page).getByRole("combobox", { name: "Order status for Billet" })).toHaveText("In stock");
  await expect(breadcrumb(page)).toContainText("Uprights");
  await breadcrumb(page).getByRole("link", { name: "Schedule", exact: true }).click();
  await expect(orders).toBeVisible();
});

test("links from before the car had one page still work", async ({ page }) => {
  await readyComponent(page, "Uprights");
  const component = new URL(page.url()).searchParams.get("component")!;
  await page.goto(`/production/schedule?component=${component}`);
  await expect(page).toHaveURL(`/production/systems?component=${component}`);
  await expect(schedule(page).getByRole("heading", { name: "Uprights" })).toBeVisible();
  await page.goto("/production/bom");
  await expect(page.getByRole("table", { name: "Parts" })).toContainText("Billet");
  await page.goto("/production/bom?tab=inventory");
  await expect(page.getByRole("heading", { name: "Deliveries and serial numbers", level: 2 })).toBeVisible();
});

test("people who manage the systems of the car edit them from there", async ({ page }) => {
  const actions = schedule(page).getByRole("button", { name: "Actions for Systems" });
  const link = schedule(page).getByRole("link", { name: "Edit systems" });
  const add = page.getByRole("button", { name: "Add system" });
  // A new season has no components yet, and starts here.
  await page.goto("/production/schedule?memberRole=project_member");
  await expect(schedule(page).getByText("No subsystems yet")).toBeVisible();
  await expect(link).toHaveCount(0);
  await page.goto("/production/schedule?memberRole=platform_tester");
  await link.press("Enter");
  await expect(add).toBeVisible();

  await readyComponent(page, "Wheel hubs");
  await page.goto("/production/systems");
  await actions.press("Enter");
  await page.getByRole("menuitem", { name: "Edit systems" }).press("Enter");
  await expect(page).toHaveURL("/departments/management/vehicle-systems");
  await expect(add).toBeVisible();
  await expect(page.locator('[data-sidebar="content"] [aria-current="page"]')).toHaveText("Systems");
  await page.getByRole("navigation", { name: "breadcrumb" }).getByRole("link", { name: "Systems", exact: true }).click();
  await page.goto("/production/systems?memberRole=project_member");
  await actions.press("Enter");
  // Others cannot edit the systems of the car.
  await expect(page.getByRole("menuitem", { name: "Part versions" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Edit systems" })).toHaveCount(0);
});
