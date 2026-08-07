'use client';

import { useState } from 'react';

export default function HomePage() {
  const [businessName, setBusinessName] = useState('');
  const [contactName, setContactName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [serviceInterest, setServiceInterest] = useState('Web & Web App Development');
  const [statusMsg, setStatusMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

  const handleLeadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setStatusMsg('Submitting project brief to SAXI AI Agents...');

    try {
      const res = await fetch(`${apiUrl}/sales/leads`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessName,
          contactName,
          email,
          phone,
          serviceInterest,
        }),
      });

      if (!res.ok) {
        throw new Error('Failed to send project request.');
      }

      setStatusMsg('🚀 Request received! SAXI AI Agents are generating your quote & BRD. Check your WhatsApp/Email shortly!');
      setBusinessName('');
      setContactName('');
      setEmail('');
      setPhone('');
    } catch (err: any) {
      setStatusMsg(`❌ Error: ${err.message}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-gray-100 font-sans">
      {/* Top Navbar */}
      <nav className="glass-panel sticky top-0 z-50 border-b border-gray-800/80 px-6 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center font-bold text-indigo-400 text-lg">
              SX
            </div>
            <div>
              <span className="text-xl font-extrabold tracking-tight gradient-text">SAXS Projects</span>
              <span className="hidden sm:inline text-xs text-gray-400 ml-2">| Software & Digital Technology</span>
            </div>
          </div>

          <div className="flex items-center space-x-4">
            <a
              href="#quote"
              className="gradient-btn text-white text-xs font-bold px-4 py-2.5 rounded-xl shadow-lg"
            >
              Get Instant Quote
            </a>
            <a
              href="/login"
              className="bg-gray-800 hover:bg-gray-700 text-gray-200 text-xs px-4 py-2.5 rounded-xl transition border border-gray-700 font-semibold"
            >
              Owner Sign In
            </a>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="max-w-7xl mx-auto px-6 pt-16 pb-20 text-center space-y-8">
        <div className="inline-flex items-center space-x-2 bg-indigo-500/10 border border-indigo-500/20 px-4 py-1.5 rounded-full text-xs text-indigo-300 font-mono">
          <span>✨ Powered by SAXI Autonomous AI Operating System</span>
        </div>

        <h1 className="text-4xl sm:text-6xl font-black text-white leading-tight max-w-4xl mx-auto">
          We Build <span className="gradient-text">State-of-the-Art</span> Web Apps, Mobile Solutions & AI Automation
        </h1>

        <p className="text-base sm:text-lg text-gray-400 max-w-2xl mx-auto leading-relaxed">
          SAXS Projects provides end-to-end technology solutions for businesses across South Africa. From custom web applications to automated AI workflows and payment integrations.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-4 pt-4">
          <a
            href="#quote"
            className="gradient-btn text-white font-bold text-sm px-8 py-4 rounded-2xl shadow-xl hover:shadow-indigo-500/25 transition"
          >
            Start Your Project Today ➔
          </a>
          <a
            href="/portal/proj-1001?token=token-saxi-secret-1001"
            className="glass-card text-gray-200 font-bold text-sm px-8 py-4 rounded-2xl border border-gray-700 hover:border-indigo-500/40 transition"
          >
            View Demo Client Portal 🔒
          </a>
        </div>
      </section>

      {/* Services Grid */}
      <section className="max-w-7xl mx-auto px-6 py-16 space-y-12">
        <div className="text-center space-y-3">
          <h2 className="text-3xl font-extrabold text-white">Our Technology Services</h2>
          <p className="text-sm text-gray-400">Tailored digital engineering for modern enterprises</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="glass-card p-8 rounded-3xl space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-blue-500/10 border border-blue-500/20 text-blue-400 flex items-center justify-center text-2xl">
              🌐
            </div>
            <h3 className="text-xl font-bold text-white">Website & Web App Development</h3>
            <p className="text-xs text-gray-400 leading-relaxed">
              High-performance Next.js, Vite, and React web applications built with modern glassmorphism UI and SEO best practices.
            </p>
          </div>

          <div className="glass-card p-8 rounded-3xl space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-purple-500/10 border border-purple-500/20 text-purple-400 flex items-center justify-center text-2xl">
              🤖
            </div>
            <h3 className="text-xl font-bold text-white">Custom AI & Automation Solutions</h3>
            <p className="text-xs text-gray-400 leading-relaxed">
              Automated 2-way WhatsApp bots, AI agents, document processing, and n8n workflow integrations.
            </p>
          </div>

          <div className="glass-card p-8 rounded-3xl space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center text-2xl">
              💳
            </div>
            <h3 className="text-xl font-bold text-white">PayFast & Payment Gateways</h3>
            <p className="text-xs text-gray-400 leading-relaxed">
              Instant South Africa PayFast, Credit Card, and Instant EFT link generation with automated invoice receipts.
            </p>
          </div>
        </div>
      </section>

      {/* Interactive AI Lead Quote Estimator Form */}
      <section id="quote" className="max-w-4xl mx-auto px-6 py-16">
        <div className="glass-panel p-8 sm:p-12 rounded-3xl space-y-8 border-indigo-500/30">
          <div className="text-center space-y-2">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white">Request an Instant Project Quote</h2>
            <p className="text-xs sm:text-sm text-gray-400">
              Submit your requirements below — SAXI OS AI Agents will analyze your brief and generate a quote automatically.
            </p>
          </div>

          <form onSubmit={handleLeadSubmit} className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2">
                  Company / Business Name
                </label>
                <input
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="e.g. Apex Digital Solutions"
                  className="w-full bg-gray-900 border border-gray-700 rounded-xl px-4 py-3 text-xs text-white placeholder-gray-500 outline-none focus:border-indigo-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2">
                  Contact Person Name
                </label>
                <input
                  type="text"
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="e.g. Sipho Ndlovu"
                  className="w-full bg-gray-900 border border-gray-700 rounded-xl px-4 py-3 text-xs text-white placeholder-gray-500 outline-none focus:border-indigo-500"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2">
                  Email Address
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="sipho@apexdigital.co.za"
                  className="w-full bg-gray-900 border border-gray-700 rounded-xl px-4 py-3 text-xs text-white placeholder-gray-500 outline-none focus:border-indigo-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2">
                  Phone / WhatsApp Number
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+27 82 999 0000"
                  className="w-full bg-gray-900 border border-gray-700 rounded-xl px-4 py-3 text-xs text-white placeholder-gray-500 outline-none focus:border-indigo-500"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2">
                Service Interest / Requirements
              </label>
              <select
                value={serviceInterest}
                onChange={(e) => setServiceInterest(e.target.value)}
                className="w-full bg-gray-900 border border-gray-700 rounded-xl px-4 py-3 text-xs text-white outline-none focus:border-indigo-500"
              >
                <option value="Web & Web App Development">Website & Web Application Development</option>
                <option value="Mobile App Development">Mobile Application Development (iOS & Android)</option>
                <option value="Custom AI Solution & WhatsApp Automation">Custom AI Solutions & WhatsApp Automation</option>
                <option value="PayFast System Integration">PayFast & System Integration</option>
                <option value="Maintenance & Hosting">Maintenance, Security & Cloud Hosting</option>
              </select>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full gradient-btn text-white font-bold py-4 rounded-xl shadow-lg hover:shadow-indigo-500/25 transition disabled:opacity-50 text-xs sm:text-sm uppercase tracking-wider"
            >
              {isSubmitting ? 'Submitting to SAXI OS...' : 'Submit Project Request to SAXI Agents'}
            </button>
          </form>

          {statusMsg && (
            <div className="p-4 rounded-xl bg-indigo-950/40 border border-indigo-800/40 text-xs font-mono text-indigo-300">
              {statusMsg}
            </div>
          )}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-gray-800/80 px-6 py-8 text-center text-xs text-gray-500">
        <p>© 2026 SAXS Projects (www.saxsprojects.co.za). All rights reserved. Powered by SAXI OS.</p>
      </footer>
    </div>
  );
}
