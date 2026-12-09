import { addDays, localDate } from '../shared/src/dates';
import { expect, test } from './fixtures';

test('shows how often each yes/no property was yes', async ({ page, request }) => {
  const categories = (await (await request.get('/api/categories')).json()) as { id: number; name: string }[];
  const id = (name: string) => categories.find((c) => c.name === name)!.id;
  const today = localDate();
  const put = (offset: number, name: string, value: boolean | number) =>
    request.put(`/api/days/${addDays(today, offset)}/values/${id(name)}`, { data: { value } });
  await put(0, 'Did exercise', true);
  await put(-1, 'Day score', 6); // recorded, so exercise counts as no
  await put(-3, 'Did exercise', true);
  await put(-3, 'Was sick', true);
  await put(-20, 'Did exercise', true); // only in the 30-day range

  await page.goto('/trends?range=7');
  await expect(page.getByRole('heading', { name: 'Yes/no properties' })).toBeVisible();
  const exercise = page.getByRole('region', { name: 'Did exercise' });
  await expect(exercise).toContainText('67%');
  await expect(exercise).toContainText('Yes on 2 of 3 days');
  await expect(exercise.getByRole('img')).toHaveAccessibleName(/Did exercise: yes days per week/);
  await expect(page.getByRole('region', { name: 'Was sick' })).toContainText('Yes on 1 of 3 days');
  await expect(page.getByRole('region', { name: 'Ate healthy' })).toContainText('0%');

  await exercise.getByText('Show counts as a table').click();
  const rows = exercise.getByRole('row');
  // A 7-day range spans one or two calendar weeks.
  expect([2, 3]).toContain(await rows.count());

  await page.getByRole('group', { name: 'Period', exact: true }).getByText('30 days', { exact: true }).click();
  await expect(page).toHaveURL(/range=30/);
  await expect(exercise).toContainText('Yes on 3 of 4 days');
  await expect(exercise).toContainText('75%');

  await page.getByRole('group', { name: 'Period', exact: true }).getByText('1 year', { exact: true }).click();
  await expect(exercise.getByRole('img')).toHaveAccessibleName(/yes days per month/);
});
