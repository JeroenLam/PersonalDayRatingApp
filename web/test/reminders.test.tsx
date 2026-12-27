import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NotificationSettings, Reminder } from '@shared/types';
import { api } from '../src/api/client';
import { deviceLabel, urlBase64ToUint8Array } from '../src/lib/push';
import { daysFor, frequencyOf, toggleDay } from '../src/lib/reminders';
import { RemindersSection } from '../src/pages/settings/RemindersSection';

const categories = vi.hoisted(() => ({ active: [] as { name: string; required: boolean }[] }));
vi.mock('../src/state/categories', () => ({ useCategories: () => categories }));

describe('required categories note', () => {
  afterEach(() => vi.restoreAllMocks());

  it('names the required categories, or explains the rule without any', async () => {
    vi.spyOn(api, 'notifications').mockResolvedValue({ publicKey: 'x', timeZone: 'UTC', devices: [], reminders: [] });
    categories.active = [
      { name: 'Mood', required: true },
      { name: 'Notes', required: false },
      { name: 'Sleep', required: true },
    ];
    const { unmount } = render(<RemindersSection />);
    expect(await screen.findByTestId('required-note')).toHaveTextContent('required categories have a value: Mood, Sleep');
    unmount();
    categories.active = [];
    render(<RemindersSection />);
    expect(await screen.findByTestId('required-note')).toHaveTextContent('No categories are required');
  });
});

describe('reminder helpers', () => {
  it('maps days to frequency presets and back', () => {
    expect(frequencyOf([0, 1, 2, 3, 4, 5, 6])).toBe('daily');
    expect(frequencyOf([0, 1, 2, 3, 4])).toBe('weekdays');
    expect(frequencyOf([5, 6])).toBe('weekend');
    expect(frequencyOf([0, 2])).toBe('custom');
    expect(daysFor('weekend', [0])).toEqual([5, 6]);
    expect(daysFor('custom', [0, 2])).toEqual([0, 2]);
  });

  it('toggles days but never leaves none', () => {
    expect(toggleDay([0, 2], 1)).toEqual([0, 1, 2]);
    expect(toggleDay([0, 2], 2)).toEqual([0]);
    expect(toggleDay([3], 3)).toEqual([3]);
  });

  it('decodes the VAPID key and names devices', () => {
    expect([...urlBase64ToUint8Array('AQID_-8')]).toEqual([1, 2, 3, 255, 239]);
    expect(deviceLabel('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36')).toBe(
      'Chrome on Android',
    );
    expect(deviceLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile/15E148 Safari/604.1')).toBe(
      'Safari on iOS',
    );
  });
});

const reminder = (over: Partial<Reminder> = {}): Reminder => ({
  id: 1,
  time: '20:00',
  days: [0, 1, 2, 3, 4, 5, 6],
  onlyIfNotFilled: true,
  message: null,
  enabled: true,
  createdAt: '',
  updatedAt: '',
  ...over,
});

describe('RemindersSection', () => {
  let settings: NotificationSettings;
  beforeEach(() => {
    settings = {
      publicKey: 'AQID',
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      reminders: [reminder()],
      devices: [],
    };
    vi.spyOn(api, 'notifications').mockImplementation(async () => structuredClone(settings));
    vi.spyOn(api, 'updateReminder').mockImplementation(async (id, change) => ({ ...reminder({ id }), ...change }) as Reminder);
  });
  afterEach(() => vi.restoreAllMocks());

  it('changes the frequency, including chosen days', async () => {
    render(<RemindersSection />);
    const card = await screen.findByRole('listitem', { name: 'Reminder at 20:00' });
    await userEvent.selectOptions(within(card).getByLabelText('Repeat'), 'Weekdays (Mon–Fri)');
    expect(api.updateReminder).toHaveBeenLastCalledWith(1, { days: [0, 1, 2, 3, 4] });

    await userEvent.selectOptions(within(card).getByLabelText('Repeat'), 'Chosen days');
    const saturday = within(card).getByRole('button', { name: 'Saturday' });
    expect(saturday).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(saturday);
    expect(api.updateReminder).toHaveBeenLastCalledWith(1, { days: [0, 1, 2, 3, 4, 5] });
  });

  it('saves time, message and switches', async () => {
    render(<RemindersSection />);
    const card = await screen.findByRole('listitem', { name: 'Reminder at 20:00' });
    const time = within(card).getByLabelText('Time');
    await userEvent.clear(time);
    await userEvent.type(time, '07:45');
    await userEvent.tab();
    expect(api.updateReminder).toHaveBeenCalledWith(1, { time: '07:45' });

    await userEvent.click(within(card).getByLabelText('Only if the day is not complete'));
    expect(api.updateReminder).toHaveBeenLastCalledWith(1, { onlyIfNotFilled: false });
    await userEvent.click(within(card).getByLabelText('On'));
    expect(api.updateReminder).toHaveBeenLastCalledWith(1, { enabled: false });

    await userEvent.type(within(card).getByLabelText('Message'), 'Diary time');
    await userEvent.tab();
    expect(api.updateReminder).toHaveBeenLastCalledWith(1, { message: 'Diary time' });
  });

  it('adds and deletes reminders, and stores the browser time zone', async () => {
    settings.timeZone = 'Pacific/Chatham';
    const tz = vi.spyOn(api, 'setTimeZone').mockResolvedValue({ timeZone: 'x' });
    vi.spyOn(api, 'createReminder').mockResolvedValue(reminder({ id: 2, time: '20:00' }));
    const del = vi.spyOn(api, 'deleteReminder').mockResolvedValue(undefined);
    render(<RemindersSection />);
    await screen.findByRole('listitem', { name: 'Reminder at 20:00' });
    expect(tz).toHaveBeenCalledWith(Intl.DateTimeFormat().resolvedOptions().timeZone);

    await userEvent.click(screen.getByRole('button', { name: /add reminder/i }));
    await waitFor(() => expect(screen.getAllByRole('listitem', { name: /Reminder at/ })).toHaveLength(2));
    await userEvent.click(screen.getAllByRole('button', { name: /delete reminder/i })[0]!);
    expect(del).toHaveBeenCalledWith(1);
    await waitFor(() => expect(screen.getAllByRole('listitem', { name: /Reminder at/ })).toHaveLength(1));
  });

  it('includes the goals of the day before, and inserts other fields', async () => {
    categories.active = [{ id: 1, name: 'Goals for tomorrow', kind: 'text', required: false } as never];
    render(<RemindersSection />);
    const card = await screen.findByRole('listitem', { name: 'Reminder at 20:00' });
    const toggle = within(card).getByLabelText('Include “Goals for tomorrow” from the day before');
    const snippet =
      "Good morning!\n{% if yesterday.Goals for tomorrow %}Yesterday's goals: {{ yesterday.Goals for tomorrow }}{% endif %}";

    await userEvent.click(toggle);
    expect(api.updateReminder).toHaveBeenLastCalledWith(1, { message: snippet });
    expect(toggle).toBeChecked();
    expect(within(card).getByLabelText('Message')).toHaveValue(snippet);
    await userEvent.click(toggle);
    expect(toggle).not.toBeChecked();
    expect(within(card).getByLabelText('Message')).toHaveValue('');

    await userEvent.selectOptions(within(card).getByLabelText('Insert a field'), 'today.Goals for tomorrow');
    expect(within(card).getByLabelText('Message')).toHaveValue('{{ today.Goals for tomorrow }}');
    categories.active = [];
  });

  it('keeps a broken message unsaved', async () => {
    render(<RemindersSection />);
    const card = await screen.findByRole('listitem', { name: 'Reminder at 20:00' });
    await userEvent.type(within(card).getByLabelText('Message'), '{{{{ oops');
    await userEvent.tab();
    expect(within(card).getByRole('alert')).toHaveTextContent('A tag is not closed');
    expect(api.updateReminder).not.toHaveBeenCalled();
  });

  it('explains when push needs HTTPS', async () => {
    render(<RemindersSection />);
    // jsdom is not a secure context.
    expect(await screen.findByText(/need the app to be opened over HTTPS/)).toBeInTheDocument();
  });
});
