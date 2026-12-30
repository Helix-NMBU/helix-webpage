import { expect, test, type Page } from "@playwright/test";
import { returningMember } from "./returning-member";

const project = "/projects/00000000-0000-4000-8000-000000000100";
const design = (page: Page) => page.getByRole("region", { name: "Design", exact: true });
const schedule = (page: Page) => page.getByRole("region", { name: "Schedule", exact: true });
const step = (page: Page, title: string) => schedule(page).getByRole("table", { name: "Steps" }).getByRole("row").filter({ has: page.getByRole("button", { name: `${title} waits for` }) });
const slack = (page: Page, title: string) => step(page, title).getByRole("cell").nth(9);
const toast = (page: Page) => page.locator("[data-sonner-toast]");

/** Designs a component with one item that Helix makes, and finishes the design. */
async function readyComponent(page: Page, name: string) {
  await page.goto(`${project}?tab=design&memberRole=default`);
  await design(page).getByRole("button", { name: "Add component" }).press("Enter");
  await page.keyboard.type(name);
  await expect(page.getByRole("option")).toHaveText([name]);
  await page.keyboard.press("Enter");
  await design(page).getByRole("textbox", { name: "New item" }).fill("Billet");
  await design(page).getByRole("textbox", { name: "Price", exact: true }).fill("100");
  await page.keyboard.press("Enter");
  await design(page).getByRole("button", { name: "Actions for Billet" }).press("Enter");
  await page.getByRole("menuitemcheckbox", { name: "Made in-house" }).press("Enter");
  await expect(design(page).getByRole("cell", { name: /Made in-house/ })).toBeVisible();
  await design(page).getByRole("button", { name: "Finish design" }).press("Enter");
  await expect(design(page).getByText("Design finished")).toBeVisible();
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
  await design(page).getByRole("link", { name: "Schedule" }).press("Enter");
  await expect(schedule(page).getByRole("heading", { name: "Uprights" })).toBeVisible();
  // The project has to be finished on 8 February, 26 working days away. The usual steps after the design take 19.
  for (const title of ["Get parts for Uprights", "Prepare to make Uprights", "Make Uprights", "Inspect Uprights", "Assemble Uprights"]) await expect(slack(page, title)).toHaveText("7 days");
  await expect(step(page, "Assemble Uprights")).toContainText("8 Feb");

  await setDays(page, "Make Uprights", "0");
  await expect(toast(page)).toContainText("Enter from 1 to 260 working days.");
  await setDays(page, "Make Uprights", "12");
  await expect(slack(page, "Make Uprights")).toHaveText("0 days");

  // A step beside the others has more time to spare until something waits for it.
  const adding = schedule(page).getByRole("textbox", { name: "New step" });
  await adding.fill("Heat treatment");
  await adding.press("Enter");
  await expect(slack(page, "Heat treatment")).toHaveText("25 days");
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

  // A box in the network leads to its row.
  const network = schedule(page).getByRole("group", { name: "Activity network" });
  await expect(network.getByRole("button")).toHaveCount(8);
  await network.getByRole("button", { name: /^Inspect Uprights/ }).press("Enter");
  await expect(step(page, "Inspect Uprights").getByRole("textbox", { name: "Step name" })).toBeFocused();

  await schedule(page).getByRole("button", { name: "Actions for Make Uprights" }).press("Enter");
  await page.getByRole("menuitem", { name: "Remove" }).press("Enter");
  await expect(network.getByRole("button")).toHaveCount(7);
  await expect(schedule(page).getByRole("button", { name: "Inspect Uprights waits for" })).toHaveText("4");
  await page.reload();
  await expect(network.getByRole("button")).toHaveCount(7);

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
});

test("the overview puts the tightest component first and shows who waits for a machine", async ({ page }) => {
  await readyComponent(page, "Uprights");
  await design(page).getByRole("link", { name: "Schedule" }).press("Enter");
  await setMachine(page, "Make Uprights", "CNC mill");
  await readyComponent(page, "Pedal box");
  await design(page).getByRole("link", { name: "Schedule" }).press("Enter");
  await setMachine(page, "Make Pedal box", "CNC mill");
  await setDays(page, "Make Pedal box", "15");
  await expect(slack(page, "Make Pedal box")).toHaveText("3 days late");

  await schedule(page).getByRole("link", { name: "Schedule" }).press("Enter");
  await schedule(page).getByRole("button", { name: "Components", exact: true }).press("Enter");
  const rows = schedule(page).getByRole("table", { name: "Components" }).getByRole("row");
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

test("finishing steps moves the parts on, and other members only read", async ({ page }) => {
  await readyComponent(page, "Uprights");
  await page.goto("/production/bom?memberRole=default");
  await page.getByRole("button", { name: /^(New|Create) build$/ }).first().click();
  await page.getByRole("dialog").getByRole("textbox").first().fill("Car");
  await page.getByRole("dialog").getByRole("button", { name: "Create build" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.goto(`${project}?tab=design`);
  await design(page).getByRole("link", { name: "Uprights" }).click();
  await design(page).getByRole("button", { name: "Add to bill of materials" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Add", exact: true }).click();
  await expect(design(page).getByRole("combobox", { name: "Status for Billet" })).toHaveText("Designed");
  await design(page).getByRole("link", { name: "Schedule" }).click();
  await expect(schedule(page).getByRole("table", { name: "Steps" })).toContainText("Suggested");
  await expect(schedule(page).getByRole("combobox", { name: "Status for Make Uprights" })).toHaveCount(0);
  await confirmPlan(page);
  await schedule(page).getByRole("combobox", { name: "Status for Make Uprights" }).press("Enter");
  await page.getByRole("option", { name: "In progress" }).press("Enter");
  await expect(schedule(page).getByRole("combobox", { name: "Status for Make Uprights" })).toHaveText("In progress");
  await schedule(page).getByRole("link", { name: "Open design" }).click();
  await expect(design(page).getByRole("combobox", { name: "Status for Billet" })).toHaveText("In production");

  // Somebody else is responsible for the hubs.
  await readyComponent(page, "Wheel hubs");
  await page.goto("/production/schedule?view=components&memberRole=project_member");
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
  await details.getByRole("link", { name: "Open component" }).click();
  await expect(schedule(page).getByRole("heading", { name: "Uprights", exact: true })).toBeVisible();
  await schedule(page).getByRole("link", { name: "Schedule" }).click();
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
  await design(page).getByRole("button", { name: "Add component" }).press("Enter");
  await page.keyboard.type("Uprights");
  await page.keyboard.press("Enter");
  await design(page).getByRole("button", { name: "Actions for Uprights" }).press("Enter");
  await page.getByRole("menuitem", { name: "Explore another concept" }).press("Enter");
  await expect(design(page).getByRole("textbox", { name: "Concept name" })).toBeFocused();
  await page.goto("/production/schedule");
  const network = schedule(page).getByRole("group", { name: "Activity network" });
  const stage = network.getByRole("button", { name: /^Uprights, Design/ });
  await expect(stage).toContainText("2 concepts");
  await stage.click();
  await expect(network.getByRole("textbox", { name: "Step name" })).toHaveCount(5);
  await expect(network.getByText("Choose by")).toBeVisible();
  await network.getByRole("button", { name: "Confirm plan" }).click();
  await expect(stage).toHaveAccessibleName(/Todo/);
  // What comes after the design cannot be confirmed yet.
  await network.getByRole("button", { name: /^Uprights, Prepare/ }).press("Enter");
  await expect(network.getByText("Choose a concept first.")).toBeVisible();
  await expect(network.getByRole("button", { name: "Confirm plan" })).toHaveCount(0);

  // A confirmed stage waits again when the choice is reopened, also in My tasks.
  const concept = async (press: () => Promise<void>) => { await page.goto(`${project}?tab=design`); await design(page).getByRole("link", { name: "Uprights" }).click(); await press(); };
  await concept(async () => {
    await design(page).getByRole("button", { name: "Choose concept" }).click();
    await page.getByRole("dialog").getByRole("textbox").fill("Lighter");
    await page.getByRole("dialog").getByRole("button", { name: "Choose concept" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await design(page).getByRole("link", { name: "Schedule" }).click();
  });
  await confirmPlan(page);
  await concept(async () => {
    await design(page).getByRole("button", { name: "Actions for Uprights" }).press("Enter");
    await page.getByRole("menuitem", { name: "Reopen choice" }).press("Enter");
    await expect(design(page).getByRole("button", { name: "Choose concept" })).toBeVisible();
  });
  await page.goto("/tasks");
  await page.getByRole("button", { name: "Change status for Get parts for Uprights" }).press("Enter");
  await page.getByRole("option", { name: "In progress" }).click();
  await expect(toast(page)).toContainText("Choose a concept before starting this.");
});

test("people who manage vehicle systems open them from the schedule", async ({ page }) => {
  const actions = schedule(page).getByRole("button", { name: "Actions for Schedule" });
  const link = schedule(page).getByRole("link", { name: "Edit vehicle systems" });
  const add = page.getByRole("button", { name: "Add system" });
  // A new season has no components yet, and starts here.
  await page.goto("/production/schedule?memberRole=project_member");
  await expect(schedule(page).getByText("No components yet")).toBeVisible();
  await expect(link).toHaveCount(0);
  await page.goto("/production/schedule?memberRole=platform_tester");
  await link.press("Enter");
  await expect(add).toBeVisible();

  await readyComponent(page, "Wheel hubs");
  await page.goto("/production/schedule");
  await actions.press("Enter");
  await page.getByRole("menuitem", { name: "Edit vehicle systems" }).press("Enter");
  await expect(page).toHaveURL("/departments/management/vehicle-systems");
  await expect(add).toBeVisible();
  await expect(page.locator('[data-sidebar="content"] [aria-current="page"]')).toHaveText("Schedule");
  await page.getByRole("navigation", { name: "breadcrumb" }).getByRole("link", { name: "Schedule" }).click();
  await expect(actions).toBeVisible();
  await page.goto("/production/schedule?memberRole=project_member");
  await expect(schedule(page).getByRole("group", { name: "View" })).toBeVisible();
  await expect(actions).toHaveCount(0);
});
