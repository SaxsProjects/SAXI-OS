import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { AuthGuard } from './auth/auth.guard';
import { Pool } from 'pg';
import { runMigrations } from './db/migrate';

async function migrateIfEnabled() {
  if (process.env.MIGRATE_ON_START !== 'true' || !process.env.DATABASE_URL) return;
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  try {
    const r = await runMigrations(pool, { log: (m) => console.log(`[migrate] ${m}`) });
    console.log(`[migrate] ${r.applied.length} applied, ${r.alreadyApplied.length} already applied`);
  } finally {
    await pool.end();
  }
}

async function bootstrap() {
  // Fail fast: never serve traffic against a schema the code doesn't expect.
  await migrateIfEnabled();

  // rawBody: PayFast ITN signatures are computed over the exact posted field order.
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true });
  // Behind Traefik/another proxy, set TRUST_PROXY (e.g. "1") so req.ip is the real client
  // address — required for PayFast's source-IP check to work.
  if (process.env.TRUST_PROXY) app.set('trust proxy', /^\d+$/.test(process.env.TRUST_PROXY) ? Number(process.env.TRUST_PROXY) : process.env.TRUST_PROXY);
  const allowedOrigins = (process.env.CORS_ORIGINS ?? 'http://localhost:3000')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.useGlobalGuards(new AuthGuard());

  app.enableCors({
    origin: allowedOrigins,
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
    credentials: true,
  });

  await app.listen(process.env.PORT ?? 3001);
}

bootstrap();