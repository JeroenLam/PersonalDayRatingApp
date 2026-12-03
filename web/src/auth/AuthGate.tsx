import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { api, ApiError, UNAUTHORIZED_EVENT } from '../api/client';
import { Icon } from '../components/Icon';

type State = 'checking' | 'in' | 'out' | 'unconfigured' | 'offline';

/**
 * Shows the app only when signed in. Any API call answering 401 `unauthorized`
 * (for example after a password change on another device) brings the login
 * screen back without reloading the page.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>('checking');

  const check = () => {
    api
      .authStatus()
      .then((s) => setState(s.authenticated ? 'in' : s.passwordConfigured ? 'out' : 'unconfigured'))
      .catch(() => setState('offline'));
  };

  useEffect(() => {
    check();
    const onUnauthorized = () => setState('out');
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, []);

  if (state === 'in') return <>{children}</>;
  if (state === 'checking') return <div className="login-screen" aria-busy="true" />;
  return <LoginScreen state={state} onLoggedIn={() => setState('in')} onRetry={check} />;
}

function LoginScreen({ state, onLoggedIn, onRetry }: { state: State; onLoggedIn: () => void; onRetry: () => void }) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!password) return;
    setBusy(true);
    setError(null);
    try {
      await api.login(password);
      onLoggedIn();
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
