import { describe, beforeEach, it, expect } from '@jest/globals';
import { Test } from '@nestjs/testing';
import { UnauthorizedException, BadRequestException, ExecutionContext } from '@nestjs/common';
import { AuthModule } from './auth.module';
import { AuthService } from './auth.service';
import { AuthGuard } from './auth.guard';

describe('AuthService & AuthGuard', () => {
  let authService: AuthService;
  let authGuard: AuthGuard;

  beforeEach(async () => {
    process.env.AUTH_SECRET = 'test-secret-that-is-at-least-32-characters-long';
    process.env.OWNER_EMAIL = 'owner@saxi.co.za';
    process.env.OWNER_PASSWORD_HASH = 'b1a4a3cddc1e9b3b9b8a8c8d3d0f0c4b1d8e0a7c4d1f2e3a4b5c6d7e8f9a0b1c2';
    const moduleRef = await Test.createTestingModule({ imports: [AuthModule] }).compile();
    authService = moduleRef.get(AuthService);
    authGuard = moduleRef.get(AuthGuard);
  });

  it('rejects an invalid credential configuration rather than using a built-in password', async () => {
    await expect(authService.login({ email: 'owner@saxi.co.za', password: 'OwnerPass123!' })).rejects.toThrow(UnauthorizedException);
  });

  it('rejects invalid password', async () => {
    await expect(authService.login({ email: 'owner@saxi.co.za', password: 'WrongPassword' })).rejects.toThrow(UnauthorizedException);
  });

  it('rejects unknown user email', async () => {
    await expect(authService.login({ email: 'unknown@saxi.co.za', password: 'WrongPassword' })).rejects.toThrow(UnauthorizedException);
  });

  it('validates missing email/password', async () => {
    await expect(authService.login({ email: '' })).rejects.toThrow(BadRequestException);
  });

  it('AuthGuard rejects request without Authorization header', () => {
    const mockRequest: any = { headers: {} };
    const mockContext: Partial<ExecutionContext> = { switchToHttp: () => ({ getRequest: () => mockRequest }) as any };
    expect(() => authGuard.canActivate(mockContext as ExecutionContext)).toThrow(UnauthorizedException);
  });
});