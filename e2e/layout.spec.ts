import { expect, field, test, waitForSaves } from './fixtures';

test('a rating can use a slider instead of buttons', async ({ page }) => {
  await page.goto('/settings');
  await page.getByRole('link', { name: /Sleep score/ }).click();
  await page.getByText('Slider', { exact: true }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('list', { name: 'Categories not in a group' })).toContainText('Rating 1–10 · slider');

  await page.goto('/day/2026-03-02');
  const sleep = field(page, 'Sleep score');
  await expect(sleep.getByRole('radio')).toHaveCount(0);
  const slider = sleep.getByRole('slider');
  await slider.focus();
  await page.keyboard.press('ArrowRight'); // from the middle (6) when nothing is recorded yet
  await waitForSaves(page);
  await expect(sleep.locator('.rating-readout')).toHaveText('7');

  await page.reload();
  await expect(field(page, 'Sleep score').getByRole('slider')).toHaveValue('7');
  // Back to buttons keeps the value.
  await page.goto('/settings');
  await page.getByRole('link', { name: /Sleep score/ }).click();
  await page.getByText('Buttons', { exact: true }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.goto('/day/2026-03-02');
  await expect(field(page, 'Sleep score').getByRole('radio', { name: '7' })).toHaveAttribute('aria-checked', 'true');
});

test('categories and groups can be full or half width', async ({ page }, testInfo) => {
  // Day score becomes full width; Reflection (text, full by default) becomes half.
  await page.goto('/settings');
  await page.getByRole('link', { name: /Day score/ }).click();
  await page.getByRole('checkbox', { name: 'Full width' }).check();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('link', { name: /Reflection/ }).click();
  await expect(page.getByRole('checkbox', { name: 'Full width' })).toBeChecked();
  await page.getByRole('checkbox', { name: 'Full width' }).uncheck();
  await page.getByRole('button', { name: 'Save', exact: true }).click();

  // The Work group becomes full width.
  const toggle = page.getByRole('button', { name: 'Full width: Work' });
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('list', { name: 'Categories and groups' })).toContainText('Group · 3 categories · full width');

  await page.goto('/');
  const fields = await page.locator('.fields').boundingBox();
  const width = async (name: string) => (await page.getByRole('region', { name, exact: true }).boundingBox())!.width;
  if (testInfo.project.name === 'desktop') {
    // Two columns: full-width items span the row, half-width ones take about half.
    expect(await width('Day score')).toBeCloseTo(fields!.width, -1);
    expect(await width('Work')).toBeCloseTo(fields!.width, -1);
    expect(await width('Sleep score')).toBeLessThan(fields!.width * 0.6);
    expect(await width('Reflection Goals for tomorrow')).toBeLessThan(fields!.width * 0.6);
    expect(await width('Health')).toBeLessThan(fields!.width * 0.6);
  } else {
    // Phones have one column, so everything uses the full width.
    expect(await width('Sleep score')).toBeCloseTo(fields!.width, -1);
  }
});
