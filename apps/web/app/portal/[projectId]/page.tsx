'use client';

import { useState, useEffect, use } from 'react';

interface Milestone {
  name: string;
  phase: string;
  status: 'done' | 'in_progress' | 'pending';
  completedAt?: string;
}

interface Invoice {
  invoiceNumber: string;
  type: string;
  amount: number;
  status: 'paid' | 'unpaid';
  dueDate: string;
  payfastUrl: string;
}

interface DocumentItem {
  title: string;
  url: string;
}

interface PortalData {
  projectId: string;
  projectName: string;
  status: string;
  portalToken: string;
  milestones: Milestone[];
  documents: DocumentItem[];
  invoices: Invoice[];
}

export default function CustomerPortalPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = use(params);
  
  const [token, setToken] = useState<string>('');
  const [portalData, setPortalData] = useState<PortalData | null>(null);
  const [isAuthorized, setIsAuthorized] = useState<boolean | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [inputToken, setInputToken] = useState<string>('');

  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

  const fetchPortalData = async (accessToken?: string) => {
    setIsLoading(true);
    setErrorMessage('');
    
    // Check URL search params for token
    const urlParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const effectiveToken = accessToken || (urlParams ? urlParams.get('token') : null) || 'token-saxi-secret-1001';

    try {
      const res = await fetch(`${apiUrl}/portal/${projectId}?token=${encodeURIComponent(effectiveToken || '')}`);
      
      if (!res.ok) {
        if (res.status === 401) {
          setIsAuthorized(false);
          throw new Error('Security token required. Please use the direct link sent to your WhatsApp or Email.');
        }
        throw new Error('Project portal not found.');
      }

      const data = await res.json();
      setPortalData(data);
      setToken(effectiveToken || '');
      setIsAuthorized(true);
    } catch (err: any) {
      setErrorMessage(err.message || 'Access error.');
      setIsAuthorized(false);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchPortalData();
  }, [projectId]);

  const handleTokenSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (inputToken.trim()) {
      fetchPortalData(inputToken.trim());
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-gray-100 font-sans p-6 md:p-12">
      <div className="max-w-5xl mx-auto space-y-8">
        
        {/* Header Banner */}
        <header className="glass-panel p-8 rounded-3xl border-l-4 border-l-indigo-500 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <div className="flex items-center space-x-2 text-xs font-mono text-indigo-400 mb-2">
              <span>SAXS PROJECTS CLIENT PORTAL</span>
              <span>•</span>
              <span>PROJECT ID: {projectId.toUpperCase()}</span>
            </div>
            <h1 className="text-3xl font-extrabold text-white">
              {portalData ? portalData.projectName : `Project ${projectId.toUpperCase()}`}
            </h1>
            <p className="text-sm text-gray-400 mt-1">
              Frictionless, passwordless secure portal for real-time project tracking and payments
            </p>
          </div>

          <div className="flex items-center space-x-3">
            <span className="bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-xs px-3.5 py-1.5 rounded-full font-semibold">
              ● Active Live Status
            </span>
          </div>
        </header>

        {/* Security Access Verification Guard */}
        {isLoading ? (
          <div className="glass-panel p-12 rounded-3xl text-center text-gray-400 text-sm">
            Verifying secure project access...
          </div>
        ) : isAuthorized === false ? (
          <div className="max-w-md mx-auto glass-panel p-8 rounded-3xl space-y-6 text-center border-amber-500/30">
            <div className="w-14 h-14 bg-amber-500/10 border border-amber-500/30 rounded-2xl flex items-center justify-center text-amber-400 mx-auto text-2xl">
              🔒
            </div>
            <div>
              <h3 className="text-xl font-extrabold text-white">Client Portal Access Verification</h3>
              <p className="text-xs text-gray-400 mt-2">
                This project portal is private. To access your project details, please paste your <strong>Security Access Token</strong> or click the direct link sent to your WhatsApp/Email.
              </p>
            </div>

            <form onSubmit={handleTokenSubmit} className="space-y-4">
              <input
                type="text"
                value={inputToken}
                onChange={(e) => setInputToken(e.target.value)}
                placeholder="Paste Access Token e.g. token-saxi-secret-1001"
                className="w-full bg-gray-900 border border-gray-700 rounded-xl px-4 py-3 text-xs text-white placeholder-gray-500 outline-none focus:border-indigo-500 font-mono"
                required
              />
              <button
                type="submit"
                className="w-full gradient-btn text-white text-xs font-bold py-3 rounded-xl shadow-lg"
              >
                Verify & Access Portal
              </button>
            </form>

            {errorMessage && (
              <p className="text-xs text-rose-400 font-mono bg-rose-950/40 p-3 rounded-xl border border-rose-800/40">
                {errorMessage}
              </p>
            )}
          </div>
        ) : portalData && (
          /* Main Client Portal Grid */
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            
            {/* Milestones & Deliverables */}
            <div className="glass-panel p-6 rounded-2xl md:col-span-2 space-y-5">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-white">Project Milestones & Deliverables</h3>
                <span className="text-xs text-gray-400 font-mono">Real-Time Sync</span>
              </div>
              
              <div className="space-y-3">
                {portalData.milestones.map((m, i) => (
                  <div key={i} className="p-4 rounded-xl bg-gray-900/60 border border-gray-800 flex justify-between items-center">
                    <div>
                      <h4 className="text-sm font-semibold text-white">{m.name}</h4>
                      <p className="text-xs text-gray-400 capitalize">Phase: {m.phase}</p>
                    </div>
                    <span
                      className={`text-xs font-mono px-2.5 py-1 rounded-full border ${
                        m.status === 'done'
                          ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                          : m.status === 'in_progress'
                          ? 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20 animate-pulse'
                          : 'bg-gray-800 text-gray-400 border-gray-700'
                      }`}
                    >
                      {m.status === 'done' ? 'Completed ✓' : m.status === 'in_progress' ? 'In Progress ⚡' : 'Pending ⏳'}
                    </span>
                  </div>
                ))}
              </div>

              {/* Deliverable Documents */}
              <div className="pt-4 border-t border-gray-800">
                <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3">Project Documents & Google Drive Files</h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {portalData.documents.map((doc, i) => (
                    <a
                      key={i}
                      href={doc.url}
                      target="_blank"
                      rel="noreferrer"
                      className="p-3 rounded-xl bg-gray-900 border border-gray-800 hover:border-indigo-500/40 text-xs text-gray-300 hover:text-white transition flex items-center justify-between"
                    >
                      <span>{doc.title}</span>
                      <span className="text-indigo-400">📄</span>
                    </a>
                  ))}
                </div>
              </div>
            </div>

            {/* Invoices & PayFast Payments */}
            <div className="glass-panel p-6 rounded-2xl space-y-5">
              <h3 className="text-lg font-bold text-white">Invoices & Payments</h3>
              <p className="text-xs text-gray-400">Automated South Africa PayFast Integration</p>

              {portalData.invoices.map((inv, i) => (
                <div key={i} className="p-5 rounded-2xl bg-indigo-950/40 border border-indigo-800/40 space-y-4">
                  <div className="flex justify-between items-center">
                    <div>
                      <span className="text-xs font-mono uppercase text-indigo-300">{inv.type} Invoice</span>
                      <h4 className="text-base font-extrabold text-white">{inv.invoiceNumber}</h4>
                    </div>
                    <span className="text-sm font-black text-white">
                      ZAR {inv.amount.toLocaleString('en-ZA', { minimumFractionDigits: 2 })}
                    </span>
                  </div>

                  <div className="text-xs text-gray-400 flex justify-between">
                    <span>Due Date: {inv.dueDate}</span>
                    <span className={inv.status === 'paid' ? 'text-emerald-400 font-bold' : 'text-amber-400 font-bold'}>
                      {inv.status.toUpperCase()}
                    </span>
                  </div>

                  {inv.status !== 'paid' && (
                    <a
                      href={inv.payfastUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="block text-center gradient-btn text-white text-xs font-bold py-3.5 px-4 rounded-xl shadow-lg hover:shadow-indigo-500/25 transition"
                    >
                      Pay ZAR {inv.amount.toFixed(2)} via PayFast
                    </a>
                  )}
                </div>
              ))}
            </div>

          </div>
        )}
      </div>
    </div>
  );
}
