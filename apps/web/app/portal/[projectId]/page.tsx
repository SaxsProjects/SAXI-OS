export default async function CustomerPortalPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;

  return (
    <div className="min-h-screen bg-slate-950 text-gray-100 font-sans p-6 md:p-12">
      <div className="max-w-5xl mx-auto space-y-8">
        {/* Header Banner */}
        <div className="glass-panel p-8 rounded-3xl border-l-4 border-l-indigo-500 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <div className="flex items-center space-x-2 text-xs font-mono text-indigo-400 mb-2">
              <span>SAXI CLIENT PORTAL</span>
              <span>•</span>
              <span>PROJECT ID: {projectId}</span>
            </div>
            <h1 className="text-3xl font-extrabold text-white">Client Development Dashboard</h1>
            <p className="text-sm text-gray-400 mt-1">Real-time milestones, deliverables, documents, and payments</p>
          </div>

          <div className="flex items-center space-x-3">
            <span className="bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-xs px-3 py-1.5 rounded-full font-semibold">
              ● Active Development
            </span>
          </div>
        </div>

        {/* Deliverables & PayFast Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="glass-panel p-6 rounded-2xl md:col-span-2 space-y-4">
            <h3 className="text-lg font-bold text-white">Project Deliverables & Milestones</h3>
            
            <div className="space-y-3">
              <div className="p-4 rounded-xl bg-gray-900/60 border border-gray-800 flex justify-between items-center">
                <div>
                  <h4 className="text-sm font-semibold text-white">1. Business Requirements (BRD/SRS)</h4>
                  <p className="text-xs text-gray-400">Validated by Business Analyst Agent</p>
                </div>
                <span className="text-xs text-emerald-400 font-mono">Completed ✓</span>
              </div>

              <div className="p-4 rounded-xl bg-gray-900/60 border border-gray-800 flex justify-between items-center">
                <div>
                  <h4 className="text-sm font-semibold text-white">2. Full-Stack Web App Development</h4>
                  <p className="text-xs text-gray-400">Developer Coordinator & Code Review Agents</p>
                </div>
                <span className="text-xs text-emerald-400 font-mono">In Progress ⚡</span>
              </div>

              <div className="p-4 rounded-xl bg-gray-900/60 border border-gray-800 flex justify-between items-center">
                <div>
                  <h4 className="text-sm font-semibold text-white">3. Automated 12-Point QA Gate Audit</h4>
                  <p className="text-xs text-gray-400">Accessibility, Performance, Security & SEO</p>
                </div>
                <span className="text-xs text-amber-400 font-mono">Queued ⏳</span>
              </div>
            </div>
          </div>

          <div className="glass-panel p-6 rounded-2xl space-y-4">
            <h3 className="text-lg font-bold text-white">Payment & Invoices</h3>
            <p className="text-xs text-gray-400">Secure South Africa PayFast Integration</p>

            <div className="p-4 rounded-xl bg-indigo-950/40 border border-indigo-800/40 space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-xs text-gray-300">Deposit Invoice</span>
                <span className="text-xs font-bold text-white">ZAR 5,000.00</span>
              </div>

              <a
                href={`https://www.payfast.co.za/eng/process?merchant_id=36591953&merchant_key=ferqarait7uxc&amount=5000.00&item_name=Project+Deposit+${projectId}`}
                target="_blank"
                rel="noreferrer"
                className="block text-center gradient-btn text-white text-xs font-bold py-3 px-4 rounded-xl shadow-lg"
              >
                Pay via PayFast
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
