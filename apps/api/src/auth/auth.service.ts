import { Injectable, Logger, UnauthorizedException, BadRequestException, ServiceUnavailableException, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { createHmac, createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { Pool } from 'pg';
import { AuditService } from '../audit/audit.service';

export interface LoginDto {
  email: string;
  password?: string;
}

interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: 'owner' | 'staff';
  passwordHash: string;
}

/** Removes spaces, line breaks and wrapping quotes that are easy to paste into a host's settings by mistake. */
export function cleanHash(value: string | undefined): string {
  return (value ?? '').trim().replace(/^(['"])(.*)\1$/, '$2').trim();
}

/** Describes a password hash's format for the logs without revealing it. */
export function describeHash(hash: string): string {
  if (!hash) return 'NOT SET';
  if (/^scrypt\$[0-9a-f]{32}\$[0-9a-f]{128}$/i.test(hash)) return 'OK (scrypt)';
  if (/^[a-f0-9]{64}$/i.test(hash)) return 'OK (legacy sha256)';
  return `INVALID (expected "scrypt$<32 hex>$<128 hex>", got ${hash.length} characters)`;
}

@Injectable()
export class AuthService implements OnModuleInit, OnModuleDestroy {
  private readonly jwtSecret = process.env.AUTH_SECRET ?? '';
  private readonly databaseUrl = process.env.DATABASE_URL ?? '';
  private readonly pool = this.databaseUrl ? new Pool({ connectionString: this.databaseUrl, max: 5 }) : null;

  // Development/test fallback only. When DATABASE_URL is configured, PostgreSQL is the source of truth.
  private readonly configuredUsers: AuthUser[] = [
    {
      id: '00000000-0000-0000-0000-000000000001',
      email: process.env.OWNER_EMAIL ?? 'owner@saxi.co.za',
      name: process.env.OWNER_NAME ?? 'SAXI Owner',
      role: 'owner',
      passwordHash: cleanHash(process.env.OWNER_PASSWORD_HASH),
    },
    {
      id: '00000000-0000-0000-0000-000000000002',
      email: process.env.STAFF_EMAIL ?? 'staff@saxi.co.za',
      name: process.env.STAFF_NAME ?? 'SAXI Staff User',
      role: 'staff',
      passwordHash: cleanHash(process.env.STAFF_PASSWORD_HASH),
    },
  ];

  constructor(private readonly audit?: AuditService) {}

  async onModuleInit() {
    // Says whether the owner login is set up correctly without ever logging the email or the hash.
    new Logger('Auth').log(
      `Owner login: OWNER_EMAIL ${process.env.OWNER_EMAIL ? 'set' : 'NOT SET'}, OWNER_PASSWORD_HASH ${describeHash(this.configuredUsers[0].passwordHash)}`,
    );
    if (!this.pool) return;
    await this.provisionConfiguredUsers();
    const count = await this.pool.query<{ n: string }>("SELECT count(*)::text AS n FROM core.users WHERE role = 'owner' AND password_hash IS NOT NULL");
    new Logger('Auth').log(`Owner accounts with a password in the database: ${count.rows[0]?.n ?? '0'}`);
  }

  async onModuleDestroy() {
    if (this.pool) await this.pool.end();
  }

  hashPassword(password: string): string {
    const salt = randomBytes(16).toString('hex');
    const derived = scryptSync(password, salt, 64).toString('hex');
    return `scrypt$${salt}$${derived}`;
  }

  private verifyPassword(password: string, storedHash: string): boolean {
    try {
      if (storedHash.startsWith('scrypt$')) {
        const [, salt, expectedHex] = storedHash.split('$');
        if (!salt || !expectedHex || expectedHex.length !== 128) return false;
        const actual = scryptSync(password, salt, 64);
        const expected = Buffer.from(expectedHex, 'hex');
        return expected.length === actual.length && timingSafeEqual(actual, expected);
      }

      // Backward-compatible verification for existing SHA-256 environment hashes.
      if (/^[a-f0-9]{64}$/i.test(storedHash)) {
        const actual = Buffer.from(createHash('sha256').update(password).digest('hex'), 'hex');
        const expected = Buffer.from(storedHash, 'hex');
        return timingSafeEqual(actual, expected);
      }
    } catch {
      return false;
    }
    return false;
  }

  private async provisionConfiguredUsers() {
    if (!this.pool) return;
    const users = this.configuredUsers.filter((user) => user.email && user.passwordHash);
    for (const user of users) {
      await this.pool.query(
        `INSERT INTO core.users (id, email, name, role, password_hash)
         VALUES ($1, lower($2), $3, $4, $5)
         ON CONFLICT (id) DO UPDATE
         SET email = EXCLUDED.email, name = EXCLUDED.name, role = EXCLUDED.role, password_hash = EXCLUDED.password_hash`,
        [user.id, user.email.trim(), user.name, user.role, user.passwordHash],
      );
    }
  }

  private async findUserByEmail(email: string): Promise<AuthUser | null> {
    if (this.pool) {
      const result = await this.pool.query(
        'SELECT id, email, name, role, password_hash FROM core.users WHERE lower(email) = lower($1) LIMIT 1',
        [email.trim()],
      );
      const row = result.rows[0];
      if (!row) return null;
      if (row.role !== 'owner' && row.role !== 'staff') return null;
      return {
        id: row.id,
        email: row.email,
        name: row.name,
        role: row.role,
        passwordHash: row.password_hash ?? '',
      };
    }

    return this.configuredUsers.find((u) => u.email.toLowerCase() === email.toLowerCase()) ?? null;
  }

  async login(dto: LoginDto) {
    if (!dto.email || !dto.password) {
      throw new BadRequestException('Email and password are required');
    }
    if (!this.jwtSecret || this.jwtSecret.length < 32) {
      throw new ServiceUnavailableException('Authentication is not configured securely');
    }
    if (process.env.NODE_ENV === 'production' && !this.pool) {
      throw new ServiceUnavailableException('DATABASE_URL is required for production authentication');
    }

    const user = await this.findUserByEmail(dto.email);
    if (!user || !user.passwordHash || !this.verifyPassword(dto.password, user.passwordHash)) {
      // Server log only (the caller always gets the same message); never logs the email or password.
      const reason = !user ? 'no user with that email' : !user.passwordHash ? 'user has no password set' : 'password does not match';
      new Logger('Auth').warn(`Sign-in refused: ${reason}`);
      throw new UnauthorizedException('Invalid credentials');
    }

    const now = Math.floor(Date.now() / 1000);
    const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify({
      sub: user.id, email: user.email, name: user.name, role: user.role,
      iat: now, exp: now + 86400,
    })).toString('base64url');
    const signature = createHmac('sha256', this.jwtSecret).update(`${header}.${payload}`).digest('base64url');

    await this.audit?.record({ actorType: 'user', actorId: user.id, action: 'auth.login', entityType: 'user', entityId: user.id, metadata: { email: user.email } });

    return {
      accessToken: `${header}.${payload}.${signature}`,
      user: { id: user.id, email: user.email, name: user.name, role: user.role },
    };
  }
}
