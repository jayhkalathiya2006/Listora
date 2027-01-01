import { BadRequestException } from '@nestjs/common';
import { UserStatus } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.module';
import { AdminService } from './admin.service';

describe('AdminService (Read-Only & Suspend/Activate Governance)', () => {
  it('queries user detail with explicit read-only projection excluding passwordHash and encryptedCredentials', async () => {
    const findUnique = jest.fn().mockResolvedValue({
      id: 'u-1',
      fullName: 'Aarav Patel',
      email: 'aarav@example.com',
      phone: null,
      status: UserStatus.ACTIVE,
      suspensionReason: null,
      lastLoginAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      sellerAccounts: [],
      subscriptions: [],
      statusLogs: [],
    });

    const service = new AdminService({ user: { findUnique } } as unknown as PrismaService);
    const detail = await service.getUserReadOnlyDetail('u-1');

    const selectArg = findUnique.mock.calls[0][0].select;
    expect(selectArg.passwordHash).toBeUndefined();
    expect(selectArg.sellerAccounts.select.encryptedCredentials).toBeUndefined();
    expect(detail.email).toBe('aarav@example.com');
  });

  it('suspends active user, revokes sessions, and records status + audit logs', async () => {
    const update = jest.fn().mockResolvedValue({ id: 'u-1', status: UserStatus.SUSPENDED });
    const updateMany = jest.fn().mockResolvedValue({ count: 2 });
    const statusLogCreate = jest.fn().mockResolvedValue({});
    const auditLogCreate = jest.fn().mockResolvedValue({});

    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({ id: 'u-1', status: UserStatus.ACTIVE }),
      },
      $transaction: jest.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          user: { update },
          userSession: { updateMany },
          userStatusLog: { create: statusLogCreate },
          auditLog: { create: auditLogCreate },
        }),
      ),
    } as unknown as PrismaService;

    const service = new AdminService(prisma);
    await service.suspendUser('u-1', 'adm-1', { reason: 'Chargeback abuse' }, '10.0.0.1');

    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { status: UserStatus.SUSPENDED, suspensionReason: 'Chargeback abuse' },
      }),
    );
    expect(updateMany).toHaveBeenCalledTimes(1);
    expect(statusLogCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          previousStatus: UserStatus.ACTIVE,
          newStatus: UserStatus.SUSPENDED,
          reason: 'Chargeback abuse',
        }),
      }),
    );
    expect(auditLogCreate).toHaveBeenCalledTimes(1);
  });

  it('rejects suspending an already suspended user', async () => {
    const service = new AdminService({
      user: {
        findUnique: jest.fn().mockResolvedValue({ id: 'u-1', status: UserStatus.SUSPENDED }),
      },
    } as unknown as PrismaService);

    await expect(
      service.suspendUser('u-1', 'adm-1', { reason: 'Duplicate suspend' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('reactivates suspended user and clears suspensionReason', async () => {
    const update = jest.fn().mockResolvedValue({ id: 'u-1', status: UserStatus.ACTIVE });
    const statusLogCreate = jest.fn().mockResolvedValue({});
    const auditLogCreate = jest.fn().mockResolvedValue({});

    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({ id: 'u-1', status: UserStatus.SUSPENDED }),
      },
      $transaction: jest.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          user: { update },
          userStatusLog: { create: statusLogCreate },
          auditLog: { create: auditLogCreate },
        }),
      ),
    } as unknown as PrismaService;

    const service = new AdminService(prisma);
    await service.activateUser('u-1', 'adm-1', { reason: 'Issue resolved' });

    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { status: UserStatus.ACTIVE, suspensionReason: null },
      }),
    );
    expect(statusLogCreate).toHaveBeenCalledTimes(1);
  });
});
