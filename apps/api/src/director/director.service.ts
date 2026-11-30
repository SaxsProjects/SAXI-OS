import { forwardRef, Inject, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { AGENT_REGISTRY } from '@saxi-os/agent-contracts';
import { TasksService } from '../agents/tasks.service';
import { APPROVALS_REPOSITORY, ApprovalsRepository, CreateApprovalInput } from './approvals.repository';
import { WhatsappService } from '../notifications/whatsapp.service';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class DirectorService {
  private readonly twilioAccountSid: string;
  private readonly twilioAuthToken: string;
  private readonly twilioWhatsappFrom: string;

  constructor(
    @Inject(APPROVALS_REPOSITORY) private readonly approvals: ApprovalsRepository,
    private readonly tasksService: TasksService,
    @Optional() @Inject(forwardRef(() => WhatsappService)) private readonly whatsappService?: WhatsappService,
    private readonly audit?: AuditService,
  ) {
    this.twilioAccountSid = process.env.TWILIO_ACCOUNT_SID ?? '';
    this.twilioAuthToken = process.env.TWILIO_AUTH_TOKEN ?? '';
    this.twilioWhatsappFrom = process.env.TWILIO_WHATSAPP_FROM ?? 'whatsapp:+14155238886';
  }

  listAgents() {
    return AGENT_REGISTRY;
  }

  async sendWhatsappAlert(title: string, summary: string) {
    if (this.whatsappService) {
      const cloudRes = await this.whatsappService.sendOwnerApprovalAlert(title, summary);
      if (cloudRes.sent) {
        return { sent: true, provider: 'whatsapp-cloud' };
      }
    }

    if (!this.twilioAccountSid || !this.twilioAuthToken) {
      return { sent: false, reason: 'No active WhatsApp provider configured' };
    }

    try {
      const ownerPhone = process.env.OWNER_WHATSAPP_TO ?? '';
    if (!ownerPhone) return { sent: false, reason: 'OWNER_WHATSAPP_TO is not configured' };

    const url = `https://api.twilio.com/2010-04-01/Accounts/${this.twilioAccountSid}/Messages.json`;
      const auth = Buffer.from(`${this.twilioAccountSid}:${this.twilioAuthToken}`).toString('base64');
      const body = new URLSearchParams({
        From: this.twilioWhatsappFrom,
        To: ownerPhone,
        Body: `🚨 *SAXI OS Approval Required*\n\n*${title}*\n${summary}\n\nApprove via SAXI OS Dashboard.`,
      });

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body,
      });

      if (response.ok) {
        const data = (await response.json()) as { sid: string };
        return { sent: true, messageSid: data.sid, provider: 'twilio' };
      }
    } catch {
      // Fallback
    }

    return { sent: false, reason: 'Dispatch failed' };
  }

  async requestApproval(input: CreateApprovalInput) {
    const approval = await this.approvals.create(input);
    await this.audit?.record({ actorType: 'system', actorId: input.agentKey, action: 'approval.created', entityType: 'approval', entityId: approval.id, metadata: { taskId: input.taskId, title: input.title } });
    await this.tasksService.updateStatus(input.taskId, 'needs_approval');

    if (input.notifyChannel === 'whatsapp') {
      await this.sendWhatsappAlert(input.title, input.summary ?? '');
    }

    return approval;
  }

  async listApprovals(status: 'pending' | 'approved' | 'rejected' = 'pending') {
    return this.approvals.findByStatus(status);
  }

  async getApproval(id: string) {
    return this.approvals.findById(id);
  }

  async decide(id: string, decision: 'approve' | 'reject', note?: string) {
    const existing = await this.approvals.findById(id);
    if (!existing) {
      throw new NotFoundException(`Approval ${id} not found`);
    }
    const status = decision === 'approve' ? 'approved' : 'rejected';
    const updated = await this.approvals.decide(id, status, note);
    await this.audit?.record({ actorType: 'system', actorId: 'director', action: `approval.${status}`, entityType: 'approval', entityId: id, metadata: { taskId: existing.taskId, note: note ?? null } });
    await this.tasksService.updateStatus(existing.taskId, decision === 'approve' ? 'queued' : 'cancelled');
    return updated;
  }
}
