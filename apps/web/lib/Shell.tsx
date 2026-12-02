'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { apiOnline, sessionUser, signOut, type SessionUser } from './api';
import { IconAgents, IconCommand, IconHome, IconHub, IconLogout, IconMenu, IconX } from './icons';

const NAV = [
  { href: '/admin', label: 'Overview', icon: IconHome },
  { href: '/command', label: 'Command center', icon: IconCommand },
  { href: '/hub', label: 'Team Hub', icon: IconHub },
  { href: '/agents', label: 'Agents', icon: IconAgents },
];

/** The signed-in layout, matching the Team Hub: navy sidebar with the company logo, white top bar. */
export function Shell({ title, badge, children }: { title: string; badge?: { href: string; count: number }; children: ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [online, setOnline] = useState<boolean | null>(null);

  useEffect(() => {
    const u = sessionUser();
    if (!u) {
      window.location.href = '/login';
      return;
    }
    setUser(u);
    apiOnline().then(setOnline);
  }, []);

  if (!user) return null;

  return (
    <div className="shell">
      <aside className={`sidebar${open ? ' open' : ''}`} aria-label="Main navigation">
        <div className="sidebar-brand">
          <span className="sidebar-logo">
            <img src="/logo-mark-light.png" alt="" className="sidebar-mark" />
            <img src="/logo-wordmark-light.png" alt="SaxsProjects" className="sidebar-word" />
          </span>
          <span className="sidebar-tag">SAXI-OS · OPERATIONS</span>
          <span className="sidebar-accent" />
          <button className="sidebar-close" onClick={() => setOpen(false)} aria-label="Close menu"><IconX /></button>
        </div>
        <p className="sidebar-label">WORKSPACE</p>
        <nav className="sidebar-nav">
          {NAV.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className={`side-link${path === href ? ' active' : ''}`} onClick={() => setOpen(false)}>
              <Icon /> {label}
              {badge && badge.href === href && badge.count > 0 && <span className="side-badge">{badge.count}</span>}
            </Link>
          ))}
        </nav>
        <div className="sidebar-foot">
          <hr className="sidebar-divider" />
          <button className="side-link" style={{ border: 0, background: 'none', width: '100%', cursor: 'pointer' }} onClick={signOut}>
            <IconLogout /> Sign out
          </button>
          <p className="sidebar-note" style={{ marginTop: 10 }}>Money, quotes and invoices live in the Team Hub. SAXI-OS only reads them and saves drafts.</p>
        </div>
      </aside>
      {open && <div className="scrim" onClick={() => setOpen(false)} />}
      <div className="workspace">
        <header className="topbar">
          <button className="menu-btn" onClick={() => setOpen(true)} aria-label="Open menu"><IconMenu size={22} /></button>
          <h1 className="topbar-title">{title}</h1>
          <span className={`status-pill${online ? ' ok' : online === false ? ' bad' : ''}`} role="status">
            <span className="status-dot" />
            <span className="label">{online ? 'API online' : online === false ? 'API offline' : 'Checking API…'}</span>
          </span>
          <span className="user-chip">
            <span className="avatar" aria-hidden="true">{user.name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase()}</span>
            <span className="user-text">
              <span className="user-name">{user.name}</span>
              <span className="user-role">{user.role === 'owner' ? 'Founder' : 'Staff'}</span>
            </span>
          </span>
        </header>
        <main className="content" id="main">{children}</main>
      </div>
    </div>
  );
}

export function Notice({ kind, children, onClose }: { kind: 'error' | 'ok' | 'info' | 'warn'; children: ReactNode; onClose?: () => void }) {
  return (
    <div className={`notice-box notice-${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      <span style={{ flex: 1 }}>{children}</span>
      {onClose && (
        <button className="btn-ghost" style={{ border: 0, background: 'none', cursor: 'pointer', color: 'inherit' }} onClick={onClose} aria-label="Dismiss">
          <IconX size={16} />
        </button>
      )}
    </div>
  );
}
