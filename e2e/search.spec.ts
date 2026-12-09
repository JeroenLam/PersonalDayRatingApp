import AxeBuilder from '@axe-core/playwright';
import { expect, test } from './fixtures';

test('searches notes and opens the matching day', async ({ page, request }) => {
  const categories = (await (await request.get('/api/categories')).json()) as { id: number; name: string }[];
  const goals = categories.find((c) => c.name === 'Goals for tomorrow')!;
  await request.put(`/api/days/2026-02-03/values/${goals.id}`, { data: { value: 'Visit the Café with Zoë' } });
  await request.put(`/api/days/2026-02-05/values/${goals.id}`, { data: { value: 'Bake bread' } });

  await page.goto('/history');
  const box = page.getByRole('searchbox', { name: 'Search notes' });
  await box.fill('cafe zoe');
  const results = page.getByRole('region', { name: 'Search results' });
  await expect(results.getByRole('status')).toHaveText('1 note matches “cafe zoe”.');
  const hit = results.getByRole('link');
  await expect(hit).toHaveCount(1);
  await expect(hit.locator('mark')).toHaveText(['Café', 'Zoë']);
  await expect(hit).toContainText('Goals for tomorrow');

  await hit.click();
  await expect(page).toHaveURL(/\/day\/2026-02-03$/);
  // Back on History the search is still there.
  await page.goBack();
  await expect(box).toHaveValue('cafe zoe');
  await expect(results.getByRole('link')).toHaveCount(1);

  await box.fill('swimming');
  await expect(results.getByRole('status')).toHaveText('No notes match “swimming”.');
  await page.getByRole('button', { name: 'Clear search' }).click();
  await expect(results).toHaveCount(0);
  await expect(page.getByRole('link', { name: /^Edit / })).toHaveCount(2);
});

for (const theme of ['light', 'dark'] as const) {
  test(`search results have no serious accessibility violations (${theme})`, async ({ page, request }) => {
    const categories = (await (await request.get('/api/categories')).json()) as { id: number; name: string }[];
    const reflection = categories.find((c) => c.name === 'Reflection')!;
    await request.put(`/api/days/2026-02-03/values/${reflection.id}`, { data: { value: 'A calm and quiet day' } });
    await page.addInitScript((t) => localStorage.setItem('diary:theme', t), theme);
    await page.goto('/history?q=quiet');
    await expect(page.getByRole('region', { name: 'Search results' }).locator('mark')).toHaveText('quiet');
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
  });
}
