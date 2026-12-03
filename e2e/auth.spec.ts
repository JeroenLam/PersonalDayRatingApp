import { E2E_PASSWORD } from '../playwright.config';
import { expect, test } from './fixtures';

test.describe('signed out', () => {
  test.use({ loggedIn: false });

  test('logs in with the password and stays logged in after a reload', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Day Rater Diary' })).toBeVisible();
    await page.getByLabel('Password', { exact: true }).fill('not-the-password');
    await page.getByRole('button', { name: 'Log in' }).click();
    await expect(page.getByRole('alert')).toHaveText('Wrong password');

    await page.getByLabel('Password', { exact: true }).fill(E2E_PASSWORD);
    await page.getByRole('button', { name: 'Log in' }).click();
    await expect(page.getByRole('region', { name: 'Day score', exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('region', { name: 'Day score', exact: true })).toBeVisible();
  });

  test('the API refuses data without a session', async ({ request }) => {
    const res = await request.get('/api/categories');
    expect(res.status()).toBe(401);
  });
});

test('logs out from settings', async ({ page }) => {
  await page.goto('/settings');
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page.getByLabel('Password', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Password', { exact: true })).toBeVisible();
});

test('changes the password and signs out other devices', async ({ page, browser, baseURL }) => {
  const other = await browser.newContext({ baseURL });
  const otherPage = await other.newPage();
  await otherPage.request.post('/api/auth/login', { data: { password: E2E_PASSWORD } });
  await otherPage.goto('/');
  await expect(otherPage.getByRole('region', { name: 'Day score', exact: true })).toBeVisible();

  await page.goto('/settings');
  const form = page.getByRole('form', { name: 'Change password' });
  await form.getByLabel('Current password').fill(E2E_PASSWORD);
  await form.getByLabel('New password', { exact: true }).fill('brand-new-pass');
  await form.getByLabel('Repeat new password').fill('brand-new-pass');
  await form.getByRole('button', { name: 'Change password' }).click();
  await expect(form.getByRole('status')).toContainText('Password changed');

  // This device stays signed in; the other one is sent to the login screen.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  await otherPage.reload();
  await expect(otherPage.getByLabel('Password', { exact: true })).toBeVisible();
  await otherPage.getByLabel('Password', { exact: true }).fill('brand-new-pass');
  await otherPage.getByRole('button', { name: 'Log in' }).click();
  await expect(otherPage.getByRole('region', { name: 'Day score', exact: true })).toBeVisible();
  await other.close();
});
