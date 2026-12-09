import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import type { APIRequestContext, Page } from '@playwright/test';
import { expect, test } from './fixtures';

async function categoryIds(request: APIRequestContext) {
  const categories = (await (await request.get('/api/categories')).json()) as { id: number; name: string }[];
  return (name: string) => categories.find((c) => c.name === name)!.id;
}

/** Choose a file in the import card; `file` is the parsed JSON. */
async function chooseFile(page: Page, file: unknown) {
  await page.getByLabel('JSON export file').setInputFiles({
    name: 'diary-export.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(file)),
  });
  return page.getByRole('region', { name: 'Import preview' });
}

const withoutTime = ({ exportedAt: _, ...rest }: Record<string, unknown>) => rest;

test('restores a JSON export, replacing everything', async ({ page, request }) => {
  const id = await categoryIds(request);
  await request.put(`/api/days/2026-01-02/values/${id('Day score')}`, { data: { value: 6 } });
  await request.put(`/api/days/2026-01-03/values/${id('Was sick')}`, { data: { value: true } });
  const exported = await (await request.get('/api/export.json')).json();

  // Change the diary after the export: these changes are undone by the import.
  await request.put(`/api/days/2026-01-02/values/${id('Day score')}`, { data: { value: 2 } });
  await request.post('/api/categories', { data: { name: 'Coffee', icon: 'mdi-coffee', kind: 'boolean' } });

  await page.goto('/settings');
  const preview = await chooseFile(page, exported);
  await expect(preview).toContainText('2 days with 2 values');
  await expect(preview).toContainText('10 categories, 2 groups');
  expect((await new AxeBuilder({ page }).include('.settings-page').analyze()).violations).toEqual([]);

  await preview.getByRole('radio', { name: 'Replace everything' }).check();
  await expect(preview).toContainText('A backup of the current data is made first');
  await preview.getByRole('button', { name: 'Replace everything' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Replace everything' }).click();
  const done = page.getByRole('status').filter({ hasText: 'Imported' });
  await expect(done).toContainText('2 days with 2 values');
  const backup = (await done.textContent())!.match(/diary-[\d-]+-before-import\.db/)![0];
  await expect(preview).toHaveCount(0);

  const after = await (await request.get('/api/export.json')).json();
  expect(withoutTime(after)).toEqual(withoutTime(exported));
  // The backup made before the import is listed for download.
  await expect(page.getByRole('link', { name: backup, exact: true })).toBeVisible();
});

test('merges an export, taking the imported values on conflict', async ({ page, request }) => {
  const id = await categoryIds(request);
  await request.put(`/api/days/2026-01-02/values/${id('Day score')}`, { data: { value: 6 } });
  await request.put(`/api/days/2026-01-05/values/${id('Day score')}`, { data: { value: 8 } });
  const exported = await (await request.get('/api/export.json')).json();
  await request.put(`/api/days/2026-01-02/values/${id('Day score')}`, { data: { value: 3 } });
  await request.put(`/api/days/2026-01-05/values/${id('Day score')}`, { data: { value: null } });

  await page.goto('/settings');
  const preview = await chooseFile(page, exported);
  await expect(preview).toContainText('Adds 1 new day and 1 value.');
  await preview.getByRole('radio', { name: 'Use the imported values' }).check();
  await preview.getByRole('button', { name: 'Import' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Added' })).toContainText('1 day and 2 values');

  const day = async (date: string) => (await (await request.get(`/api/days/${date}`)).json()).values[id('Day score')];
  expect(await day('2026-01-02')).toBe(6);
  expect(await day('2026-01-05')).toBe(8);
});

test('rejects a file that is not an export', async ({ page }) => {
  await page.goto('/settings');
  await chooseFile(page, { hello: 'world' });
  await expect(page.getByRole('alert')).toContainText('not a Day Rater Diary export');
  await expect(page.getByRole('region', { name: 'Import preview' })).toHaveCount(0);
});

test('makes a backup on request and downloads it', async ({ page }) => {
  await page.goto('/settings');
  await page.getByRole('button', { name: 'Back up now' }).click();
  await expect(page.getByTestId('last-backup')).toContainText('Last backup:');
  const link = page.getByRole('link', { name: /^diary-[\d-]+\.db$/ }).first();
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toMatch(/^diary-[\d-]+\.db$/);
  expect((await readFile(await download.path())).subarray(0, 15).toString()).toBe('SQLite format 3');

  await page.getByLabel('Back up', { exact: true }).selectOption('weekly');
  await page.reload();
  await expect(page.getByLabel('Back up', { exact: true })).toHaveValue('weekly');
});
