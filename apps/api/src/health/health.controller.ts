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
}
