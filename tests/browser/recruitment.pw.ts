import { expect, test, type Page } from "@playwright/test";
import { returningMember } from "./returning-member";

const url = "/recruiting/applications?memberRole=platform_tester&testData=full";
const column = (page: Page, stage: string) => page.getByRole("region", { name: `${stage} column` });
const card = (page: Page, name: string) => page.getByRole("article", { name, exact: true });
async function showBoard(page: Page) {
  await page.getByRole("button", { name: "Application display settings" }).click();
  await page.getByRole("button", { name: "Board", exact: true }).click();
  await page.keyboard.press("Escape");
}

test.beforeEach(({ page }) => returningMember(page));

test("recruiters change, filter and group stages in the list", async ({ page }) => {
  await page.goto(url);
  const stage = page.getByRole("combobox", { name: "Change stage for Avery Example" });
  await expect(stage).toHaveText("New", { timeout: 30_000 });
  await stage.focus();
  await page.keyboard.press("Enter");
  await page.getByRole("option", { name: "Interview" }).press("Enter");
  await expect(stage).toHaveText("Interview");
  await expect(stage).toBeFocused();
  await page.reload();
  await expect(stage).toHaveText("Interview");

  await stage.click();
  await page.getByRole("option", { name: "Rejected" }).click();
  const dialog = page.getByRole("dialog", { name: "Reject Avery Example?" });
  await expect(dialog).toContainText("60 days");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(stage).toHaveText("Interview");
  await expect(stage).toBeFocused();

  await page.getByRole("button", { name: "Application display settings" }).click();
  await page.getByLabel("Grouping").click();
  await page.getByRole("option", { name: "Stage", exact: true }).click();
  await page.keyboard.press("Escape");
  const headings = await page.locator(".project-group-row").allInnerTexts();
  expect(headings.map((text) => text.match(/New|Reviewing|Interview|Offer|Accepted|Rejected/)?.[0])).toEqual(
    ["New", "Reviewing", "Interview", "Offer", "Accepted", "Rejected"]);
});

test("the board keeps filters and moves applications by keyboard and pointer", async ({ page }) => {
  await page.goto(url);
  const names = page.locator('tbody button[aria-controls^="application-"]');
  await expect(names).toHaveCount(15);
  await page.getByLabel("Search applications").fill("engineer");
  const listed = await names.count();
  await showBoard(page);
  await expect(page.getByRole("article")).toHaveCount(listed);
  await page.getByLabel("Search applications").fill("");
  await expect(page.getByRole("article")).toHaveCount(15); // the current season

  const avery = card(page, "Avery Example");
  await avery.focus();
  // The settings popover and its button's tooltip take Escape until they have finished closing.
  await expect(page.locator("[data-radix-popper-content-wrapper]")).toHaveCount(0);
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Escape");
  await expect(avery).not.toHaveAttribute("data-keyboard-moving");
  await expect(column(page, "New").getByRole("article", { name: "Avery Example" })).toBeVisible();
  await avery.focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Space");
  await expect(column(page, "Reviewing").getByRole("article", { name: "Avery Example" })).toBeVisible();

  const from = (await avery.boundingBox())!;
  const to = (await column(page, "Interview").boundingBox())!;
  await page.mouse.move(from.x + 40, from.y + 40);
  await page.mouse.down();
  await page.mouse.move(to.x + 100, to.y + 120, { steps: 12 });
  await expect(column(page, "Interview")).toHaveAttribute("data-over", "");
  await page.mouse.up();
  await expect(column(page, "Interview").getByRole("article", { name: "Avery Example" })).toBeVisible();
  await page.reload();
  await expect(column(page, "Interview").getByRole("article", { name: "Avery Example" })).toBeVisible();
});

test("rejecting on the board asks first and keeps the application", async ({ page }) => {
  await page.goto(url);
  await showBoard(page);
  const applicant = card(page, "Avery Example");
  async function dropInRejected() {
    await applicant.focus();
    await page.keyboard.press("Space");
    for (let i = 0; i < 5; i += 1) await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Space");
  }
  await dropInRejected();
  const dialog = page.getByRole("dialog", { name: "Reject Avery Example?" });
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(column(page, "New").getByRole("article", { name: "Avery Example" })).toBeVisible();
  await expect(applicant).toBeFocused();
  await dropInRejected();
  await dialog.getByRole("button", { name: "Reject application" }).click();
  await expect(column(page, "Rejected").getByRole("article", { name: "Avery Example" })).toBeVisible();

  const open = applicant.getByRole("button", { name: "Avery Example" });
  await open.press("Enter");
  const details = page.getByRole("dialog", { name: "Avery Example" });
  await expect(details).toContainText("Deleted automatically");
  await expect(details.getByRole("button", { name: "Download CV" })).toBeVisible();
  await expect(details.getByRole("button", { name: "Reject application" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(open).toBeFocused();
});
