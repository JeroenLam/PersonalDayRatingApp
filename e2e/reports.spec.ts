import { addDays, localDate } from '../shared/src/dates';
import { expect, test } from './fixtures';

test('shows weekday averages on Trends and week/month reports with navigation', async ({ page, request }) => {
  const categories = (await (await request.get('/api/categories')).json()) as { id: number; name: string }[];
  const id = (name: string) => categories.find((c) => c.name === name)!.id;
  const today = localDate();
  const lastWeek = addDays(today, -7);
  await request.put(`/api/days/${today}/values/${id('Day score')}`, { data: { value: 8 } });
  await request.put(`/api/days/${today}/values/${id('Was sick')}`, { data: { value: true } });
  await request.put(`/api/days/${lastWeek}/values/${id('Day score')}`, { data: { value: 4 } });

  // Weekday averages on Trends: today and a week ago share a weekday.
  await page.goto('/trends');
  const section = page.getByRole('region', { name: 'Averages by weekday' });
  const bars = section.getByRole('list', { name: 'Day score' });
  await expect(bars.getByRole('listitem')).toHaveCount(7);
  await expect(bars.getByRole('listitem').filter({ hasText: 'average 6 over 2 days' })).toHaveCount(1);
  await expect(section.getByRole('list', { name: 'Sleep score' })).toHaveCount(0);
  await expect(section.getByText('No values in this period.')).toBeVisible();

  // The report opens from Trends on the current month.
  await page.getByRole('link', { name: 'Reports' }).click();
  await expect(page).toHaveURL(/\/reports/);
  await expect(page.getByRole('heading', { level: 1, name: 'Reports' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Next month' })).toBeDisabled();

  await page.getByText('Week', { exact: true }).click();
  await expect(page).toHaveURL(/period=week/);
  await expect(page.getByRole('button', { name: 'Next week' })).toBeDisabled();
  const dayScore = page.getByRole('group', { name: 'Day score' });
  await expect(dayScore.locator('.trend-averages div').first()).toContainText('8');
  await expect(dayScore.locator('.trend-averages div').first()).toContainText('1 day');
  const sick = page.locator('.report-properties li').filter({ hasText: 'Was sick' });
  await expect(sick).toContainText('1 of 1 day');
  await expect(sick).toContainText('100%');
  await expect(page.getByRole('region', { name: 'Best and worst day' }).getByRole('link')).toHaveCount(1);

  // Previous week holds the other value; then come back.
  await page.getByRole('button', { name: 'Previous week' }).click();
  await expect(dayScore.locator('.trend-averages div').first()).toContainText('4');
  await expect(page.locator('.report-properties li').filter({ hasText: 'Was sick' })).toContainText('0 of 1 day');
  await expect(page.getByRole('button', { name: 'Next week' })).toBeEnabled();
  await page.getByRole('button', { name: 'Go to this week' }).click();
  await expect(dayScore.locator('.trend-averages div').first()).toContainText('8');

  await page.getByText('Year', { exact: true }).click();
  await expect(page.getByRole('heading', { level: 2, name: today.slice(0, 4) })).toBeVisible();

  // The best day links to the day editor.
  await page.getByRole('region', { name: 'Best and worst day' }).getByRole('link').first().click();
  await expect(page).toHaveURL(/\/day\/\d{4}-\d{2}-\d{2}/);
});
