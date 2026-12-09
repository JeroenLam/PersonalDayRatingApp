import AxeBuilder from '@axe-core/playwright';
import { expect, setToggle, test, toggle, waitForSaves } from './fixtures';

test('goals are managed in settings and tracked on the day and summary pages', async ({ page }) => {
  await page.goto('/settings');
  const section = page.getByRole('region', { name: 'Goals', exact: true });
  await expect(section.getByText('No goals yet.')).toBeVisible();

  // Add "Did exercise on 2 days a week".
  await section.getByRole('button', { name: 'Add goal' }).click();
  await section.getByLabel('Category').selectOption({ label: 'Did exercise' });
  await section.getByLabel('How often').selectOption('week');
  await section.getByLabel('Days per week').fill('2');
  await section.getByRole('button', { name: 'Add goal' }).click();
  const card = section.getByRole('listitem', { name: 'Did exercise on 2 days a week' });
  await expect(card).toContainText('0/2 this week');

  // The day page shows progress, which follows the values entered.
  await page.goto('/');
  const dayGoals = page.getByRole('region', { name: 'Goals', exact: true });
  const row = dayGoals.getByRole('listitem', { name: 'Did exercise on 2 days a week' });
  await expect(row).toContainText('0/2 this week');
  await setToggle(page, 'Did exercise', 'yes');
  await waitForSaves(page);
  await expect(row).toContainText('1/2 this week');

  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([]);

  // The summary page has the overview with streaks.
  await page.goto('/summary');
  const overview = page.getByRole('region', { name: 'Goals', exact: true });
  const summaryRow = overview.getByRole('listitem', { name: 'Did exercise on 2 days a week' });
  await expect(summaryRow).toContainText('1/2 this week');
  await expect(summaryRow).toContainText('Current streak: 0 weeks · Longest: 0 weeks');

  // Edit to once a week: this week is now met.
  await page.goto('/settings');
  await card.getByRole('button', { name: 'Edit' }).click();
  await card.getByLabel('Days per week').fill('1');
  await card.getByRole('button', { name: 'Save goal' }).click();
  const edited = section.getByRole('listitem', { name: 'Did exercise on 1 day a week' });
  await expect(edited).toContainText('1/1 this week · Current streak: 1 week · Longest: 1 week');

  // Archive hides it from the day page; restore brings it back; delete asks first.
  await edited.getByRole('button', { name: 'Archive' }).click();
  await expect(section.getByRole('heading', { name: 'Archived goals' })).toBeVisible();
  await page.goto('/');
  await expect(toggle(page, 'Did exercise')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Goals', exact: true })).toHaveCount(0);
  await page.goto('/settings');
  await section.getByRole('listitem', { name: 'Did exercise on 1 day a week' }).getByRole('button', { name: 'Restore' }).click();
  await edited.getByRole('button', { name: 'Delete' }).click();
  await edited.getByRole('button', { name: 'Delete goal' }).click();
  await expect(section.getByText('No goals yet.')).toBeVisible();
});

test('a rating goal counts the days that reach the value', async ({ page, request }) => {
  const categories = (await (await request.get('/api/categories')).json()) as { id: number; name: string }[];
  const score = categories.find((c) => c.name === 'Day score')!.id;
  const res = await request.post('/api/goals', {
    data: { categoryId: score, condition: 'atLeast', threshold: 7, targetCount: 1, period: 'day' },
  });
  expect(res.status()).toBe(201);
  await page.goto('/');
  const row = page
    .getByRole('region', { name: 'Goals', exact: true })
    .getByRole('listitem', { name: 'Day score ≥ 7 every day' });
  await expect(row).toContainText('Not done today');
  await page.getByRole('region', { name: 'Day score', exact: true }).getByRole('radio', { name: '8' }).click();
  await waitForSaves(page);
  await expect(row).toContainText('Done today');
});
