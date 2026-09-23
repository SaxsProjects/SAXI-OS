import { Injectable, UnauthorizedException, BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { createHmac, createHash } from 'node:crypto';

export interface LoginDto {
  email: string;
  password?: string;
}

@Injectable()
export class AuthService {
  private readonly jwtSecret = process.env.AUTH_SECRET ?? '';

  private readonly users = [
    {
      id: '00000000-0000-0000-0000-000000000001',
      email: process.env.OWNER_EMAIL ?? 'owner@saxi.co.za',
      name: process.env.OWNER_NAME ?? 'SAXI Owner',
      role: 'owner',
      passwordHash: process.env.OWNER_PASSWORD_HASH ?? '',
    },
    {
      id: '00000000-0000-0000-0000-000000000002',
      email: process.env.STAFF_EMAIL ?? 'staff@saxi.co.za',
      name: process.env.STAFF_NAME ?? 'SAXI Staff User',
      role: 'staff',
      passwordHash: process.env.STAFF_PASSWORD_HASH ?? '',
    },
  ];

  hashPassword(password: string): string {
    return createHash('sha256').update(password).digest('hex');
  }

  async login(dto: LoginDto) {
    if (!dto.email || !dto.password) {
      throw new BadRequestException('Email and password are required');
    }
    if (!this.jwtSecret || this.jwtSecret.length < 32) {
      throw new ServiceUnavailableException('Authentication is not configured securely');
    }

    const user = this.users.find((u) => u.email.toLowerCase() === dto.email.toLowerCase());
    if (!user || !user.passwordHash) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const hash = this.hashPassword(dto.password);
    if (hash !== user.passwordHash) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify({
      sub: user.id, email: user.email, name: user.name, role: user.role,
      iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 86400,
    })).toString('base64url');
    const signature = createHmac('sha256', this.jwtSecret).update(`${header}.${payload}`).digest('base64url');

    return {
      accessToken: `${header}.${payload}.${signature}`,
      user: { id: user.id, email: user.email, name: user.name, role: user.role },
    };
  }
}