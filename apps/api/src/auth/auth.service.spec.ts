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
    const moduleRef = await Test.createTestingModule({
      imports: [AuthModule],
    }).compile();

    authService = moduleRef.get(AuthService);
    authGuard = moduleRef.get(AuthGuard);
  });

  it('authenticates valid owner credentials and issues JWT token', async () => {
    const res = await authService.login({
      email: 'owner@saxi.co.za',
      password: 'OwnerPass123!',
    });

    expect(res.accessToken).toBeDefined();
    expect(res.user.email).toBe('owner@saxi.co.za');
    expect(res.user.role).toBe('owner');
  });

  it('rejects invalid password', async () => {
    await expect(
      authService.login({ email: 'owner@saxi.co.za', password: 'WrongPassword' }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('rejects unknown user email', async () => {
    await expect(
      authService.login({ email: 'unknown@saxi.co.za', password: 'OwnerPass123!' }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('validates missing email', async () => {
    await expect(authService.login({ email: '' })).rejects.toThrow(BadRequestException);
  });

  it('AuthGuard allows request with valid Bearer JWT', async () => {
    const { accessToken } = await authService.login({ email: 'owner@saxi.co.za' });
    const mockRequest: any = { headers: { authorization: `Bearer ${accessToken}` } };
    const mockContext: Partial<ExecutionContext> = {
      switchToHttp: () => ({ getRequest: () => mockRequest }) as any,
    };

    expect(authGuard.canActivate(mockContext as ExecutionContext)).toBe(true);
    expect(mockRequest.user.email).toBe('owner@saxi.co.za');
  });

  it('AuthGuard rejects request without Authorization header', () => {
    const mockRequest: any = { headers: {} };
    const mockContext: Partial<ExecutionContext> = {
      switchToHttp: () => ({ getRequest: () => mockRequest }) as any,
    };

    expect(() => authGuard.canActivate(mockContext as ExecutionContext)).toThrow(
      UnauthorizedException,
    );
  });
});
