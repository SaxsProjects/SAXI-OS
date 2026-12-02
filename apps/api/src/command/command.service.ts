import { BadRequestException, Inject, Injectable, Logger, Optional } from '@nestjs/common';
import type { AiGatewayClient } from '@saxi-os/ai-gateway';
import { DirectorService } from '../director/director.service';
import { FinanceService } from '../finance/finance.service';
import { integrationStatus } from '../health/integrations';

export const AI_GATEWAY = Symbol('AI_GATEWAY');

/** The complete set of things the Command Center can do. Anything else is "unknown". */
export const INTENTS = ['list_approvals', 'list_invoices', 'list_quotes', 'list_agents', 'integration_status', 'decide_approval', 'help'] as const;
export type Intent = (typeof INTENTS)[number];

const INVOICE_STATUSES = ['draft', 'sent', 'paid', 'overdue', 'cancelled'];
const QUOTE_STATUSES = ['draft', 'sent', 'accepted', 'rejected', 'expired'];

export interface ParsedCommand {
  intent: Intent | 'unknown';
  status?: string;
  decision?: 'approve' | 'reject';
  /** "2" (position in the pending list), an id prefix, or words from the approval title. */
  approvalRef?: string;
}

export interface ProposedAction {
  type: 'decide_approval';
  approvalId: string;
  decision: 'approve' | 'reject';
  title: string;
  /** The client must call this endpoint itself after the user confirms; nothing is executed here. */
  endpoint: string;
}

export interface CommandResponse {
  intent: Intent | 'unknown';
  method: 'rules' | 'llm' | 'none';
  reply: string;
  data?: unknown;
  proposedAction?: ProposedAction;
}

const HELP = 'Try: "show pending approvals", "list unpaid invoices", "list draft quotes", "which integrations are configured?", "list agents", or "approve #1" / "reject Q-2002". Approvals always need you to confirm.';

/**
 * Natural-language Command Center. Read-only intents execute immediately; approve/reject is
 * only ever *proposed* (the UI must confirm via the existing decision endpoint), so neither a
 * misparse nor text injected into an approval title can change state.
 */
@Injectable()
export class CommandService {
  private readonly logger = new Logger(CommandService.name);

  constructor(
    private readonly director: DirectorService,
    private readonly finance: FinanceService,
    @Optional() @Inject(AI_GATEWAY) private readonly ai?: AiGatewayClient,
  ) {}

  /** Deterministic parser for common phrasings. Returns 'unknown' rather than guessing. */
  static parseRules(text: string): ParsedCommand {
    const t = text.toLowerCase().trim();
    if (!t || /^(help|\?|what can you do)/.test(t)) return { intent: 'help' };

    const decide = t.match(/^(approve|reject|decline)\s+(.+)$/);
    if (decide) return { intent: 'decide_approval', decision: decide[1] === 'approve' ? 'approve' : 'reject', approvalRef: decide[2].replace(/^(approval|the)\s+/, '').trim() };

    if (/\bapprovals?\b|\binbox\b|\bwaiting (on|for) me\b/.test(t)) return { intent: 'list_approvals' };
    if (/\bintegrations?\b|\bconfigured\b|\bconnected\b/.test(t)) return { intent: 'integration_status' };
    if (/\bagents?\b/.test(t)) return { intent: 'list_agents' };

    const isInvoice = /\binvoices?\b/.test(t);
    const isQuote = /\bquot(e|es|ation|ations)\b/.test(t);
    if (isInvoice || isQuote) {
      const allowed = isInvoice ? INVOICE_STATUSES : QUOTE_STATUSES;
      let status = allowed.find((s) => new RegExp(`\\b${s}\\b`).test(t));
      if (!status && isInvoice && /\b(unpaid|outstanding|open)\b/.test(t)) status = 'sent';
      return { intent: isInvoice ? 'list_invoices' : 'list_quotes', status };
    }
    return { intent: 'unknown' };
  }

  /** Strictly validates a model's proposed parse; anything off-whitelist becomes 'unknown'. */
  static validateParsed(raw: unknown): ParsedCommand {
    if (!raw || typeof raw !== 'object') return { intent: 'unknown' };
    const r = raw as Record<string, unknown>;
    const intent = typeof r.intent === 'string' && (INTENTS as readonly string[]).includes(r.intent) ? (r.intent as Intent) : 'unknown';
    const out: ParsedCommand = { intent };
    const allowedStatus = intent === 'list_invoices' ? INVOICE_STATUSES : intent === 'list_quotes' ? QUOTE_STATUSES : [];
    if (typeof r.status === 'string' && allowedStatus.includes(r.status)) out.status = r.status;
    if (intent === 'decide_approval') {
      if (r.decision !== 'approve' && r.decision !== 'reject') return { intent: 'unknown' };
      if (typeof r.approvalRef !== 'string' || !r.approvalRef.trim() || r.approvalRef.length > 120) return { intent: 'unknown' };
      out.decision = r.decision;
      out.approvalRef = r.approvalRef.trim();
    }
    return out;
  }

  private llmConfigured(): boolean {
    return Boolean(this.ai && (process.env.OLLAMA_BASE_URL || process.env.OPENROUTER_API_KEY));
  }

  private async parseWithLlm(text: string): Promise<ParsedCommand> {
    const prompt = [
      'You convert an operator\'s request into JSON for a business dashboard. Reply with ONE JSON object and nothing else.',
      `Allowed "intent" values: ${INTENTS.join(', ')}, unknown.`,
      `For list_invoices, optional "status" one of: ${INVOICE_STATUSES.join(', ')}. For list_quotes: ${QUOTE_STATUSES.join(', ')}.`,
      'For decide_approval include "decision" ("approve" or "reject") and "approvalRef" (the number, id or words identifying it).',
      'If the request is anything else, use {"intent":"unknown"}. Never invent other fields.',
      `Request: ${JSON.stringify(text.slice(0, 500))}`,
    ].join('\n');
    const res = await this.ai!.generate({ category: 'structured_extraction', prompt });
    const match = res.text.match(/\{[\s\S]*\}/);
    if (!match) return { intent: 'unknown' };
    try {
      return CommandService.validateParsed(JSON.parse(match[0]));
    } catch {
      return { intent: 'unknown' };
    }
  }

  async handle(text: string): Promise<CommandResponse> {
    if (typeof text !== 'string') throw new BadRequestException('text is required');
    const input = text.trim();
    if (input.length > 500) throw new BadRequestException('Command is too long (max 500 characters)');

    let parsed = CommandService.parseRules(input);
    let method: CommandResponse['method'] = parsed.intent === 'unknown' ? 'none' : 'rules';
    if (parsed.intent === 'unknown' && this.llmConfigured()) {
      try {
        parsed = await this.parseWithLlm(input);
        method = 'llm';
      } catch (err) {
        this.logger.warn(`LLM command parsing failed: ${(err as Error).message}`);
      }
    }
    return this.execute(parsed, method);
  }

  private async execute(p: ParsedCommand, method: CommandResponse['method']): Promise<CommandResponse> {
    switch (p.intent) {
      case 'help':
        return { intent: 'help', method, reply: HELP };
      case 'list_approvals': {
        const items = await this.director.listApprovals('pending');
        return { intent: p.intent, method, reply: items.length ? `${items.length} pending approval${items.length === 1 ? '' : 's'}.` : 'No pending approvals.', data: items.map((a, i) => ({ ref: i + 1, id: a.id, title: a.title, agentKey: a.agentKey, createdAt: a.createdAt })) };
      }
      case 'list_invoices':
      case 'list_quotes': {
        const kind = p.intent === 'list_invoices' ? 'invoice' : 'quote';
        const items = await this.finance.listDocuments(kind, p.status, 20);
        const label = `${p.status ? `${p.status} ` : ''}${kind}${items.length === 1 ? '' : 's'}`;
        return { intent: p.intent, method, reply: items.length ? `${items.length} ${label} (newest first, max 20).` : `No ${label} found.`, data: items };
      }
      case 'list_agents': {
        const agents = this.director.listAgents() as Array<{ key: string; name: string; department?: string; status?: string }>;
        return { intent: p.intent, method, reply: `${agents.length} agents registered.`, data: agents.map((a) => ({ key: a.key, name: a.name, department: a.department, status: a.status })) };
      }
      case 'integration_status': {
        const status = integrationStatus();
        const missing = Object.entries(status).filter(([, v]) => !v.configured).map(([k]) => k);
        return { intent: p.intent, method, reply: missing.length ? `Not configured: ${missing.join(', ')}.` : 'All integrations have their configuration present.', data: status };
      }
      case 'decide_approval':
        return this.proposeDecision(p, method);
      default:
        return { intent: 'unknown', method, reply: `I didn't understand that. ${HELP}` };
    }
  }

  /** Resolves exactly one pending approval; ambiguity or no match is reported, never guessed. */
  private async proposeDecision(p: ParsedCommand, method: CommandResponse['method']): Promise<CommandResponse> {
    const pending = await this.director.listApprovals('pending');
    const ref = (p.approvalRef ?? '').replace(/^#/, '').trim().toLowerCase();
    let matches = pending;
    if (/^\d{1,3}$/.test(ref)) {
      const idx = Number(ref) - 1;
      matches = pending[idx] ? [pending[idx]] : [];
    } else if (/^[0-9a-f-]{6,36}$/.test(ref)) {
      matches = pending.filter((a) => a.id.toLowerCase().startsWith(ref));
    } else {
      const words = ref.split(/\s+/).filter((w) => w.length > 1);
      matches = words.length ? pending.filter((a) => words.every((w) => a.title.toLowerCase().includes(w))) : [];
    }
    if (matches.length !== 1) {
      return {
        intent: 'decide_approval', method,
        reply: matches.length === 0 ? `No pending approval matches "${p.approvalRef}". Say "show pending approvals" to see the list.` : `"${p.approvalRef}" matches ${matches.length} approvals; be more specific (e.g. "${p.decision} #1").`,
        data: matches.map((a) => ({ id: a.id, title: a.title })),
      };
    }
    const a = matches[0];
    return {
      intent: 'decide_approval', method,
      reply: `Ready to ${p.decision} "${a.title}". Confirm to proceed.`,
      proposedAction: { type: 'decide_approval', approvalId: a.id, decision: p.decision!, title: a.title, endpoint: `/director/approvals/${a.id}/decision` },
    };
  }
}
