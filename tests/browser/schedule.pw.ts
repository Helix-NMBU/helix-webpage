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

  // My tasks shows the same dates, and only the schedule changes them.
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
  await expect(schedule(page).getByRole("textbox")).toHaveCount(0);
  await expect(schedule(page).getByRole("combobox")).toHaveCount(0);
  await expect(schedule(page).getByRole("button", { name: "Finish by" })).toHaveCount(0);
});

test("the network leads every component through its stages to the car", async ({ page }) => {
  await readyComponent(page, "Uprights");
  await readyComponent(page, "Pedal box");
  await page.goto("/production/schedule?memberRole=default");
  const network = schedule(page).getByRole("group", { name: "Activity network" });
  await expect(network.getByRole("button")).toHaveCount(10);
  await expect(network.getByRole("region", { name: "S27 car" })).toContainText("4 of 14 steps");

  // A stage opens to show its steps, and closes again.
  const production = network.getByRole("button", { name: /^Uprights, Production/ });
  await expect(production).toHaveAttribute("aria-expanded", "false");
  await production.click();
  await expect(production).toHaveAttribute("aria-expanded", "true");
  await expect(network.getByRole("button")).toHaveCount(12);
  await expect(schedule(page).getByRole("region", { name: "Production" }).getByRole("list", { name: "Steps" }).getByRole("listitem")).toHaveCount(2);
  await production.press("Enter");
  await expect(production).toHaveAttribute("aria-expanded", "false");
  await expect(network.getByRole("button")).toHaveCount(10);
  await production.press("Enter");

  // Selecting an activity shows its details, where its status can change.
  const make = network.getByRole("button", { name: /Make Uprights/ });
  await make.click();
  await expect(make).toHaveAttribute("aria-pressed", "true");
  await expect(make).toHaveAccessibleDescription("Waits for: Prepare to make Uprights");
  const details = schedule(page).getByRole("region", { name: "Make Uprights" });
  await details.getByRole("combobox", { name: "Status for Make Uprights" }).press("Enter");
  await page.getByRole("option", { name: "Done" }).press("Enter");
  await expect(network.getByRole("region", { name: "S27 car" })).toContainText("5 of 14 steps");
  await expect(details.getByRole("combobox", { name: "Status for Make Uprights" })).toBeFocused();
  await details.getByRole("button", { name: "Close" }).press("Enter");
  await expect(details).toHaveCount(0);
  await expect(make).toBeFocused();

  // Work in progress ripples, unless the member prefers less motion.
  const inspect = network.getByRole("button", { name: /Inspect Uprights/ });
  const rings = () => inspect.evaluate(node => getComputedStyle(node, "::after").animationName);
  expect(await rings()).toBe("none");
  await inspect.click();
  await schedule(page).getByRole("combobox", { name: "Status for Inspect Uprights" }).press("Enter");
  await page.getByRole("option", { name: "In progress" }).press("Enter");
  await expect(inspect).toContainText("In progress");
  expect(await rings()).toBe("none");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  expect(await rings()).toBe("activity-ripple");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await schedule(page).getByRole("region", { name: "Inspect Uprights" }).getByRole("button", { name: "Close" }).click();
  await make.focus();

  // One tab stop, and the arrow keys follow the network.
  await page.keyboard.press("ArrowRight");
  await expect(network.getByRole("button", { name: /Inspect Uprights/ })).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowUp");
  await expect(production).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  const prepare = network.getByRole("button", { name: /^Uprights, Prepare/ });
  await expect(prepare).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(schedule(page).getByRole("region", { name: "Prepare" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(schedule(page).getByRole("region", { name: "Prepare" })).toHaveCount(0);

  await schedule(page).getByRole("button", { name: "Show the whole car" }).click();
  // Dragging from a box moves the canvas without selecting it, and scrolling with Ctrl zooms.
  const before = (await make.boundingBox())!;
  await page.mouse.move(before.x + 20, before.y + 20);
  await page.mouse.down();
  await page.mouse.move(before.x + 80, before.y + 60, { steps: 5 });
  await page.mouse.up();
  await expect(make).toHaveAttribute("aria-pressed", "false");
  const moved = (await make.boundingBox())!;
  expect(moved.x - before.x).toBeCloseTo(60, 0);
  expect(moved.y - before.y).toBeCloseTo(40, 0);
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -40);
  await page.keyboard.up("Control");
  await expect.poll(async () => (await make.boundingBox())!.width).toBeGreaterThan(before.width * 1.2);

  // The canvas is where it was after a component has been open.
  const zoomed = (await make.boundingBox())!;
  await make.click();
  await schedule(page).getByRole("link", { name: "Open component" }).click();
  await expect(schedule(page).getByRole("heading", { name: "Uprights", exact: true })).toBeVisible();
  await schedule(page).getByRole("link", { name: "Schedule" }).click();
  await expect(make).toHaveAttribute("aria-pressed", "true");
  expect((await make.boundingBox())!.x).toBeCloseTo(zoomed.x, 0);
  await schedule(page).getByRole("button", { name: "Show the whole car" }).click();
  await expect.poll(async () => (await make.boundingBox())!.width).toBeCloseTo(before.width, 0);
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
  await expect(network.getByRole("button", { name: /Choose concept for Uprights/ })).toHaveAccessibleDescription(/Explore Concept 1, Explore Concept 2|Explore Concept 2, Explore Concept 1/);
  await expect(schedule(page).getByRole("region", { name: "Design" })).toContainText("Choose by");
  await network.getByRole("button", { name: /^Uprights, Prepare/ }).press("Enter");
  await schedule(page).getByRole("combobox", { name: "Status for Get parts for Uprights" }).press("Enter");
  await page.getByRole("option", { name: "In progress" }).press("Enter");
  await expect(toast(page)).toContainText("Choose a concept before starting this.");

  // My tasks has the same rule.
  await page.goto("/tasks");
  await page.getByRole("button", { name: "Change status for Get parts for Uprights" }).press("Enter");
  await page.getByRole("option", { name: "In progress" }).click();
  await expect(toast(page)).toContainText("Choose a concept before starting this.");
});
