import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import * as qrcode from 'qrcode-terminal';
import * as path from 'node:path';

@Injectable()
export class WhatsappService implements OnModuleInit {
  private readonly logger = new Logger(WhatsappService.name);
  private sock: any = null;
  private isConnected = false;
  private qrCodeString: string | null = null;
  private readonly ownerPhone: string;

  constructor() {
    this.ownerPhone = process.env.OWNER_WHATSAPP_TO ?? 'whatsapp:+27613991212';
  }

  async onModuleInit() {
    if (process.env.NODE_ENV === 'test') {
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
          this.logger.log('Scan the QR code below using WhatsApp on your phone (061 399 1212):');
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
          this.logger.log('🚀 WhatsApp Baileys Engine connected successfully! Ready for 100% free messaging.');
        }
      });
    } catch (error) {
      this.logger.error('Failed to initialize Baileys WhatsApp Engine:', error);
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
