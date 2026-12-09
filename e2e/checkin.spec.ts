import { expect, field, setToggle, test, toggle, waitForSaves } from './fixtures';

test('records a day and keeps the values after reload', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Today', { exact: true }).first()).toBeVisible();

  await field(page, 'Day score').getByRole('radio', { name: '7' }).click();
  // Yes/no properties are "no" until tapped; a second tap sets them back to no.
  await setToggle(page, 'Was sick', 'yes');
  await setToggle(page, 'Was sick', 'no');
  await setToggle(page, 'Worked from home', 'yes');
  await field(page, 'Goals for tomorrow').getByRole('textbox').fill('Walk at lunch\nCall mum');
  await field(page, 'Goals for tomorrow').getByRole('textbox').blur();
  await waitForSaves(page);
  await expect(field(page, 'Goals for tomorrow').getByRole('status')).toHaveText('Saved');

  await page.reload();
  await expect(field(page, 'Day score').getByRole('radio', { name: '7' })).toHaveAttribute('aria-checked', 'true');
  await expect(toggle(page, 'Was sick')).toHaveAccessibleName('Was sick: no');
  await expect(toggle(page, 'Worked from home')).toHaveAccessibleName('Worked from home: yes');
  await expect(toggle(page, 'Ate healthy')).toHaveAccessibleName('Ate healthy: no');
  await expect(toggle(page, 'Worked from home')).toHaveAttribute('aria-pressed', 'true');
  await expect(toggle(page, 'Ate healthy')).toHaveAttribute('aria-pressed', 'false');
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

test('collapses a group and remembers it', async ({ page }) => {
  await page.goto('/');
  const work = page.getByRole('region', { name: 'Work', exact: true });
  await setToggle(page, 'Had work', 'yes');
  await waitForSaves(page);
  await work.getByRole('button', { name: 'Collapse Work' }).click();
  await expect(toggle(page, 'Had work')).toBeHidden();
  await expect(work).toContainText('1 yes');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Expand Work' })).toBeVisible();
  await page.getByRole('button', { name: 'Expand Work' }).click();
  await expect(toggle(page, 'Had work')).toHaveAccessibleName('Had work: yes');
});
