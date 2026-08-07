'use client';

import { useState } from 'react';

export default function LoginPage() {
  const [email, setEmail] = useState('owner@saxi.co.za');
  const [password, setPassword] = useState('OwnerPass123!');
  const [statusMessage, setStatusMessage] = useState('');
  const [isSuccess, setIsSuccess] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setStatusMessage('Authenticating with SAXI OS Core...');

    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
      const res = await fetch(`${apiUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.message || 'Invalid email or password');
      }

      const data = await res.json();
      localStorage.setItem('saxi_token', data.accessToken);
      setIsSuccess(true);
      setStatusMessage(`Authenticated as ${data.user.name} (${data.user.role}). Redirecting to Admin Dashboard...`);

      setTimeout(() => {
        window.location.href = '/admin';
      }, 1000);
    } catch (err: any) {
      setIsSuccess(false);
      setStatusMessage(err.message || 'Connection failed to API server at http://localhost:3001');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-gray-950 via-slate-900 to-indigo-950">
      <div className="w-full max-w-md glass-panel p-8 rounded-2xl shadow-2xl">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-indigo-600/20 text-indigo-400 mb-4 border border-indigo-500/30">
            <span className="text-3xl font-extrabold tracking-tighter gradient-text">SX</span>
          </div>
          <h1 className="text-3xl font-extrabold gradient-text">SAXI OS</h1>
          <p className="text-sm text-gray-400 mt-1">SAXS Projects — AI Operating System</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2">
              Email Address
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-gray-900/80 border border-gray-700/80 focus:border-indigo-500 rounded-xl px-4 py-3 text-white placeholder-gray-500 outline-none transition"
              placeholder="owner@saxi.co.za"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2">
              Password
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-gray-900/80 border border-gray-700/80 focus:border-indigo-500 rounded-xl px-4 py-3 text-white placeholder-gray-500 outline-none transition"
              placeholder="••••••••"
              required
            />
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full gradient-btn text-white font-bold py-3.5 px-4 rounded-xl shadow-lg hover:shadow-indigo-500/25 transition duration-200 disabled:opacity-50"
          >
            {isLoading ? 'Authenticating...' : 'Sign In to SAXI OS'}
          </button>
        </form>

        {statusMessage && (
          <div
            className={`mt-6 p-4 rounded-xl text-xs font-mono border ${
              isSuccess
                ? 'bg-emerald-950/40 border-emerald-500/30 text-emerald-300'
                : 'bg-rose-950/40 border-rose-500/30 text-rose-300'
            }`}
          >
            {statusMessage}
          </div>
        )}
      </div>
    </main>
  );
}
