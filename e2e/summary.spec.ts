import { expect, setToggle, test, waitForSaves, field } from './fixtures';

/** Local date `offset` days from today, as YYYY-MM-DD. */
function day(offset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

test('lists missing days and removes them once filled in', async ({ page, request }) => {
  const categories = (await (await request.get('/api/categories')).json()) as { id: number; name: string }[];
  const score = categories.find((c) => c.name === 'Day score')!;
  // Entries 5 and 2 days ago: 4, 3 and 1 days ago are missing.
  await request.put(`/api/days/${day(-5)}/values/${score.id}`, { data: { value: 6 } });
  await request.put(`/api/days/${day(-2)}/values/${score.id}`, { data: { value: 8 } });

  await page.goto('/summary');
  await expect(page.getByText('2/5')).toBeVisible();
  const missing = page.getByRole('list', { name: 'Missing days' });
  await expect(missing.getByRole('link')).toHaveCount(3);

  await missing.getByRole('link').first().click();
  await expect(page).toHaveURL(new RegExp(`/day/${day(-1)}$`));
  await setToggle(page, 'Was sick', 'yes'); // any value fills the day
  await waitForSaves(page);

  await page.goto('/summary');
  await expect(page.getByText('3/5')).toBeVisible();
  await expect(page.getByRole('list', { name: 'Missing days' }).getByRole('link')).toHaveCount(2);
});

test('changes the tracking start date', async ({ page, request }) => {
  const categories = (await (await request.get('/api/categories')).json()) as { id: number; name: string }[];
  await request.put(`/api/days/${day(-1)}/values/${categories[0]!.id}`, { data: { value: 5 } });
  await page.goto('/summary');
  await expect(page.getByText('(your first entry)')).toBeVisible();
  await page.getByRole('button', { name: 'Change' }).click();
  await page.getByLabel('Tracking since').fill(day(-3));
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('1/3')).toBeVisible();
  await expect(page.getByText('(your first entry)')).toHaveCount(0);
});

test('highlights the calendar by the selected property', async ({ page }) => {
  // Use the 10th of last month so the day is in the past and the month is fixed.
  const now = new Date();
  const last = new Date(now.getFullYear(), now.getMonth() - 1, 10);
  const date = `${last.getFullYear()}-${String(last.getMonth() + 1).padStart(2, '0')}-10`;
  const month = date.slice(0, 7);

  await page.goto(`/day/${date}`);
  await field(page, 'Day score').getByRole('radio', { name: '9' }).click();
  await setToggle(page, 'Was sick', 'yes');
  await waitForSaves(page);

  await page.goto(`/summary?month=${month}`);
  await expect(page.getByRole('link', { name: /, filled in$/ })).toHaveCount(1);
  // Tracking starts on the 10th: the 9th is not counted, the 11th is missing.
  await expect(page.locator(`a[href="/day/${month}-09"]`)).toHaveAttribute('aria-label', /before tracking started$/);
  await expect(page.locator(`a[href="/day/${month}-11"]`)).toHaveAttribute('aria-label', /, missing$/);

  await page.getByLabel('Highlight').selectOption({ label: 'Was sick' });
  await expect(page.getByRole('link', { name: /, Was sick: yes$/ })).toHaveCount(1);
  await expect(page.getByRole('list', { name: 'Legend' })).toContainText('Not recorded');

  await page.getByLabel('Highlight').selectOption({ label: 'Day score' });
  const scored = page.getByRole('link', { name: /, Day score: 9$/ });
  await expect(scored).toHaveCount(1);
  await expect(page.getByLabel('Highlight').locator('option', { hasText: 'Goals for tomorrow' })).toHaveCount(0);

  await scored.click();
  await expect(page).toHaveURL(new RegExp(`/day/${date}$`));
});

test('shows a whole year in pixels and opens a day from it', async ({ page, request }) => {
  const categories = (await (await request.get('/api/categories')).json()) as { id: number; name: string }[];
  const score = categories.find((c) => c.name === 'Day score')!;
  // Two days in the previous year, so they are in the past whatever today is.
  const year = new Date().getFullYear() - 1;
  await request.put(`/api/days/${year}-03-10/values/${score.id}`, { data: { value: 9 } });
  await request.put(`/api/days/${year}-03-12/values/${score.id}`, { data: { value: 2 } });

  await page.goto(`/summary?month=${year}-03`);
  await page.getByText('Year', { exact: true }).click();
  await expect(page.getByRole('radio', { name: 'Year' })).toBeChecked();
  await expect(page.getByRole('heading', { name: String(year), exact: true })).toBeVisible();
  const grid = page.getByRole('table', { name: `Year in pixels ${year}` });
  const days = year % 4 === 0 ? 366 : 365;
  await expect(grid.getByRole('link')).toHaveCount(days);
  await expect(grid.getByRole('link', { name: /, filled in$/ })).toHaveCount(2);
  // Tracking starts on 10 March: earlier days are uncoloured, 11 March is missing.
  await expect(page.locator(`a[href="/day/${year}-03-09"]`)).toHaveAttribute('aria-label', /before tracking started$/);
  await expect(page.locator(`a[href="/day/${year}-03-11"]`)).toHaveAttribute('aria-label', /, missing$/);

  await page.getByLabel('Highlight').selectOption({ label: 'Day score' });
  await expect(grid.getByRole('link', { name: /, Day score: 9$/ })).toHaveCount(1);
  await expect(grid.getByRole('link', { name: /, Day score: 2$/ })).toHaveCount(1);
  await expect(page.getByRole('list', { name: 'Legend' })).toContainText('Not recorded');

  // Future days have no colour; the selected property is kept.
  await page.getByRole('button', { name: 'Next year' }).click();
  await page.getByRole('button', { name: 'Next year' }).click();
  await expect(page.getByRole('heading', { name: String(year + 2), exact: true })).toBeVisible();
  await expect(page.locator(`a[href="/day/${year + 2}-01-01"]`)).toHaveAttribute('aria-label', /, future$/);
  await expect(page.getByLabel('Highlight')).toHaveValue(String(score.id));
  await page.getByRole('button', { name: 'Previous year' }).click();
  await page.getByRole('button', { name: 'Previous year' }).click();

  const low = page.getByRole('table', { name: `Year in pixels ${year}` }).getByRole('link', { name: /, Day score: 2$/ });
  await low.click();
  await expect(page).toHaveURL(new RegExp(`/day/${year}-03-12$`));
});

test('shows history with filters and edits a past day', async ({ page, request }) => {
  const categories = (await (await request.get('/api/categories')).json()) as { id: number; name: string }[];
  const id = (name: string) => categories.find((c) => c.name === name)!.id;
  await request.put(`/api/days/2026-01-02/values/${id('Day score')}`, { data: { value: 4 } });
  await request.put(`/api/days/2026-01-03/values/${id('Was sick')}`, { data: { value: true } });
  await request.put(`/api/days/2026-01-03/values/${id('Goals for tomorrow')}`, { data: { value: 'Rest' } });

  await page.goto('/history');
  const items = page.locator('.history-day');
  await expect(items).toHaveCount(2);
  await expect(items.first()).toContainText('Rest');
  await expect(items.first()).toContainText('Was sick: yes');

  await page.getByLabel('Category').selectOption({ label: 'Day score' });
  await expect(items).toHaveCount(1);
  await expect(items.first()).toContainText('Day score4');

  await items.first().getByRole('link').first().click();
  await expect(page).toHaveURL(/\/day\/2026-01-02$/);
});
