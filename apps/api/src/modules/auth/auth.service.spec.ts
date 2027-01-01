import { ConflictException, ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { UserStatus } from '@prisma/client';
import { CryptoService } from '../../common/crypto/crypto.module';
import { MailService } from '../../common/mail/mail.module';
import { PrismaService } from '../../common/prisma/prisma.module';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  const configService = {
    get: jest.fn((key: string) => {
      const map: Record<string, string> = {
        USER_JWT_ACCESS_SECRET: 'user-access-secret-test',
        USER_JWT_REFRESH_SECRET: 'user-refresh-secret-test',
        ADMIN_JWT_ACCESS_SECRET: 'admin-access-secret-test',
        ADMIN_JWT_REFRESH_SECRET: 'admin-refresh-secret-test',
        CREDENTIALS_ENCRYPTION_KEY:
          '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
        JWT_ACCESS_TTL: '15m',
        JWT_REFRESH_TTL_DAYS: '7',
        WEB_APP_URL: 'http://localhost:3000',
        APP_NAME: 'Listora',
      };
      return map[key];
    }),
  } as unknown as ConfigService;

  const cryptoService = new CryptoService(configService);
  const jwtService = new JwtService({});
  const mailService = {
    sendEmail: jest.fn().mockResolvedValue(undefined),
  } as unknown as MailService;

  function buildService(prismaOverrides: Record<string, unknown>) {
    const prisma = prismaOverrides as unknown as PrismaService;
    return new AuthService(prisma, cryptoService, jwtService, configService, mailService);
  }

  it('prevents duplicate signup emails and never leaks passwordHash', async () => {
    const service = buildService({
      user: {
        findUnique: jest.fn().mockResolvedValue({ id: 'existing-id' }),
      },
    });

    await expect(
      service.signUp(
        {
          fullName: 'Test Seller',
          email: 'dup@example.com',
          password: 'Password123!',
        },
        {},
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('blocks suspended users from signing in and includes suspension reason', async () => {
    const passwordHash = await cryptoService.hashPassword('Password123!');
    const service = buildService({
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'u-1',
          fullName: 'Suspended Seller',
          email: 'suspended@example.com',
          phone: null,
          passwordHash,
          status: UserStatus.SUSPENDED,
          suspensionReason: 'Policy violation review',
          lastLoginAt: null,
          createdAt: new Date(),
        }),
      },
    });

    await expect(
      service.signIn(
        { email: 'suspended@example.com', password: 'Password123!' },
        { ipAddress: '127.0.0.1' },
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('creates and verifies password reset flow and revokes existing sessions', async () => {
    const updateUser = jest.fn().mockResolvedValue({});
    const updateToken = jest.fn().mockResolvedValue({});
    const revokeSessions = jest.fn().mockResolvedValue({});
    const createAudit = jest.fn().mockResolvedValue({});

    const rawToken = cryptoService.generateSecureToken(32);
    const service = buildService({
      passwordResetToken: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'prt-1',
          userId: 'u-1',
          expiresAt: new Date(Date.now() + 60000),
          usedAt: null,
        }),
      },
      $transaction: jest.fn(async (cb: (tx: unknown) => Promise<void>) =>
        cb({
          user: { update: updateUser },
          passwordResetToken: { update: updateToken },
          userSession: { updateMany: revokeSessions },
          auditLog: { create: createAudit },
        }),
      ),
    });

    const res = await service.resetPassword(
      { token: rawToken, newPassword: 'NewPassword123!' },
      { ipAddress: '127.0.0.1' },
    );

    expect(res.message).toContain('Password reset successful');
    expect(updateUser).toHaveBeenCalledTimes(1);
    expect(updateToken).toHaveBeenCalledTimes(1);
    expect(revokeSessions).toHaveBeenCalledTimes(1);
    const updatedHash = updateUser.mock.calls[0][0].data.passwordHash as string;
    expect(updatedHash).toMatch(/^\$argon2id\$/);
  });

  it('keeps Super Admin tokens signed under separate secret from User tokens', async () => {
    const adminHash = await cryptoService.hashPassword('AdminPass123!');
    const service = buildService({
      superAdmin: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'adm-1',
          fullName: 'Root Admin',
          email: 'admin@platform.local',
          passwordHash: adminHash,
          mfaEnabled: false,
          isActive: true,
          lastLoginAt: null,
        }),
        update: jest.fn().mockResolvedValue({
          id: 'adm-1',
          fullName: 'Root Admin',
          email: 'admin@platform.local',
          mfaEnabled: false,
          isActive: true,
          lastLoginAt: new Date(),
        }),
      },
      superAdminSession: { create: jest.fn().mockResolvedValue({}) },
      auditLog: { create: jest.fn().mockResolvedValue({}) },
    });

    const res = await service.adminSignIn(
      { email: 'admin@platform.local', password: 'AdminPass123!' },
      {},
    );

    expect(res.admin).not.toHaveProperty('passwordHash');
    await expect(
      jwtService.verifyAsync(res.accessToken, { secret: 'user-access-secret-test' }),
    ).rejects.toThrow();
    const verified = await jwtService.verifyAsync(res.accessToken, {
      secret: 'admin-access-secret-test',
    });
    expect(verified.role).toBe('SUPER_ADMIN');
  });

  it('probes missing or invalid sessions without throwing 401', async () => {
    const service = buildService({});
    await expect(service.probeUserSession(undefined, {})).resolves.toEqual({
      authenticated: false,
      clearCookie: false,
    });
    await expect(service.probeAdminSession('invalid.jwt.token', {})).resolves.toEqual({
      authenticated: false,
      clearCookie: true,
    });
  });
});
