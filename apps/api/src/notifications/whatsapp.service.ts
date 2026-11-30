import { Injectable, Logger, Inject, forwardRef, Optional } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { DirectorService } from '../director/director.service';

/** The parts of a WhatsApp Cloud API webhook payload that SAXI reads. */
export interface WhatsappWebhookPayload {
  entry?: { changes?: { value?: { messages?: { from?: string; type?: string; text?: { body?: string } }[] } }[] }[];
}

/**
 * WhatsApp through Meta's official WhatsApp Business Cloud API.
 *
 * Sending needs WHATSAPP_CLOUD_TOKEN and WHATSAPP_PHONE_NUMBER_ID. Incoming messages arrive on the
 * webhook (WhatsappController), which is verified with WHATSAPP_VERIFY_TOKEN (set-up handshake) and
 * WHATSAPP_APP_SECRET (signature on every delivery). Without configuration, messages are only logged.
 */
@Injectable()
export class WhatsappService {
  private readonly logger = new Logger(WhatsappService.name);

  constructor(
    @Optional()
    @Inject(forwardRef(() => DirectorService))
    private readonly directorService?: DirectorService,
  ) {}

  private get token() {
    return process.env.WHATSAPP_CLOUD_TOKEN ?? '';
  }

  private get phoneNumberId() {
    return process.env.WHATSAPP_PHONE_NUMBER_ID ?? '';
  }

  private get ownerPhone() {
    return digits(process.env.OWNER_WHATSAPP_TO ?? '');
  }

  isConfigured() {
    return Boolean(this.token && this.phoneNumberId);
  }

  async sendMessage(to: string, message: string) {
    const recipient = digits(to);
    if (!this.isConfigured() || !recipient) {
      this.logger.log(`[WhatsApp not configured] Message to ${recipient ? 'recipient' : 'nobody'} not sent.`);
      return { sent: false, fallback: true };
    }
    const version = process.env.WHATSAPP_GRAPH_VERSION ?? 'v23.0';
    try {
      const response = await fetch(`https://graph.facebook.com/${version}/${this.phoneNumberId}/messages`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ messaging_product: 'whatsapp', to: recipient, type: 'text', text: { body: message } }),
      });
      if (!response.ok) {
        this.logger.warn(`WhatsApp Cloud API refused the message (HTTP ${response.status}).`);
        return { sent: false, fallback: false };
      }
      return { sent: true, fallback: false };
    } catch (error) {
      this.logger.error('WhatsApp Cloud API request failed', error as Error);
      return { sent: false, fallback: false };
    }
  }

  async sendOwnerApprovalAlert(title: string, summary: string) {
    const text = `🚨 *SAXI OS Approval Required*\n\n*${title}*\n${summary}\n\nReply *APPROVE* or *REJECT* to decide directly from WhatsApp.`;
    return this.sendMessage(this.ownerPhone, text);
  }

  /** Meta's one-time set-up handshake: echo the challenge only when the verify token matches. */
  verifySubscription(mode?: string, token?: string, challenge?: string): string | null {
    const expected = process.env.WHATSAPP_VERIFY_TOKEN ?? '';
    if (mode !== 'subscribe' || !expected || !token || !challenge) return null;
    return safeEqual(token, expected) ? challenge : null;
  }

  /** Each delivery is signed with the app secret (X-Hub-Signature-256: sha256=<hex HMAC of the raw body>). */
  isSignatureValid(rawBody: Buffer | undefined, signatureHeader: string | undefined): boolean {
    const secret = process.env.WHATSAPP_APP_SECRET ?? '';
    if (!secret || !rawBody || !signatureHeader?.startsWith('sha256=')) return false;
    const expected = 'sha256=' + createHmac('sha256', secret).update(rawBody).digest('hex');
    return safeEqual(signatureHeader, expected);
  }

  async handleWebhook(payload: WhatsappWebhookPayload) {
    for (const entry of payload.entry ?? []) {
      for (const change of entry.changes ?? []) {
        for (const msg of change.value?.messages ?? []) {
          if (msg.type !== 'text' || !msg.from) continue;
          await this.handleIncoming(digits(msg.from), msg.text?.body ?? '');
        }
      }
    }
  }

  private async handleIncoming(sender: string, bodyText: string) {
    // The owner's phone decides approvals.
    if (this.ownerPhone && sender === this.ownerPhone) {
      const command = bodyText.trim().toUpperCase();
      if (!command.startsWith('APPROVE') && !command.startsWith('REJECT')) return;
      const decision = command.startsWith('APPROVE') ? 'approve' : 'reject';
      const pending = await this.directorService?.listApprovals('pending');
      if (pending && pending.length > 0) {
        await this.directorService?.decide(pending[0].id, decision, 'Decided via WhatsApp reply');
        await this.sendMessage(sender, `✅ Action recorded: Approval ${pending[0].id} was ${decision}d.`);
      } else {
        await this.sendMessage(sender, 'ℹ️ No pending approvals found in inbox.');
      }
      return;
    }
    await this.handleCustomerMessage(sender, bodyText);
  }

  async handleCustomerMessage(customer: string, messageText: string) {
    const lower = messageText.toLowerCase();
    const needsOwner = lower.includes('quote') || lower.includes('pricing') || messageText.length > 120;
    if (needsOwner) {
      await this.sendOwnerApprovalAlert(
        'Customer request on WhatsApp',
        `Customer message: "${messageText}"\n\nSAXI generated draft response requiring owner confirmation.`,
      );
      await this.sendMessage(customer, 'Hello! Thank you for reaching out to SAXI. Your request is being reviewed by our team and we will respond shortly.');
    } else {
      await this.sendMessage(customer, 'Hello! Welcome to SAXI. We have received your message and an agent is processing your request.');
    }
  }
}

function digits(phone: string) {
  return phone.replace(/\D/g, '');
}

function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
