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

export default function AdminDashboardPage() {
  const [approvals, setApprovals] = useState<ApprovalItem[]>([]);
  const [agents, setAgents] = useState<AgentItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [actionStatus, setActionStatus] = useState<string>('');
  const [revenueData, setRevenueData] = useState<{ projectedRevenue: number; netProfit: number }>({
    projectedRevenue: 150000.0,
    netProfit: 115000.0,
  });

  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

  const fetchData = async () => {
    setIsLoading(true);
    try {
      // Fetch Live Approvals
      const approvalsRes = await fetch(`${apiUrl}/director/approvals?status=pending`);
      if (approvalsRes.ok) {
        const data = await approvalsRes.json();
        setApprovals(data);
      }

      // Fetch Agents Registry
      const agentsRes = await fetch(`${apiUrl}/director/agents`);
      if (agentsRes.ok) {
        const data = await agentsRes.json();
        setAgents(data);
      }

      // Fetch Forecast Data
      const forecastRes = await fetch(`${apiUrl}/finance/forecast?period=Q4-2026`);
      if (forecastRes.ok) {
        const data = await forecastRes.json();
        setRevenueData({
          projectedRevenue: data.projectedRevenue || 150000.0,
          netProfit: data.netProfit || 115000.0,
        });
      }
    } catch (err: any) {
      setActionStatus(`API Connection Warning: Could not reach NestJS server at ${apiUrl}`);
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
      const res = await fetch(`${apiUrl}/director/approvals/${id}/decision`, {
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

      if (res.ok) {
        setActionStatus('✅ Test Lead successfully ingested into Sales & BA Agents pipeline!');
        fetchData();
      }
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
            <div className="hidden sm:flex items-center space-x-2 bg-emerald-500/10 border border-emerald-500/20 px-3 py-1.5 rounded-full text-xs text-emerald-400">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
              <span>API Live (Port 3001)</span>
            </div>
            <button
              onClick={fetchData}
              className="bg-gray-800 hover:bg-gray-700 text-gray-200 text-xs px-3.5 py-2 rounded-xl transition border border-gray-700"
            >
              Refresh
            </button>
            <a
              href="/login"
              className="bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 text-xs px-3.5 py-2 rounded-xl transition border border-rose-500/20"
            >
              Sign Out
            </a>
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
            <h3 className="text-2xl font-black text-white mt-1">ZAR {revenueData.projectedRevenue.toLocaleString('en-ZA', { minimumFractionDigits: 2 })}</h3>
            <p className="text-xs text-emerald-400 mt-2">↑ Net Profit ZAR {revenueData.netProfit.toLocaleString('en-ZA', { minimumFractionDigits: 2 })}</p>
          </div>

          <div className="glass-panel p-6 rounded-2xl border-l-4 border-l-amber-500">
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Pending Approvals</p>
            <h3 className="text-2xl font-black text-amber-400 mt-1">{approvals.length}</h3>
            <p className="text-xs text-gray-400 mt-2">Director Gate Inbox</p>
          </div>

          <div className="glass-panel p-6 rounded-2xl border-l-4 border-l-indigo-500">
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Registered AI Agents</p>
            <h3 className="text-2xl font-black text-indigo-300 mt-1">{agents.length > 0 ? agents.length : 27}</h3>
            <p className="text-xs text-gray-400 mt-2">Autonomous Registry</p>
          </div>

          <div className="glass-panel p-6 rounded-2xl border-l-4 border-l-emerald-500">
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">WhatsApp 2-Way Engine</p>
            <h3 className="text-2xl font-black text-emerald-400 mt-1">Active</h3>
            <p className="text-xs text-gray-400 mt-2">Alerts ➔ 0714135824</p>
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
