import type { Page } from "@playwright/test";

export async function finishTour(page: Page) {
  const entry = page.getByRole("button", { name: /^Get started/ });
  const panel = page.getByRole("region", { name: "Get started" });
  await entry.click();
  const next = panel.getByRole("button", { name: "Next", exact: true });
  await next.click();
  await panel.getByRole("button", { name: "Pause tour" }).click();
  await entry.click();
  for (let i = 0; i < 8; i++) await next.click();
  await panel.getByRole("button", { name: "Finish" }).click();
}
