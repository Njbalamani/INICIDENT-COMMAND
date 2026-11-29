import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { apiHealth, externalApiUrl, getPreference } from '../lib/api';
import { initials, roleOf } from '../lib/format';
import { useLiveEvents } from '../lib/socket';
import { useAuth } from '../context/AuthContext';
import { Avatar, Badge, Button } from './UI';

const iconPaths: Record<string, string> = {
  dashboard: 'M4 13h6V4H4v9Zm0 7h6v-5H4v5Zm10 0h6V11h-6v9Zm0-16v5h6V4h-6Z',
  command: 'M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M19 5l-2 2M7 17l-2 2M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z',
  incidents: 'M12 3 2 20h20L12 3Zm0 6v5m0 3h.01',
  analytics: 'M4 20V10m5 10V4m5 16v-7m5 7V8',
  audit: 'M7 3h7l5 5v13H7V3Zm7 0v5h5M10 13h6M10 17h4',
  response: 'M13 2 4 14h6l-1 8 9-12h-6l1-8Z',
  continuity: 'M4 7h16v13H4V7Zm4 0V4h8v3M8 12h8m-8 4h5',
  recovery: 'M4 12a8 8 0 1 0 3-6.2M4 4v5h5M12 8v5l4 2',
  communications: 'M4 5h16v11H9l-5 4V5Zm3 4h10M7 12h7',
  reviews: 'M6 3h9l4 4v14H6V3Zm9 0v5h4M9 13h7M9 17h5',
  users: 'M16 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M9.5 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM17 11a3 3 0 1 0 0-6M22 20v-2a4 4 0 0 0-3-3.9',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm8-3a8 8 0 0 0-.1-1l2-1.5-2-3.5-2.3 1a8 8 0 0 0-1.7-1L15.7 3H8.3l-.2 2.1a8 8 0 0 0-1.7 1l-2.3-1-2 3.5L4.1 10a8 8 0 0 0 0 2l-2 1.5 2 3.5 2.3-1a8 8 0 0 0 1.7 1l.2 2.1h7.4l.2-2.1a8 8 0 0 0 1.7-1l2.3 1 2-3.5-2-1.5c.1-.3.1-.7.1-1Z'
};

export function Icon({ name, size = 18 }: { name: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={iconPaths[name] || iconPaths.dashboard} />
    </svg>
  );
}

const navigation = [
  {
    label: 'Command',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: 'dashboard' },
      { to: '/command-center', label: 'Command Center', icon: 'command' },
      { to: '/incidents', label: 'Incidents', icon: 'incidents' },
      { to: '/analytics', label: 'Analytics', icon: 'analytics' },
      { to: '/audit', label: 'Audit Trail', icon: 'audit' }
    ]
  },
  {
    label: 'Operations',
    items: [
      { to: '/response', label: 'Response Workflow', icon: 'response' },
      { to: '/continuity', label: 'Business Continuity', icon: 'continuity' },
      { to: '/recovery', label: 'Disaster Recovery', icon: 'recovery' },
      { to: '/communications', label: 'Communications', icon: 'communications' },
      { to: '/reviews', label: 'Post-Incident Analysis', icon: 'reviews' }
    ]
  },
  {
    label: 'Administration',
    items: [
      { to: '/users', label: 'User Management', icon: 'users' },
      { to: '/settings', label: 'Settings', icon: 'settings' }
    ]
  }
];

const pageTitles: { pattern: RegExp; title: string; section: string }[] = [
  { pattern: /^\/incidents\/\d+/, title: 'Incident Details', section: 'Incidents' },
  { pattern: /^\/incidents/, title: 'Incident Management', section: 'Command' },
  { pattern: /^\/command-center/, title: 'Command Center', section: 'Command' },
  { pattern: /^\/dashboard/, title: 'Dashboard', section: 'Command' },
  { pattern: /^\/analytics/, title: 'Analytics', section: 'Command' },
  { pattern: /^\/audit/, title: 'Audit Trail', section: 'Command' },
  { pattern: /^\/response/, title: 'Response Workflow', section: 'Operations' },
  { pattern: /^\/continuity/, title: 'Business Continuity', section: 'Operations' },
  { pattern: /^\/recovery/, title: 'Disaster Recovery', section: 'Operations' },
  { pattern: /^\/communications/, title: 'Communication Center', section: 'Operations' },
  { pattern: /^\/reviews/, title: 'Post-Incident Analysis', section: 'Operations' },
  { pattern: /^\/users/, title: 'User Management', section: 'Administration' },
  { pattern: /^\/settings/, title: 'Settings', section: 'Administration' }
];

function applyPreferences() {
  document.documentElement.dataset.density = getPreference('density');
  document.documentElement.dataset.motion = getPreference('motion');
}

export function Layout({ children }: { children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [healthy, setHealthy] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, organization, slug, logout } = useAuth();
  const { connected } = useLiveEvents();

  useEffect(() => {
    applyPreferences();
    window.addEventListener('preferences:changed', applyPreferences);
    return () => window.removeEventListener('preferences:changed', applyPreferences);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    let active = true;
    const check = async () => {
      const result = await apiHealth();
      if (active) setHealthy(result);
    };
    void check();
    const timer = window.setInterval(check, 30000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const current = pageTitles.find((entry) => entry.pattern.test(location.pathname)) || {
    title: 'Workspace',
    section: 'Overview'
  };

  return (
    <div className="app-shell">
      <aside className={`sidebar ${menuOpen ? 'sidebar-open' : ''}`}>
        <div className="brand">
          <div className="brand-mark">S</div>
          <div>
            <strong>SENTINEL</strong>
            <span>Incident Command</span>
          </div>
        </div>
        <nav className="nav-groups">
          {navigation.map((group) => (
            <div className="nav-group" key={group.label}>
              <p className="nav-label">{group.label}</p>
              {group.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) => `nav-link ${isActive ? 'nav-link-active' : ''}`}
                >
                  <Icon name={item.icon} />
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="org-chip">
            <Avatar name={initials(organization?.name || slug || 'IC')} />
            <div>
              <strong>{organization?.name || 'Organization'}</strong>
              <span>{slug || 'no organization slug'}</span>
            </div>
          </div>
          <Button variant="ghost" size="sm" onClick={() => { logout(); navigate('/login'); }}>Sign out</Button>
        </div>
      </aside>
      {menuOpen && <button className="nav-scrim" aria-label="Close navigation" onClick={() => setMenuOpen(false)} />}
      <div className="workspace">
        <header className="topbar">
          <div className="topbar-left">
            <button className="menu-toggle" aria-label="Open navigation" onClick={() => setMenuOpen(true)}>
              <span /><span /><span />
            </button>
            <div className="breadcrumb">
              <span>{current.section}</span>
              <span className="breadcrumb-divider">/</span>
              <strong>{current.title}</strong>
            </div>
          </div>
          <div className="topbar-right">
            <div className={`live-pill ${healthy ? 'live-pill-online' : 'live-pill-offline'}`}>
              <span className="live-dot" />
              {connected && healthy ? 'Live updates' : healthy ? 'API connected' : 'API unreachable'}
            </div>
            <a className="topbar-link" href={externalApiUrl('/api/docs/')} target="_blank" rel="noreferrer">API docs</a>
            <div className="user-chip">
              <Avatar name={initials(user?.username || user?.first_name || 'U')} />
              <div>
                <strong>{user?.first_name || user?.username || 'Operator'}</strong>
                <span><Badge tone="purple">{roleOf(user)}</Badge></span>
              </div>
            </div>
          </div>
        </header>
        <main className="main-content">{children}</main>
      </div>
    </div>
  );
}
