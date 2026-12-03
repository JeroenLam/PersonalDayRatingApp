import { expect, field, test, waitForSaves } from './fixtures';

test('records a day and keeps the values after reload', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Today', { exact: true }).first()).toBeVisible();

  await field(page, 'Day score').getByRole('radio', { name: '7' }).click();
  await field(page, 'Was sick').getByRole('button', { name: 'No' }).click();
  await field(page, 'Worked from home').getByRole('button', { name: 'Yes' }).click();
  await field(page, 'Goals for tomorrow').getByRole('textbox').fill('Walk at lunch\nCall mum');
  await field(page, 'Goals for tomorrow').getByRole('textbox').blur();
  await waitForSaves(page);
  await expect(field(page, 'Goals for tomorrow').getByRole('status')).toHaveText('Saved');

  await page.reload();
  await expect(field(page, 'Day score').getByRole('radio', { name: '7' })).toHaveAttribute('aria-checked', 'true');
  await expect(field(page, 'Was sick').getByRole('button', { name: 'No' })).toHaveAttribute('aria-pressed', 'true');
  await expect(field(page, 'Was sick').getByRole('button', { name: 'Yes' })).toHaveAttribute('aria-pressed', 'false');
  await expect(field(page, 'Worked from home').getByRole('button', { name: 'Yes' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(field(page, 'Ate healthy')).toContainText('Not recorded');
  await expect(field(page, 'Goals for tomorrow').getByRole('textbox')).toHaveValue('Walk at lunch\nCall mum');
});

test('shows yesterday’s goals in the next day’s reflection', async ({ page }) => {
  await page.goto('/');
  await field(page, 'Goals for tomorrow').getByRole('textbox').fill('Finish the report');
  await field(page, 'Goals for tomorrow').getByRole('textbox').blur();
  await waitForSaves(page);

  await page.getByRole('link', { name: 'Next day' }).click();
  await expect(page.getByText('Tomorrow', { exact: true })).toBeVisible();
  const reflection = field(page, 'Reflection Goals for tomorrow');
  await expect(reflection).toContainText('Finish the report');
  await reflection.getByRole('textbox').fill('Done, felt good');
  await reflection.getByRole('textbox').blur();
  await waitForSaves(page);
  await expect(reflection.getByRole('status')).toHaveText('Saved');
});

test('clears a rating by pressing it again', async ({ page }) => {
  await page.goto('/');
  const score = field(page, 'Sleep score');
  await score.getByRole('radio', { name: '4' }).click();
  await waitForSaves(page);
  await score.getByRole('radio', { name: '4' }).click();
  await waitForSaves(page);
  await page.reload();
  await expect(field(page, 'Sleep score').getByRole('radio', { checked: true })).toHaveCount(0);
});

test('fills in a past day', async ({ page }) => {
  await page.goto('/day/2026-01-15');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('2026');
  await field(page, 'Day score').getByRole('radio', { name: '3' }).click();
  await waitForSaves(page);
  await page.getByRole('link', { name: 'Previous day' }).click();
  await expect(page).toHaveURL(/\/day\/2026-01-14$/);
  await page.getByRole('link', { name: 'Next day' }).click();
  await expect(field(page, 'Day score').getByRole('radio', { name: '3' })).toHaveAttribute('aria-checked', 'true');
});
