import { expect, test, type Page } from "@playwright/test";
import { returningMember } from "./returning-member";

const project = "/projects/00000000-0000-4000-8000-000000000100";
const task = "/tasks/00000000-0000-4000-8000-000000000012";
const folder = "https://drive.google.com/drive/folders/1OYZw3f60yh0tMBCI6FQxyln9zFtog_ZP";
const report = "https://docs.google.com/document/d/1YfkLCYuVJZ_OtsPVoeTEukAS8n3xuBD6SqOi37Mun/edit";
const region = (page: Page) => page.getByRole("region", { name: "Files", exact: true });

async function attach(page: Page, url: string, name: string) {
  await region(page).getByRole("button", { name: "Attach file" }).click();
  const dialog = page.getByRole("dialog", { name: "Attach file" });
  await dialog.getByRole("textbox", { name: "Google Drive link" }).fill(url);
  await dialog.getByRole("textbox", { name: "Name" }).fill(name);
  await page.keyboard.press("Enter");
  return dialog;
}

test.beforeEach(async ({ page }) => { await returningMember(page); });

test("a project names its Drive folder, and its tasks point to the same place", async ({ page }) => {
  await page.goto(task);
  await expect(region(page).getByText("This project has no Drive folder yet.")).toBeVisible();
  await region(page).getByRole("link", { name: "Choose folder" }).click();
  await expect(page).toHaveURL(/tab=files/);

  await region(page).getByRole("button", { name: "Choose folder" }).press("Enter");
  const dialog = page.getByRole("dialog", { name: "Project’s Drive folder" });
  const link = dialog.getByRole("textbox", { name: "Google Drive folder link" });
  await expect(link).toBeFocused();
  // A file is not a place. The draft stays so it can be corrected.
  await link.fill(report);
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.locator("[data-sonner-toast]")).toContainText("Paste a link to a folder in Google Drive.");
  await expect(link).toHaveValue(report);
  await link.fill(`${folder}?usp=sharing`);
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toHaveCount(0);

  await page.goto(task);
  const open = region(page).getByRole("link", { name: "Open the project’s Drive folder" });
  await expect(open).toHaveAttribute("href", folder);
  await expect(open).toHaveAttribute("target", "_blank");
});

test("the folder controls fit the narrowest supported window", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  for (const path of [`${project}?tab=files`, task]) {
    await page.goto(path);
    const choose = region(page).getByText("Choose folder", { exact: true });
    await expect(choose).toBeVisible();
    const [outer, control, text] = await Promise.all([region(page), choose, region(page).getByText("This project has no Drive folder yet.")].map(item => item.boundingBox()));
    expect(control!.x + control!.width).toBeLessThanOrEqual(outer!.x + outer!.width);
    expect(control!.x >= text!.x + text!.width || control!.y >= text!.y + text!.height).toBe(true);
  }
});

test("files are attached, kept after a reload and removed with the keyboard", async ({ page }) => {
  await page.goto(`${project}?tab=files`);
  await expect(await attach(page, `${report}?usp=sharing&ouid=1`, "S27 brake report")).toHaveCount(0);
  await expect(region(page).getByRole("button", { name: "Attach file" })).toBeFocused();
  const duplicate = await attach(page, report, "The same report");
  await expect(page.locator("[data-sonner-toast]")).toContainText("This file is already attached.");
  await expect(duplicate.getByRole("textbox", { name: "Name" })).toHaveValue("The same report");
  await page.keyboard.press("Escape");
  await expect(duplicate).toHaveCount(0);

  await page.reload();
  const files = region(page).getByRole("list", { name: "Attached files" });
  await expect(files.getByRole("listitem")).toHaveCount(1);
  await expect(files.getByRole("link", { name: "S27 brake report" })).toHaveAttribute("href", report);
  await expect(files.getByRole("img", { name: "Document" })).toBeVisible();
  const remove = files.getByRole("button", { name: "Remove S27 brake report" });
  await remove.press("Enter");
  await page.keyboard.press("Escape");
  await expect(remove).toBeFocused();
  await remove.press("Enter");
  await page.getByRole("dialog", { name: "Remove file?" }).getByRole("button", { name: "Remove file" }).press("Enter");
  await expect(files).toHaveCount(0);
  await expect(region(page).getByRole("button", { name: "Attach file" })).toBeFocused();
});
