import { useCallback, useEffect, useState } from 'react';
import { DEFAULT_REMINDER_MESSAGE, REMINDER_MESSAGE_MAX } from '@shared/fields';
import { fieldKey, fieldName, parseTemplate, templateError, templateRefs } from '@shared/template';
import type { Category, NotificationSettings, Reminder } from '@shared/types';
import type { ReminderUpdateInput } from '@shared/validation';
import { api } from '../../api/client';
import { Icon } from '../../components/Icon';
import { weekdayNames } from '../../lib/format';
import { useCategories } from '../../state/categories';
import { currentSubscription, deviceLabel, pushSupport, subscribe, subscriptionKeys } from '../../lib/push';
import { addGoals, goalsCategory, includesGoals, removeGoals } from '../../lib/reminderTemplate';
import { daysFor, FREQUENCIES, frequencyOf, toggleDay, type Frequency } from '../../lib/reminders';

const DEVICE_KEY = 'diary:push-device-id';
const DAY_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const errorText = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong');

/** Which categories make a day complete, for "only if the day is not complete". */
function RequiredNote() {
  const { active } = useCategories();
  const required = active.filter((c) => c.required && c.kind !== 'boolean').map((c) => c.name);
  return (
    <p className="muted" data-testid="required-note">
      {required.length > 0
        ? `A day is complete when these required categories have a value: ${required.join(', ')}. Reminders list the ones still missing.`
        : 'No categories are required, so a day counts as complete once anything is recorded. Mark categories as required in their settings.'}
    </p>
  );
}

/** Daily reminders (time, days, message) and which devices receive them. */
export function RemindersSection() {
  const [settings, setSettings] = useState<NotificationSettings | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const s = await api.notifications();
      // Reminder times follow the time zone of the device used to set them.
      const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (browserZone && s.timeZone !== browserZone) {
        await api.setTimeZone(browserZone);
        s.timeZone = browserZone;
      }
      setSettings(s);
    } catch (err) {
      setError(errorText(err));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const update = async (id: number, change: ReminderUpdateInput) => {
    setError(null);
    try {
      const saved = await api.updateReminder(id, change);
      setSettings((s) => s && { ...s, reminders: s.reminders.map((r) => (r.id === id ? saved : r)) });
    } catch (err) {
      setError(errorText(err));
    }
  };

  const add = async () => {
    setError(null);
    try {
      const created = await api.createReminder({ time: '20:00', onlyIfNotFilled: true });
      setSettings((s) => s && { ...s, reminders: [...s.reminders, created] });
    } catch (err) {
      setError(errorText(err));
    }
  };

  const remove = async (id: number) => {
    setError(null);
    try {
      await api.deleteReminder(id);
      setSettings((s) => s && { ...s, reminders: s.reminders.filter((r) => r.id !== id) });
    } catch (err) {
      setError(errorText(err));
    }
  };

  return (
    <section className="settings-section" aria-labelledby="reminders-heading">
      <h2 id="reminders-heading">Reminders</h2>
      {error && (
        <p className="banner error" role="alert">
          {error}
        </p>
      )}
      {settings && <DeviceCard settings={settings} onChanged={load} onError={setError} />}
      {settings && (
        <>
          <RequiredNote />
          {settings.reminders.length === 0 && <p className="muted">No reminders yet.</p>}
          <ul className="reminder-list">
            {settings.reminders.map((r) => (
              <ReminderCard key={r.id} reminder={r} onChange={(c) => update(r.id, c)} onDelete={() => remove(r.id)} />
            ))}
          </ul>
          <div className="button-row">
            <button type="button" className="button subtle" onClick={() => void add()}>
              <Icon name="mdi-bell-plus-outline" /> Add reminder
            </button>
          </div>
          <p className="muted small">Times are in {settings.timeZone}.</p>
        </>
      )}
    </section>
  );
}

function ReminderCard({
  reminder,
  onChange,
  onDelete,
}: {
  reminder: Reminder;
  onChange: (change: ReminderUpdateInput) => void;
  onDelete: () => void;
}) {
  const id = `reminder-${reminder.id}`;
  const frequency = frequencyOf(reminder.days);
  const [custom, setCustom] = useState(frequency === 'custom');
  const [time, setTime] = useState(reminder.time);
  const names = weekdayNames();
  const shownFrequency: Frequency = custom ? 'custom' : frequency;

  return (
    <li className={`card reminder-card${reminder.enabled ? '' : ' disabled'}`} aria-label={`Reminder at ${reminder.time}`}>
      <div className="reminder-row">
        <div className="form-row">
          <label htmlFor={`${id}-time`}>Time</label>
          <input
            id={`${id}-time`}
            className="input"
            type="time"
            required
            value={time}
            onChange={(e) => setTime(e.target.value)}
            onBlur={() => time && time !== reminder.time && onChange({ time })}
          />
        </div>
        <div className="form-row">
          <label htmlFor={`${id}-repeat`}>Repeat</label>
          <select
            id={`${id}-repeat`}
            className="input"
            value={shownFrequency}
            onChange={(e) => {
              const f = e.target.value as Frequency;
              setCustom(f === 'custom');
              if (f !== 'custom') onChange({ days: daysFor(f, reminder.days) });
            }}
          >
            {FREQUENCIES.map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>
        </div>
        <label className="reminder-toggle">
          <input type="checkbox" checked={reminder.enabled} onChange={(e) => onChange({ enabled: e.target.checked })} /> On
        </label>
      </div>
      {shownFrequency === 'custom' && (
        <div className="day-picker" role="group" aria-label="Days">
          {names.map((name, day) => (
            <button
              key={day}
              type="button"
              className="day-chip"
              aria-pressed={reminder.days.includes(day)}
              aria-label={DAY_LONG[day]}
              onClick={() => onChange({ days: toggleDay(reminder.days, day) })}
            >
              {name}
            </button>
          ))}
        </div>
      )}
      <label className="checkbox-row">
        <input
          type="checkbox"
          checked={reminder.onlyIfNotFilled}
          onChange={(e) => onChange({ onlyIfNotFilled: e.target.checked })}
        />{' '}
        Only if the day is not complete
      </label>
      <MessageEditor id={`${id}-message`} saved={reminder.message} onSave={(message) => onChange({ message })} />
      <div className="button-row">
        <button type="button" className="button subtle danger-text" onClick={onDelete}>
          <Icon name="mdi-delete-outline" /> Delete reminder
        </button>
      </div>
    </li>
  );
}

/** The message and what of the diary it shows. Saved on leaving the field. */
function MessageEditor({
  id,
  saved,
  onSave,
}: {
  id: string;
  saved: string | null;
  onSave: (message: string | null) => void;
}) {
  const { active } = useCategories();
  const [message, setMessage] = useState(saved ?? '');
  const goals = goalsCategory(active);
  const syntaxError = templateError(message);
  const error =
    syntaxError ?? (message.length > REMINDER_MESSAGE_MAX ? `At most ${REMINDER_MESSAGE_MAX} characters` : null);
  const known = new Set(active.map((c: Category) => fieldKey(c.name)));
  const unknown = syntaxError
    ? []
    : [...new Set(templateRefs(parseTemplate(message)).map((r) => r.field))].filter((f) => !known.has(fieldKey(f)));

  const save = (next: string) => {
    setMessage(next);
    const tooLong = next.length > REMINDER_MESSAGE_MAX;
    if (!tooLong && !templateError(next) && next !== (saved ?? '')) onSave(next || null);
  };

  return (
    <>
      {goals && (
        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={includesGoals(message, goals.name)}
            disabled={!!syntaxError}
            onChange={(e) => save((e.target.checked ? addGoals : removeGoals)(message, goals.name))}
          />{' '}
          Include “{goals.name}” from the day before
        </label>
      )}
      <div className="form-row">
        <label htmlFor={id}>Message</label>
        <textarea
          id={id}
          className="input"
          rows={3}
          maxLength={REMINDER_MESSAGE_MAX}
          placeholder={DEFAULT_REMINDER_MESSAGE}
          value={message}
          aria-invalid={!!error}
          onChange={(e) => setMessage(e.target.value)}
          onBlur={() => save(message)}
        />
      </div>
      {error && (
        <p className="banner error" role="alert">
          {error}. The message is not saved yet.
        </p>
      )}
      {unknown.length > 0 && <p className="muted small">No category is called: {unknown.join(', ')}.</p>}
      {active.length > 0 && (
        <div className="form-row">
          <label htmlFor={`${id}-field`}>Insert a field</label>
          <select
            id={`${id}-field`}
            className="input"
            value=""
            onChange={(e) => save(`${message}${message && !/\s$/.test(message) ? ' ' : ''}{{ ${e.target.value} }}`)}
          >
            <option value="" disabled>
              Choose…
            </option>
            {(['yesterday', 'today'] as const).map((day) => (
              <optgroup key={day} label={day === 'today' ? 'From today' : 'From the day before'}>
                {active.map((c) => (
                  <option key={c.name} value={`${day}.${fieldName(c.name)}`}>
                    {c.name} ({day === 'today' ? 'today' : 'day before'})
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
      )}
    </>
  );
}

function DeviceCard({
  settings,
  onChanged,
  onError,
}: {
  settings: NotificationSettings;
  onChanged: () => Promise<void>;
  onError: (message: string | null) => void;
}) {
  const support = pushSupport();
  const [subscribed, setSubscribed] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [testResult, setTestResult] = useState<string | null>(null);
  const thisDeviceId = Number(localStorage.getItem(DEVICE_KEY)) || null;

  useEffect(() => {
    if (support !== 'supported') return;
    let cancelled = false;
    void currentSubscription()
      .then(async (sub) => {
        // Re-register a live subscription, so the server has it even after a reset.
        if (sub && Notification.permission === 'granted') {
          const device = await api.addDevice(subscriptionKeys(sub), deviceLabel());
          localStorage.setItem(DEVICE_KEY, String(device.id));
        }
        if (!cancelled) setSubscribed(!!sub && Notification.permission === 'granted');
      })
      .catch(() => !cancelled && setSubscribed(false));
    return () => {
      cancelled = true;
    };
  }, [support]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    onError(null);
    setTestResult(null);
    try {
      await action();
    } catch (err) {
      onError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const turnOn = () =>
    run(async () => {
      const sub = await subscribe(settings.publicKey);
      const device = await api.addDevice(subscriptionKeys(sub), deviceLabel());
      localStorage.setItem(DEVICE_KEY, String(device.id));
      setSubscribed(true);
      await onChanged();
    });

  const turnOff = () =>
    run(async () => {
      const sub = await currentSubscription();
      if (sub) {
        await api.removeDeviceByEndpoint(sub.endpoint);
        await sub.unsubscribe();
      }
      localStorage.removeItem(DEVICE_KEY);
      setSubscribed(false);
      await onChanged();
    });

  const test = () =>
    run(async () => {
      const r = await api.testNotification();
      setTestResult(
        r.sent === 0 && r.failed === 0
          ? 'No device receives notifications yet.'
          : `Sent to ${r.sent} ${r.sent === 1 ? 'device' : 'devices'}` +
              (r.failed ? `, ${r.failed} failed (see the server log)` : '') +
              (r.removed ? `, ${r.removed} expired removed` : '') +
              '.',
      );
      await onChanged();
    });

  const removeDevice = (id: number) =>
    run(async () => {
      await api.removeDevice(id);
      if (id === thisDeviceId) {
        await (await currentSubscription())?.unsubscribe();
        localStorage.removeItem(DEVICE_KEY);
        setSubscribed(false);
      }
      await onChanged();
    });

  return (
    <div className="card device-card">
      <h3>Notifications on this device</h3>
      {support === 'insecure' && (
        <p className="muted">Notifications need the app to be opened over HTTPS. See the README for the reverse proxy.</p>
      )}
      {support === 'ios-not-installed' && (
        <p className="muted">
          On iPhone and iPad, add the app to the Home Screen first (Share → Add to Home Screen), then open it from there
          to turn on notifications.
        </p>
      )}
      {support === 'unsupported' && <p className="muted">This browser does not support push notifications.</p>}
      {support === 'supported' && (
        <div className="button-row">
          {subscribed ? (
            <>
              <span className="device-status">
                <Icon name="mdi-bell-ring-outline" /> On
              </span>
              <button type="button" className="button subtle" disabled={busy} onClick={() => void turnOff()}>
                <Icon name="mdi-bell-off-outline" /> Turn off
              </button>
            </>
          ) : (
            <button type="button" className="button" disabled={busy || subscribed === null} onClick={() => void turnOn()}>
              <Icon name="mdi-bell-outline" /> Turn on notifications
            </button>
          )}
        </div>
      )}
      {settings.devices.length > 0 && (
        <>
          <h3>Devices that receive reminders</h3>
          <ul className="device-list">
            {settings.devices.map((d) => (
              <li key={d.id}>
                <Icon name="mdi-cellphone" /> {d.label}
                {d.id === thisDeviceId && <span className="muted"> (this device)</span>}
                <button
                  type="button"
                  className="icon-button subtle"
                  aria-label={`Remove ${d.label}`}
                  disabled={busy}
                  onClick={() => void removeDevice(d.id)}
                >
                  <Icon name="mdi-close" />
                </button>
              </li>
            ))}
          </ul>
          <div className="button-row">
            <button type="button" className="button subtle" disabled={busy} onClick={() => void test()}>
              <Icon name="mdi-send-outline" /> Send test notification
            </button>
          </div>
        </>
      )}
      {testResult && (
        <p className="muted" role="status">
          {testResult}
        </p>
      )}
    </div>
  );
}
