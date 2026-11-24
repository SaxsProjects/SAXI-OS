import { Controller, Get } from '@nestjs/common';

interface HealthResponse {
  status: 'ok';
  timestamp: string;
  app?: string;
  version?: string;
}

@Controller()
export class HealthController {
  @Get()
  root(): HealthResponse {
    return {
      app: 'SAXI OS API Server',
      status: 'ok',
      version: '0.1.0',
      timestamp: new Date().toISOString(),
    };
  }

  @Get('health')
  check(): HealthResponse {
    return { status: 'ok', timestamp: new Date().toISOString() };
  }

  /**
   * Authenticated (not in AuthGuard's public list). Reports only whether each
   * integration has its required configuration present — never the values, and
   * "configured" is not a claim that the external service is reachable.
   */
  @Get('health/integrations')
  integrations(): Record<string, { configured: boolean; requires: string[] }> {
    const has = (...keys: string[]) => keys.every((k) => Boolean(process.env[k]));
    const entry = (...keys: string[]) => ({ configured: has(...keys), requires: keys });
    return {
      database: entry('DATABASE_URL'),
      payfast: entry('PAYFAST_MERCHANT_ID', 'PAYFAST_MERCHANT_KEY', 'PAYFAST_NOTIFY_URL'),
      email: entry('SMTP_HOST', 'SMTP_USER', 'SMTP_PASSWORD'),
      whatsappTwilio: entry('TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_WHATSAPP_FROM', 'OWNER_WHATSAPP_TO'),
      github: entry('GITHUB_TOKEN'),
      vercel: entry('VERCEL_TOKEN'),
      ollama: entry('OLLAMA_BASE_URL'),
      openrouter: entry('OPENROUTER_API_KEY'),
      taskWorker: { configured: process.env.TASK_WORKER_ENABLED === 'true', requires: ['TASK_WORKER_ENABLED=true'] },
    };
  }
}
