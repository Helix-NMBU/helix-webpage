import { expect, test } from "@playwright/test";
import { returningMember } from "./returning-member";

test.beforeEach(async ({ page, baseURL }) => {
  test.setTimeout(90_000);
  await returningMember(page);
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== baseURL) return route.abort();
    if (url.pathname === "/api/auth/get-session") return route.fulfill({ json: null });
    if (url.pathname.startsWith("/api/")) return route.abort();
    return route.continue();
  });
});

test("a member adds their own task, describes it and comments on it", async ({ page }) => {
  await page.goto("/tasks?memberRole=project_member");
  await page.getByRole("button", { name: "New task", exact: true }).press("Enter");
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Task title", { exact: true }).fill("Measure the uprights");
  await expect(dialog.locator("#new-task-assignee")).toBeDisabled();
  await dialog.getByRole("combobox", { name: "Related project" }).click();
  await page.getByRole("option", { name: "Chassis & assembly", exact: true }).click();
  await dialog.getByRole("button", { name: "Create task", exact: true }).press("Enter");
  await expect(dialog).toHaveCount(0);

  await page.getByRole("button", { name: "Measure the uprights", exact: true }).first().click();
  await expect(page).toHaveURL(/\/tasks\/[0-9a-f-]{36}/);
  await page.getByRole("heading", { level: 1 }).getByRole("button").press("Enter");
  await expect(dialog.getByLabel("Title", { exact: true })).toBeDisabled();
  await expect(dialog.getByLabel("Project", { exact: true })).toHaveText("Chassis & assembly");
  const description = dialog.getByLabel("Description", { exact: true });
  await expect(description).toBeFocused();
  await description.fill("Use the calibrated caliper");
  await dialog.getByRole("button", { name: "Save task", exact: true }).press("Enter");
  await expect(dialog).toHaveCount(0);

  const comments = page.getByRole("region", { name: "Comments" });
  const input = comments.getByRole("textbox", { name: "Add a comment" });
  await input.fill("Left side is done");
  await comments.getByRole("button", { name: "Post comment", exact: true }).press("Enter");
  await expect(comments.getByRole("article")).toHaveCount(1);
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("");

  await page.reload();
  await expect(page.getByText("Use the calibrated caliper", { exact: true })).toBeVisible();
  await expect(comments.getByRole("article")).toContainText("Left side is done");
  await comments.getByRole("button", { name: /^Delete comment from/ }).press("Enter");
  await dialog.getByRole("button", { name: "Delete comment", exact: true }).press("Enter");
  await expect(comments.getByRole("article")).toHaveCount(0);
  await expect(input).toBeFocused();
});
