import { expect, field, test, waitForSaves } from './fixtures';

test('creates a category of each kind with a searched icon', async ({ page }) => {
  const external: string[] = [];
  page.on('request', (r) => {
    if (!r.url().startsWith('http://127.0.0.1')) external.push(r.url());
  });

  // Yes / No
  await page.goto('/settings');
  await page.getByRole('link', { name: 'Add' }).click();
  await page.getByLabel('Name').fill('Meditated');
  await page.getByText('Yes / No', { exact: true }).click();
  await page.getByLabel('Search icons').fill('meditation');
  await page.getByRole('button', { name: 'meditation', exact: true }).click();
  await expect(page.locator('.icon-picker-current code')).toHaveText('mdi-meditation');
  await page.getByRole('button', { name: 'Create' }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByRole('list', { name: 'Active categories' })).toContainText('Meditated');

  // Rating with a custom range
  await page.getByRole('link', { name: 'Add' }).click();
  await page.getByLabel('Name').fill('Energy');
  await page.getByLabel('Lowest').fill('0');
  await page.getByLabel('Highest').fill('5');
  await page.getByRole('button', { name: 'Create' }).click();
  await expect(page.getByRole('list', { name: 'Active categories' })).toContainText('Rating 0–5');

  // Text linked as a reflection
  await page.getByRole('link', { name: 'Add' }).click();
  await page.getByLabel('Name').fill('Wins');
  await page.getByText('Text', { exact: true }).click();
  await page.getByLabel('Example text').fill('e.g. shipped a feature');
  await page.getByRole('button', { name: 'Create' }).click();

  await page.goto('/');
  await expect(field(page, 'Meditated')).toBeVisible();
  await expect(field(page, 'Energy').getByRole('radio')).toHaveCount(6);
  await expect(field(page, 'Wins').getByRole('textbox')).toHaveAttribute('placeholder', 'e.g. shipped a feature');
  expect(external).toEqual([]);
});

test('rejects a duplicate name', async ({ page }) => {
  await page.goto('/settings/categories/new');
  await page.getByLabel('Name').fill('day score');
  await page.getByRole('button', { name: 'Create' }).click();
  await expect(page.getByRole('alert')).toContainText('already exists');
});

test('reorders categories and keeps the order', async ({ page }) => {
  await page.goto('/settings');
  await page.getByRole('button', { name: 'Move Sleep score up' }).click();
  await expect(page.getByRole('list', { name: 'Active categories' }).locator('.category-name span').first()).toHaveText(
    'Sleep score',
  );
  await page.goto('/');
  await expect(page.locator('.field-title').first()).toHaveText('Sleep score');
});

test('archives and restores a category', async ({ page }) => {
  await page.goto('/settings');
  await page.getByRole('link', { name: /Was sick/ }).click();
  await page.getByRole('button', { name: 'Archive' }).click();
  await expect(page.getByRole('list', { name: 'Active categories' })).not.toContainText('Was sick');
  await page.goto('/');
  await expect(field(page, 'Was sick')).toHaveCount(0);

  await page.goto('/settings');
  await page.getByText('Archived (1)').click();
  await page.getByRole('list', { name: 'Archived categories' }).getByRole('link', { name: /Was sick/ }).click();
  await page.getByRole('button', { name: 'Restore' }).click();
  await expect(page.getByRole('list', { name: 'Active categories' })).toContainText('Was sick');
});

test('asks before deleting a category with values', async ({ page }) => {
  await page.goto('/');
  await field(page, 'Ate healthy').getByRole('button', { name: 'Yes' }).click();
  await waitForSaves(page);

  await page.goto('/settings');
  await page.getByRole('link', { name: /Ate healthy/ }).click();
  await page.getByRole('button', { name: 'Delete' }).click();
  const confirm = page.getByRole('alertdialog');
  await expect(confirm).toContainText('1 recorded value');
  await confirm.getByRole('button', { name: 'Cancel' }).click();
  await expect(confirm).toHaveCount(0);

  await page.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByRole('list', { name: 'Active categories' })).not.toContainText('Ate healthy');
});

test('warns when a narrower range excludes recorded values', async ({ page }) => {
  await page.goto('/day/2026-02-01');
  await field(page, 'Day score').getByRole('radio', { name: '9' }).click();
  await waitForSaves(page);

  await page.goto('/settings');
  await page.getByRole('link', { name: /Day score/ }).click();
  await page.getByLabel('Highest').fill('5');
  await page.getByRole('button', { name: 'Save' }).click();
  const confirm = page.getByRole('alertdialog');
  await expect(confirm).toContainText('1 recorded value is outside 1–5');
  await confirm.getByRole('button', { name: 'Save anyway' }).click();
  await expect(page).toHaveURL(/\/settings$/);

  await page.goto('/day/2026-02-01');
  await expect(field(page, 'Day score')).toContainText('outside the current range');
});
