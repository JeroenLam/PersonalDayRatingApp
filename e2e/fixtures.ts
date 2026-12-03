import { test as base, expect, type APIRequestContext, type Page } from '@playwright/test';
import { E2E_PASSWORD } from '../playwright.config';

/** Log in through the API; the session cookie lands in the context's cookie jar. */
export async function login(request: APIRequestContext): Promise<void> {
  const res = await request.post('/api/auth/login', { data: { password: E2E_PASSWORD } });
  expect(res.ok()).toBe(true);
}

/**
 * Every test starts from freshly seeded data and logged in. Tests that check
 * the login itself opt out with `test.use({ loggedIn: false })`.
 */
export const test = base.extend<{ resetData: void; loggedIn: boolean }>({
  loggedIn: [true, { option: true }],
  resetData: [
    async ({ request, page, loggedIn }, use) => {
      const res = await request.post('/api/test/reset');
      expect(res.ok()).toBe(true);
      if (loggedIn) await Promise.all([login(request), login(page.request)]);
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
