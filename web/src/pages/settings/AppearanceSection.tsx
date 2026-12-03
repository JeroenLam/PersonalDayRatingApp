import { useState } from 'react';
import { Icon } from '../../components/Icon';
import { getTheme, isIos, isStandalone, setTheme, useInstallPrompt, type ThemeChoice } from '../../lib/pwa';

const THEMES: { value: ThemeChoice; label: string; icon: string }[] = [
  { value: 'system', label: 'System', icon: 'mdi-theme-light-dark' },
  { value: 'light', label: 'Light', icon: 'mdi-white-balance-sunny' },
  { value: 'dark', label: 'Dark', icon: 'mdi-weather-night' },
];

/** Theme choice and app installation. */
export function AppearanceSection() {
  const [theme, setChoice] = useState<ThemeChoice>(getTheme);
  const { canInstall, install } = useInstallPrompt();
  const standalone = isStandalone();

  return (
    <section className="settings-section" aria-labelledby="appearance-heading">
      <h2 id="appearance-heading">Appearance and app</h2>
      <fieldset className="card form-row">
        <legend>Theme</legend>
        <div className="segmented">
          {THEMES.map((t) => (
            <label key={t.value} className={theme === t.value ? 'selected' : ''}>
              <input
                type="radio"
                name="theme"
                value={t.value}
                checked={theme === t.value}
                onChange={() => {
                  setTheme(t.value);
                  setChoice(t.value);
                }}
              />
              <Icon name={t.icon} /> {t.label}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="card">
        {standalone ? (
          <p className="muted">
            <Icon name="mdi-check-circle-outline" /> Installed as an app.
          </p>
        ) : canInstall ? (
          <button type="button" className="button" onClick={() => void install()}>
            <Icon name="mdi-cellphone-arrow-down" /> Install app
          </button>
        ) : isIos() ? (
          <p className="muted">
            To install on iPhone or iPad: tap <Icon name="mdi-export-variant" label="Share" /> Share, then “Add to Home
            Screen”.
          </p>
        ) : (
          <p className="muted">
            To install, use your browser’s “Install app” or “Add to Home screen” menu item. Installing needs the app to
            be opened over HTTPS.
          </p>
        )}
      </div>
    </section>
  );
}
