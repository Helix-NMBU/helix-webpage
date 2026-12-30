import { expect, test } from "@playwright/test";

for (const [path, visible, excluded, shown = path] of [
  ["/production/projects", "Chassis & assembly", "Partnerships", "/projects"],
  ["/business/projects", "Partnerships", "Chassis & assembly"],
  ["/production/tasks", "Confirm material delivery", "Publish workshop update"],
  ["/business/tasks", "Publish workshop update", "Confirm material delivery"],
]) {
  test(`keyboard sign-in restores ${path} with the original query and fragment`, async ({ page, baseURL }) => {
    // Use the loopback session only. No external authentication or data requests.
    await page.route("**/*", route =>
      new URL(route.request().url()).origin === baseURL ? route.continue() : route.abort(),
    );
    await page.addInitScript(() => {
      const key = "helix-member-local-session-v1";
      if (!localStorage.getItem(key)) localStorage.setItem(key, "signed-out");
    });
    const target = path + "?view=list&ref=team%20work#selection";
    await page.goto(target);
    await expect(page).toHaveURL("/login");
    await page.getByRole("button", { name: "Sign in with Google" }).press("Enter");
    const main = page.getByRole("main");
    await expect(main.getByText(visible, { exact: true }).first()).toBeVisible();
    await expect(main.getByText(excluded, { exact: true })).toHaveCount(0);
    const url = new URL(page.url());
    expect(url.pathname).toBe(shown);
    expect(url.searchParams.get("view")).toBe("list");
    expect(url.searchParams.get("ref")).toBe("team work");
    expect(url.hash).toBe("#selection");
  });
}

test("a season change clears the open task list and private project filter", async ({ page }) => {
  await page.goto("/business/tasks");
  const task = page.getByRole("main").getByText("Publish workshop update", { exact: true }).first();
  await expect(task).toBeVisible();
  const key = "helix-member-local-projects-v1";
  const projectId = await page.evaluate(key => {
    const data = JSON.parse(localStorage.getItem(key)!);
    return data.projects.find((p: { name: string }) => p.name === "Marketing").id as string;
  }, key);
  await page.goto("/business/tasks?project=" + projectId);
  await expect(task).toBeVisible();
  await page.evaluate(key => {
    const data = JSON.parse(localStorage.getItem(key)!);
    localStorage.setItem(key, JSON.stringify({ ...data, season: "S28" }));
    window.dispatchEvent(new Event("focus"));
  }, key);
  await expect(task).toHaveCount(0);
  await expect(page).toHaveURL(url => url.pathname === "/business/tasks" && !url.searchParams.has("project"));
  await page.reload();
  await expect(page.getByRole("main")).toBeVisible();
  await expect(task).toHaveCount(0);
});
