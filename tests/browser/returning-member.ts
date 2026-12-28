import type { Page } from "@playwright/test";

// Fresh contexts get the welcome bubble, which floats over the page until dismissed.
// Start as a member who has already seen it when the tour is not under test.
export async function returningMember(page: Page) {
  await page.addInitScript(() => {
    const key = "helix-get-started-v1:00000000-0000-4000-8000-000000000001";
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ offered: true }));
  });
}
