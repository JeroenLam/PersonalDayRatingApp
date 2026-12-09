import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BackupStatus, ImportPreview } from '@shared/backup';
import { backupApi } from '../src/api/backup';
import { describeMerge, describePreview, describeResult, formatSize, parseJsonFile } from '../src/lib/backup';
import { BackupSection } from '../src/pages/settings/BackupSection';

const reload = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock('../src/state/categories', () => ({ useCategories: () => ({ reload }) }));

const preview = (over: Partial<ImportPreview> = {}): ImportPreview => ({
  formatVersion: 1,
  exportedAt: null,
  categories: 6,
  archivedCategories: 1,
  groups: 1,
  days: 3,
  values: 7,
  firstDate: '2026-01-31',
  lastDate: '2026-02-03',
  trackingStartDate: null,
  notes: [],
  merge: { newCategories: 0, newGroups: 0, newDays: 1, newValues: 2, conflicts: 0 },
  ...over,
});

const status: BackupStatus = { schedule: 'daily', keep: 14, lastBackupAt: null, directory: '/data/backups', backups: [] };

describe('import helpers', () => {
  it('parses JSON files, also with a byte order mark', () => {
    expect(parseJsonFile('﻿{"a":1}')).toEqual({ a: 1 });
    expect(() => parseJsonFile('date,score')).toThrow('not valid JSON');
  });

  it('describes the file, the merge and the result', () => {
    const lines = describePreview(preview());
    expect(lines[0]).toBe('6 categories (1 archived), 1 group');
    expect(lines[1]).toMatch(/^3 days with 7 values, from .*2026 to .*2026$/);
    expect(describePreview(preview({ days: 0, values: 0, archivedCategories: 0, groups: 2 }))).toEqual([
      '6 categories, 2 groups',
      'No recorded days',
    ]);
    expect(describeMerge(preview())).toBe('Adds 1 new day and 2 values.');
    expect(
      describeMerge(preview({ merge: { newCategories: 1, newGroups: 2, newDays: 0, newValues: 1, conflicts: 3 } })),
    ).toBe('Adds 1 new category, 2 new groups and 1 value.');
    expect(describeMerge(preview({ merge: { newCategories: 0, newGroups: 0, newDays: 0, newValues: 0, conflicts: 1 } }))).toBe(
      'Everything in the file is already in your diary.',
    );
    expect(
      describeResult({ mode: 'merge', categories: 0, groups: 0, days: 1, values: 2, keptExisting: 1, backup: null }),
    ).toBe('Added 0 categories, 0 groups, 1 day and 2 values. Kept your value where 1 value differed.');
    expect(
      describeResult({ mode: 'replace', categories: 1, groups: 0, days: 2, values: 3, keptExisting: 0, backup: 'x' }),
    ).toBe('Imported 1 category, 0 groups and 2 days with 3 values.');
    expect(formatSize(900)).toBe('900 B');
    expect(formatSize(20_480)).toBe('20 KB');
    expect(formatSize(3 * 1024 * 1024)).toBe('3.0 MB');
  });
});

describe('BackupSection', () => {
  afterEach(() => vi.restoreAllMocks());

  it('previews a chosen file and asks for confirmation before replacing everything', async () => {
    vi.spyOn(backupApi, 'status').mockResolvedValue(status);
    const previewImport = vi
      .spyOn(backupApi, 'previewImport')
      .mockResolvedValue(preview({ merge: { newCategories: 0, newGroups: 0, newDays: 0, newValues: 0, conflicts: 2 } }));
    const runImport = vi
      .spyOn(backupApi, 'runImport')
      .mockResolvedValue({ mode: 'replace', categories: 6, groups: 1, days: 3, values: 7, keptExisting: 0, backup: 'diary-b.db' });
    const user = userEvent.setup();
    render(<BackupSection />);
    expect(await screen.findByText('No backup made by the app yet.')).toBeInTheDocument();

    const file = new File(['{"format":"day-rater-diary","formatVersion":1}'], 'export.json', { type: 'application/json' });
    await user.upload(screen.getByLabelText('JSON export file'), file);
    expect(previewImport).toHaveBeenCalledWith({ format: 'day-rater-diary', formatVersion: 1 });
    const region = await screen.findByRole('region', { name: 'Import preview' });
    expect(region).toHaveTextContent('6 categories (1 archived), 1 group');
    expect(screen.getByRole('group', { name: '2 values differ from what you recorded' })).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Replace everything' }));
    expect(region).toHaveTextContent('A backup of the current data is made first');
    await user.click(screen.getByRole('button', { name: 'Replace everything' }));
    expect(runImport).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Replace everything' }));
    expect(runImport).toHaveBeenCalledWith(expect.anything(), 'replace', 'keep');
    expect(await screen.findByRole('status')).toHaveTextContent('saved as backup diary-b.db');
    expect(reload).toHaveBeenCalled();
  });

  it('shows the error for a file that is not JSON', async () => {
    vi.spyOn(backupApi, 'status').mockResolvedValue(status);
    const previewImport = vi.spyOn(backupApi, 'previewImport');
    const user = userEvent.setup({ applyAccept: false });
    render(<BackupSection />);
    await user.upload(screen.getByLabelText('JSON export file'), new File(['date,score'], 'export.csv'));
    expect(await screen.findByRole('alert')).toHaveTextContent('not valid JSON');
    expect(previewImport).not.toHaveBeenCalled();
  });

  it('backs up now and lists backups for download', async () => {
    vi.spyOn(backupApi, 'status').mockResolvedValue(status);
    vi.spyOn(backupApi, 'backUpNow').mockResolvedValue({
      file: { name: 'diary-2026-03-01-10-00-00.db', size: 40_960, createdAt: '2026-03-01T10:00:00.000Z' },
      status: {
        ...status,
        lastBackupAt: '2026-03-01T10:00:00.000Z',
        backups: [{ name: 'diary-2026-03-01-10-00-00.db', size: 40_960, createdAt: '2026-03-01T10:00:00.000Z' }],
      },
    });
    const setSettings = vi.spyOn(backupApi, 'setSettings').mockResolvedValue({ ...status, schedule: 'weekly' });
    const user = userEvent.setup();
    render(<BackupSection />);
    await user.click(await screen.findByRole('button', { name: /Back up now/ }));
    const link = await screen.findByRole('link', { name: 'diary-2026-03-01-10-00-00.db' });
    expect(link).toHaveAttribute('href', '/api/backups/diary-2026-03-01-10-00-00.db');
    expect(screen.getByTestId('last-backup')).toHaveTextContent('Last backup:');
    await user.selectOptions(screen.getByLabelText('Back up'), 'weekly');
    expect(setSettings).toHaveBeenCalledWith({ schedule: 'weekly' });
  });
});
