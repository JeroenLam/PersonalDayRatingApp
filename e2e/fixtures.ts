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

/** The compact yes/no toggle of a property, labelled "<name>: <state>". */
export const toggle = (page: Page, name: string) =>
  page.getByRole('button', { name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}: `) });

/** Click a toggle until it reaches the wanted state. */
export async function setToggle(page: Page, name: string, state: 'yes' | 'no' | 'not recorded'): Promise<void> {
  for (let i = 0; i < 3; i++) {
    const label = await toggle(page, name).getAttribute('aria-label');
    if (label === `${name}: ${state}`) return;
    await toggle(page, name).click();
  }
  await expect(toggle(page, name)).toHaveAccessibleName(`${name}: ${state}`);
}

/** Wait until every field on the page has finished saving. */
export async function waitForSaves(page: Page): Promise<void> {
  await expect(page.locator('.save-status.saving, .save-status.pending, .toggle.saving')).toHaveCount(0);
}
