import { expect, test } from './fixtures';

const layout = (page: import('@playwright/test').Page) =>
  page.evaluate(() => ({
    layout: document.documentElement.dataset.layout,
    zoom: Number(getComputedStyle(document.documentElement).zoom),
  }));

test('detects the device and lets this device choose layout and size', async ({ page }, testInfo) => {
  const phone = testInfo.project.name === 'phone';
  await page.goto('/settings');
  await expect(page.getByTestId('layout-status')).toContainText(phone ? 'looks like a phone' : 'a computer or tablet');
  expect(await layout(page)).toEqual(phone ? { layout: 'phone', zoom: 1.1 } : { layout: 'standard', zoom: 1 });

  // Force the phone layout at 130%: bottom bar, larger, and kept after a reload.
  await page.getByText('Phone', { exact: true }).click();
  await page.getByText('130%', { exact: true }).click();
  await expect(page.getByTestId('size-status')).toContainText('Now 130%');
  await page.reload();
  expect(await layout(page)).toEqual({ layout: 'phone', zoom: 1.3 });
  const nav = await page.getByRole('navigation', { name: 'Main' }).boundingBox();
  const viewport = page.viewportSize()!;
  expect(nav!.y + nav!.height).toBeGreaterThan(viewport.height - 4); // at the bottom, not a side rail

  // Back to automatic.
  await page.getByText('Automatic', { exact: true }).first().click();
  await page.locator('label', { hasText: 'Automatic' }).nth(1).click();
  await page.reload();
  expect(await layout(page)).toEqual(phone ? { layout: 'phone', zoom: 1.1 } : { layout: 'standard', zoom: 1 });
});
