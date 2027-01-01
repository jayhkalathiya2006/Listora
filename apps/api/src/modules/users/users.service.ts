import { Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { ActorType, ListingStatus } from '@prisma/client';
import { CryptoService } from '../../common/crypto/crypto.module';
import { PrismaService } from '../../common/prisma/prisma.module';
import {
  ChangePasswordDto,
  UpdateNotificationPreferencesDto,
  UpdateProfileDto,
} from './dto/users-settings.dto';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
  ) {}

  async getDashboard(userId: string) {
    const [
      totalProducts,
      draftProducts,
      totalConnectedAccounts,
      attentionAccounts,
      publishedListings,
      pendingListings,
      failedListings,
      rejectedListings,
      activeSubscription,
      unreadNotifications,
      recentActivities,
      branding,
    ] = await Promise.all([
      this.prisma.product.count({ where: { userId } }),
      this.prisma.product.count({ where: { userId, status: 'DRAFT' } }),
      this.prisma.sellerAccount.count({
        where: { userId, connectionStatus: 'CONNECTED' },
      }),
      this.prisma.sellerAccount.count({
        where: { userId, connectionStatus: { in: ['REAUTH_REQUIRED', 'ERROR'] } },
      }),
      this.prisma.listingRecord.count({
        where: { userId, status: ListingStatus.PUBLISHED },
      }),
      this.prisma.listingRecord.count({
        where: { userId, status: ListingStatus.PENDING },
      }),
      this.prisma.listingRecord.count({
        where: { userId, status: ListingStatus.FAILED },
      }),
      this.prisma.listingRecord.count({
        where: { userId, status: ListingStatus.REJECTED },
      }),
      this.prisma.userSubscription.findFirst({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        include: {
          plan: {
            select: {
              id: true,
              code: true,
              name: true,
              billingCycle: true,
              isFreePlan: true,
            },
          },
        },
      }),
      this.prisma.notification.count({ where: { userId, isRead: false } }),
      this.prisma.auditLog.findMany({
        where: { actorType: 'USER', actorId: userId },
        orderBy: { createdAt: 'desc' },
        take: 10,
        select: {
          id: true,
          action: true,
          resourceType: true,
          resourceId: true,
          metadata: true,
          createdAt: true,
        },
      }),
      this.prisma.companyProfile.findUnique({
        where: { userId },
        select: {
          companyName: true,
          primaryColorHex: true,
          secondaryColorHex: true,
          isCustomTheme: true,
        },
      }),
    ]);

    return {
      metrics: {
        totalProducts,
        draftProducts,
        totalConnectedAccounts,
        attentionAccounts,
        publishedListings,
        pendingListings,
        failedListings,
        rejectedListings,
        unreadNotifications,
      },
      currentSubscription: activeSubscription
        ? {
            id: activeSubscription.id,
            status: activeSubscription.status,
            startsAt: activeSubscription.startsAt,
            expiresAt: activeSubscription.expiresAt,
            plan: activeSubscription.plan,
          }
        : null,
      recentActivities,
      branding,
    };
  }

  async getSettings(userId: string) {
    const [profile, preferences, sessions] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          status: true,
          lastLoginAt: true,
          createdAt: true,
        },
      }),
      this.prisma.userNotificationPreference.findUnique({
        where: { userId },
      }),
      this.prisma.userSession.findMany({
        where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          ipAddress: true,
          userAgent: true,
          createdAt: true,
          expiresAt: true,
        },
      }),
    ]);

    if (!profile) throw new NotFoundException('User not found');

    return {
      profile,
      preferences,
      activeSessions: sessions,
    };
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        fullName: dto.fullName.trim(),
        phone: dto.phone === null ? null : dto.phone?.trim(),
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        status: true,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorType: ActorType.USER,
        actorId: userId,
        action: 'USER_PROFILE_UPDATED',
        resourceType: 'user',
        resourceId: userId,
      },
    });

    return updated;
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, passwordHash: true },
    });
    if (!user) throw new NotFoundException('User not found');

    const valid = await this.crypto.verifyPassword(user.passwordHash, dto.currentPassword);
    if (!valid) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    const newHash = await this.crypto.hashPassword(dto.newPassword);

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { passwordHash: newHash },
      });
      await tx.userSession.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await tx.auditLog.create({
        data: {
          actorType: ActorType.USER,
          actorId: userId,
          action: 'USER_PASSWORD_CHANGED',
          resourceType: 'user',
          resourceId: userId,
        },
      });
    });

    return { message: 'Password updated cleanly. All older sessions have been revoked.' };
  }

  async updateNotificationPreferences(
    userId: string,
    dto: UpdateNotificationPreferencesDto,
  ) {
    return this.prisma.userNotificationPreference.upsert({
      where: { userId },
      update: dto,
      create: { userId, ...dto },
    });
  }

  async revokeSession(userId: string, sessionId: string) {
    const session = await this.prisma.userSession.findFirst({
      where: { id: sessionId, userId, revokedAt: null },
    });
    if (!session) throw new NotFoundException('Session not found');

    await this.prisma.userSession.update({
      where: { id: sessionId },
      data: { revokedAt: new Date() },
    });

    return { revoked: true };
  }
}
