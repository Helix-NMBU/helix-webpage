import { expect, test } from "@playwright/test";

test("a standalone manufacturing jig keeps one ID and type across task views", async ({ page }) => {
  test.setTimeout(90_000);
  const title = "Make a suspension arm jig";
  await page.goto("/tasks");
  await page.getByRole("button", { name: "New task", exact: true }).click();
  const composer = page.getByRole("dialog", { name: "New task" });
  await composer.getByRole("textbox", { name: "Task title" }).fill(title);
  await composer.getByRole("combobox", { name: "Related project" }).click();
  await page.getByRole("option", { name: "Chassis & assembly" }).click();
  await composer.getByRole("button", { name: "More details" }).press("Enter");
  const type = composer.getByRole("combobox", { name: "Task type", exact: true });
  await expect(type).toHaveText("General");
  await type.press("Enter");
  await expect(page.getByRole("option")).toHaveCount(9);
  await page.keyboard.press("Escape");
  await expect(type).toBeFocused();
  await type.click();
  await page.getByRole("option", { name: "Manufacturing" }).click();
  await composer.getByRole("button", { name: "Create task", exact: true }).click();
  await expect(composer).toHaveCount(0);
  const opener = page.getByRole("button", { name: title, exact: true });
  await expect(opener).toBeVisible();
  const recordId = await opener.getAttribute("data-record-open");
  expect(recordId).toBeTruthy();
  for (const path of ["/tasks", "/departments/electronics/tasks", "/projects/00000000-0000-4000-8000-000000000100?tab=tasks", "/production/tasks?view=board"]) {
    await page.goto(path);
    await expect(opener).toHaveAttribute("data-record-open", recordId!);
    await expect(page.getByText("Manufacturing", { exact: true })).toBeVisible();
  }
  await opener.press("Enter");
  await page.getByRole("article", { name: "Task content" }).getByRole("button", { name: title, exact: true }).click();
  const editor = page.getByRole("dialog", { name: "Edit task" });
  const editType = editor.getByRole("combobox", { name: "Task type", exact: true });
  await expect(editType).toHaveText("Manufacturing");
  await editType.click();
  await page.getByRole("option", { name: "Inspection" }).click();
  await editor.getByRole("button", { name: "Save task" }).click();
  await expect(editor).toHaveCount(0);
  await page.goto("/tasks?memberRole=project_member");
  await expect(opener).toHaveAttribute("data-record-open", recordId!);
  await expect(page.getByText("Inspection", { exact: true })).toBeVisible();
  await opener.click();
  await page.getByRole("article", { name: "Task content" }).getByRole("button", { name: title, exact: true }).click();
  await expect(editType).toBeDisabled();
});
