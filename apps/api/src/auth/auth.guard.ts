import { Injectable, CanActivate, ExecutionContext, UnauthorizedException, ServiceUnavailableException } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';

@Injectable()
export class AuthGuard implements CanActivate {
  private readonly jwtSecret = process.env.AUTH_SECRET ?? '';

  private isPublicRequest(request: any): boolean {
    const path = request.path ?? request.url?.split('?')[0] ?? '';
    const method = request.method?.toUpperCase();
    if (method === 'POST' && path === '/auth/login') return true;
    if (method === 'GET' && (path === '/' || path === '/health')) return true;
    if (method === 'POST' && (path === '/sales/leads' || path === '/sales/interview')) return true;
    // PayFast ITN: authenticated by signature + source IP + server-side validation, not a JWT.
    if (method === 'POST' && path === '/finance/payfast/notify') return true;
    // WhatsApp Cloud API webhook: verify token on GET, app-secret signature on POST (WhatsappController).
    if ((method === 'GET' || method === 'POST') && path === '/notifications/whatsapp/webhook') return true;
    return false;
  }

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    if (this.isPublicRequest(request)) return true;

    if (this.jwtSecret.length < 32) throw new ServiceUnavailableException('Authentication is not configured securely');

    const authHeader = request.headers['authorization'];
    if (!authHeader || !authHeader.startsWith('Bearer ')) throw new UnauthorizedException('Missing or invalid Authorization header');

    const token = authHeader.substring(7).trim();
    const parts = token.split('.');
    if (parts.length !== 3) throw new UnauthorizedException('Malformed JWT token');

    try {
      const [header, payloadPart, signature] = parts;
      const expected = createHmac('sha256', this.jwtSecret).update(`${header}.${payloadPart}`).digest('base64url');
      const actualBuf = Buffer.from(signature);
      const expectedBuf = Buffer.from(expected);
      if (actualBuf.length !== expectedBuf.length || !timingSafeEqual(actualBuf, expectedBuf)) {
        throw new UnauthorizedException('Invalid token signature');
      }

      const payload = JSON.parse(Buffer.from(payloadPart, 'base64url').toString('utf8')) as {
        sub?: string; email?: string; name?: string; role?: string; iat?: number; exp?: number;
      };
      if (!payload.sub || !payload.email || !payload.role) throw new UnauthorizedException('Invalid token payload');
      if (!['owner', 'staff'].includes(payload.role)) throw new UnauthorizedException('Invalid token role');
      if (!payload.exp || payload.exp <= Math.floor(Date.now() / 1000)) throw new UnauthorizedException('Token expired');

      request.user = payload;
      return true;
    } catch (err) {
      if (err instanceof UnauthorizedException) throw err;
      throw new UnauthorizedException('Token verification failed');
    }
  }
}
