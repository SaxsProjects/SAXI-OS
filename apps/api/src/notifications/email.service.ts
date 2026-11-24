import { BadRequestException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';

export interface EmailAttachment {
  filename: string;
  content: Buffer;
  contentType?: string;
}

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
  replyTo?: string;
  attachments?: EmailAttachment[];
}

export interface EmailResult {
  messageId: string;
  accepted: string[];
  rejected: string[];
}

/**
 * Outgoing email over SMTP. Built for Zoho Mail but works with any SMTP server.
 *
 *   SMTP_HOST      smtppro.zoho.com (address on your own domain) | smtp.zoho.com (free @zoho.com)
 *                  — accounts in other Zoho regions use that region's host, e.g. smtppro.zoho.eu
 *   SMTP_PORT      465 (SSL) or 587 (STARTTLS)
 *   SMTP_USER      the full mailbox address
 *   SMTP_PASSWORD  a Zoho application-specific password
 *   SMTP_FROM      optional; defaults to SMTP_USER (Zoho only sends from that mailbox or a verified alias)
 *   SMTP_FROM_NAME optional display name; defaults to COMPANY_NAME
 *
 * Honest by design: if SMTP isn't configured, or the server rejects the message, this throws.
 * A message is only reported as sent when the SMTP server accepted it for delivery — which is
 * not proof the recipient read it.
 */
@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private transporter: Transporter | null = null;

  static configured(env: NodeJS.ProcessEnv = process.env): boolean {
    return Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASSWORD);
  }

  isConfigured(): boolean {
    return EmailService.configured();
  }

  fromAddress(): { name: string; address: string } {
    const address = process.env.SMTP_FROM || process.env.SMTP_USER || '';
    const name = (process.env.SMTP_FROM_NAME || process.env.COMPANY_NAME || 'SAXS Projects').replace(/["\r\n]/g, '');
    return { name, address };
  }

  /** Separate so tests can substitute a fake transport. */
  protected createTransport(): Transporter {
    const port = Number(process.env.SMTP_PORT || 465);
    return createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      requireTLS: port !== 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
      connectionTimeout: 15_000,
      greetingTimeout: 15_000,
    });
  }

  private transport(): Transporter {
    if (!this.isConfigured()) {
      throw new ServiceUnavailableException(
        'Email is not configured (set SMTP_HOST, SMTP_USER and SMTP_PASSWORD). Nothing was sent.',
      );
    }
    this.transporter ??= this.createTransport();
    return this.transporter;
  }

  /** Logs in to the SMTP server without sending anything. */
  async verify(): Promise<void> {
    await this.transport().verify();
  }

  async send(message: EmailMessage): Promise<EmailResult> {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(message.to)) {
      throw new BadRequestException(`Not a valid email address: ${message.to}`);
    }
    const subject = message.subject.replace(/[\r\n]+/g, ' ');
    const info = await this.transport().sendMail({
      from: this.fromAddress(),
      to: message.to,
      replyTo: message.replyTo,
      subject,
      text: message.text,
      html: message.html,
      attachments: message.attachments?.map((a) => ({
        filename: a.filename,
        content: a.content,
        contentType: a.contentType,
      })),
    });
    const accepted = (info.accepted ?? []).map(String);
    const rejected = (info.rejected ?? []).map(String);
    if (accepted.length === 0) {
      this.logger.error(`SMTP server rejected email to ${message.to}`);
      throw new ServiceUnavailableException(`The mail server rejected the message to ${message.to}`);
    }
    this.logger.log(`Email "${subject}" accepted for delivery to ${accepted.join(', ')}`);
    return { messageId: String(info.messageId), accepted, rejected };
  }
}
