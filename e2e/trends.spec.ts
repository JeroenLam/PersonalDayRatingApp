import { addDays, localDate } from '../shared/src/dates';
import { expect, test } from './fixtures';

test('shows averages and a broken line for missing days', async ({ page, request }) => {
  const categories = (await (await request.get('/api/categories')).json()) as { id: number; name: string }[];
  const dayScore = categories.find((c) => c.name === 'Day score')!.id;
  const today = localDate();
  for (const [offset, value] of [[0, 8], [-1, 6], [-3, 4]] as const) {
    await request.put(`/api/days/${addDays(today, offset)}/values/${dayScore}`, { data: { value } });
  }

  await page.goto('/');
  await page.getByRole('link', { name: 'Trends' }).first().click();
  await expect(page).toHaveURL(/\/trends/);
  const card = page.getByRole('region', { name: 'Day score' });
  await expect(card.getByText('Average 7 days')).toBeVisible();
  await expect(card.locator('.trend-averages div').first()).toContainText('6');
  await expect(card.locator('.trend-averages div').first()).toContainText('3 days');
  await expect(card.getByRole('img')).toHaveAccessibleName(/Day score: 3 values/);
  // Today and yesterday are joined; the value three days ago stands alone.
  await expect(card.locator('polyline.trend-line')).toHaveCount(1);

  await page.getByText('7 days', { exact: true }).click();
  await expect(page).toHaveURL(/range=7/);
  await card.getByText('Show values as a table').click();
  await expect(card.getByRole('row')).toHaveCount(4);

  await page.getByText('Custom', { exact: true }).click();
  await page.getByLabel('From', { exact: true }).fill(addDays(today, -1));
  await expect(card.getByRole('img')).toHaveAccessibleName(/Day score: 2 values/);
});
