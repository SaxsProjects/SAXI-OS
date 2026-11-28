/** Calls to the SAXI-OS API from the browser. The sign-in token stays in this browser's storage. */
export const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
const TOKEN_KEY = 'saxi_token';

export interface SessionUser {
  name: string;
  email: string;
  role: string;
}

export function getToken(): string | null {
  try {
    return typeof window === 'undefined' ? null : localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string) {
  localStorage.setItem(TOKEN_KEY, token);
}

/** Reads the name and role from the token for display only; the API checks the signature on every call. */
export function sessionUser(): SessionUser | null {
  const token = getToken();
  if (!token) return null;
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const p = JSON.parse(atob(part)) as { name?: string; email?: string; role?: string; exp?: number };
    if (p.exp && p.exp * 1000 < Date.now()) return null;
    return { name: p.name ?? 'Owner', email: p.email ?? '', role: p.role ?? 'owner' };
  } catch {
    return null;
  }
}

export function signOut() {
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage unavailable */
  }
  window.location.href = '/login';
}

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

/** Authenticated request. Sends the person to sign in when there is no session or it has expired. */
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken();
  if (!token) {
    window.location.href = '/login';
    throw new ApiError('Not signed in', 401);
  }
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: { ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...(init.headers ?? {}), Authorization: `Bearer ${token}` },
    });
  } catch {
    throw new ApiError('SAXI-OS could not be reached. It may be waking up; try again in a minute.', 0);
  }
  if (res.status === 401) {
    signOut();
    throw new ApiError('Your session has ended. Please sign in again.', 401);
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const message = body && typeof body.message === 'string' ? body.message : `Request failed (HTTP ${res.status})`;
    throw new ApiError(message, res.status);
  }
  return body as T;
}

export async function apiOnline(): Promise<boolean> {
  try {
    const res = await fetch(`${API_URL}/health`);
    return res.ok;
  } catch {
    return false;
  }
}

/** Rand in the Team Hub's format: R1 620.00 (space between thousands, point for cents). */
export function zar(amount: number | null | undefined): string {
  if (typeof amount !== 'number' || !Number.isFinite(amount)) return '—';
  const [whole, cents] = Math.abs(amount).toFixed(2).split('.');
  return `${amount < 0 ? '-' : ''}R${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')}.${cents}`;
}

export const rand = (cents: number | null | undefined) => (typeof cents === 'number' ? zar(cents / 100) : '—');

export const shortDate = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

export const label = (value: string | null | undefined) =>
  value ? value.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase()) : '—';
