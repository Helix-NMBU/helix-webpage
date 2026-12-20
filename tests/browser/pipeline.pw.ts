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

test("a saved company website supplies the directory and deal logo with an initial on failure", async ({ page }) => {
  test.setTimeout(120_000);
  const requests: string[] = [];
  await page.route("https://icon.horse/**", async (route) => {
    const request = route.request();
    requests.push(request.url());
    expect(request.headers().referer).toBeUndefined();
    const headers = { "Access-Control-Allow-Origin": "*" };
    if (request.url().includes("missing.no")) return route.fulfill({ status: 404, headers });
    await route.fulfill({
      contentType: "image/svg+xml",
      headers,
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><circle cx="32" cy="32" r="28" fill="green"/></svg>',
    });
  });
  await page.goto("/companies?memberRole=platform_tester&testData=full");
  const company = page.getByRole("button", { name: "Summit engineering", exact: true });
  await company.click();
  const record = page.getByRole("region", { name: "Summit engineering", exact: true });
  const avatar = record.locator("aside [data-slot=avatar]").first();
  const updateWebsite = async (value: string) => {
    await page.getByRole("button", { name: "Edit record" }).click();
    await page.getByLabel("Website").fill(value);
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  };
  await expect(avatar).toHaveText("S");
  await updateWebsite("https://NMBU.no/path?private=value");
  const logo = "https://icon.horse/icon/nmbu.no/128?fallback=404";
  await expect(avatar.locator("img")).toHaveAttribute("src", logo);
  await page.getByRole("button", { name: "Close record" }).click();
  await expect(company.locator("img")).toHaveAttribute("src", logo);
  await page.goto("/sponsor-pipeline");
  const card = page.getByRole("button", { name: "Open deal Summit engineering S27 partnership" });
  await expect(card.locator("..").locator(":scope > [data-slot=avatar] img")).toHaveAttribute("src", logo);
  expect([...new Set(requests)]).toEqual([logo]);
  await page.goto("/companies");
  await company.press("Enter");
  const requestsBeforeLocalLogos = requests.length;
  await updateWebsite("www.mhtech.no");
  await expect(avatar.locator("img")).toHaveAttribute("src", "/sponsor_logos/MHTech_logo.png");
  await updateWebsite("obos.no");
  await expect(avatar.locator("img")).toHaveAttribute("src", "/company-logos/obos.no.webp");
  expect(requests).toHaveLength(requestsBeforeLocalLogos);
  await updateWebsite("missing.no");
  await expect.poll(() => requests[requests.length - 1]).toContain("/missing.no/");
  await expect(avatar).toHaveText("S");
  await updateWebsite("");
  await expect(avatar).toHaveText("S");
  await expect(record.getByRole("link", { name: "missing.no" })).toHaveCount(0);
});

test("directory deletion protects links, confirms the target and returns focus to the list", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.goto("/companies?memberRole=platform_tester&testData=full");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await button("New company").click();
  await page.getByLabel("Company name", { exact: true }).fill("Harbour Design");
  await button("Create record").click();
  await page.getByRole("link", { name: "New contact" }).click();
  await page.getByLabel("Contact name", { exact: true }).fill("Rory Lee");
  await page.getByLabel("Email", { exact: true }).fill("rory@example.test");
  await button("Create record").click();
  await expect(button("Delete contact")).toBeVisible();
  await page.goto("/companies");
  await button("Harbour Design").click();
  await button("Delete company").click();
  await expect(
    page.getByText("This company still has contacts. Review its contacts first.").first(),
  ).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.goto("/contacts");
  await page.getByRole("searchbox").fill("Rory Lee");
  await button("Rory Lee").click();
  const dialog = page.getByRole("dialog");
  await button("Delete contact").press("Enter");
  await expect(dialog).toHaveAccessibleName("Delete Rory Lee?");
  await expect(button("Cancel")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(button("Delete contact")).toBeFocused();
  await button("Delete contact").click();
  await dialog.getByRole("button", { name: "Delete contact" }).click();
  await expect(page.getByRole("searchbox")).toBeFocused();
  await expect(page.getByRole("searchbox")).toHaveValue("Rory Lee");
  await expect(page.getByText("No matches")).toBeVisible();
  await page.reload();
  await expect(page.getByText("No matches")).toBeVisible();

  await page.addInitScript(() => {
    localStorage.setItem("helix-member-language-v1:alex@example.invalid", "nb");
    localStorage.setItem("helix-member-theme", "dark");
  });
  await page.goto("/companies");
  await button("Harbour Design").click();
  await button("Slett selskap").click();
  await expect(dialog).toHaveAccessibleName("Slette Harbour Design?");
  await button("Avbryt").click();
  await expect(button("Slett selskap")).toBeFocused();
  await button("Slett selskap").click();
  await dialog.getByRole("button", { name: "Slett selskap" }).press("Enter");
  await expect(page.getByRole("table", { name: "Companies" })).toBeVisible();
  await expect(button("Harbour Design")).toHaveCount(0);
  await expect(page.locator("[data-record-id]:focus")).toHaveCount(1);
  await page.reload();
  await expect(button("Summit engineering")).toBeVisible();
  await expect(button("Harbour Design")).toHaveCount(0);
});
