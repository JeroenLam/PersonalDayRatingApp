import { Route, Routes } from 'react-router-dom';
import { AppShell, NAV_ITEMS } from './layout/AppShell';
import { DayPage } from './pages/DayPage';
import { CategoriesProvider } from './state/categories';

const AVAILABLE = new Set(['/']);

export function App() {
  return (
    <CategoriesProvider>
      <Routes>
        <Route element={<AppShell items={NAV_ITEMS.filter((i) => AVAILABLE.has(i.to))} />}>
          <Route index element={<DayPage />} />
          <Route path="day/:date" element={<DayPage />} />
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
