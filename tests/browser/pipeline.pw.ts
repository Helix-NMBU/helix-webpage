import { expect, test } from "@playwright/test";

test("the lead opens by keyboard and dismisses without changing stage", async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto("/sponsor-pipeline?memberRole=platform_tester&testData=full");
  const title = "Summit engineering S27 partnership";
  const open = page.getByRole("button", { name: "Open deal " + title });
  await open.press("Enter");
  const stage = page.getByLabel("Stage for " + title);
  await expect(stage).toContainText("Lead");
  await page.keyboard.press("Escape");
  await expect(stage).toHaveCount(0);
  await open.click();
  await expect(stage).toContainText("Lead");
});
