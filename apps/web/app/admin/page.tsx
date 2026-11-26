'use client';

import { useState, useEffect } from 'react';

interface ApprovalItem {
  id: string;
  taskId: string;
  agentKey: string;
  title: string;
  summary: string;
  status: 'pending' | 'approved' | 'rejected';
  notifyChannel: string;
  createdAt: string;
  payload?: Record<string, unknown>;
}

interface AgentItem {
  key: string;
  name: string;
  department: string;
  description: string;
  capabilities: string[];
  status: string;
}

interface CommandResponse {
  intent: string;
  method: 'rules' | 'llm' | 'none';
  reply: string;
  data?: unknown;
  proposedAction?: { type: 'decide_approval'; approvalId: string; decision: 'approve' | 'reject'; title: string; endpoint: string };
}

/** Renders command results generically: arrays as a compact table, objects as key/value rows. */
function CommandData({ data }: { data: unknown }) {
  if (Array.isArray(data)) {
    if (data.length === 0) return null;
    const cols = Object.keys(data[0] as object).filter((k) => k !== 'id').slice(0, 5);
    return (
      <div className="overflow-x-auto">
        <table className="w-full text-xs text-left text-gray-300">
          <thead><tr>{cols.map((c) => <th key={c} className="py-1 pr-4 font-semibold text-gray-500 uppercase tracking-wider">{c}</th>)}</tr></thead>
          <tbody>
            {data.map((row, i) => (
              <tr key={i} className="border-t border-gray-800">
                {cols.map((c) => <td key={c} className="py-1 pr-4 font-mono">{String((row as Record<string, unknown>)[c] ?? '')}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  if (data && typeof data === 'object') {
    return (
      <ul className="text-xs font-mono text-gray-300 grid grid-cols-2 gap-1">
        {Object.entries(data as Record<string, unknown>).map(([k, v]) => (
          <li key={k}>{k}: {typeof v === 'object' && v && 'configured' in v ? ((v as { configured: boolean }).configured ? '✓ configured' : '✕ missing') : String(v)}</li>
        ))}
      </ul>
    );
  }
  return null;
}

export default function AdminDashboardPage() {
  const [approvals, setApprovals] = useState<ApprovalItem[]>([]);
  const [agents, setAgents] = useState<AgentItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [actionStatus, setActionStatus] = useState<string>('');
  // null = not loaded / unavailable. Never substitute invented numbers.
  const [forecast, setForecast] = useState<{ status: string; message?: string; projectedRevenue?: number; netProfit?: number } | null>(null);
  const [apiOnline, setApiOnline] = useState<boolean | null>(null);
  const [integrations, setIntegrations] = useState<Record<string, { configured: boolean; requires: string[] }> | null>(null);

  const [commandText, setCommandText] = useState('');
  const [commandBusy, setCommandBusy] = useState(false);
  const [commandLog, setCommandLog] = useState<Array<{ text: string; response?: CommandResponse; error?: string; resolved?: string }>>([]);

  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

  const authFetch = async (path: string, init: RequestInit = {}) => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('saxi_token') : null;
    if (!token) {
      window.location.href = '/login';
      throw new Error('Not signed in');
    }
    const res = await fetch(`${apiUrl}${path}`, {
      ...init,
      headers: { ...(init.headers ?? {}), Authorization: `Bearer ${token}` },
    });
    if (res.status === 401) {
      localStorage.removeItem('saxi_token');
      window.location.href = '/login';
      throw new Error('Session expired');
    }
    return res;
  };

  const signOut = () => {
    localStorage.removeItem('saxi_token');
    window.location.href = '/login';
  };

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const health = await fetch(`${apiUrl}/health`).catch(() => null);
      setApiOnline(Boolean(health?.ok));
      if (!health?.ok) {
        setActionStatus(`API unreachable at ${apiUrl}`);
        return;
      }

      const [approvalsRes, agentsRes, forecastRes, integrationsRes] = await Promise.all([
        authFetch('/director/approvals?status=pending'),
        authFetch('/director/agents'),
        authFetch('/finance/forecast?period=Q4-2026'),
        authFetch('/health/integrations'),
      ]);
      if (approvalsRes.ok) setApprovals(await approvalsRes.json());
      if (agentsRes.ok) setAgents(await agentsRes.json());
      setForecast(forecastRes.ok ? await forecastRes.json() : null);
      setIntegrations(integrationsRes.ok ? await integrationsRes.json() : null);
    } catch (err: any) {
      setActionStatus(`Error loading dashboard: ${err.message}`);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleDecision = async (id: string, decision: 'approve' | 'reject') => {
    setActionStatus(`Executing ${decision} for approval ${id}...`);
    try {
      const res = await authFetch(`/director/approvals/${id}/decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision, note: `Decided via SAXI OS Web Admin Dashboard` }),
      });

      if (!res.ok) {
        throw new Error(`Failed to submit ${decision}`);
      }

      setActionStatus(`✅ Approval ${id} successfully ${decision}d!`);
      fetchData();
    } catch (err: any) {
      setActionStatus(`❌ Error: ${err.message}`);
    }
  };

  const runCommand = async () => {
    const text = commandText.trim();
    if (!text) return;
    setCommandBusy(true);
    try {
      const res = await authFetch('/director/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      const body = await res.json().catch(() => ({}));
      setCommandLog((log) => [res.ok ? { text, response: body as CommandResponse } : { text, error: body.message ?? `Request failed (HTTP ${res.status})` }, ...log].slice(0, 20));
      setCommandText('');
    } catch (err: any) {
      setCommandLog((log) => [{ text, error: err.message }, ...log].slice(0, 20));
    } finally {
      setCommandBusy(false);
    }
  };

  const confirmProposed = async (index: number) => {
    const action = commandLog[index]?.response?.proposedAction;
    if (!action) return;
    try {
      const res = await authFetch(action.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision: action.decision, note: 'Confirmed via Command Center' }),
      });
      const outcome = res.ok ? `✅ ${action.decision === 'approve' ? 'Approved' : 'Rejected'}: ${action.title}` : `❌ Failed (HTTP ${res.status})`;
      setCommandLog((log) => log.map((e, j) => (j === index ? { ...e, resolved: outcome } : e)));
      if (res.ok) fetchData();
    } catch (err: any) {
      setCommandLog((log) => log.map((e, j) => (j === index ? { ...e, resolved: `❌ ${err.message}` } : e)));
    }
  };

  const triggerTestLead = async () => {
    setActionStatus('Triggering test lead intake task...');
    try {
      const res = await fetch(`${apiUrl}/sales/leads`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessName: 'Apex Digital Solutions',
          contactName: 'Sipho Ndlovu',
          email: 'sipho@apexdigital.co.za',
          phone: '+27829990000',
          serviceInterest: 'E-commerce Web App + Custom AI Chatbot Integration',
        }),
      });

      if (!res.ok) throw new Error(`Lead intake failed (HTTP ${res.status})`);
      setActionStatus('✅ Test lead ingested into the Sales & BA pipeline.');
      fetchData();
    } catch (err: any) {
      setActionStatus(`❌ Error: ${err.message}`);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-gray-100 font-sans pb-16">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-50 glass-panel border-b border-gray-800/80 px-6 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center font-bold text-indigo-400 text-lg">
              SX
            </div>
            <div>
              <h1 className="text-xl font-extrabold tracking-tight gradient-text">SAXI OS</h1>
              <p className="text-xs text-gray-400">Operations Director Command Center</p>
            </div>
          </div>

          <div className="flex items-center space-x-4">
            <div className={`hidden sm:flex items-center space-x-2 px-3 py-1.5 rounded-full text-xs border ${apiOnline ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' : apiOnline === false ? 'bg-rose-500/10 border-rose-500/20 text-rose-400' : 'bg-gray-800 border-gray-700 text-gray-400'}`}>
              <span className={`w-2 h-2 rounded-full ${apiOnline ? 'bg-emerald-400 animate-pulse' : apiOnline === false ? 'bg-rose-400' : 'bg-gray-500'}`}></span>
              <span>{apiOnline ? 'API online' : apiOnline === false ? 'API offline' : 'Checking API…'}</span>
            </div>
            <button
              onClick={fetchData}
              className="bg-gray-800 hover:bg-gray-700 text-gray-200 text-xs px-3.5 py-2 rounded-xl transition border border-gray-700"
            >
              Refresh
            </button>
            <button
              onClick={signOut}
              className="bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 text-xs px-3.5 py-2 rounded-xl transition border border-rose-500/20"
            >
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 pt-8 space-y-8">
        {/* Status Notification Toast */}
        {actionStatus && (
          <div className="glass-panel p-4 rounded-xl text-xs font-mono text-indigo-300 border-indigo-500/30 flex justify-between items-center">
            <span>{actionStatus}</span>
            <button onClick={() => setActionStatus('')} className="text-gray-400 hover:text-white">✕</button>
          </div>
        )}

        {/* Metrics Overview Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div className="glass-panel p-6 rounded-2xl border-l-4 border-l-blue-500">
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Projected Revenue</p>
            {typeof forecast?.projectedRevenue === 'number' ? (
              <>
                <h3 className="text-2xl font-black text-white mt-1">ZAR {forecast.projectedRevenue.toLocaleString('en-ZA', { minimumFractionDigits: 2 })}</h3>
                {typeof forecast.netProfit === 'number' && (
                  <p className="text-xs text-emerald-400 mt-2">Net profit ZAR {forecast.netProfit.toLocaleString('en-ZA', { minimumFractionDigits: 2 })}</p>
                )}
              </>
            ) : (
              <>
                <h3 className="text-2xl font-black text-gray-500 mt-1">Not available</h3>
                <p className="text-xs text-gray-400 mt-2">{forecast?.message ?? 'No forecast data loaded.'}</p>
              </>
            )}
          </div>

          <div className="glass-panel p-6 rounded-2xl border-l-4 border-l-amber-500">
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Pending Approvals</p>
            <h3 className="text-2xl font-black text-amber-400 mt-1">{approvals.length}</h3>
            <p className="text-xs text-gray-400 mt-2">Director Gate Inbox</p>
          </div>

          <div className="glass-panel p-6 rounded-2xl border-l-4 border-l-indigo-500">
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Registered AI Agents</p>
            <h3 className="text-2xl font-black text-indigo-300 mt-1">{isLoading ? '…' : agents.length}</h3>
            <p className="text-xs text-gray-400 mt-2">From live registry</p>
          </div>

          <div className="glass-panel p-6 rounded-2xl border-l-4 border-l-emerald-500">
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Integrations configured</p>
            {integrations ? (
              <>
                <h3 className="text-2xl font-black text-emerald-400 mt-1">
                  {Object.values(integrations).filter((i) => i.configured).length} / {Object.keys(integrations).length}
                </h3>
                <p className="text-xs text-gray-400 mt-2 truncate" title={Object.entries(integrations).filter(([, i]) => !i.configured).map(([k]) => k).join(', ')}>
                  Missing: {Object.entries(integrations).filter(([, i]) => !i.configured).map(([k]) => k).join(', ') || 'none'}
                </p>
              </>
            ) : (
              <h3 className="text-2xl font-black text-gray-500 mt-1">Unknown</h3>
            )}
          </div>
        </div>

        {/* Action Triggers */}
        <div className="glass-panel p-6 rounded-2xl flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-lg font-bold text-white">System Quick Actions</h3>
            <p className="text-xs text-gray-400">Trigger test workflows through SAXI OS autonomous agent pipeline</p>
          </div>
          <div className="flex gap-3">
            <button
              onClick={triggerTestLead}
              className="gradient-btn text-white text-xs font-bold px-4 py-2.5 rounded-xl shadow-md"
            >
              + Ingest Test Client Lead
            </button>
          </div>
        </div>

        {/* Command Center */}
        <section className="glass-panel p-6 rounded-2xl space-y-4" aria-label="Command Center">
          <div>
            <h3 className="text-lg font-bold text-white">Command Center</h3>
            <p className="text-xs text-gray-400">Ask in plain language. Read-only answers come back immediately; approvals always need your confirmation.</p>
          </div>
          <form
            onSubmit={(e) => { e.preventDefault(); runCommand(); }}
            className="flex gap-3"
          >
            <input
              value={commandText}
              onChange={(e) => setCommandText(e.target.value)}
              maxLength={500}
              placeholder='e.g. "show pending approvals", "list unpaid invoices", "approve #1"'
              aria-label="Command"
              className="flex-1 bg-gray-900/80 border border-gray-700/80 focus:border-indigo-500 rounded-xl px-4 py-2.5 text-sm text-white placeholder-gray-500 outline-none"
            />
            <button type="submit" disabled={commandBusy || !commandText.trim()} className="gradient-btn text-white text-xs font-bold px-4 py-2.5 rounded-xl disabled:opacity-50">
              {commandBusy ? 'Working…' : 'Run'}
            </button>
          </form>
          <div className="space-y-3">
            {commandLog.map((entry, i) => (
              <div key={i} className="border border-gray-800 rounded-xl p-4 space-y-2">
                <p className="text-xs font-mono text-indigo-300">› {entry.text}</p>
                {entry.error ? (
                  <p className="text-sm text-rose-300">{entry.error}</p>
                ) : entry.response && (
                  <>
                    <p className="text-sm text-gray-100">
                      {entry.response.reply}
                      <span className="ml-2 text-[10px] uppercase tracking-wider text-gray-500">{entry.response.method === 'llm' ? 'interpreted by AI' : entry.response.method === 'rules' ? 'matched' : ''}</span>
                    </p>
                    <CommandData data={entry.response.data} />
                    {entry.response.proposedAction && !entry.resolved && (
                      <div className="flex gap-2 pt-1">
                        <button onClick={() => confirmProposed(i)} className={`${entry.response.proposedAction.decision === 'approve' ? 'bg-emerald-600 hover:bg-emerald-500' : 'bg-rose-600 hover:bg-rose-500'} text-white text-xs font-bold px-4 py-2 rounded-xl`}>
                          Confirm {entry.response.proposedAction.decision}
                        </button>
                        <button onClick={() => setCommandLog((log) => log.map((e, j) => (j === i ? { ...e, resolved: 'Cancelled.' } : e)))} className="bg-gray-800 hover:bg-gray-700 text-gray-200 text-xs px-4 py-2 rounded-xl border border-gray-700">
                          Cancel
                        </button>
                      </div>
                    )}
                    {entry.resolved && <p className="text-xs text-gray-400">{entry.resolved}</p>}
                  </>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Section: Pending Approvals Inbox */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-white flex items-center gap-2">
              <span>Operations Director Approvals Inbox</span>
              <span className="bg-amber-500/20 text-amber-300 text-xs px-2.5 py-0.5 rounded-full font-mono">
                {approvals.length} Pending
              </span>
            </h2>
          </div>

          {isLoading ? (
            <div className="glass-panel p-8 rounded-2xl text-center text-sm text-gray-400">
              Loading pending approvals...
            </div>
          ) : approvals.length === 0 ? (
            <div className="glass-panel p-8 rounded-2xl text-center text-sm text-gray-400 border-dashed border-gray-800">
              🎉 No pending approvals in inbox. All agent tasks are flowing smoothly!
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {approvals.map((item) => (
                <div key={item.id} className="glass-panel p-6 rounded-2xl border-l-4 border-l-amber-500 space-y-4">
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="bg-indigo-500/20 text-indigo-300 text-xs font-mono px-2 py-0.5 rounded uppercase">
                        Agent: {item.agentKey}
                      </span>
                      <h4 className="text-lg font-bold text-white mt-1">{item.title}</h4>
                      <p className="text-xs text-gray-400 mt-1">{item.summary}</p>
                    </div>
                    <span className="text-xs font-mono text-gray-500">
                      {new Date(item.createdAt).toLocaleTimeString()}
                    </span>
                  </div>

                  <div className="flex gap-3 pt-2">
                    <button
                      onClick={() => handleDecision(item.id, 'approve')}
                      className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs px-5 py-2.5 rounded-xl shadow-lg transition"
                    >
                      ✓ Approve
                    </button>
                    <button
                      onClick={() => handleDecision(item.id, 'reject')}
                      className="bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs px-5 py-2.5 rounded-xl shadow-lg transition"
                    >
                      ✕ Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Section: Autonomous Agent Registry */}
        <section className="space-y-4 pt-4">
          <h2 className="text-xl font-bold text-white">Autonomous Agent Registry ({agents.length})</h2>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {agents.map((agent) => (
              <div key={agent.key} className="glass-card p-5 rounded-2xl flex flex-col justify-between space-y-3">
                <div>
                  <div className="flex justify-between items-center mb-2">
                    <span className="bg-gray-800 text-gray-300 text-xs font-mono px-2.5 py-1 rounded-lg border border-gray-700">
                      {agent.department}
                    </span>
                    <span className="bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-xs px-2 py-0.5 rounded-full">
                      {agent.status}
                    </span>
                  </div>
                  <h4 className="text-base font-bold text-white">{agent.name}</h4>
                  <p className="text-xs text-gray-400 mt-1 leading-relaxed">{agent.description}</p>
                </div>

                <div className="pt-2 border-t border-gray-800">
                  <p className="text-[10px] uppercase font-bold tracking-wider text-gray-500 mb-1">Capabilities</p>
                  <div className="flex flex-wrap gap-1">
                    {agent.capabilities?.slice(0, 3).map((cap, i) => (
                      <span key={i} className="bg-indigo-950/60 text-indigo-300 border border-indigo-800/40 text-[10px] font-mono px-2 py-0.5 rounded">
                        {cap}
                      </span>
                    ))}
                    {(agent.capabilities?.length || 0) > 3 && (
                      <span className="text-[10px] text-gray-500 font-mono px-1">
                        +{(agent.capabilities?.length || 0) - 3} more
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
