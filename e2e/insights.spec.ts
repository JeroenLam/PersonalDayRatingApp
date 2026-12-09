import AxeBuilder from '@axe-core/playwright';
import { addDays, localDate } from '../shared/src/dates';
import { expect, test } from './fixtures';

test('insights list properties and ratings that go together', async ({ page, request }) => {
  const categories = (await (await request.get('/api/categories')).json()) as { id: number; name: string }[];
  const id = (name: string) => categories.find((c) => c.name === name)!.id;
  const today = localDate();
  const put = (offset: number, name: string, value: number | boolean) =>
    request.put(`/api/days/${addDays(today, offset)}/values/${id(name)}`, { data: { value } });

  // Ten days: exercise on every other day, with higher day and sleep scores.
  for (let i = 0; i < 10; i++) {
    const exercised = i % 2 === 0;
    await put(-i, 'Day score', exercised ? 8 : 5);
    await put(-i, 'Sleep score', exercised ? 7 : 6);
    if (exercised) await put(-i, 'Did exercise', true);
    else await put(-i, 'Worked from home', true);
  }
  // Only one sick day: too little data for a finding.
  await put(-1, 'Was sick', true);
  // Outside the 30-day period, so it only counts for "All time".
  await put(-60, 'Day score', 1);

  await page.goto('/trends?insights=30');
  const section = page.getByRole('region', { name: 'Insights' });
  await expect(section.getByText(/does not mean one causes the other/)).toBeVisible();

  const higher = section.getByRole('list', { name: 'Higher ratings' });
  await expect(higher.getByRole('listitem').first()).toContainText('Day score averages 3 higher on days with “Did exercise”');
  await expect(higher.getByRole('listitem').first()).toContainText('8 with (5 days), 5 without (5 days)');
  const lower = section.getByRole('list', { name: 'Lower ratings' });
  await expect(lower.getByRole('listitem').first()).toContainText('Day score averages 3 lower on days with “Worked from home”');
  await expect(section.getByRole('list', { name: 'Ratings that move together' })).toContainText(
    'Day score and Sleep score tend to go up and down together',
  );

  // "Was sick" has one yes day, so it is left out and listed as uncertain.
  await expect(higher).not.toContainText('Was sick');
  await expect(lower).not.toContainText('Was sick');
  await section.getByText('2 pairs are left out: fewer than 5 days on either side, so the result is uncertain').click();
  const uncertain = section.locator('.insights-uncertain').getByRole('listitem');
  await expect(uncertain).toHaveCount(2);
  await expect(uncertain.first()).toContainText('Day score with “Was sick”');
  await expect(uncertain.first()).toContainText('5 with (1 day), 6.7 without (9 days)');

  const audit = await new AxeBuilder({ page }).include('.insights-card').withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(audit.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);

  // All time includes the old day: 11 days of day score, 6 of them without exercise.
  await section.getByText('All time', { exact: true }).click();
  await expect(page).toHaveURL(/insights=all/);
  await expect(higher.getByRole('listitem').first()).toContainText('without (6 days)');
});

test('insights say when nothing is recorded', async ({ page }) => {
  await page.goto('/trends');
  const section = page.getByRole('region', { name: 'Insights' });
  await expect(section.getByText('Nothing recorded in this period.')).toBeVisible();
  await expect(section.getByRole('radio', { name: '90 days' })).toBeChecked();
});
