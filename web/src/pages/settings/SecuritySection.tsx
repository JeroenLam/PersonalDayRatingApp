import { useEffect, useState } from 'react';
import type { SettingsResponse } from '@shared/types';
import { api, UNAUTHORIZED_EVENT } from '../../api/client';
import { PasswordChangeForm } from '../../auth/PasswordChangeForm';
import { Icon } from '../../components/Icon';

/** Password change and log out. */
export function SecuritySection() {
  const [source, setSource] = useState<SettingsResponse['passwordSource']>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    api.settings().then((s) => setSource(s.passwordSource)).catch(() => undefined);
  }, []);

  const logout = async () => {
    await api.logout().catch(() => undefined);
    window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
  };

  return (
    <section className="settings-section" aria-labelledby="security-heading">
      <h2 id="security-heading">Security</h2>
      <div className="card password-card">
        <h3>Change password</h3>
        {source === 'env' && (
          <p className="muted">
            You are using the password from <code>DIARY_PASSWORD</code>. Once you change it here, that variable is no
            longer used.
          </p>
        )}
        <PasswordChangeForm
          onChanged={() => {
            setSource('app');
            setDone(true);
          }}
        />
        {done && (
          <p className="muted" role="status">
            <Icon name="mdi-check-circle-outline" /> Password changed. Other devices have been signed out.
          </p>
        )}
      </div>
      <div className="card">
        <button type="button" className="button subtle" onClick={() => void logout()}>
          <Icon name="mdi-logout" /> Log out
        </button>
      </div>
    </section>
  );
}
