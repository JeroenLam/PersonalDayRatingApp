import { Route, Routes } from 'react-router-dom';
import { AppShell, NAV_ITEMS } from './layout/AppShell';
import { CategoryEditorPage } from './pages/CategoryEditorPage';
import { DayPage } from './pages/DayPage';
import { HistoryPage } from './pages/HistoryPage';
import { SummaryPage } from './pages/SummaryPage';
import { SettingsPage } from './pages/SettingsPage';
import { TrendsPage } from './pages/TrendsPage';
import { CategoriesProvider } from './state/categories';


export function App() {
  return (
    <CategoriesProvider>
      <Routes>
        <Route element={<AppShell items={NAV_ITEMS} />}>
          <Route index element={<DayPage />} />
          <Route path="day/:date" element={<DayPage />} />
          <Route path="history" element={<HistoryPage />} />
          <Route path="summary" element={<SummaryPage />} />
          <Route path="trends" element={<TrendsPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="settings/categories/new" element={<CategoryEditorPage />} />
          <Route path="settings/categories/:id" element={<CategoryEditorPage />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </CategoriesProvider>
  );
}

function NotFound() {
  return (
    <div className="page">
      <h1>Page not found</h1>
    </div>
  );
}
