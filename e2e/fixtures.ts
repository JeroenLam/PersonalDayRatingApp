import { test as base, expect, type Page } from '@playwright/test';

/** Every test starts from freshly seeded data. */
export const test = base.extend<{ resetData: void }>({
  resetData: [
    async ({ request }, use) => {
      const res = await request.post('/api/test/reset');
      expect(res.ok()).toBe(true);
      await use();
    },
    { auto: true },
  ],
});

export { expect };

/** The card for a category on the day editor. */
export const field = (page: Page, title: string) => page.getByRole('region', { name: title, exact: true });

/** Wait until every field on the page has finished saving. */
export async function waitForSaves(page: Page): Promise<void> {
  await expect(page.locator('.save-status.saving, .save-status.pending')).toHaveCount(0);
}
