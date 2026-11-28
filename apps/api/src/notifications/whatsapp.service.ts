import { Injectable, Logger, OnModuleInit, Inject, forwardRef } from '@nestjs/common';
import * as qrcode from 'qrcode-terminal';
import * as path from 'node:path';
import { DirectorService } from '../director/director.service';

@Injectable()
export class WhatsappService implements OnModuleInit {
  private readonly logger = new Logger(WhatsappService.name);
  private sock: any = null;
  private isConnected = false;
  private qrCodeString: string | null = null;
  private readonly ownerPhone: string;
  private readonly businessPhone: string;

  constructor(
    @Inject(forwardRef(() => DirectorService))
    private readonly directorService?: DirectorService,
  ) {
    this.ownerPhone = process.env.OWNER_WHATSAPP_TO ?? 'whatsapp:+27714135824';
    this.businessPhone = process.env.BUSINESS_WHATSAPP_NUMBER ?? 'whatsapp:+27613991212';
  }

  async onModuleInit() {
    // WhatsApp Web (Baileys) is an unofficial connection that can get a number banned and needs a persistent
    // session folder, so it only starts when explicitly switched on.
    if (process.env.NODE_ENV === 'test' || process.env.WHATSAPP_ENABLED !== 'true') {
      return;
    }
    await this.connectToWhatsApp();
  }

  async connectToWhatsApp() {
    try {
      const baileys = await (eval('import("@whiskeysockets/baileys")') as Promise<typeof import('@whiskeysockets/baileys')>);
      const makeWASocket = baileys.default;
      const { useMultiFileAuthState, DisconnectReason } = baileys;

      const authFolder = path.join(process.cwd(), 'whatsapp-session');
      const { state, saveCreds } = await useMultiFileAuthState(authFolder);

      this.sock = makeWASocket({
        auth: state,
        printQRInTerminal: false,
      });

      this.sock.ev.on('creds.update', saveCreds);

      this.sock.ev.on('connection.update', (update: any) => {
        const { connection, lastDisconnect, qr } = update;

        if (qr) {
          this.qrCodeString = qr;
          this.logger.log(`Scan the QR code below using WhatsApp on your Business Phone (${this.businessPhone}):`);
          qrcode.generate(qr, { small: true });
        }

        if (connection === 'close') {
          const shouldReconnect =
            (lastDisconnect?.error as { output?: { statusCode?: number } })?.output?.statusCode !==
            DisconnectReason.loggedOut;
          this.logger.warn(`WhatsApp connection closed. Reconnecting: ${shouldReconnect}`);
          if (shouldReconnect) {
            this.connectToWhatsApp();
          }
        } else if (connection === 'open') {
          this.isConnected = true;
          this.qrCodeString = null;
          this.logger.log(`🚀 WhatsApp Baileys Engine connected on Business Account (${this.businessPhone})! Owner alerts will route to (${this.ownerPhone}).`);
        }
      });

      // 2-Way Message Router: Handle incoming WhatsApp messages from customers vs owner
      this.sock.ev.on('messages.upsert', async (m: any) => {
        if (!m.messages || m.messages.length === 0) return;
        const msg = m.messages[0];
        if (msg.key.fromMe) return;

        const senderJid = msg.key.remoteJid ?? '';
        const bodyText = msg.message?.conversation || msg.message?.extendedTextMessage?.text || '';
        const cleanSenderPhone = senderJid.replace('@s.whatsapp.net', '');
        const cleanOwnerPhone = this.ownerPhone.replace('whatsapp:', '').replace('+', '');

        // 1. Message from Owner Personal Phone (071 413 5824) -> Process Approval Decision
        if (cleanSenderPhone === cleanOwnerPhone) {
          const command = bodyText.trim().toUpperCase();
          if (command.startsWith('APPROVE') || command.startsWith('REJECT')) {
            const decision = command.startsWith('APPROVE') ? 'approve' : 'reject';
            this.logger.log(`Received WhatsApp decision from owner personal phone (${this.ownerPhone}): ${decision}`);
            const pendingList = await this.directorService?.listApprovals('pending');
            if (pendingList && pendingList.length > 0) {
              await this.directorService?.decide(pendingList[0].id, decision, 'Decided via WhatsApp reply');
              await this.sendMessage(this.ownerPhone, `✅ Action recorded: Approval ${pendingList[0].id} was ${decision}d.`);
            } else {
              await this.sendMessage(this.ownerPhone, `ℹ️ No pending approvals found in inbox.`);
            }
          }
          return;
        }

        // 2. Message from Customer on Business Account (061 399 1212) -> SAXI AI Customer Response & Owner Gate
        this.logger.log(`Received incoming customer WhatsApp on Business Account from ${senderJid}: "${bodyText}"`);
        await this.handleCustomerMessage(senderJid, bodyText);
      });
    } catch (error) {
      this.logger.error('Failed to initialize Baileys WhatsApp Engine:', error);
    }
  }

  async handleCustomerMessage(customerJid: string, messageText: string) {
    const isComplexOrQuote = messageText.toLowerCase().includes('quote') || messageText.toLowerCase().includes('pricing') || messageText.length > 120;

    if (isComplexOrQuote) {
      // Require Operations Director confirmation before confirming to customer
      await this.sendOwnerApprovalAlert(
        `Customer Request from ${customerJid}`,
        `Customer message: "${messageText}"\n\nSAXI generated draft response requiring owner confirmation.`,
      );
      await this.sendMessage(customerJid, `Hello! Thank you for reaching out to SAXI. Your request is being reviewed by our team and we will respond shortly.`);
    } else {
      // SAXI autonomous instant reply for known FAQs
      await this.sendMessage(customerJid, `Hello! Welcome to SAXI. We have received your message: "${messageText}". An AI agent is processing your request.`);
    }
  }

  getQrCode() {
    return { qr: this.qrCodeString, connected: this.isConnected };
  }

  async sendMessage(to: string, message: string) {
    if (!this.sock || !this.isConnected) {
      this.logger.log(`[WhatsApp Sandbox Fallback] To: ${to} | Body: ${message}`);
      return { sent: false, fallback: true };
    }

    const jid = to.replace('whatsapp:', '').replace('+', '') + '@s.whatsapp.net';
    await this.sock.sendMessage(jid, { text: message });
    return { sent: true, jid };
  }

  async sendOwnerApprovalAlert(title: string, summary: string) {
    const text = `🚨 *SAXI OS Approval Required*\n\n*${title}*\n${summary}\n\nReply *APPROVE* or *REJECT* to decide directly from WhatsApp.`;
    return this.sendMessage(this.ownerPhone, text);
  }
}
