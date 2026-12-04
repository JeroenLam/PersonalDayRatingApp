import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import type { AuthStatus } from '@shared/types';
import { api, ApiError, PASSWORD_CHANGE_EVENT, UNAUTHORIZED_EVENT } from '../api/client';
import { Icon } from '../components/Icon';
import { PasswordChangeForm } from './PasswordChangeForm';

type State = 'checking' | 'in' | 'out' | 'change' | 'unconfigured' | 'offline';

const stateOf = (s: AuthStatus): State =>
  s.authenticated ? (s.mustChangePassword ? 'change' : 'in') : s.passwordConfigured ? 'out' : 'unconfigured';

/**
 * Shows the app only when signed in. Any API call answering 401 `unauthorized`
 * (for example after a password change on another device) brings the login
 * screen back without reloading the page. While the built-in default password
 * is in use, the only screen is "choose a new password".
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>('checking');
  // The password just typed at login, so the forced change does not ask for it again.
  const [loginPassword, setLoginPassword] = useState<string | undefined>();

  const check = () => {
    api
      .authStatus()
      .then((s) => setState(stateOf(s)))
      .catch(() => setState('offline'));
  };

  useEffect(() => {
    check();
    const onUnauthorized = () => setState('out');
    const onChangeRequired = () => setState('change');
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    window.addEventListener(PASSWORD_CHANGE_EVENT, onChangeRequired);
    return () => {
      window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
      window.removeEventListener(PASSWORD_CHANGE_EVENT, onChangeRequired);
    };
  }, []);

  if (state === 'in') return <>{children}</>;
  if (state === 'checking') return <div className="login-screen" aria-busy="true" />;
  if (state === 'change') {
    return (
      <main className="login-screen">
        <div className="card login-card">
          <h1>
            <Icon name="mdi-lock-reset" /> Choose a new password
          </h1>
          <p className="muted">
            You are signed in with the default password. Choose your own password to protect your diary.
          </p>
          <PasswordChangeForm knownCurrent={loginPassword} submitLabel="Save password" onChanged={() => setState('in')} />
        </div>
      </main>
    );
  }
  return (
    <LoginScreen
      state={state}
      onLoggedIn={(status, password) => {
        setLoginPassword(password);
        setState(stateOf(status));
      }}
      onRetry={check}
    />
  );
}

function LoginScreen({
  state,
  onLoggedIn,
  onRetry,
}: {
  state: State;
  onLoggedIn: (status: AuthStatus, password: string) => void;
  onRetry: () => void;
}) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!password) return;
    setBusy(true);
    setError(null);
    try {
      onLoggedIn(await api.login(password), password);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not log in');
      setPassword('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="login-screen">
      <form className="card login-card" onSubmit={submit}>
        <h1>
          <Icon name="mdi-notebook-heart-outline" /> Day Rater Diary
        </h1>
        {state === 'unconfigured' ? (
          <p className="banner error" role="alert">
            No password is set. Set <code>DIARY_PASSWORD</code> in the container’s environment and restart it.
          </p>
        ) : state === 'offline' ? (
          <>
            <p className="banner error" role="alert">
              Cannot reach the server.
            </p>
            <button type="button" className="button" onClick={onRetry}>
              <Icon name="mdi-refresh" /> Try again
            </button>
          </>
        ) : (
          <>
            <div className="form-row">
              <label htmlFor="login-password">Password</label>
              <input
                id="login-password"
                className="input"
                type="password"
                autoComplete="current-password"
                autoFocus
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            {error && (
              <p className="field-error" role="alert">
                {error}
              </p>
            )}
            <button type="submit" className="button" disabled={busy || !password}>
              <Icon name="mdi-login" /> {busy ? 'Logging in…' : 'Log in'}
            </button>
          </>
        )}
      </form>
    </main>
  );
}
