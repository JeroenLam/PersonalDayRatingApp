import AxeBuilder from '@axe-core/playwright';
import { expect, test } from './fixtures';

const VIEWS = ['/', '/history', '/summary', '/summary?view=year', '/trends', '/reports', '/settings', '/settings/categories/new', '/print?text=1'];

async function audit(page: import('@playwright/test').Page, label: string) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  const report = serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`);
  expect(report, `${label} has accessibility violations`).toEqual([]);
}

for (const theme of ['light', 'dark'] as const) {
  test(`main views have no serious accessibility violations (${theme})`, async ({ page, request }) => {
    const categories = (await (await request.get('/api/categories')).json()) as { id: number; name: string }[];
    const today = new Date().toLocaleDateString('sv');
    // Some data, so calendars and charts render their marks.
    await request.put(`/api/days/${today}/values/${categories.find((c) => c.name === 'Day score')!.id}`, { data: { value: 7 } });
    await request.put(`/api/days/${today}/values/${categories.find((c) => c.name === 'Was sick')!.id}`, { data: { value: false } });

    await page.addInitScript((t) => localStorage.setItem('diary:theme', t), theme);
    for (const view of VIEWS) {
      await page.goto(view);
      await expect(page.locator('h1').first()).toBeVisible();
      await page.waitForLoadState('networkidle');
      await audit(page, view);
    }
  });
}

test('the login screen has no serious accessibility violations', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL });
  const page = await context.newPage();
  await page.goto('/');
  await expect(page.getByLabel('Password', { exact: true })).toBeVisible();
  await audit(page, 'login');
  await context.close();
});
