import { expect, test } from './fixtures';

test('configures daily reminders in settings', async ({ page, request }) => {
  await page.goto('/settings');
  const section = page.getByRole('region', { name: 'Reminders' });
  await expect(section.getByText('No reminders yet.')).toBeVisible();
  // localhost is a secure context, so this browser can subscribe.
  await expect(section.getByRole('button', { name: 'Turn on notifications' })).toBeVisible();

  await section.getByRole('button', { name: 'Add reminder' }).click();
  await expect(section.getByRole('listitem', { name: 'Reminder at 20:00' })).toBeVisible();
  // The card's name follows its time, so match any reminder (there is one).
  const card = section.getByRole('listitem', { name: /^Reminder at / });
  await expect(card.getByLabel('Only if the day is not complete')).toBeChecked();

  await card.getByLabel('Time').fill('07:30');
  await card.getByLabel('Time').blur();
  await expect(section.getByRole('listitem', { name: 'Reminder at 07:30' })).toBeVisible();
  await card.getByLabel('Repeat').selectOption({ label: 'Chosen days' });
  await card.getByRole('button', { name: 'Sunday' }).click();
  await card.getByRole('button', { name: 'Monday' }).click();
  await card.getByLabel('Message').fill('Morning diary');
  await card.getByLabel('Message').blur();

  await expect
    .poll(async () => (await (await request.get('/api/notifications')).json()).reminders[0])
    .toMatchObject({ time: '07:30', days: [1, 2, 3, 4, 5], message: 'Morning diary', onlyIfNotFilled: true });

  const goals = card.getByLabel('Include “Goals for tomorrow” from the day before');
  await goals.check();
  await expect(card.getByLabel('Message')).toHaveValue(/^Morning diary\n\{% if yesterday\.Goals for tomorrow %\}/);
  await goals.uncheck();
  await expect(card.getByLabel('Message')).toHaveValue('Morning diary');

  await page.reload();
  const saved = page.getByRole('listitem', { name: 'Reminder at 07:30' });
  await expect(saved.getByLabel('Repeat')).toHaveValue('custom');
  await expect(saved.getByRole('button', { name: 'Monday' })).toHaveAttribute('aria-pressed', 'false');
  await expect(saved.getByLabel('Message')).toHaveValue('Morning diary');

  await saved.getByRole('button', { name: 'Delete reminder' }).click();
  await expect(section.getByText('No reminders yet.')).toBeVisible();
});
