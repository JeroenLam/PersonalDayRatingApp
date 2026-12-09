import { expect, setToggle, test, toggle, waitForSaves } from './fixtures';

test('required categories are marked, tracked on the day page and named in reminders', async ({ page }) => {
  // Mark Day score and Did exercise as required.
  for (const name of ['Day score', 'Did exercise']) {
    await page.goto('/settings');
    await page.getByRole('link', { name: new RegExp(name) }).click();
    await page.getByRole('checkbox', { name: 'Required' }).check();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page).toHaveURL(/\/settings$/);
  }
  const tree = page.getByRole('list', { name: 'Categories and groups' });
  await expect(tree.getByRole('link', { name: /Day score/ })).toContainText('required');
  await expect(page.getByTestId('required-note')).toContainText('Day score, Did exercise');

  await page.goto('/day/2026-03-10');
  const status = page.locator('.required-status');
  await expect(status).toHaveText('Still required: Day score, Did exercise');
  await expect(page.getByRole('region', { name: 'Day score (required)' })).toBeVisible();
  await expect(toggle(page, 'Did exercise')).toHaveAttribute('title', /\(required\)/);

  await page.getByRole('region', { name: 'Day score (required)' }).getByRole('radio', { name: '7' }).click();
  await expect(status).toHaveText('Still required: Did exercise');
  // "No" counts as filled in.
  await setToggle(page, 'Did exercise', 'no');
  await waitForSaves(page);
  await expect(status).toHaveText('All required categories are filled in.');

  await page.reload();
  await expect(page.locator('.required-status')).toHaveText('All required categories are filled in.');
});
