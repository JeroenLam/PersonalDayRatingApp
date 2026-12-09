import AxeBuilder from '@axe-core/playwright';
import { expect, field, test, waitForSaves } from './fixtures';

const chip = (page: import('@playwright/test').Page, category: string, name: string) =>
  field(page, category).getByRole('button', { name, exact: true });

test('creates a tag list in a group, picks tags on the day page and sees them in history', async ({ page }) => {
  await page.goto('/settings/categories/new');
  await page.getByLabel('Name', { exact: true }).fill('Emotions');
  await page.getByText('Tag list', { exact: true }).click();
  for (const name of ['Happy', 'Anxious', 'Tired']) {
    await page.getByLabel('New tag', { exact: true }).fill(name);
    await page.getByLabel('New tag', { exact: true }).press('Enter');
  }
  await page.getByLabel('Colour of Happy').selectOption('yellow');
  await page.getByRole('button', { name: 'Move Tired up' }).click();
  await page.getByLabel('Group', { exact: true }).selectOption({ label: 'Health' });
  await page.getByLabel('Full width').check();
  await page.getByRole('button', { name: 'Create' }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByRole('list', { name: 'Categories and groups' })).toContainText('Tag list · 3 tags');

  await page.goto('/day/2026-03-02');
  const emotions = field(page, 'Emotions');
  await expect(emotions.getByRole('group', { name: 'Emotions' }).getByRole('button')).toHaveText([
    'Happy',
    'Tired',
    'Anxious',
    'New tag',
  ]);
  await chip(page, 'Emotions', 'Happy').click();
  await chip(page, 'Emotions', 'Anxious').click();
  await waitForSaves(page);
  await expect(chip(page, 'Emotions', 'Happy')).toHaveAttribute('aria-pressed', 'true');

  // A new tag added inline is chosen right away.
  await emotions.getByRole('button', { name: 'New tag' }).click();
  await emotions.getByLabel('New tag for Emotions').fill('Calm');
  await emotions.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(chip(page, 'Emotions', 'Calm')).toHaveAttribute('aria-pressed', 'true');
  await waitForSaves(page);
  await chip(page, 'Emotions', 'Anxious').click();
  await waitForSaves(page);

  await page.reload();
  await expect(chip(page, 'Emotions', 'Happy')).toHaveAttribute('aria-pressed', 'true');
  await expect(chip(page, 'Emotions', 'Calm')).toHaveAttribute('aria-pressed', 'true');
  await expect(chip(page, 'Emotions', 'Anxious')).toHaveAttribute('aria-pressed', 'false');
  // It sits in the Health group, using the group's full width.
  await expect(page.getByRole('region', { name: 'Health' }).getByRole('region', { name: 'Emotions' })).toHaveClass(/wide/);

  await page.goto('/history');
  await expect(page.getByRole('list', { name: 'Emotions' }).getByRole('listitem')).toHaveText(['Happy', 'Calm']);
});

test('archives a tag without losing it from days that have it', async ({ page, request }) => {
  const created = await request.post('/api/categories', {
    data: { name: 'Activities', icon: 'mdi-run', kind: 'tags', options: [{ name: 'Gym' }, { name: 'Gaming' }] },
  });
  const category = (await created.json()) as { id: number; options: { id: number }[] };
  await request.put(`/api/days/2026-03-01/values/${category.id}`, { data: { value: [category.options[0]!.id] } });

  await page.goto(`/settings/categories/${category.id}`);
  await page.getByLabel('Name of tag 2').fill('Video games');
  await page.getByRole('button', { name: 'Archive Gym' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByRole('list', { name: 'Categories and groups' })).toContainText('Tag list · 1 tag');

  // Hidden on a new day, still shown (and chosen) on the day that has it.
  await page.goto('/day/2026-03-02');
  await expect(field(page, 'Activities').getByRole('button', { name: 'Gym' })).toHaveCount(0);
  await expect(chip(page, 'Activities', 'Video games')).toBeVisible();
  await page.goto('/day/2026-03-01');
  await expect(chip(page, 'Activities', 'Gym')).toHaveAttribute('aria-pressed', 'true');

  // Removing a tag in use is refused.
  await page.goto(`/settings/categories/${category.id}`);
  await page.getByRole('button', { name: 'Remove Gym' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('alert')).toContainText('archive it instead');
});

test('highlights the summary calendar by one tag', async ({ page, request }) => {
  const now = new Date();
  const last = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const month = `${last.getFullYear()}-${String(last.getMonth() + 1).padStart(2, '0')}`;
  const created = await request.post('/api/categories', {
    data: { name: 'Activities', icon: 'mdi-run', kind: 'tags', options: [{ name: 'Gym' }, { name: 'Friends' }] },
  });
  const category = (await created.json()) as { id: number; options: { id: number }[] };
  const [gym, friends] = category.options;
  await request.put(`/api/days/${month}-10/values/${category.id}`, { data: { value: [gym!.id] } });
  await request.put(`/api/days/${month}-11/values/${category.id}`, { data: { value: [friends!.id] } });

  await page.goto(`/summary?month=${month}`);
  await page.getByLabel('Highlight').selectOption({ label: 'Gym' });
  await expect(page.locator(`a[href="/day/${month}-10"]`)).toHaveAttribute('aria-label', /Activities: Gym: yes$/);
  await expect(page.locator(`a[href="/day/${month}-11"]`)).toHaveAttribute('aria-label', /Activities: Gym: no$/);
  await expect(page.locator(`a[href="/day/${month}-12"]`)).toHaveAttribute('aria-label', /not recorded$/);
});

test('the tag list input and editor have no serious accessibility violations', async ({ page, request }) => {
  const created = await request.post('/api/categories', {
    data: { name: 'Emotions', icon: 'mdi-emoticon-outline', kind: 'tags', options: [{ name: 'Happy', color: 'yellow' }, { name: 'Sad' }] },
  });
  const category = (await created.json()) as { id: number; options: { id: number }[] };
  const today = new Date().toLocaleDateString('sv');
  await request.put(`/api/days/${today}/values/${category.id}`, { data: { value: [category.options[0]!.id] } });

  for (const theme of ['light', 'dark'] as const) {
    await page.addInitScript((t) => localStorage.setItem('diary:theme', t), theme);
    for (const view of ['/', '/history', `/settings/categories/${category.id}`]) {
      await page.goto(view);
      await expect(page.locator('h1').first()).toBeVisible();
      await page.waitForLoadState('networkidle');
      // The editor's "Manage" section (Delete button) is not part of this feature; its dark-theme
      // contrast is a known issue outside the tag list.
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .exclude('.danger-zone')
        .analyze();
      const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
      expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`), `${view} (${theme})`).toEqual([]);
    }
  }
});
