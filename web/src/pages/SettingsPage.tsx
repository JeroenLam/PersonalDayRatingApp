import { APP_VERSION } from '@shared/version';
import { CategoriesSection } from './settings/CategoriesSection';
import { AppearanceSection } from './settings/AppearanceSection';
import { GroupsSection } from './settings/GroupsSection';
import { DataSection } from './settings/DataSection';
import { RemindersSection } from './settings/RemindersSection';
import { SecuritySection } from './settings/SecuritySection';

export function SettingsPage() {
  return (
    <div className="page settings-page">
      <h1>Settings</h1>
      <CategoriesSection />
      <GroupsSection />
      <RemindersSection />
      <DataSection />
      <AppearanceSection />
      <SecuritySection />
      <p className="muted small app-version">Day Rater Diary {APP_VERSION}</p>
    </div>
  );
}
