export type IntegrationStatus = Record<string, { configured: boolean; requires: string[] }>;

/**
 * Whether each integration has its required configuration present — never the values,
 * and "configured" is not a claim that the external service is reachable.
 */
export function integrationStatus(env: NodeJS.ProcessEnv = process.env): IntegrationStatus {
  const entry = (...keys: string[]) => ({ configured: keys.every((k) => Boolean(env[k])), requires: keys });
  return {
    database: entry('DATABASE_URL'),
    payfast: entry('PAYFAST_MERCHANT_ID', 'PAYFAST_MERCHANT_KEY', 'PAYFAST_NOTIFY_URL'),
    email: entry('SMTP_HOST', 'SMTP_USER', 'SMTP_PASSWORD'),
    whatsappTwilio: entry('TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_WHATSAPP_FROM', 'OWNER_WHATSAPP_TO'),
    teamHub: entry('TEAM_HUB_URL', 'TEAM_HUB_API_KEY'),
    github: entry('GITHUB_TOKEN'),
    vercel: entry('VERCEL_TOKEN'),
    ollama: entry('OLLAMA_BASE_URL'),
    openrouter: entry('OPENROUTER_API_KEY'),
    whatsappCloud: entry('WHATSAPP_CLOUD_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID', 'WHATSAPP_APP_SECRET', 'WHATSAPP_VERIFY_TOKEN', 'OWNER_WHATSAPP_TO'),
    taskWorker: { configured: env.TASK_WORKER_ENABLED === 'true', requires: ['TASK_WORKER_ENABLED=true'] },
  };
}
