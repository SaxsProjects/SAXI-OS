import { Controller, ForbiddenException, Get, HttpCode, Post, Query, Req } from '@nestjs/common';
import { WhatsappService, WhatsappWebhookPayload } from './whatsapp.service';

/**
 * Public WhatsApp Cloud API webhook (exempted in AuthGuard). Authenticity comes from the verify
 * token on the set-up handshake and the app-secret signature on every delivery, not from a JWT.
 */
@Controller('notifications/whatsapp')
export class WhatsappController {
  constructor(private readonly whatsapp: WhatsappService) {}

  @Get('webhook')
  verify(
    @Query('hub.mode') mode?: string,
    @Query('hub.verify_token') token?: string,
    @Query('hub.challenge') challenge?: string,
  ) {
    const echo = this.whatsapp.verifySubscription(mode, token, challenge);
    if (echo === null) throw new ForbiddenException('Webhook verification failed');
    return echo;
  }

  @Post('webhook')
  @HttpCode(200)
  async receive(@Req() req: { rawBody?: Buffer; body?: WhatsappWebhookPayload; headers: Record<string, string | undefined> }) {
    if (!this.whatsapp.isSignatureValid(req.rawBody, req.headers['x-hub-signature-256'])) {
      throw new ForbiddenException('Invalid signature');
    }
    await this.whatsapp.handleWebhook(req.body ?? {});
    return { received: true };
  }
}
