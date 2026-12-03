import { readFile } from 'node:fs/promises';
import { expect, test } from './fixtures';

test('downloads CSV and JSON exports from settings', async ({ page, request }) => {
  const categories = (await (await request.get('/api/categories')).json()) as { id: number; name: string }[];
  const id = (name: string) => categories.find((c) => c.name === name)!.id;
  await request.put(`/api/days/2026-01-02/values/${id('Day score')}`, { data: { value: 6 } });
  await request.put(`/api/days/2026-01-02/values/${id('Was sick')}`, { data: { value: true } });

  await page.goto('/settings');
  const [csv] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Export CSV' }).click()]);
  expect(csv.suggestedFilename()).toMatch(/^diary-export-\d{4}-\d{2}-\d{2}\.csv$/);
  const lines = (await readFile(await csv.path(), 'utf8')).replace(/^﻿/, '').trim().split('\r\n');
  const header = lines[0]!.split(',');
  const row = lines[1]!.split(',');
  expect(row[0]).toBe('2026-01-02');
  expect(row[header.indexOf('Day score')]).toBe('6');
  expect(row[header.indexOf('Was sick')]).toBe('yes');

  const [json] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Export JSON' }).click()]);
  const file = JSON.parse(await readFile(await json.path(), 'utf8'));
  expect(file.format).toBe('day-rater-diary');
  expect(file.days).toHaveLength(1);
});
