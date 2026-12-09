import { APP_VERSION } from '@shared/version';
import { AppearanceSection } from './settings/AppearanceSection';
import { BackupSection } from './settings/BackupSection';
import { CategoryTreeSection } from './settings/CategoryTreeSection';
import { DataSection } from './settings/DataSection';
import { RemindersSection } from './settings/RemindersSection';
import { SecuritySection } from './settings/SecuritySection';

export function SettingsPage() {
  return (
    <div className="page settings-page">
      <h1>Settings</h1>
      <CategoryTreeSection />
      <RemindersSection />
      <DataSection />
      <BackupSection />
      <AppearanceSection />
      <SecuritySection />
      <p className="muted small app-version">Day Rater Diary {APP_VERSION}</p>
    </div>
  );
}
