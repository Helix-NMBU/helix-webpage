import { expect, test, type Page } from "@playwright/test";

const photos = "https://photos.example.org/";
const picture = (color: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="${color}"/><circle cx="32" cy="25" r="12" fill="#fff"/><ellipse cx="32" cy="60" rx="21" ry="20" fill="#fff"/></svg>`;

/** Five people for Uprights, one for Dashboard and nobody for the rest. The last of the five has left. */
async function seed(page: Page) {
  await page.route(photos + "*", route => route.fulfill({ contentType: "image/svg+xml", body: picture("#" + new URL(route.request().url()).pathname.slice(1)) }));
  await page.goto("/production/systems?view=list");
  await expect(page.getByRole("table", { name: "Parts" })).toBeVisible({ timeout: 25_000 });
  await page.evaluate(address => {
    const read = (key: string) => JSON.parse(localStorage.getItem(key)!), write = (key: string, value: unknown) => localStorage.setItem(key, JSON.stringify(value));
    const workspace = read("helix-member-local-projects-v1");
    const people = [["Avery", "2563eb"], ["Blake", "b45309"], ["Casey", "047857"], ["Drew", ""]].map(([name, color]) => ({ id: crypto.randomUUID(), name: `${name} Example`, avatarUrl: color && address + color }));
    write("helix-member-local-projects-v1", { ...workspace, members: [...workspace.members, ...people] });
    const catalog = read("helix-local-vehicle-catalog-v1");
    const idOf = (code: string) => catalog.components.find((item: { code: string }) => item.code === code).id;
    const uprights = idOf("SU-UPRIGHT"), dashboard = idOf("LV-DASH"), [first] = people;
    write("helix-local-vehicle-catalog-v1", { ...catalog, owners: { S27: { [uprights]: [...people.map(person => person.id), crypto.randomUUID()], [dashboard]: [first.id] } } });
    write("helix-member-local-components-v2", [{ id: crypto.randomUUID(), projectId: "00000000-0000-4000-8000-000000000100", subsystemId: uprights, readyAt: null, revision: 1, description: "", link: null, items: [] }]);
    const buildId = crypto.randomUUID();
    const part = { id: crypto.randomUUID(), kind: "part", name: "Connector", partNumber: "PLUG", revision: "A", source: "buy", drawingUrl: null };
    const assembly = { ...part, id: crypto.randomUUID(), kind: "assembly", name: "Instrument panel", partNumber: "DASH" };
    const panel = { id: crypto.randomUUID(), subsystemId: dashboard, buildId, quantity: 2, ownerId: first.id, parentId: null, unit: "pcs", revisionId: assembly.id };
    write("helix-local-bom-v1", { S27: { version: 5, builds: [{ id: buildId, name: "Car" }], revisions: [assembly, part], placements: [panel, { ...panel, id: crypto.randomUUID(), quantity: 3, ownerId: null, parentId: panel.id, revisionId: part.id }] } });
  }, photos);
}

// Narrower windows cannot open this page.
for (const width of [1440, 768]) {
  test(`Systems shows who is responsible with pictures at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await seed(page);
    await page.goto("/production/systems?view=list&parts=1");
    const table = page.getByRole("table", { name: "Parts" });
    await expect(table.getByRole("columnheader")).toHaveText(["Subsystem", "Responsible", "Status", "Actions"]);
    const row = (name: string) => table.getByRole("row").filter({ hasText: name });
    const many = row("Uprights").getByRole("button", { name: /^Responsible/ });
    await expect(many).toHaveAccessibleName("Responsible: Avery Example, Blake Example, Casey Example, Drew Example, Unknown member");
    await expect(many.locator("img")).toHaveCount(3);
    await expect(many).toContainText("+2");
    const [left, right] = await many.locator("[data-slot=avatar]").evaluateAll(items => items.slice(0, 2).map(item => item.getBoundingClientRect()));
    expect(right.left).toBeLessThan(left.right);
    await expect(row("DASH · A").getByRole("button", { name: "Responsible: Avery Example" }).locator("img")).toBeVisible();
    await expect(row("PLUG · A")).toContainText("Unassigned");
    await expect(row("PLUG · A")).toContainText("3 pcs per assembly");
    await expect(row("PLUG · A").getByRole("button", { name: /^Responsible/ })).toHaveCount(0);
    await expect(table.getByText("Avery Example")).toHaveCount(0);
    expect(await table.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);

    // The names come up on focus, hover and tap.
    const names = page.getByRole("tooltip");
    // Also when the row has to scroll into view first.
    await page.setViewportSize({ width, height: 400 });
    await many.focus();
    await expect(names).toContainText("Avery Example, Blake Example, Casey Example, Drew Example, Unknown member");
    await expect(many).toBeInViewport();
    await page.keyboard.press("Escape");
    await expect(names).toHaveCount(0);
    await many.hover();
    await expect(names).toContainText("Drew Example");
    await many.click();
    await expect(names).toContainText("Drew Example");
    await page.mouse.move(0, 0);

    // The canvas shows the same people.
    await page.goto("/production/schedule");
    await page.getByRole("group", { name: "Activity network" }).getByRole("button", { name: /^Uprights/ }).first().press("Enter");
    const details = page.getByRole("region", { name: "Uprights", exact: true });
    await expect(details.getByRole("button", { name: /^Responsible: Avery Example, Blake/ }).locator("img")).toHaveCount(3);
  });
}
