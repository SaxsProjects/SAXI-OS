'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { API_URL, zar } from '../../../lib/api';
import { IconLock } from '../../../lib/icons';

interface Milestone { name: string; phase: string; status: 'done' | 'in_progress' | 'pending'; completedAt?: string }
interface Invoice { invoiceNumber: string; type: string; amount: number; status: 'paid' | 'unpaid'; dueDate: string; payfastUrl: string }
interface DocumentItem { title: string; url: string }
interface PortalData { projectId: string; projectName: string; status: string; milestones: Milestone[]; documents: DocumentItem[]; invoices: Invoice[] }

const MILESTONE = { done: ['chip-success', 'Done'], in_progress: ['chip-brand', 'In progress'], pending: ['chip-neutral', 'Not started'] } as const;

/** The client's private project page, opened from the link in their project email. */
export default function CustomerPortalClient({ projectId }: { projectId: string }) {
  const [data, setData] = useState<PortalData | null>(null);
  const [locked, setLocked] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [token, setToken] = useState('');

  const load = useCallback(async (accessToken?: string) => {
    setLoading(true);
    setError('');
    const fromLink = new URLSearchParams(window.location.search).get('token');
    const t = accessToken || fromLink || '';
    try {
      const res = await fetch(`${API_URL}/portal/${encodeURIComponent(projectId)}${t ? `?token=${encodeURIComponent(t)}` : ''}`);
      if (res.status === 401) {
        setLocked(true);
        if (t) setError('That access code did not work. Use the link in your latest project email.');
        return;
      }
      if (!res.ok) throw new Error('We could not find this project.');
      setData(await res.json());
      setLocked(false);
    } catch (err) {
      setError(err instanceof TypeError ? 'The portal is waking up. Wait a minute and refresh.' : (err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    load();
  }, [load]);

  function unlock(e: FormEvent) {
    e.preventDefault();
    if (token.trim()) load(token.trim());
  }

  return (
    <div className="auth-page">
      <header className="auth-header">
        <span className="auth-logo">
          <img src="/logo-mark.png" alt="" className="auth-mark" />
          <img src="/logo-wordmark.png" alt="SaxsProjects" className="auth-word" />
        </span>
        <span className="auth-header-tag">CLIENT PORTAL</span>
      </header>

      {loading ? (
        <main className="auth-main"><p className="muted">Opening your project…</p></main>
      ) : locked || !data ? (
        <main className="auth-main" id="main">
          <section className="auth-card" aria-labelledby="lock-title">
            <span className="auth-icon" aria-hidden="true"><IconLock size={20} /></span>
            <h1 id="lock-title" className="auth-title">Your project</h1>
            <p className="auth-subtitle">This page is private. Open it from the link in your project email, or enter the access code from that email.</p>
            <form className="auth-form" onSubmit={unlock}>
              <div className="field">
                <label htmlFor="code">Access code</label>
                <input id="code" className="input mono" value={token} onChange={(e) => setToken(e.target.value)} autoComplete="off" required />
              </div>
              {error && <div className="notice-box notice-error" role="alert">{error}</div>}
              <button className="btn btn-primary btn-lg btn-block" disabled={!token.trim()}>Open my project</button>
            </form>
          </section>
          <p className="auth-footnote">SaxsProjects (Pty) Ltd · Questions? info@saxsprojects.co.za</p>
        </main>
      ) : (
        <main className="portal-main" id="main">
          <div className="page-head">
            <div>
              <p className="stat-label">Project {data.projectId}</p>
              <h1 className="page-title">{data.projectName}</h1>
            </div>
            <span className="chip chip-brand">{data.status.replace(/_/g, ' ')}</span>
          </div>

          <div className="grid-2" style={{ gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr)', alignItems: 'start' }}>
            <section className="card" aria-labelledby="ms-title">
              <div className="card-head"><h2 id="ms-title" className="card-title">Progress</h2></div>
              {data.milestones.length === 0 ? (
                <p className="empty">Milestones will appear here once work starts.</p>
              ) : (
                <ul className="list">
                  {data.milestones.map((m, i) => (
                    <li key={i}>
                      <div className="row-main">
                        <span className="row-title">{m.name}</span>
                        <span className="row-sub">{m.phase}{m.completedAt ? ` · finished ${new Date(m.completedAt).toLocaleDateString('en-ZA')}` : ''}</span>
                      </div>
                      <span className={`chip ${MILESTONE[m.status][0]}`}>{MILESTONE[m.status][1]}</span>
                    </li>
                  ))}
                </ul>
              )}
              {data.documents.length > 0 && (
                <>
                  <div className="card-head" style={{ borderTop: '1px solid var(--border)' }}><h2 className="card-title">Documents</h2></div>
                  <ul className="list">
                    {data.documents.map((d, i) => (
                      <li key={i}><a href={d.url} target="_blank" rel="noreferrer">{d.title}</a></li>
                    ))}
                  </ul>
                </>
              )}
            </section>

            <section className="card" aria-labelledby="inv-title">
              <div className="card-head"><h2 id="inv-title" className="card-title">Invoices</h2></div>
              {data.invoices.length === 0 ? (
                <p className="empty">No invoices yet.</p>
              ) : (
                <ul className="list">
                  {data.invoices.map((inv, i) => (
                    <li key={i} style={{ display: 'grid', gap: 10 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                        <div className="row-main">
                          <span className="row-title num">{inv.invoiceNumber}</span>
                          <span className="row-sub">{inv.type} · due {inv.dueDate}</span>
                        </div>
                        <span className="row-title num">{zar(inv.amount)}</span>
                      </div>
                      {inv.status === 'paid' ? (
                        <span className="chip chip-success" style={{ justifySelf: 'start' }}>Paid</span>
                      ) : (
                        <a className="btn btn-primary btn-block" href={inv.payfastUrl} target="_blank" rel="noreferrer">Pay {zar(inv.amount)} with PayFast</a>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
          <p className="auth-footnote" style={{ textAlign: 'center' }}>SaxsProjects (Pty) Ltd · Questions? info@saxsprojects.co.za</p>
        </main>
      )}
    </div>
  );
}
