'use client';

import { useState, type FormEvent } from 'react';
import { api } from '../../lib/api';
import { Shell } from '../../lib/Shell';

interface CommandResponse {
  intent: string;
  method: 'rules' | 'llm' | 'none';
  reply: string;
  data?: unknown;
  proposedAction?: { type: 'decide_approval'; approvalId: string; decision: 'approve' | 'reject'; title: string; endpoint: string };
}

interface Entry {
  text: string;
  response?: CommandResponse;
  error?: string;
  resolved?: { ok: boolean; text: string };
}

const EXAMPLES = ['show pending approvals', 'list unpaid invoices', 'what is connected?'];

/** Shows command results: arrays as a table, objects as label/value rows. */
function CommandData({ data }: { data: unknown }) {
  if (Array.isArray(data)) {
    if (data.length === 0) return null;
    const cols = Object.keys(data[0] as object).filter((k) => k !== 'id').slice(0, 5);
    return (
      <div className="table-wrap" style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius)' }}>
        <table className="table">
          <thead><tr>{cols.map((c) => <th key={c}>{c}</th>)}</tr></thead>
          <tbody>
            {data.map((row, i) => (
              <tr key={i}>{cols.map((c) => <td key={c}>{String((row as Record<string, unknown>)[c] ?? '')}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  if (data && typeof data === 'object') {
    return (
      <ul className="list" style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius)' }}>
        {Object.entries(data as Record<string, unknown>).map(([k, v], i) => (
          <li key={k} style={{ padding: '8px 14px', borderTop: i ? undefined : 0 }}>
            <span className="row-main row-sub">{k}</span>
            <span>{typeof v === 'object' && v && 'configured' in v ? ((v as { configured: boolean }).configured ? 'Connected' : 'Not set up') : String(v)}</span>
          </li>
        ))}
      </ul>
    );
  }
  return null;
}

export default function CommandPage() {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<Entry[]>([]);

  async function run(e?: FormEvent, preset?: string) {
    e?.preventDefault();
    const value = (preset ?? text).trim();
    if (!value) return;
    setBusy(true);
    try {
      const response = await api<CommandResponse>('/director/command', { method: 'POST', body: JSON.stringify({ text: value }) });
      setLog((l) => [{ text: value, response }, ...l].slice(0, 20));
      setText('');
    } catch (err) {
      setLog((l) => [{ text: value, error: (err as Error).message }, ...l].slice(0, 20));
    } finally {
      setBusy(false);
    }
  }

  async function confirm(index: number) {
    const action = log[index]?.response?.proposedAction;
    if (!action) return;
    let resolved: Entry['resolved'];
    try {
      await api(action.endpoint, { method: 'POST', body: JSON.stringify({ decision: action.decision, note: 'Confirmed in the Command center' }) });
      resolved = { ok: true, text: `${action.decision === 'approve' ? 'Approved' : 'Rejected'}: ${action.title}` };
    } catch (err) {
      resolved = { ok: false, text: (err as Error).message };
    }
    setLog((l) => l.map((entry, j) => (j === index ? { ...entry, resolved } : entry)));
  }

  return (
    <Shell title="Command center">
      <div className="page" style={{ maxWidth: 900 }}>
        <div>
          <h2 className="page-title">Ask SAXI-OS</h2>
          <p className="page-sub">Plain language. Answers that only read come back straight away; anything that changes something waits for your confirmation.</p>
        </div>
        <section className="card">
          <form className="card-head" onSubmit={run} style={{ flexWrap: 'nowrap' }}>
            <label htmlFor="cmd" className="sr-only">Command</label>
            <input id="cmd" className="input" value={text} maxLength={500} onChange={(e) => setText(e.target.value)} placeholder='e.g. "show pending approvals"' />
            <button className="btn btn-primary" disabled={busy || !text.trim()}>{busy ? 'Working…' : 'Run'}</button>
          </form>
          <div className="card-body actions" style={{ paddingTop: 0 }}>
            {EXAMPLES.map((x) => (
              <button key={x} className="chip chip-neutral" style={{ border: 0, cursor: 'pointer' }} onClick={() => run(undefined, x)} disabled={busy}>{x}</button>
            ))}
          </div>
        </section>

        {log.length === 0 ? (
          <p className="empty card"><strong>No commands yet</strong>Try one of the examples above.</p>
        ) : (
          log.map((entry, i) => (
            <section key={i} className="card" style={{ padding: '16px 20px', display: 'grid', gap: 10 }}>
              <p className="mono muted">› {entry.text}</p>
              {entry.error ? (
                <div className="notice-box notice-error">{entry.error}</div>
              ) : entry.response && (
                <>
                  <p>
                    {entry.response.reply}{' '}
                    {entry.response.method === 'llm' && <span className="chip chip-neutral">Interpreted by AI</span>}
                  </p>
                  <CommandData data={entry.response.data} />
                  {entry.response.proposedAction && !entry.resolved && (
                    <div className="actions">
                      <button className={`btn ${entry.response.proposedAction.decision === 'approve' ? 'btn-success' : 'btn-danger'}`} onClick={() => confirm(i)}>
                        Confirm: {entry.response.proposedAction.decision}
                      </button>
                      <button className="btn btn-secondary" onClick={() => setLog((l) => l.map((x, j) => (j === i ? { ...x, resolved: { ok: true, text: 'Cancelled.' } } : x)))}>
                        Cancel
                      </button>
                    </div>
                  )}
                  {entry.resolved && <div className={`notice-box ${entry.resolved.ok ? 'notice-ok' : 'notice-error'}`}>{entry.resolved.text}</div>}
                </>
              )}
            </section>
          ))
        )}
      </div>
    </Shell>
  );
}
