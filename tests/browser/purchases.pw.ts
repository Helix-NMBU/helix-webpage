import { expect, test } from "@playwright/test";

test("purchases can be found, filtered, sorted and opened with the keyboard", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto("/finance/purchases?memberRole=platform_tester&testData=full");
  const table = page.getByRole("table", { name: "Purchases" });
  const rows = table.locator("tbody tr");
  await expect(rows.first()).toBeVisible();
  const total = await rows.count();
  const amounts = async () => (await rows.locator("td:last-child").allTextContents())
    .map(value => Number(value.replace(/[^\d,-]/g, "").replace(",", ".")));

  const amount = table.getByRole("columnheader", { name: "Amount" });
  await amount.getByRole("button").focus();
  await page.keyboard.press("Enter");
  await expect(amount).toHaveAttribute("aria-sort", "descending");
  expect(await amounts()).toEqual((await amounts()).sort((a, b) => b - a));

  const search = page.getByRole("textbox", { name: "Search purchases" });
  await search.fill("Competition registration and insurance");
  await expect(rows).toHaveCount(1);
  const open = rows.getByRole("button", { name: /Competition registration/ });
  await open.focus();
  await page.keyboard.press("Enter");
  const panel = page.getByRole("dialog", { name: /Competition registration/ });
  await expect(panel.getByText("Payment method")).toBeVisible();
  await expect(panel.getByText("Project", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(open).toBeFocused();
  await search.fill("");
  await expect(rows).toHaveCount(total);

  const filter = page.getByRole("button", { name: "Filter purchases" });
  await filter.hover();
  await expect(page.getByRole("tooltip", { name: "Filter purchases" })).toBeVisible();
  await filter.click();
  await page.getByRole("option", { name: "Payment" }).click();
  await page.getByRole("option", { name: "Unpaid" }).click();
  await expect(page.getByRole("button", { name: "Remove filter for Unpaid" })).toBeVisible();
  const unpaid = await rows.count();
  expect(unpaid).toBeGreaterThan(0);
  expect(unpaid).toBeLessThan(total);
  await expect(rows.getByText("Unpaid", { exact: true })).toHaveCount(unpaid);
  await page.getByRole("button", { name: "Remove filter for Unpaid" }).click();
  await expect(rows).toHaveCount(total);
});
