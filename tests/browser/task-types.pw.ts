import { expect, test, type Page } from "@playwright/test";

async function draftJig(page: Page, title: string) {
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
  await expect(page.getByRole("option")).toHaveCount(10);
  await page.keyboard.press("Escape");
  await expect(type).toBeFocused();
  await type.click();
  await page.getByRole("option", { name: "Manufacturing" }).click();
  return { composer, type, create: composer.getByRole("button", { name: "Create task", exact: true }) };
}

test("the My tasks recovery toast reloads without dismissing a Manufacturing draft or replaying the write", async ({ page }) => {
  test.setTimeout(90_000);
  const title = "Make a toe link jig";
  const { composer, type, create } = await draftJig(page, title);
  await page.evaluate(title => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key === "helix-member-local-projects-v1" && value.includes(title)) {
        Storage.prototype.setItem = write;
        throw new TypeError("Connection lost");
      }
      return write.call(this, key, value);
    };
  }, title);
  await create.click();
  await page.locator("[data-sonner-toast] [data-button]").filter({ hasText: "Reload tasks" }).click();
  await expect(create).toBeEnabled();
  await expect(composer.getByRole("textbox", { name: "Task title" })).toHaveValue(title);
  await expect(type).toHaveText("Manufacturing");
  expect(await page.evaluate(() => localStorage.getItem("helix-member-local-projects-v1"))).not.toContain(title);
  await create.click();
  await expect(composer).toHaveCount(0);
  await expect(page.getByRole("button", { name: title, exact: true })).toHaveCount(1);
});

test("a standalone manufacturing jig keeps one ID and type across task views", async ({ page }) => {
  test.setTimeout(90_000);
  const title = "Make a suspension arm jig";
  const { composer, create } = await draftJig(page, title);
  await create.click();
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

test("My tasks keeps the selected status when switching straight to Board", async ({ page }) => {
  await page.goto("/tasks");
  await page.getByRole("button", { name: "Task filters and view", exact: true }).click();
  await page.locator("#personal-status").click();
  await page.getByRole("option", { name: "In progress", exact: true }).click();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Board", exact: true }).click();
  await expect(page).toHaveURL(/view=board/);
  expect(new URL(page.url()).searchParams.get("status")).toBe("in_progress");
});
