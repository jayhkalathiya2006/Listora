import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ActorType,
  Prisma,
  RefundStatus,
  SubscriptionStatus,
  TicketStatus,
  UserStatus,
} from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.module';
import { ActivateUserDto, ListUsersQueryDto, SuspendUserDto } from './dto/admin-users.dto';

const READ_ONLY_USER_SELECT = {
  id: true,
  fullName: true,
  email: true,
  phone: true,
  status: true,
  suspensionReason: true,
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  async getDashboard() {
    const [
      totalUsers,
      activeUsers,
      suspendedUsers,
      inactiveUsers,
      activePlans,
      expiredPlans,
      openTickets,
      inProgressTickets,
      pendingRefunds,
      approvedRefunds,
      rejectedRefunds,
      processedRefunds,
      recentPlatformActivity,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { status: UserStatus.ACTIVE } }),
      this.prisma.user.count({ where: { status: UserStatus.SUSPENDED } }),
      this.prisma.user.count({ where: { status: UserStatus.INACTIVE } }),
      this.prisma.userSubscription.count({ where: { status: SubscriptionStatus.ACTIVE } }),
      this.prisma.userSubscription.count({ where: { status: SubscriptionStatus.EXPIRED } }),
      this.prisma.supportTicket.count({ where: { status: TicketStatus.OPEN } }),
      this.prisma.supportTicket.count({ where: { status: TicketStatus.IN_PROGRESS } }),
      this.prisma.refundRequest.count({ where: { status: RefundStatus.PENDING } }),
      this.prisma.refundRequest.count({ where: { status: RefundStatus.APPROVED } }),
      this.prisma.refundRequest.count({ where: { status: RefundStatus.REJECTED } }),
      this.prisma.refundRequest.count({ where: { status: RefundStatus.PROCESSED } }),
      this.prisma.auditLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 15,
        select: {
          id: true,
          actorType: true,
          actorId: true,
          action: true,
          resourceType: true,
          resourceId: true,
          metadata: true,
          createdAt: true,
        },
      }),
    ]);

    return {
      users: {
        total: totalUsers,
        active: activeUsers,
        suspended: suspendedUsers,
        inactive: inactiveUsers,
      },
      plans: {
        active: activePlans,
        expired: expiredPlans,
      },
      tickets: {
        open: openTickets,
        inProgress: inProgressTickets,
      },
      refunds: {
        pending: pendingRefunds,
        approved: approvedRefunds,
        rejected: rejectedRefunds,
        processed: processedRefunds,
      },
      recentPlatformActivity,
    };
  }

  async listUsers(query: ListUsersQueryDto) {
    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const where: Prisma.UserWhereInput = {};
    if (query.status) {
      where.status = query.status;
    }
    if (query.search?.trim()) {
      const term = query.search.trim();
      where.OR = [
        { fullName: { contains: term, mode: 'insensitive' } },
        { email: { contains: term, mode: 'insensitive' } },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          ...READ_ONLY_USER_SELECT,
          _count: {
            select: {
              sellerAccounts: true,
              products: true,
            },
          },
          subscriptions: {
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: {
              id: true,
              status: true,
              startsAt: true,
              expiresAt: true,
              plan: {
                select: {
                  id: true,
                  code: true,
                  name: true,
                },
              },
            },
          },
        },
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      items: items.map((u) => ({
        id: u.id,
        fullName: u.fullName,
        email: u.email,
        status: u.status,
        suspensionReason: u.suspensionReason,
        lastLoginAt: u.lastLoginAt,
        createdAt: u.createdAt,
        connectedSellerAccountsCount: u._count.sellerAccounts,
        productsCount: u._count.products,
        currentSubscription: u.subscriptions[0] || null,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async getUserReadOnlyDetail(userId: string) {
    // STRICT PRD 6.2 COMPLIANCE: Read-only projection; passwordHash and encrypted tokens are NEVER fetched.
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        ...READ_ONLY_USER_SELECT,
        sellerAccounts: {
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            accountLabel: true,
            externalSellerId: true,
            connectionStatus: true,
            lastSyncedAt: true,
            createdAt: true,
            marketplace: {
              select: {
                code: true,
                displayName: true,
              },
            },
          },
        },
        subscriptions: {
          orderBy: { createdAt: 'desc' },
          take: 5,
          select: {
            id: true,
            status: true,
            startsAt: true,
            expiresAt: true,
            cancelledAt: true,
            plan: {
              select: {
                id: true,
                code: true,
                name: true,
                billingCycle: true,
              },
            },
          },
        },
        statusLogs: {
          orderBy: { createdAt: 'desc' },
          take: 25,
          select: {
            id: true,
            previousStatus: true,
            newStatus: true,
            reason: true,
            createdAt: true,
            admin: {
              select: {
                id: true,
                fullName: true,
                email: true,
              },
            },
          },
        },
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return user;
  }

  async suspendUser(userId: string, adminId: string, dto: SuspendUserDto, ipAddress?: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, status: true },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }
    if (user.status === UserStatus.SUSPENDED) {
      throw new BadRequestException('User account is already suspended');
    }

    const reason = dto.reason.trim();

    const updated = await this.prisma.$transaction(async (tx) => {
      const next = await tx.user.update({
        where: { id: userId },
        data: {
          status: UserStatus.SUSPENDED,
          suspensionReason: reason,
        },
        select: READ_ONLY_USER_SELECT,
      });

      // Immediately revoke active refresh sessions so suspended user is blocked
      await tx.userSession.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      await tx.userStatusLog.create({
        data: {
          userId,
          adminId,
          previousStatus: user.status,
          newStatus: UserStatus.SUSPENDED,
          reason,
        },
      });

      await tx.auditLog.create({
        data: {
          actorType: ActorType.SUPER_ADMIN,
          actorId: adminId,
          action: 'USER_SUSPENDED',
          resourceType: 'user',
          resourceId: userId,
          metadata: { previousStatus: user.status, reason },
          ipAddress: ipAddress?.slice(0, 64),
        },
      });

      return next;
    });

    return updated;
  }

  async activateUser(userId: string, adminId: string, dto: ActivateUserDto, ipAddress?: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, status: true },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }
    if (user.status === UserStatus.ACTIVE) {
      throw new BadRequestException('User account is already active');
    }

    const reason = dto.reason?.trim() || 'Account reactivated by Super Admin';

    const updated = await this.prisma.$transaction(async (tx) => {
      const next = await tx.user.update({
        where: { id: userId },
        data: {
          status: UserStatus.ACTIVE,
          suspensionReason: null,
        },
        select: READ_ONLY_USER_SELECT,
      });

      await tx.userStatusLog.create({
        data: {
          userId,
          adminId,
          previousStatus: user.status,
          newStatus: UserStatus.ACTIVE,
          reason,
        },
      });

      await tx.auditLog.create({
        data: {
          actorType: ActorType.SUPER_ADMIN,
          actorId: adminId,
          action: 'USER_REACTIVATED',
          resourceType: 'user',
          resourceId: userId,
          metadata: { previousStatus: user.status, reason },
          ipAddress: ipAddress?.slice(0, 64),
        },
      });

      return next;
    });

    return updated;
  }

  async listAuditLogs(limit = 50) {
    return this.prisma.auditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: Math.min(limit, 200),
      select: {
        id: true,
        actorType: true,
        actorId: true,
        action: true,
        resourceType: true,
        resourceId: true,
        metadata: true,
        ipAddress: true,
        createdAt: true,
      },
    });
  }
}
