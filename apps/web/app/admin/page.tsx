'use client';

import { useCallback, useEffect, useState } from 'react';
import { api, label, zar } from '../../lib/api';
import { IconCheck, IconRefresh, IconX } from '../../lib/icons';
import { Notice, Shell } from '../../lib/Shell';
import type { AgentItem, ApprovalItem, Forecast, Integrations } from '../../lib/types';

export default function OverviewPage() {
  const [approvals, setApprovals] = useState<ApprovalItem[] | null>(null);
  const [agents, setAgents] = useState<AgentItem[] | null>(null);
  // null = not loaded or unavailable. Never show invented numbers.
  const [forecast, setForecast] = useState<Forecast | null>(null);
  const [integrations, setIntegrations] = useState<Integrations | null>(null);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const pending = loaded ? '—' : '…';

  const load = useCallback(async () => {
    const [a, g, f, i] = await Promise.allSettled([
      api<ApprovalItem[]>('/director/approvals?status=pending'),
      api<AgentItem[]>('/director/agents'),
      api<Forecast>('/finance/forecast?period=Q4-2026'),
      api<Integrations>('/health/integrations'),
    ]);
    // Failed parts stay null and show "—", never a made-up zero.
    setApprovals(a.status === 'fulfilled' ? a.value : null);
    setAgents(g.status === 'fulfilled' ? g.value : null);
    setLoaded(true);
    setForecast(f.status === 'fulfilled' ? f.value : null);
    setIntegrations(i.status === 'fulfilled' ? i.value : null);
    const failed = [a, g, i].find((r) => r.status === 'rejected') as PromiseRejectedResult | undefined;
    if (failed) setMessage({ kind: 'error', text: `Some data could not be loaded: ${(failed.reason as Error).message}` });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function decide(item: ApprovalItem, decision: 'approve' | 'reject') {
    setBusy(item.id);
    try {
      await api(`/director/approvals/${item.id}/decision`, { method: 'POST', body: JSON.stringify({ decision, note: 'Decided in SAXI-OS' }) });
      setMessage({ kind: 'ok', text: `${decision === 'approve' ? 'Approved' : 'Rejected'}: ${item.title}` });
      await load();
    } catch (err) {
      setMessage({ kind: 'error', text: (err as Error).message });
    } finally {
      setBusy(null);
    }
  }

  const configured = integrations ? Object.values(integrations).filter((i) => i.configured).length : 0;
  const total = integrations ? Object.keys(integrations).length : 0;

  return (
    <Shell title="Overview" badge={{ href: '/admin', count: approvals?.length ?? 0 }}>
      <div className="page">
        <div className="page-head">
          <div>
            <h2 className="page-title">Good day</h2>
            <p className="page-sub">What the agents need from you, and how SAXI-OS is set up.</p>
          </div>
          <button className="btn btn-secondary" onClick={() => (setMessage(null), load())}><IconRefresh size={16} /> Refresh</button>
        </div>

        {message && <Notice kind={message.kind} onClose={() => setMessage(null)}>{message.text}</Notice>}

        <section className="stats" aria-label="Summary">
          <div className="card stat">
            <span className="stat-label">Waiting for you</span>
            <span className="stat-value num">{approvals ? approvals.length : pending}</span>
            <span className="stat-foot">Agent actions to approve</span>
          </div>
          <div className="card stat">
            <span className="stat-label">Agents</span>
            <span className="stat-value num">{agents ? agents.length : pending}</span>
            <span className="stat-foot">In the live registry</span>
          </div>
          <div className="card stat">
            <span className="stat-label">Projected revenue</span>
            {typeof forecast?.projectedRevenue === 'number' ? (
              <>
                <span className="stat-value num">{zar(forecast.projectedRevenue)}</span>
                <span className="stat-foot">{typeof forecast.netProfit === 'number' ? `Net ${zar(forecast.netProfit)}` : 'This quarter'}</span>
              </>
            ) : (
              <>
                <span className="stat-value muted">—</span>
                <span className="stat-foot">{forecast?.message ?? 'Kept in the Team Hub'}</span>
              </>
            )}
          </div>
          <div className="card stat">
            <span className="stat-label">Connections</span>
            <span className="stat-value num">{integrations ? `${configured} / ${total}` : pending}</span>
            <span className="stat-foot">Services set up</span>
          </div>
        </section>

        <div className="grid-2">
          <section className="card" aria-labelledby="approvals-title">
            <div className="card-head">
              <div>
                <h3 id="approvals-title" className="card-title">Approvals</h3>
                <p className="card-sub">Nothing an agent proposes happens until you approve it.</p>
              </div>
              {approvals && approvals.length > 0 && <span className="chip chip-warning">{approvals.length} waiting</span>}
            </div>
            {!approvals && loaded ? (
              <p className="empty">Could not load approvals.</p>
            ) : !approvals ? (
              <div className="card-body"><div className="skeleton" style={{ height: 60 }} /></div>
            ) : approvals.length === 0 ? (
              <p className="empty"><strong>All clear</strong>No agent actions are waiting for you.</p>
            ) : (
              <ul className="list">
                {approvals.map((item) => (
                  <li key={item.id} style={{ alignItems: 'flex-start', flexWrap: 'wrap' }}>
                    <div className="row-main">
                      <span className="chip chip-brand" style={{ justifySelf: 'start' }}>{label(item.agentKey)}</span>
                      <span className="row-title" style={{ marginTop: 6 }}>{item.title}</span>
                      <span className="row-sub">{item.summary}</span>
                      <span className="row-sub">{new Date(item.createdAt).toLocaleString('en-ZA')}</span>
                    </div>
                    <div className="actions">
                      <button className="btn btn-success" disabled={busy === item.id} onClick={() => decide(item, 'approve')}><IconCheck size={16} /> Approve</button>
                      <button className="btn btn-danger" disabled={busy === item.id} onClick={() => decide(item, 'reject')}><IconX size={16} /> Reject</button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card" aria-labelledby="conn-title">
            <div className="card-head">
              <div>
                <h3 id="conn-title" className="card-title">Connections</h3>
                <p className="card-sub">Services SAXI-OS can use. Missing ones are switched off, never faked.</p>
              </div>
            </div>
            {!integrations ? (
              <p className="empty">Could not load the connection list.</p>
            ) : (
              <ul className="list">
                {Object.entries(integrations).map(([key, i]) => (
                  <li key={key}>
                    <div className="row-main">
                      <span className="row-title">{label(key.replace(/([A-Z])/g, ' $1').toLowerCase())}</span>
                      {!i.configured && <span className="row-sub mono">Needs {i.requires.join(', ')}</span>}
                    </div>
                    <span className={`chip ${i.configured ? 'chip-success' : 'chip-neutral'}`}>{i.configured ? 'Connected' : 'Not set up'}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </Shell>
  );
}
