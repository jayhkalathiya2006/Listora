import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CryptoService } from '../../common/crypto/crypto.module';
import { PrismaService } from '../../common/prisma/prisma.module';
import { UsersService } from './users.service';

describe('UsersService (Settings & Security)', () => {
  const crypto = new CryptoService({
    get: jest.fn(() => '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'),
  } as unknown as ConfigService);

  it('rejects password change if current password is invalid', async () => {
    const hash = await crypto.hashPassword('Current@123');
    const service = new UsersService(
      {
        user: { findUnique: jest.fn().mockResolvedValue({ id: 'u-1', passwordHash: hash }) },
      } as unknown as PrismaService,
      crypto,
    );

    await expect(
      service.changePassword('u-1', {
        currentPassword: 'WrongPassword',
        newPassword: 'NewPassword@123',
      }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('hashes new password with Argon2id and revokes older sessions', async () => {
    const hash = await crypto.hashPassword('Current@123');
    const updateUser = jest.fn().mockResolvedValue({});
    const revokeSessions = jest.fn().mockResolvedValue({});
    const auditLog = jest.fn().mockResolvedValue({});

    const service = new UsersService(
      {
        user: { findUnique: jest.fn().mockResolvedValue({ id: 'u-1', passwordHash: hash }) },
        $transaction: jest.fn(async (cb: (tx: unknown) => Promise<void>) =>
          cb({
            user: { update: updateUser },
            userSession: { updateMany: revokeSessions },
            auditLog: { create: auditLog },
          }),
        ),
      } as unknown as PrismaService,
      crypto,
    );

    const res = await service.changePassword('u-1', {
      currentPassword: 'Current@123',
      newPassword: 'NewPassword@456',
    });

    expect(res.message).toContain('revoked');
    expect(updateUser.mock.calls[0][0].data.passwordHash).toMatch(/^\$argon2id\$/);
    expect(revokeSessions).toHaveBeenCalledTimes(1);
  });
});
