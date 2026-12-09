import { expect, field, test, waitForSaves } from './fixtures';

test('required categories are marked, tracked on the day page and named in reminders', async ({ page }) => {
  // Mark Day score and Goals for tomorrow as required.
  for (const name of ['Day score', 'Goals for tomorrow']) {
    await page.goto('/settings');
    await page.getByRole('link', { name: new RegExp(`^${name}`) }).click();
    await page.getByRole('checkbox', { name: 'Required' }).check();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page).toHaveURL(/\/settings$/);
  }
  // Yes/no properties are "no" unless marked yes, so they cannot be required.
  await page.getByRole('link', { name: /Did exercise/ }).click();
  await expect(page.getByRole('checkbox', { name: 'Full width' })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Required' })).toHaveCount(0);

  await page.goto('/settings');
  const tree = page.getByRole('list', { name: 'Categories and groups' });
  await expect(tree.getByRole('link', { name: /Day score/ })).toContainText('required');
  await expect(page.getByTestId('required-note')).toContainText('Day score, Goals for tomorrow');

  await page.goto('/day/2026-03-10');
  const status = page.locator('.required-status');
  await expect(status).toHaveText('Still required: Day score, Goals for tomorrow');
  const score = page.getByRole('region', { name: 'Day score (required)' });
  await score.getByRole('radio', { name: '7' }).click();
  await expect(status).toHaveText('Still required: Goals for tomorrow');

  const goals = field(page, 'Goals for tomorrow (required)').getByRole('textbox');
  await goals.fill('Walk');
  await goals.blur();
  await waitForSaves(page);
  await expect(status).toHaveText('All required categories are filled in.');

  await page.reload();
  await expect(page.locator('.required-status')).toHaveText('All required categories are filled in.');
});
