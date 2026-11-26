import { Controller, Get } from '@nestjs/common';
import { IntegrationStatus, integrationStatus } from './integrations';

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
  integrations(): IntegrationStatus {
    return integrationStatus();
  }
}
