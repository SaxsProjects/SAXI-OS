'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api, label, rand, shortDate } from '../../lib/api';
import { IconRefresh } from '../../lib/icons';
import { Notice, Shell } from '../../lib/Shell';

// The hub sends IDs, statuses, dates and amounts only: never names, emails, phone numbers or messages.
interface HubClient { id: number; kind: string; label: string; created_at: string }
interface HubEnquiry { id: number; service: string | null; source: string; status: string; client_id: number | null; created_at: string }
interface HubDoc { id: number; number: string | null; client_id: number; status: string; issue_date: string | null; total_cents: number }
interface HubInvoice extends HubDoc { due_date: string | null; balance_cents: number; overdue: boolean }

const SERVICES = ['website', 'web_app', 'mobile_app', 'ecommerce', 'automation', 'it_support', 'custom'] as const;

function statusChip(status: string, overdue?: boolean) {
  if (overdue) return 'chip-danger';
  if (['paid', 'accepted', 'won', 'converted'].includes(status)) return 'chip-success';
  if (['new', 'issued', 'sent', 'open'].includes(status)) return 'chip-brand';
  if (['draft'].includes(status)) return 'chip-neutral';
  return 'chip-warning';
}

export default function HubPage() {
  const [clients, setClients] = useState<HubClient[] | null>(null);
  const [enquiries, setEnquiries] = useState<HubEnquiry[] | null>(null);
  const [quotes, setQuotes] = useState<HubDoc[] | null>(null);
  const [invoices, setInvoices] = useState<HubInvoice[] | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const show = (value: string | number, rows: unknown[] | null) => (rows ? value : loaded ? '—' : '…');

  const load = useCallback(async () => {
    setLoading(true);
    const parts = await Promise.allSettled([
      api<HubClient[]>('/finance/hub/clients'),
      api<HubEnquiry[]>('/finance/hub/enquiries'),
      api<HubDoc[]>('/finance/hub/quotations'),
      api<HubInvoice[]>('/finance/hub/invoices'),
    ]);
    const [c, e, q, i] = parts;
    // A part that failed stays null and shows "—", never a made-up zero.
    setClients(c.status === 'fulfilled' ? c.value : null);
    setEnquiries(e.status === 'fulfilled' ? e.value : null);
    setQuotes(q.status === 'fulfilled' ? q.value : null);
    setInvoices(i.status === 'fulfilled' ? i.value : null);
    setLoaded(true);
    const names = ['Clients', 'Enquiries', 'Quotations', 'Invoices'];
    setErrors(parts.flatMap((p, n) => (p.status === 'rejected' ? [`${names[n]}: ${(p.reason as Error).message}`] : [])));
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const outstanding = invoices?.reduce((sum, i) => sum + (i.balance_cents > 0 ? i.balance_cents : 0), 0) ?? 0;
  const overdue = invoices?.filter((i) => i.overdue).length ?? 0;
  const newEnquiries = enquiries?.filter((e) => e.status === 'new').length ?? 0;

  return (
    <Shell title="Team Hub">
      <div className="page">
        <div className="page-head">
          <div>
            <h2 className="page-title">Team Hub</h2>
            <p className="page-sub">Read from the hub, the company&apos;s system of record. Names and contact details stay in the hub.</p>
          </div>
          <div className="actions">
            <a className="btn btn-secondary" href="https://hub.saxsprojects.co.za" target="_blank" rel="noreferrer">Open the hub</a>
            <button className="btn btn-secondary" onClick={load} disabled={loading}><IconRefresh size={16} /> {loading ? 'Loading…' : 'Refresh'}</button>
          </div>
        </div>

        {errors.length > 0 && (
          <Notice kind="error">
            {errors.join(' · ')}. If the hub was asleep it takes about a minute to wake; refresh then.
          </Notice>
        )}

        <section className="stats" aria-label="Hub summary">
          <div className="card stat"><span className="stat-label">New enquiries</span><span className="stat-value num">{show(newEnquiries, enquiries)}</span><span className="stat-foot">{enquiries ? `${enquiries.length} in total` : 'Website form'}</span></div>
          <div className="card stat"><span className="stat-label">Clients</span><span className="stat-value num">{show(clients?.length ?? 0, clients)}</span><span className="stat-foot">In the hub</span></div>
          <div className="card stat"><span className="stat-label">Outstanding</span><span className="stat-value num">{show(rand(outstanding), invoices)}</span><span className="stat-foot">Unpaid invoice balances</span></div>
          <div className="card stat"><span className="stat-label">Overdue</span><span className="stat-value num">{show(overdue, invoices)}</span><span className="stat-foot">Invoices past due</span></div>
        </section>

        <section className="card" aria-labelledby="enq-title">
          <div className="card-head"><div><h3 id="enq-title" className="card-title">Website enquiries</h3><p className="card-sub">Open the hub to see who sent them and reply.</p></div></div>
          <Table
            loaded={loaded}
            rows={enquiries}
            empty="No enquiries yet."
            head={['Enquiry', 'Service', 'Source', 'Client', 'Received', 'Status']}
            render={(e) => [<span key="n" className="num">#{e.id}</span>, label(e.service), label(e.source), e.client_id ? `Client ${e.client_id}` : '—', shortDate(e.created_at), <span key="s" className={`chip ${statusChip(e.status)}`}>{label(e.status)}</span>]}
          />
        </section>

        <div className="grid-2">
          <section className="card" aria-labelledby="q-title">
            <div className="card-head"><h3 id="q-title" className="card-title">Quotations</h3></div>
            <Table
              loaded={loaded}
              rows={quotes}
              empty="No quotations yet."
              head={['Number', 'Client', 'Total', 'Status']}
              render={(q) => [<span key="n" className="num">{q.number ?? `Draft ${q.id}`}</span>, `Client ${q.client_id}`, <span key="t" className="num">{rand(q.total_cents)}</span>, <span key="s" className={`chip ${statusChip(q.status)}`}>{label(q.status)}</span>]}
            />
          </section>
          <section className="card" aria-labelledby="i-title">
            <div className="card-head"><h3 id="i-title" className="card-title">Invoices</h3></div>
            <Table
              loaded={loaded}
              rows={invoices}
              empty="No invoices yet."
              head={['Number', 'Due', 'Balance', 'Status']}
              render={(i) => [<span key="n" className="num">{i.number ?? `Draft ${i.id}`}</span>, shortDate(i.due_date), <span key="b" className="num">{rand(i.balance_cents)}</span>, <span key="s" className={`chip ${statusChip(i.status, i.overdue)}`}>{i.overdue ? 'Overdue' : label(i.status)}</span>]}
            />
          </section>
        </div>

        <DraftProposal clients={clients} />
      </div>
    </Shell>
  );
}

function Table<T extends { id: number }>({ rows, head, render, empty, loaded }: { rows: T[] | null; head: string[]; render: (row: T) => React.ReactNode[]; empty: string; loaded: boolean }) {
  if (!rows && loaded) return <p className="empty">Could not load this from the hub.</p>;
  if (!rows) return <div className="card-body"><div className="skeleton" style={{ height: 48 }} /></div>;
  if (rows.length === 0) return <p className="empty">{empty}</p>;
  return (
    <div className="table-wrap">
      <table className="table">
        <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r) => <tr key={r.id}>{render(r).map((cell, n) => <td key={n}>{cell}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

function DraftProposal({ clients }: { clients: HubClient[] | null }) {
  const [clientId, setClientId] = useState('');
  const [title, setTitle] = useState('');
  const [service, setService] = useState<(typeof SERVICES)[number]>('website');
  const [need, setNeed] = useState('');
  const [solution, setSolution] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setResult(null);
    try {
      const saved = await api<{ id: number }>('/finance/hub/proposals', {
        method: 'POST',
        body: JSON.stringify({ client_id: Number(clientId), title: title.trim(), service, need: need.trim() || undefined, solution: solution.trim() || undefined }),
      });
      setResult({ kind: 'ok', text: `Draft proposal #${saved.id} saved in the hub. Review, price and issue it there.` });
      setTitle('');
      setNeed('');
      setSolution('');
    } catch (err) {
      setResult({ kind: 'error', text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card" aria-labelledby="draft-title">
      <div className="card-head">
        <div>
          <h3 id="draft-title" className="card-title">Save a draft proposal</h3>
          <p className="card-sub">It goes to the hub as a draft and rings your bell there. Only you price and issue proposals.</p>
        </div>
      </div>
      {clients && clients.length === 0 ? (
        <p className="empty"><strong>Add a client in the hub first</strong>Draft proposals belong to a client.</p>
      ) : (
        <form className="card-body" onSubmit={submit} style={{ display: 'grid', gap: 16 }}>
          <div className="grid-2" style={{ gap: 16 }}>
            <div className="field">
              <label htmlFor="d-client">Client</label>
              <select id="d-client" className="select" value={clientId} onChange={(e) => setClientId(e.target.value)} required>
                <option value="">Choose…</option>
                {clients?.map((c) => <option key={c.id} value={c.id}>{c.label} ({label(c.kind)})</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="d-service">Service</label>
              <select id="d-service" className="select" value={service} onChange={(e) => setService(e.target.value as (typeof SERVICES)[number])}>
                {SERVICES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
              </select>
            </div>
          </div>
          <div className="field">
            <label htmlFor="d-title">Title</label>
            <input id="d-title" className="input" maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Booking website for a salon" required />
          </div>
          <div className="grid-2" style={{ gap: 16 }}>
            <div className="field">
              <label htmlFor="d-need">What the client needs (optional)</label>
              <textarea id="d-need" className="textarea" maxLength={4000} value={need} onChange={(e) => setNeed(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="d-solution">What we propose (optional)</label>
              <textarea id="d-solution" className="textarea" maxLength={4000} value={solution} onChange={(e) => setSolution(e.target.value)} />
            </div>
          </div>
          {result && <Notice kind={result.kind}>{result.text}</Notice>}
          <div><button className="btn btn-primary" disabled={busy || !clientId || title.trim().length < 2}>{busy ? 'Saving…' : 'Save draft in the hub'}</button></div>
        </form>
      )}
    </section>
  );
}
