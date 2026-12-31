import { expect, type Page } from "@playwright/test";
import { systemsMenu } from "./parts-view";

export async function seedWheelHub(page: Page) {
  await page.goto("/production/bom");
  await expect(systemsMenu(page)).toBeVisible();
  return page.evaluate(() => {
    const { components } = JSON.parse(localStorage.getItem("helix-local-vehicle-catalog-v1")!);
    const subsystemId = components.find((item: { code: string }) => item.code === "LV-DASH").id;
    const buildId = crypto.randomUUID(), placementId = crypto.randomUUID(), revisionId = crypto.randomUUID();
    localStorage.setItem("helix-local-bom-v1", JSON.stringify({ S27: {
      version: 1, builds: [{ id: buildId, name: "Track car" }],
      revisions: [{ id: revisionId, kind: "part", name: "Wheel hub", partNumber: "HUB", revision: "A", source: "make", drawingUrl: null }],
      placements: [{ id: placementId, buildId, revisionId, subsystemId, quantity: 1, unit: "pcs", ownerId: null, parentId: null }],
    } }));
    return { buildId, placementId, revisionId };
  });
}
