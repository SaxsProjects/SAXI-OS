import { Injectable, BadRequestException, Logger, OnModuleDestroy, Optional } from '@nestjs/common';
import { Pool } from 'pg';
import { TasksService } from '../agents/tasks.service';
import { FinanceService, CreateQuotePayload } from '../finance/finance.service';
import { EmailService } from '../notifications/email.service';

type NotificationResult = 'sent' | 'skipped' | 'failed';

export interface LeadInput {
  contactName: string;
  businessName: string;
  email: string;
  phone?: string;
  serviceInterest: string;
  notes?: string;
}

@Injectable()
export class SalesService implements OnModuleDestroy {
  private readonly pool = process.env.DATABASE_URL ? new Pool({ connectionString: process.env.DATABASE_URL, max: 5 }) : null;
  private readonly logger = new Logger(SalesService.name);

  constructor(
    private readonly tasksService: TasksService,
    private readonly financeService: FinanceService,
    @Optional() private readonly emailService?: EmailService,
  ) {}

  async onModuleDestroy() {
    if (this.pool) await this.pool.end();
  }

  async handleLead(input: LeadInput) {
    if (!input.contactName || !input.email || !input.businessName || !input.serviceInterest) {
      throw new BadRequestException('contactName, email, businessName, and serviceInterest are required');
    }

    let leadId: string | undefined;
    let customerId: string | undefined;

    if (this.pool) {
      const client = await this.pool.connect();
      try {
        await client.query('BEGIN');
        const customer = await client.query(
          `INSERT INTO core.customers (business_name, contact_name, email, phone)
           VALUES ($1, $2, lower($3), $4)
           ON CONFLICT DO NOTHING
           RETURNING id`,
          [input.businessName.trim(), input.contactName.trim(), input.email.trim(), input.phone ?? null],
        );
        if (customer.rows[0]) customerId = customer.rows[0].id;
        else {
          const existing = await client.query(
            'SELECT id FROM core.customers WHERE lower(email) = lower($1) LIMIT 1',
            [input.email.trim()],
          );
          customerId = existing.rows[0]?.id;
        }

        const lead = await client.query(
          `INSERT INTO core.leads (customer_id, contact_name, business_name, email, phone, service_interest, notes)
           VALUES ($1, $2, $3, lower($4), $5, $6, $7)
           RETURNING id, status`,
          [customerId ?? null, input.contactName.trim(), input.businessName.trim(), input.email.trim(), input.phone ?? null, input.serviceInterest.trim(), input.notes ?? null],
        );
        leadId = lead.rows[0].id;
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    }

    const task = await this.tasksService.createTask({
      agentKey: 'sales',
      type: 'handle_lead',
      payload: { ...input, ...(leadId ? { leadId, customerId } : {}) } as unknown as Record<string, unknown>,
      requestedBy: 'system',
    });

    const notifications = await this.notifyLead(input);

    // A submitted lead is not automatically "qualified". Qualification is a later business decision.
    return {
      taskId: task.id,
      ...(leadId ? { leadId, customerId } : {}),
      leadStatus: 'new',
      contactName: input.contactName,
      businessName: input.businessName,
      notifications,
    };
  }

  /**
   * Emails the business about the new lead and sends the person a short acknowledgement.
   * Best-effort: the lead is already saved, so an email problem never loses it.
   */
  private async notifyLead(input: LeadInput): Promise<{ owner: NotificationResult; customer: NotificationResult }> {
    if (!this.emailService?.isConfigured()) return { owner: 'skipped', customer: 'skipped' };
    const company = process.env.COMPANY_NAME || 'SAXS Projects';
    const ownerTo = process.env.LEAD_NOTIFY_EMAIL || process.env.COMPANY_EMAIL || process.env.OWNER_EMAIL || '';
    const attempt = async (fn: () => Promise<unknown>): Promise<NotificationResult> => {
      try {
        await fn();
        return 'sent';
      } catch (err) {
        this.logger.error(`Lead notification failed: ${(err as Error).message}`);
        return 'failed';
      }
    };
    const owner: NotificationResult = ownerTo
      ? await attempt(() => this.emailService!.send({
          to: ownerTo,
          replyTo: input.email.trim(),
          subject: `New lead: ${input.businessName.trim()} (${input.serviceInterest.trim()})`,
          text: [
            `Name: ${input.contactName.trim()}`,
            `Business: ${input.businessName.trim()}`,
            `Email: ${input.email.trim()}`,
            input.phone ? `Phone: ${input.phone}` : null,
            `Interested in: ${input.serviceInterest.trim()}`,
            input.notes ? `\nNotes:\n${input.notes}` : null,
            '\nReply to this email to answer them directly.',
          ].filter(Boolean).join('\n'),
        }))
      : 'skipped';
    const customer = await attempt(() => this.emailService!.send({
      to: input.email.trim(),
      replyTo: ownerTo || undefined,
      subject: `${company}: we received your enquiry`,
      text: [
        `Hi ${input.contactName.trim()},`,
        '',
        `Thank you for contacting ${company} about ${input.serviceInterest.trim()}.`,
        'We will reply within one business day with next steps and a written quotation.',
        '',
        company,
      ].join('\n'),
    }));
    return { owner, customer };
  }

  async createQuotation(quotePayload: CreateQuotePayload) {
    return this.financeService.createQuoteTask(quotePayload, 'sales');
  }
}
