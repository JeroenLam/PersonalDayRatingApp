import { expect, field, setToggle, test, toggle, waitForSaves } from './fixtures';

test('creates a category of each kind with a searched icon', async ({ page }) => {
  const external: string[] = [];
  page.on('request', (r) => {
    if (!r.url().startsWith('http://127.0.0.1')) external.push(r.url());
  });

  // Yes / No
  await page.goto('/settings');
  await page.getByRole('link', { name: 'Add category', exact: true }).click();
  await page.getByLabel('Name', { exact: true }).fill('Meditated');
  await page.getByText('Yes / No', { exact: true }).click();
  await page.getByLabel('Search icons').fill('meditation');
  await page.getByRole('button', { name: 'meditation', exact: true }).click();
  await expect(page.locator('.icon-picker-current code')).toHaveText('mdi-meditation');
  await page.getByRole('button', { name: 'Create' }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByRole('list', { name: 'Categories and groups' })).toContainText('Meditated');

  // Rating with a custom range
  await page.getByRole('link', { name: 'Add category', exact: true }).click();
  await page.getByLabel('Name', { exact: true }).fill('Energy');
  await page.getByLabel('Lowest').fill('0');
  await page.getByLabel('Highest').fill('5');
  await page.getByRole('button', { name: 'Create' }).click();
  await expect(page.getByRole('list', { name: 'Categories and groups' })).toContainText('Rating 0–5');

  // Text linked as a reflection
  await page.getByRole('link', { name: 'Add category', exact: true }).click();
  await page.getByLabel('Name', { exact: true }).fill('Wins');
  await page.getByText('Text', { exact: true }).click();
  await page.getByLabel('Example text').fill('e.g. shipped a feature');
  await page.getByRole('button', { name: 'Create' }).click();

  await page.goto('/');
  await expect(toggle(page, 'Meditated')).toBeVisible();
  await expect(field(page, 'Energy').getByRole('radio')).toHaveCount(6);
  await expect(field(page, 'Wins').getByRole('textbox')).toHaveAttribute('placeholder', 'e.g. shipped a feature');
  expect(external).toEqual([]);
});

test('rejects a duplicate name', async ({ page }) => {
  await page.goto('/settings/categories/new');
  await page.getByLabel('Name', { exact: true }).fill('day score');
  await page.getByRole('button', { name: 'Create' }).click();
  await expect(page.getByRole('alert')).toContainText('already exists');
});

test('reorders categories and keeps the order', async ({ page }) => {
  await page.goto('/settings');
  await page.getByRole('button', { name: 'Move Sleep score up' }).click();
  await expect(page.locator('.tree > li > .tree-row .category-name span').first()).toHaveText('Sleep score');
  await page.goto('/');
  await expect(page.locator('.field-title').first()).toHaveText('Sleep score');
});

test('moves an ungrouped category between the groups, and the day page follows', async ({ page }) => {
  await page.goto('/settings');
  const topLevel = page.locator('.tree > li > .tree-row .category-name span');
  await expect(topLevel).toHaveText(['Day score', 'Sleep score', 'Health', 'Work', 'Goals for tomorrow', 'Reflection']);
  // Day score goes below Sleep score, then below the Health group.
  await page.getByRole('button', { name: 'Move Day score down' }).click();
  await expect(topLevel.nth(1)).toHaveText('Day score');
  await page.getByRole('button', { name: 'Move Day score down' }).click();
  await expect(topLevel).toHaveText(['Sleep score', 'Health', 'Day score', 'Work', 'Goals for tomorrow', 'Reflection']);
  // And a group moves past an ungrouped category the same way.
  await page.getByRole('button', { name: 'Move Work up' }).click();
  await expect(topLevel).toHaveText(['Sleep score', 'Health', 'Work', 'Day score', 'Goals for tomorrow', 'Reflection']);

  await page.goto('/');
  const sections = page.locator('.fields > section > header h2');
  await expect(sections).toHaveText([
    'Sleep score',
    'Health',
    'Work',
    'Day score',
    'Goals for tomorrow',
    'Reflection Goals for tomorrow',
  ]);
});

test('archives and restores a category', async ({ page }) => {
  await page.goto('/settings');
  await page.getByRole('link', { name: /Was sick/ }).click();
  await page.getByRole('button', { name: 'Archive' }).click();
  await expect(page.getByRole('list', { name: 'Categories and groups' })).not.toContainText('Was sick');
  await page.goto('/');
  await expect(toggle(page, 'Was sick')).toHaveCount(0);

  await page.goto('/settings');
  await page.getByText('Archived (1)').click();
  await page.getByRole('list', { name: 'Archived categories' }).getByRole('link', { name: /Was sick/ }).click();
  await page.getByRole('button', { name: 'Restore' }).click();
  await expect(page.getByRole('list', { name: 'Categories and groups' })).toContainText('Was sick');
});

test('asks before deleting a category with values', async ({ page }) => {
  await page.goto('/');
  await setToggle(page, 'Ate healthy', 'yes');
  await waitForSaves(page);

  await page.goto('/settings');
  await page.getByRole('link', { name: /Ate healthy/ }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  const confirm = page.getByRole('alertdialog');
  await expect(confirm).toContainText('1 recorded value');
  await confirm.getByRole('button', { name: 'Cancel' }).click();
  await expect(confirm).toHaveCount(0);

  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByRole('list', { name: 'Categories and groups' })).not.toContainText('Ate healthy');
});

test('warns when a narrower range excludes recorded values', async ({ page }) => {
  await page.goto('/day/2026-02-01');
  await field(page, 'Day score').getByRole('radio', { name: '9' }).click();
  await waitForSaves(page);

  await page.goto('/settings');
  await page.getByRole('link', { name: /Day score/ }).click();
  await page.getByLabel('Highest').fill('5');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  const confirm = page.getByRole('alertdialog');
  await expect(confirm).toContainText('1 recorded value is outside 1–5');
  await confirm.getByRole('button', { name: 'Save anyway' }).click();
  await expect(page).toHaveURL(/\/settings$/);

  await page.goto('/day/2026-02-01');
  await expect(field(page, 'Day score')).toContainText('outside the current range');
});

test('manages groups and adds a category to a group from the day page', async ({ page }) => {
  await page.goto('/settings');
  await page.getByLabel('New group name').fill('Sleep');
  await page.getByRole('button', { name: 'Add group' }).click();
  await expect(page.getByRole('list', { name: 'Categories and groups' })).toContainText('Sleep');

  await page.getByRole('button', { name: 'Rename Work' }).click();
  await page.getByLabel('Group name', { exact: true }).fill('Job');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('list', { name: 'Categories and groups' })).toContainText('Job');
  // Tree view: the category hangs under its group, and groups are tinted unlike categories.
  await expect(page.getByRole('list', { name: 'Categories in Job' })).toContainText('Had work');
  await expect(page.getByRole('list', { name: 'Categories in Sleep' })).toContainText('No categories yet');
  const groupBg = await page.locator('.group-node').first().evaluate((el) => getComputedStyle(el).backgroundColor);
  const categoryBg = await page.locator('.category-node').first().evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(groupBg).not.toEqual(categoryBg);

  // "+" on the Sleep card opens the editor with the group and yes/no preselected.
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Sleep', exact: true })).toHaveCount(0); // empty groups are hidden
  await page.goto('/settings/categories/new?kind=boolean&group=' + (await groupId(page, 'Sleep')));
  await page.getByLabel('Name', { exact: true }).fill('Slept late');
  await page.getByRole('button', { name: 'Create' }).click();
  await page.goto('/');
  const sleep = page.getByRole('region', { name: 'Sleep', exact: true });
  await expect(sleep.getByRole('button', { name: 'Slept late: not recorded' })).toBeVisible();
  await sleep.getByRole('link', { name: 'Add to Sleep' }).click();
  await expect(page.getByLabel('Group', { exact: true })).toHaveValue(String(await groupId(page, 'Sleep')));

  await page.goto('/settings');
  await page.getByRole('button', { name: 'Delete Job' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete group' }).click();
  await expect(page.getByRole('list', { name: 'Categories and groups' })).not.toContainText('Job');
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Other', exact: true })).toContainText('Had work');
});

async function groupId(page: import('@playwright/test').Page, name: string): Promise<number> {
  const res = await page.request.get('/api/groups');
  const groups = (await res.json()) as { id: number; name: string }[];
  return groups.find((g) => g.name === name)!.id;
}
