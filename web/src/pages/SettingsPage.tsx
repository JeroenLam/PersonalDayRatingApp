import { CategoriesSection } from './settings/CategoriesSection';
import { AppearanceSection } from './settings/AppearanceSection';
import { GroupsSection } from './settings/GroupsSection';

export function SettingsPage() {
  return (
    <div className="page settings-page">
      <h1>Settings</h1>
      <CategoriesSection />
      <GroupsSection />
      <AppearanceSection />
    </div>
  );
}
