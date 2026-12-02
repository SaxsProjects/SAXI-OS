import { BadGatewayException, Injectable, ServiceUnavailableException } from '@nestjs/common';

/**
 * Client for the SaxsProjects Team Hub integration API (`/api/integrations/v1`).
 *
 * The Team Hub is the company's system of record for money: quotations, invoices, payments and payouts
 * live there and only the founder issues or records them. SAXI-OS reads that data and saves *draft*
 * proposals for the founder to review. The key is made in the hub (Settings > Connected systems) and set
 * as TEAM_HUB_API_KEY; it never leaves the server.
 *
 * Privacy: the hub sends no personal information (names, emails, phone numbers, addresses, messages), and
 * this client also keeps only an allow-list of non-personal fields, so nothing personal can reach SAXI-OS's
 * agents or any outside AI service even if the hub's responses change. Never pass hub data to the AI gateway
 * with anything added back.
 */
export type HubScope = 'clients:read' | 'quotations:read' | 'invoices:read' | 'enquiries:read' | 'proposals:draft';

export interface HubDraftProposal {
  client_id: number;
  title: string;
  service?: 'website' | 'web_app' | 'mobile_app' | 'ecommerce' | 'automation' | 'it_support' | 'custom';
  introduction?: string;
  need?: string;
  solution?: string;
  scope?: string;
  timeline?: string;
  why_us?: string;
}

/** Non-personal fields SAXI-OS may hold from the hub: IDs, statuses, dates and amounts. */
const ALLOWED: Record<'clients' | 'quotations' | 'invoices' | 'enquiries' | 'proposal', readonly string[]> = {
  clients: ['id', 'kind', 'label', 'created_at'],
  quotations: ['id', 'number', 'client_id', 'project_id', 'status', 'issue_date', 'subtotal_cents', 'vat_cents', 'total_cents'],
  invoices: [
    'id', 'number', 'client_id', 'project_id', 'status', 'issue_date', 'due_date', 'subtotal_cents', 'vat_cents', 'total_cents',
    'paid_cents', 'credited_cents', 'balance_cents', 'overdue',
  ],
  enquiries: ['id', 'service', 'source', 'status', 'client_id', 'created_at'],
  proposal: ['id', 'client_id', 'status', 'service'],
};

export function keepAllowed(kind: keyof typeof ALLOWED, row: unknown): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!row || typeof row !== 'object') return out;
  for (const key of ALLOWED[kind]) {
    const value = (row as Record<string, unknown>)[key];
    if (value === null || ['string', 'number', 'boolean'].includes(typeof value)) out[key] = value;
  }
  return out;
}

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

export function teamHubConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.TEAM_HUB_URL && env.TEAM_HUB_API_KEY);
}

@Injectable()
export class TeamHubClient {
  private fetcher: FetchLike = (url, init) => fetch(url, init);

  /** For tests. */
  useFetch(fetcher: FetchLike): void {
    this.fetcher = fetcher;
  }

  private base(): { url: string; key: string } {
    const url = (process.env.TEAM_HUB_URL ?? '').replace(/\/+$/, '');
    const key = process.env.TEAM_HUB_API_KEY ?? '';
    if (!url || !key) throw new ServiceUnavailableException('The Team Hub is not connected (TEAM_HUB_URL and TEAM_HUB_API_KEY)');
    if (!/^https:\/\//.test(url) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(url)) {
      throw new ServiceUnavailableException('TEAM_HUB_URL must use https');
    }
    return { url, key };
  }

  private async call<T>(path: string, init: RequestInit = {}): Promise<T> {
    const { url, key } = this.base();
    let res: Response;
    try {
      res = await this.fetcher(`${url}/api/integrations/v1${path}`, {
        ...init,
        headers: { 'X-Api-Key': key, Accept: 'application/json', ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      throw new BadGatewayException('The Team Hub could not be reached');
    }
    if (!res.ok) {
      // Never echo the key; the hub's own message is safe to pass on.
      let detail = `${res.status}`;
      try {
        const body = (await res.json()) as { detail?: unknown };
        if (typeof body.detail === 'string') detail = `${res.status} ${body.detail}`;
      } catch {
        /* not JSON */
      }
      throw new BadGatewayException(`Team Hub refused the request: ${detail}`);
    }
    return (await res.json()) as T;
  }

  private async list(kind: 'clients' | 'quotations' | 'invoices' | 'enquiries') {
    const rows = await this.call<unknown>(`/${kind}`);
    return Array.isArray(rows) ? rows.map((r) => keepAllowed(kind, r)) : [];
  }

  clients() {
    return this.list('clients');
  }

  quotations() {
    return this.list('quotations');
  }

  invoices() {
    return this.list('invoices');
  }

  enquiries() {
    return this.list('enquiries');
  }

  async draftProposal(body: HubDraftProposal) {
    return keepAllowed('proposal', await this.call<unknown>('/proposals', { method: 'POST', body: JSON.stringify(body) }));
  }
}
