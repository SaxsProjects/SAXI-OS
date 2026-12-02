'use client';

import { useState, type FormEvent } from 'react';
import { API_URL, setToken } from '../../lib/api';
import { IconLock } from '../../lib/icons';
import { PasswordInput } from '../../lib/PasswordInput';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`${API_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(res.status === 401 ? 'That email and password do not match.' : body.message || 'Sign-in failed.');
      setToken(body.accessToken);
      window.location.href = '/admin';
    } catch (err) {
      setError(err instanceof TypeError ? 'SAXI-OS is waking up or unreachable. Wait a minute and try again.' : (err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="auth-page">
      <header className="auth-header">
        <span className="auth-logo">
          <img src="/logo-mark.png" alt="" className="auth-mark" />
          <img src="/logo-wordmark.png" alt="SaxsProjects" className="auth-word" />
        </span>
        <span className="auth-header-tag">SAXI-OS</span>
      </header>
      <main className="auth-main" id="main">
        <section className="auth-card" aria-labelledby="auth-title">
          <span className="auth-icon" aria-hidden="true"><IconLock size={20} /></span>
          <h1 id="auth-title" className="auth-title">Sign in</h1>
          <p className="auth-subtitle">The SaxsProjects operations system. Founder and staff only.</p>
          <form className="auth-form" onSubmit={submit} noValidate>
            <div className="field">
              <label htmlFor="email">Email</label>
              <input id="email" className="input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div className="field">
              <label htmlFor="password">Password</label>
              <PasswordInput id="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </div>
            {error && <div className="notice-box notice-error" role="alert">{error}</div>}
            <button className="btn btn-primary btn-lg btn-block" disabled={busy || !email || !password}>
              {busy ? 'Signing in…' : 'Sign in'}
            </button>
          </form>
        </section>
        <p className="auth-footnote">SaxsProjects (Pty) Ltd · SAXI-OS</p>
      </main>
    </div>
  );
}
