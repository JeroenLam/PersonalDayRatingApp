import { useState, type FormEvent } from 'react';
import { PASSWORD_MIN } from '@shared/fields';
import { api, ApiError } from '../api/client';
import { Icon } from '../components/Icon';

interface Props {
  /** When known (just logged in), the current password is not asked again. */
  knownCurrent?: string;
  submitLabel?: string;
  onChanged: () => void;
}

/** Current, new and repeated password, with validation that mirrors the server. */
export function PasswordChangeForm({ knownCurrent, submitLabel = 'Change password', onChanged }: Props) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const currentValue = knownCurrent ?? current;
  const mismatch = repeat.length > 0 && next !== repeat;
  const tooShort = next.length > 0 && next.length < PASSWORD_MIN;
  const ready = !!currentValue && !!next && !tooShort && next === repeat;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError(null);
    try {
      await api.changePassword(currentValue, next);
      setCurrent('');
      setNext('');
      setRepeat('');
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not change the password');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="password-form" onSubmit={submit} aria-label="Change password">
      {knownCurrent === undefined && (
        <div className="form-row">
          <label htmlFor="pw-current">Current password</label>
          <input
            id="pw-current"
            className="input"
            type="password"
            autoComplete="current-password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
          />
        </div>
      )}
      <div className="form-row">
        <label htmlFor="pw-new">New password</label>
        <input
          id="pw-new"
          className="input"
          type="password"
          autoComplete="new-password"
          value={next}
          onChange={(e) => setNext(e.target.value)}
          aria-describedby="pw-new-hint"
        />
        <span id="pw-new-hint" className={tooShort ? 'field-error' : 'muted'}>
          At least {PASSWORD_MIN} characters.
        </span>
      </div>
      <div className="form-row">
        <label htmlFor="pw-repeat">Repeat new password</label>
        <input
          id="pw-repeat"
          className="input"
          type="password"
          autoComplete="new-password"
          value={repeat}
          onChange={(e) => setRepeat(e.target.value)}
        />
        {mismatch && <span className="field-error">The passwords do not match.</span>}
      </div>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="button" disabled={busy || !ready}>
        <Icon name="mdi-lock-reset" /> {submitLabel}
      </button>
    </form>
  );
}
