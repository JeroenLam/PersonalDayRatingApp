import { useState } from 'react';
import { Icon } from '../../components/Icon';
import {
  applyDisplay,
  getLayoutChoice,
  getSizeChoice,
  setLayoutChoice,
  setSizeChoice,
  type DisplayState,
  type LayoutChoice,
  type SizeChoice,
} from '../../lib/display';
import { getTheme, isIos, isStandalone, setTheme, useInstallPrompt, type ThemeChoice } from '../../lib/pwa';

const THEMES: { value: ThemeChoice; label: string; icon: string }[] = [
  { value: 'system', label: 'System', icon: 'mdi-theme-light-dark' },
  { value: 'light', label: 'Light', icon: 'mdi-white-balance-sunny' },
  { value: 'dark', label: 'Dark', icon: 'mdi-weather-night' },
];

const LAYOUTS: { value: LayoutChoice; label: string; icon: string }[] = [
  { value: 'auto', label: 'Automatic', icon: 'mdi-auto-fix' },
  { value: 'phone', label: 'Phone', icon: 'mdi-cellphone' },
  { value: 'standard', label: 'Standard', icon: 'mdi-monitor' },
];

const SIZES: { value: SizeChoice; label: string }[] = [
  { value: 'auto', label: 'Automatic' },
  { value: '100', label: '100%' },
  { value: '115', label: '115%' },
  { value: '130', label: '130%' },
  { value: '150', label: '150%' },
];

function Segmented<T extends string>({
  name,
  options,
  value,
  onChange,
}: {
  name: string;
  options: { value: T; label: string; icon?: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="segmented">
      {options.map((o) => (
        <label key={o.value} className={value === o.value ? 'selected' : ''}>
          <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} />
          {o.icon && <Icon name={o.icon} />} {o.label}
        </label>
      ))}
    </div>
  );
}

/** Theme, layout and size for this device, and app installation. */
export function AppearanceSection() {
  const [theme, setChoice] = useState<ThemeChoice>(getTheme);
  const { canInstall, install } = useInstallPrompt();
  const standalone = isStandalone();
  const [layout, setLayout] = useState<LayoutChoice>(getLayoutChoice);
  const [size, setSize] = useState<SizeChoice>(getSizeChoice);
  const [display, setDisplay] = useState<DisplayState>(applyDisplay);

  return (
    <section className="settings-section" aria-labelledby="appearance-heading">
      <h2 id="appearance-heading">Appearance and app</h2>
      <fieldset className="card form-row">
        <legend>Theme</legend>
        <Segmented
          name="theme"
          options={THEMES}
          value={theme}
          onChange={(t) => {
            setTheme(t);
            setChoice(t);
          }}
        />
      </fieldset>
      <fieldset className="card form-row">
        <legend>Layout on this device</legend>
        <Segmented
          name="layout"
          options={LAYOUTS}
          value={layout}
          onChange={(l) => {
            setLayout(l);
            setDisplay(setLayoutChoice(l));
          }}
        />
        <small className="muted" data-testid="layout-status">
          {layout === 'auto' && `This device looks like ${display.detectedPhone ? 'a phone' : 'a computer or tablet'}. `}
          {display.layout === 'phone'
            ? 'Phone layout: one column and the menu at the bottom, whatever the screen width.'
            : 'Standard layout: adapts to the window width, with two columns on wide screens.'}
        </small>
      </fieldset>
      <fieldset className="card form-row">
        <legend>Size on this device</legend>
        <Segmented
          name="size"
          options={SIZES}
          value={size}
          onChange={(z) => {
            setSize(z);
            setDisplay(setSizeChoice(z));
          }}
        />
        <small className="muted" data-testid="size-status">
          Now {Math.round(display.zoom * 100)}%.
          {size === 'auto' && ' Automatic fits the app to the width of a phone screen, and keeps 100% on computers.'}
        </small>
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
