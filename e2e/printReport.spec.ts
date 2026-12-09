import { addDays, localDate } from '../shared/src/dates';
import { expect, test } from './fixtures';

test('renders a printable report with chosen categories and prints it to PDF', async ({ page, request }) => {
  const categories = (await (await request.get('/api/categories')).json()) as { id: number; name: string }[];
  const id = (name: string) => categories.find((c) => c.name === name)!.id;
  const today = localDate();
  const put = (offset: number, name: string, value: unknown) =>
    request.put(`/api/days/${addDays(today, offset)}/values/${id(name)}`, { data: { value } });
  await put(0, 'Day score', 8);
  await put(-1, 'Day score', 6);
  await put(-1, 'Was sick', true);
  await put(-2, 'Sleep score', 5);
  await put(-2, 'Reflection', 'A quiet walk by the river');

  await page.goto('/settings');
  await page.getByRole('link', { name: 'Printable report' }).click();
  await expect(page).toHaveURL(/\/print/);
  await expect(page.getByRole('heading', { name: 'Printable report', level: 1 })).toBeVisible();

  const report = page.getByRole('article', { name: 'Diary report' });
  await expect(report.getByText('Days with entries: 3 of 30')).toBeVisible();
  const dayScore = report.getByRole('row', { name: /^Day score/ });
  await expect(dayScore.getByRole('cell').first()).toHaveText('7');
  await expect(report.getByRole('img', { name: /Day score: 2 values/ })).toBeVisible();
  await expect(report.getByRole('row', { name: /^Was sick 1 2 33%/ })).toBeVisible();
  // Text entries are left out until chosen.
  await expect(report.getByText('A quiet walk by the river')).toHaveCount(0);

  // The choices live in the URL, which updates in a transition: click, then wait.
  const toggle = async (name: string, checked: boolean) => {
    await page.getByRole('checkbox', { name }).click();
    await expect(page.getByRole('checkbox', { name })).toBeChecked({ checked });
  };
  await toggle('Sleep score', false);
  await expect(page).toHaveURL(/hide=/);
  await expect(report.getByRole('row', { name: /^Sleep score/ })).toHaveCount(0);

  await toggle('Include text entries', true);
  await expect(report.getByRole('heading', { name: 'Text entries' })).toBeVisible();
  await expect(report.getByText('A quiet walk by the river')).toBeVisible();
  await toggle('Reflection', false);
  await expect(report.getByText('A quiet walk by the river')).toHaveCount(0);
  await toggle('Reflection', true);

  await page.getByText('Custom', { exact: true }).click();
  await page.getByLabel('From', { exact: true }).fill(addDays(today, -1));
  await expect(report.getByText('Days with entries: 2 of 2')).toBeVisible();
  await expect(report.getByText('A quiet walk by the river')).toHaveCount(0);

  // The settings survive a reload.
  await page.reload();
  await expect(page.getByRole('checkbox', { name: 'Sleep score' })).not.toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Include text entries' })).toBeChecked();
  await expect(report.getByText('Days with entries: 2 of 2')).toBeVisible();

  // Print layout: only the report, no navigation or controls.
  await page.emulateMedia({ media: 'print' });
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Printable report' })).toBeHidden();
  await expect(report).toBeVisible();
  for (const format of ['A4', 'Letter']) {
    const pdf = await page.pdf({ format });
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pdf.length).toBeGreaterThan(1000);
  }
});

test('is reachable from the trends page', async ({ page }) => {
  await page.goto('/trends');
  await page.getByRole('link', { name: 'Printable report' }).click();
  await expect(page).toHaveURL(/\/print$/);
  await expect(page.getByRole('button', { name: 'Print / save as PDF' })).toBeEnabled();
});
