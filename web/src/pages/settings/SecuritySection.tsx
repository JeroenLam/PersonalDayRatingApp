import { useEffect, useState, type FormEvent } from 'react';
import type { SettingsResponse } from '@shared/types';
import { PASSWORD_MIN } from '@shared/validation';
import { api, ApiError, UNAUTHORIZED_EVENT } from '../../api/client';
import { Icon } from '../../components/Icon';

/** Password change and log out. */
export function SecuritySection() {
  const [source, setSource] = useState<SettingsResponse['passwordSource']>(null);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    api.settings().then((s) => setSource(s.passwordSource)).catch(() => undefined);
  }, []);

  const mismatch = repeat.length > 0 && next !== repeat;
  const tooShort = next.length > 0 && next.length < PASSWORD_MIN;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (mismatch || tooShort || !current || !next) return;
    setBusy(true);
    setError(null);
    setDone(false);
    try {
      await api.changePassword(current, next);
      setCurrent('');
      setNext('');
      setRepeat('');
      setSource('app');
      setDone(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not change the password');
    } finally {
      setBusy(false);
    }
  };

  const logout = async () => {
    await api.logout().catch(() => undefined);
    window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
  };

  return (
    <section className="settings-section" aria-labelledby="security-heading">
      <h2 id="security-heading">Security</h2>
      <form className="card" onSubmit={submit} aria-label="Change password">
        <h3>Change password</h3>
        {source === 'env' && (
          <p className="muted">
            You are using the password from <code>DIARY_PASSWORD</code>. Once you change it here, that variable is no
            longer used.
          </p>
        )}
        <div className="form-row">
          <label htmlFor="pw-current">Current password</label>
          <input id="pw-current" className="input" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
        </div>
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
          <input id="pw-repeat" className="input" type="password" autoComplete="new-password" value={repeat} onChange={(e) => setRepeat(e.target.value)} />
          {mismatch && <span className="field-error">The passwords do not match.</span>}
        </div>
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        {done && (
          <p className="muted" role="status">
            <Icon name="mdi-check-circle-outline" /> Password changed. Other devices have been signed out.
          </p>
        )}
        <button type="submit" className="button" disabled={busy || !current || !next || mismatch || tooShort || next !== repeat}>
          <Icon name="mdi-lock-reset" /> Change password
        </button>
      </form>
      <div className="card">
        <button type="button" className="button subtle" onClick={() => void logout()}>
          <Icon name="mdi-logout" /> Log out
        </button>
      </div>
    </section>
  );
}
