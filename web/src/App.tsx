import { lazy, type ComponentType } from 'react';
import { Route, Routes } from 'react-router-dom';
import { AppShell, NAV_ITEMS } from './layout/AppShell';
import { DayPage } from './pages/DayPage';
import { CategoriesProvider } from './state/categories';

// Today is in the main bundle; other pages load on first visit.
const page = <K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K) =>
  lazy(async () => ({ default: (await load())[name] }));
const HistoryPage = page(() => import('./pages/HistoryPage'), 'HistoryPage');
const SummaryPage = page(() => import('./pages/SummaryPage'), 'SummaryPage');
const TrendsPage = page(() => import('./pages/TrendsPage'), 'TrendsPage');
const ReportsPage = page(() => import('./pages/ReportsPage'), 'ReportsPage');
const PrintReportPage = page(() => import('./pages/PrintReportPage'), 'PrintReportPage');
const SettingsPage = page(() => import('./pages/SettingsPage'), 'SettingsPage');
const CategoryEditorPage = page(() => import('./pages/CategoryEditorPage'), 'CategoryEditorPage');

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
            <Route path="reports" element={<ReportsPage />} />
            <Route path="print" element={<PrintReportPage />} />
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
