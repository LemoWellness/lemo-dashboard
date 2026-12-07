import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { signOut } from 'firebase/auth';
import { auth } from '../lib/firebaseClient';
import { useAuth } from '../context/AuthContext';
import NotificationBell from './NotificationBell';
import PushEnableBanner from './PushEnableBanner';
import MeetingNotesImport from './MeetingNotesImport';
import ChangePassword from './ChangePassword';
import PdfButton from './PdfButton';

const NAV = [
  { code: 'tasks', label: 'Tasks' },
  { code: 'timeoff', label: 'Time Off' },
  { code: 'mo', label: 'Monthly Overview' },
  { code: 'monthly-reporting', label: 'Monthly Reporting' },
  { code: 'financials', label: 'Financials' },
  { code: 'reporting', label: 'Reporting' },
  { code: 'loc', label: 'Installations' },
  { code: 'risk', label: 'Deployment Risk' },
  { code: 'opportunities', label: 'Venue Directory' },
];
const ADMIN_NAV = [{ code: 'admin-users', label: 'Manage Users' }, { code: 'admin-import', label: 'Import Data' }];
const PDF_PAGES = ['mo', 'monthly-reporting', 'financials', 'reporting'];

function canSeeReporting(session) {
  if (!session) return false;
  if (session.role === 'Admin' || session.tabs === 'all') return true;
  const tabs = Array.isArray(session.tabs) ? session.tabs : [];
  return tabs.includes('reporting') || tabs.includes('daily') || tabs.includes('usage');
}

function canSeeTimeOff(session) {
  if (!session) return false;
  if (session.role === 'Admin' || session.tabs === 'all' || session.timeOffAdmin) return true;
  const tabs = Array.isArray(session.tabs) ? session.tabs : [];
  return tabs.includes('timeoff');
}

export default function Layout({ active, onNavigate, children }) {
  const { user, session } = useAuth();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const showBell = active === 'tasks' || active === 'timeoff';
  const isTaskAdmin = session?.role === 'Admin' || !!session?.taskAdmin;
  const showPdf = PDF_PAGES.includes(active);

  useEffect(() => {
    if (user === null) router.replace('/login');
  }, [user, router]);

  useEffect(() => { setMenuOpen(false); }, [active]);

  if (user === undefined || (user && !session)) {
    return <p style={{ padding: 32 }}>Loading…</p>;
  }
  if (!user) return null;

  const visibleNav = NAV.filter((n) => {
    if (n.code === 'reporting') return canSeeReporting(session);
    if (n.code === 'timeoff') return canSeeTimeOff(session);
    if (n.code === 'monthly-reporting') {
      return session.tabs === 'all' || session.tabs.includes('monthly-reporting') || session.tabs.includes('mo');
    }
    return session.tabs === 'all' || session.tabs.includes(n.code);
  });

  const isAdminOnlyPage = active === 'admin-users' || active === 'admin-import';
  const hasAccess = session.role === 'Admin' || (isAdminOnlyPage ? false : (
    active === 'reporting'
      ? canSeeReporting(session)
      : active === 'timeoff'
        ? canSeeTimeOff(session)
        : active === 'monthly-reporting' || active === 'contracts'
          ? (session.tabs === 'all' || session.tabs.includes('monthly-reporting') || session.tabs.includes('mo') || session.tabs.includes('contracts'))
          : (session.tabs === 'all' || session.tabs.includes(active))
  ));

  function handleNav(code) {
    setMenuOpen(false);
    if (code === 'reporting' || code === 'daily' || code === 'usage') {
      router.push('/reporting');
      return;
    }
    if (code === 'opportunities') {
      router.push('/opportunities');
      return;
    }
    if (code === 'timeoff') {
      router.push('/timeoff');
      return;
    }
    if (code === 'monthly-reporting') {
      router.push('/monthly-reporting');
      return;
    }
    if (code === 'contracts') {
      router.push('/contracts');
      return;
    }
    onNavigate(code);
  }

  return (
    <div className="app-shell">
      <div className="mobile-topbar">
        <button onClick={() => setMenuOpen((o) => !o)} aria-label="Menu">☰</button>
        <h2>LEMO</h2>
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8 }}>
          {showBell && isTaskAdmin && active === 'tasks' ? <MeetingNotesImport onCreated={() => router.replace('/tasks')} /> : null}
          {showBell ? <NotificationBell /> : null}
        </div>
      </div>
      <div className={`sidebar-backdrop ${menuOpen ? 'show' : ''}`} onClick={() => setMenuOpen(false)} />
      <nav className={`sidebar ${menuOpen ? 'open' : ''}`}>
        <h2>LEMO</h2>
        {visibleNav.map((n) => (
          <button key={n.code} className={active === n.code ? 'active' : ''} onClick={() => handleNav(n.code)}>
            {n.label}
          </button>
        ))}
        {session.role === 'Admin' && (
          <>
            <hr style={{ margin: '12px 0', border: 'none', borderTop: '1px solid var(--line)' }} />
            {ADMIN_NAV.map((n) => (
              <button key={n.code} className={active === n.code ? 'active' : ''} onClick={() => handleNav(n.code)}>
                {n.label}
              </button>
            ))}
          </>
        )}
        <div className="who">
          {session.name}
          <br />
          {session.role}
        </div>
        <ChangePassword />
        <button className="signout" onClick={() => signOut(auth)}>Sign out</button>
      </nav>
      <main className="main">
        {showBell && (
          <div className="desktop-topbar" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
            {isTaskAdmin && active === 'tasks' ? <MeetingNotesImport onCreated={() => router.replace('/tasks')} /> : <span />}
            <NotificationBell />
          </div>
        )}
        <PushEnableBanner />
        {hasAccess ? (
          <>
            {showPdf ? <PdfButton /> : null}
            <div id="page-sheet">{children}</div>
          </>
        ) : (
          <div className="card" style={{ maxWidth: 480 }}>
            <h2 style={{ marginTop: 0 }}>You don't have access to this section</h2>
            <p className="muted">Contact your administrator if this seems wrong.</p>
            {visibleNav[0] && <button className="btn" onClick={() => handleNav(visibleNav[0].code)}>Go to {visibleNav[0].label}</button>}
          </div>
        )}
      </main>
    </div>
  );
}
