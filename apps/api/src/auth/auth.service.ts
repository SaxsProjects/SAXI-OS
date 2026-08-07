import { Injectable, UnauthorizedException, BadRequestException } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';

export interface LoginDto {
  email: string;
  password?: string;
}

@Injectable()
export class AuthService {
  private readonly defaultUsers = [
    {
      id: '00000000-0000-0000-0000-000000000001',
      email: 'owner@saxi.co.za',
      name: 'Phathutshedzo Mamagau',
      role: 'owner',
      passwordHash: this.hashPassword('OwnerPass123!'),
    },
    {
      id: '00000000-0000-0000-0000-000000000002',
      email: 'staff@saxi.co.za',
      name: 'SAXI Staff User',
      role: 'staff',
      passwordHash: this.hashPassword('StaffPass123!'),
    },
  ];

  hashPassword(password: string): string {
    return createHash('sha256').update(password).digest('hex');
  }

  async login(dto: LoginDto) {
    if (!dto.email) {
      throw new BadRequestException('Email is required');
    }

    const user = this.defaultUsers.find((u) => u.email.toLowerCase() === dto.email.toLowerCase());
    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    if (dto.password) {
      const hash = this.hashPassword(dto.password);
      if (hash !== user.passwordHash) {
        throw new UnauthorizedException('Invalid credentials');
      }
    }

    const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(
      JSON.stringify({
        sub: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 86400,
      }),
    ).toString('base64url');
    const signature = createHash('sha256').update(`${header}.${payload}.secret`).digest('hex');

    const token = `${header}.${payload}.${signature}`;

    return {
      accessToken: token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      },
    };
  }
}
