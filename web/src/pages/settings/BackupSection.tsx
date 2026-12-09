import { useEffect, useId, useRef, useState } from 'react';
import {
  BACKUP_KEEP_MAX,
  type BackupSchedule,
  type BackupStatus,
  type ImportConflict,
  type ImportMode,
  type ImportPreview,
} from '@shared/backup';
import { backupApi } from '../../api/backup';
import { Confirm } from '../../components/Confirm';
import { Icon } from '../../components/Icon';
import { describeMerge, describePreview, describeResult, formatSize, parseJsonFile } from '../../lib/backup';
import { useCategories } from '../../state/categories';

const message = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong');

/** Restore from a JSON export, and automatic backups of the database. */
export function BackupSection() {
  // Replacing makes a backup first: show it in the list.
  const [imports, setImports] = useState(0);
  return (
    <section className="settings-section" aria-labelledby="backup-heading">
      <h2 id="backup-heading">Import and backups</h2>
      <ImportCard onImported={() => setImports((n) => n + 1)} />
      <BackupsCard refresh={imports} />
    </section>
  );
}

function ImportCard({ onImported }: { onImported: () => void }) {
  const id = useId();
  const { reload } = useCategories();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<unknown>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [mode, setMode] = useState<ImportMode>('merge');
  const [onConflict, setOnConflict] = useState<ImportConflict>('keep');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const reset = () => {
    setFile(null);
    setPreview(null);
    setConfirming(false);
    if (inputRef.current) inputRef.current.value = '';
  };

  const choose = async (chosen: File | undefined) => {
    setError(null);
    setDone(null);
    setPreview(null);
    setConfirming(false);
    if (!chosen) return;
    setBusy(true);
    try {
      const parsed = parseJsonFile(await chosen.text());
      setPreview(await backupApi.previewImport(parsed));
      setFile(parsed);
      setMode('merge');
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  };

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await backupApi.runImport(file, mode, onConflict);
      reset();
      setDone(
        describeResult(result) + (result.backup ? ` Your previous data was saved as backup ${result.backup}.` : ''),
      );
      onImported();
      await reload();
    } catch (err) {
      setError(message(err));
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card export-card">
      <h3>Import from a JSON export</h3>
      <p className="muted">
        Restore a file made with <em>Export JSON</em>, from this diary or another one. You see what it contains before
        anything changes.
      </p>
      <div className="form-row">
        <label htmlFor={`${id}-file`}>JSON export file</label>
        <input
          ref={inputRef}
          id={`${id}-file`}
          className="input"
          type="file"
          accept="application/json,.json"
          disabled={busy}
          onChange={(e) => void choose(e.target.files?.[0])}
        />
      </div>
      {error && (
        <p className="banner error" role="alert">
          {error}
        </p>
      )}
      {done && (
        <p className="banner info" role="status">
          <Icon name="mdi-check-circle-outline" /> {done}
        </p>
      )}
      {preview && (
        <div className="export-card" role="region" aria-label="Import preview">
          <ul className="import-summary">
            {describePreview(preview).map((line) => (
              <li key={line}>{line}</li>
            ))}
            {preview.notes.map((note) => (
              <li key={note} className="muted">
                {note}
              </li>
            ))}
          </ul>
          <fieldset className="form-row">
            <legend>How to import</legend>
            <label className="checkbox-row">
              <input type="radio" name={`${id}-mode`} checked={mode === 'merge'} onChange={() => setMode('merge')} />
              Merge: add what is missing
            </label>
            <label className="checkbox-row">
              <input type="radio" name={`${id}-mode`} checked={mode === 'replace'} onChange={() => setMode('replace')} />
              Replace everything
            </label>
          </fieldset>
          {mode === 'merge' ? (
            <>
              <p>{describeMerge(preview)}</p>
              {preview.merge.conflicts > 0 && (
                <fieldset className="form-row">
                  <legend>
                    {preview.merge.conflicts === 1
                      ? '1 value differs from what you recorded'
                      : `${preview.merge.conflicts} values differ from what you recorded`}
                  </legend>
                  <label className="checkbox-row">
                    <input
                      type="radio"
                      name={`${id}-conflict`}
                      checked={onConflict === 'keep'}
                      onChange={() => setOnConflict('keep')}
                    />
                    Keep my current values
                  </label>
                  <label className="checkbox-row">
                    <input
                      type="radio"
                      name={`${id}-conflict`}
                      checked={onConflict === 'replace'}
                      onChange={() => setOnConflict('replace')}
                    />
                    Use the imported values
                  </label>
                </fieldset>
              )}
              <p className="muted small">
                Categories and groups are matched by name; your existing ones are not changed.
              </p>
            </>
          ) : (
            <p className="banner error">
              <Icon name="mdi-alert-outline" /> Replacing deletes all categories, groups and recorded days in this
              diary and puts the file&apos;s data in their place. A backup of the current data is made first. Your
              password, reminders and devices stay.
            </p>
          )}
          {confirming ? (
            <Confirm
              message={<p>Replace all diary data with this file?</p>}
              confirmLabel="Replace everything"
              danger
              busy={busy}
              onConfirm={() => void run()}
              onCancel={() => setConfirming(false)}
            />
          ) : (
            <div className="button-row">
              <button type="button" className="button subtle" onClick={reset} disabled={busy}>
                Cancel
              </button>
              <button
                type="button"
                className={mode === 'replace' ? 'button danger' : 'button'}
                disabled={busy}
                onClick={() => (mode === 'replace' ? setConfirming(true) : void run())}
              >
                <Icon name="mdi-import" /> {mode === 'replace' ? 'Replace everything' : 'Import'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const SCHEDULES: { value: BackupSchedule; label: string }[] = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'off', label: 'Off' },
];

function BackupsCard({ refresh }: { refresh: number }) {
  const id = useId();
  const [status, setStatus] = useState<BackupStatus | null>(null);
  const [keep, setKeep] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const show = (s: BackupStatus) => {
    setStatus(s);
    setKeep(String(s.keep));
  };

  useEffect(() => {
    backupApi.status().then(show, (err) => setError(message(err)));
  }, [refresh]);

  const act = async (fn: () => Promise<BackupStatus>) => {
    setBusy(true);
    setError(null);
    try {
      show(await fn());
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  };

  const saveKeep = () => {
    const n = Number(keep);
    if (!status || n === status.keep) return;
    if (!Number.isInteger(n) || n < 1 || n > BACKUP_KEEP_MAX) {
      setError(`Keep between 1 and ${BACKUP_KEEP_MAX} backups.`);
      return;
    }
    void act(() => backupApi.setSettings({ keep: n }));
  };

  return (
    <div className="card export-card">
      <h3>Automatic backups</h3>
      {error && (
        <p className="banner error" role="alert">
          {error}
        </p>
      )}
      {status && (
        <>
          <p data-testid="last-backup">
            {status.lastBackupAt
              ? `Last backup: ${new Date(status.lastBackupAt).toLocaleString()}`
              : 'No backup made by the app yet.'}
          </p>
          <div className="range-row">
            <div className="form-row">
              <label htmlFor={`${id}-schedule`}>Back up</label>
              <select
                id={`${id}-schedule`}
                className="input"
                value={status.schedule}
                disabled={busy}
                onChange={(e) => void act(() => backupApi.setSettings({ schedule: e.target.value as BackupSchedule }))}
              >
                {SCHEDULES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-row">
              <label htmlFor={`${id}-keep`}>Backups to keep</label>
              <input
                id={`${id}-keep`}
                className="input"
                type="number"
                inputMode="numeric"
                min={1}
                max={BACKUP_KEEP_MAX}
                value={keep}
                disabled={busy}
                onChange={(e) => setKeep(e.target.value)}
                onBlur={saveKeep}
                onKeyDown={(e) => e.key === 'Enter' && saveKeep()}
              />
            </div>
          </div>
          <div className="button-row">
            <button
              type="button"
              className="button subtle"
              disabled={busy}
              onClick={() => void act(async () => (await backupApi.backUpNow()).status)}
            >
              <Icon name="mdi-database-export-outline" /> Back up now
            </button>
          </div>
          {status.backups.length > 0 && (
            <ul className="backup-list" aria-label="Backups to download">
              {status.backups.map((b) => (
                <li key={b.name}>
                  <a href={backupApi.downloadUrl(b.name)} download>
                    <Icon name="mdi-download" /> {b.name}
                  </a>{' '}
                  <span className="muted small">
                    {new Date(b.createdAt).toLocaleString()} · {formatSize(b.size)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="muted small">
            A backup is a copy of the whole database in <code>{status.directory}</code>, including the password as it
            was then. Older ones are deleted. To restore one, see the README.
          </p>
        </>
      )}
    </div>
  );
}
