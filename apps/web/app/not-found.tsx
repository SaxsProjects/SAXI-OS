import Link from 'next/link';
import { IconHome } from '../lib/icons';

export const metadata = { title: 'Page not found · SAXI-OS' };

/** Branded 404 for any address SAXI-OS has no page at (replaces Next.js's plain default). */
export default function NotFound() {
  return (
    <div className="auth-page">
      <header className="auth-header">
        <span className="auth-logo">
          <img src="/logo-mark.png" alt="" className="auth-mark" />
          <img src="/logo-wordmark.png" alt="SaxsProjects" className="auth-word" />
        </span>
        <span className="auth-header-tag">SAXI-OS</span>
      </header>
      <main className="auth-main" id="main">
        <section className="auth-card" aria-labelledby="nf-title" style={{ textAlign: 'center' }}>
          <span className="auth-icon" aria-hidden="true"><IconHome size={20} /></span>
          <p className="auth-header-tag">ERROR 404</p>
          <h1 id="nf-title" className="auth-title">We couldn&apos;t find that page</h1>
          <p className="auth-subtitle">The link may be old or mistyped. Head back to the dashboard or sign in again.</p>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
            <Link href="/admin" className="btn btn-primary btn-lg">Go to the dashboard</Link>
            <Link href="/login" className="btn btn-secondary btn-lg">Sign in</Link>
          </div>
        </section>
        <p className="auth-footnote">SaxsProjects (Pty) Ltd · SAXI-OS</p>
      </main>
    </div>
  );
}
