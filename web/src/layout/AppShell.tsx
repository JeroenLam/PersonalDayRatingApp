import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { Icon } from '../components/Icon';

export interface NavItem {
  to: string;
  label: string;
  icon: string;
  /** Extra path prefixes that mark this item active. */
  match?: string[];
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Today', icon: 'mdi-calendar-today', match: ['/day/'] },
  { to: '/history', label: 'History', icon: 'mdi-history' },
  { to: '/summary', label: 'Summary', icon: 'mdi-calendar-month' },
  { to: '/trends', label: 'Trends', icon: 'mdi-chart-line' },
  { to: '/settings', label: 'Settings', icon: 'mdi-cog-outline' },
];

/** Bottom navigation on phones, a navigation rail on tablets and desktops. */
export function AppShell({ items = NAV_ITEMS }: { items?: NavItem[] }) {
  const { pathname } = useLocation();
  const isActive = (item: NavItem) =>
    item.to === '/'
      ? pathname === '/' || !!item.match?.some((m) => pathname.startsWith(m))
      : pathname.startsWith(item.to);

  return (
    <div className="shell">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <nav className="nav" aria-label="Main">
        <div className="nav-brand" aria-hidden="true">
          <Icon name="mdi-notebook-heart-outline" />
        </div>
        <ul>
          {items.map((item) => {
            const active = isActive(item);
            return (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  className={active ? 'nav-link active' : 'nav-link'}
                  aria-current={active ? 'page' : undefined}
                >
                  <Icon name={item.icon} />
                  <span className="nav-label">{item.label}</span>
                </NavLink>
              </li>
            );
          })}
        </ul>
      </nav>
      <main id="main" className="main" tabIndex={-1}>
        <Outlet />
      </main>
    </div>
  );
}
