import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService, JwtSignOptions } from '@nestjs/jwt';
import { ActorType, SubscriptionStatus, UserStatus } from '@prisma/client';
import { CryptoService } from '../../common/crypto/crypto.module';
import { MailService } from '../../common/mail/mail.module';
import { PrismaService } from '../../common/prisma/prisma.module';
import { ForgotPasswordDto, ResetPasswordDto, SignInDto, SignUpDto } from './dto/auth.dto';

export interface RequestMeta {
  ipAddress?: string;
  userAgent?: string;
}

export interface SanitizedUser {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  status: UserStatus;
  lastLoginAt: Date | null;
  createdAt: Date;
}

export interface SanitizedAdmin {
  id: string;
  fullName: string;
  email: string;
  mfaEnabled: boolean;
  isActive: boolean;
  lastLoginAt: Date | null;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly mailService: MailService,
  ) {}

  private toSanitizedUser(user: {
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
    status: UserStatus;
    lastLoginAt: Date | null;
    createdAt: Date;
  }): SanitizedUser {
    return {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      status: user.status,
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt,
    };
  }

  private toSanitizedAdmin(admin: {
    id: string;
    fullName: string;
    email: string;
    mfaEnabled: boolean;
    isActive: boolean;
    lastLoginAt: Date | null;
  }): SanitizedAdmin {
    return {
      id: admin.id,
      fullName: admin.fullName,
      email: admin.email,
      mfaEnabled: admin.mfaEnabled,
      isActive: admin.isActive,
      lastLoginAt: admin.lastLoginAt,
    };
  }

  private getRefreshExpiryDate(): Date {
    const days = Number(this.configService.get<string>('JWT_REFRESH_TTL_DAYS') || 7);
    return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  }

  private async issueUserTokens(userId: string, email: string, meta: RequestMeta) {
    const accessSecret = this.configService.get<string>('USER_JWT_ACCESS_SECRET');
    const refreshSecret = this.configService.get<string>('USER_JWT_REFRESH_SECRET');
    const accessTtl = this.configService.get<string>('JWT_ACCESS_TTL') || '15m';
    const refreshDays = Number(this.configService.get<string>('JWT_REFRESH_TTL_DAYS') || 7);

    const accessToken = await this.jwtService.signAsync(
      { sub: userId, email, role: 'USER' },
      { secret: accessSecret, expiresIn: accessTtl as JwtSignOptions['expiresIn'] },
    );

    const rawRefreshToken = await this.jwtService.signAsync(
      { sub: userId, email, role: 'USER', jti: this.crypto.generateSecureToken(16) },
      { secret: refreshSecret, expiresIn: `${refreshDays}d` as JwtSignOptions['expiresIn'] },
    );

    await this.prisma.userSession.create({
      data: {
        userId,
        refreshTokenHash: this.crypto.hashToken(rawRefreshToken),
        ipAddress: meta.ipAddress?.slice(0, 64),
        userAgent: meta.userAgent,
        expiresAt: this.getRefreshExpiryDate(),
      },
    });

    return { accessToken, refreshToken: rawRefreshToken };
  }

  private async issueAdminTokens(adminId: string, email: string, meta: RequestMeta) {
    const accessSecret = this.configService.get<string>('ADMIN_JWT_ACCESS_SECRET');
    const refreshSecret = this.configService.get<string>('ADMIN_JWT_REFRESH_SECRET');
    const accessTtl = this.configService.get<string>('JWT_ACCESS_TTL') || '15m';
    const refreshDays = Number(this.configService.get<string>('JWT_REFRESH_TTL_DAYS') || 7);

    const accessToken = await this.jwtService.signAsync(
      { sub: adminId, email, role: 'SUPER_ADMIN' },
      { secret: accessSecret, expiresIn: accessTtl as JwtSignOptions['expiresIn'] },
    );

    const rawRefreshToken = await this.jwtService.signAsync(
      { sub: adminId, email, role: 'SUPER_ADMIN', jti: this.crypto.generateSecureToken(16) },
      { secret: refreshSecret, expiresIn: `${refreshDays}d` as JwtSignOptions['expiresIn'] },
    );

    await this.prisma.superAdminSession.create({
      data: {
        adminId,
        refreshTokenHash: this.crypto.hashToken(rawRefreshToken),
        ipAddress: meta.ipAddress?.slice(0, 64),
        userAgent: meta.userAgent,
        expiresAt: this.getRefreshExpiryDate(),
      },
    });

    return { accessToken, refreshToken: rawRefreshToken };
  }

  async signUp(dto: SignUpDto, meta: RequestMeta) {
    const normalizedEmail = dto.email.trim().toLowerCase();

    const existing = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });

    if (existing) {
      throw new ConflictException('An account with this email already exists');
    }

    const passwordHash = await this.crypto.hashPassword(dto.password);

    const user = await this.prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          fullName: dto.fullName.trim(),
          email: normalizedEmail,
          passwordHash,
          phone: dto.phone?.trim() || null,
          status: UserStatus.ACTIVE,
          lastLoginAt: new Date(),
        },
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          status: true,
          lastLoginAt: true,
          createdAt: true,
        },
      });

      await tx.userNotificationPreference.create({
        data: { userId: created.id },
      });

      const freePlan = await tx.pricingPlan.findFirst({
        where: { isFreePlan: true, isActive: true },
      });

      if (freePlan) {
        const now = new Date();
        const expiresAt = freePlan.validityDays
          ? new Date(now.getTime() + freePlan.validityDays * 86400000)
          : null;
        await tx.userSubscription.create({
          data: {
            userId: created.id,
            planId: freePlan.id,
            status: SubscriptionStatus.ACTIVE,
            startsAt: now,
            expiresAt,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          actorType: ActorType.USER,
          actorId: created.id,
          action: 'USER_SIGNUP',
          resourceType: 'user',
          resourceId: created.id,
          ipAddress: meta.ipAddress?.slice(0, 64),
        },
      });

      return created;
    });

    const tokens = await this.issueUserTokens(user.id, user.email, meta);
    return {
      user: this.toSanitizedUser(user),
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    };
  }

  async signIn(dto: SignInDto, meta: RequestMeta) {
    const normalizedEmail = dto.email.trim().toLowerCase();

    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        passwordHash: true,
        status: true,
        suspensionReason: true,
        lastLoginAt: true,
        createdAt: true,
      },
    });

    if (!user || !(await this.crypto.verifyPassword(user.passwordHash, dto.password))) {
      await this.prisma.auditLog.create({
        data: {
          actorType: ActorType.SYSTEM,
          action: 'USER_LOGIN_FAILED',
          resourceType: 'user',
          metadata: { email: normalizedEmail },
          ipAddress: meta.ipAddress?.slice(0, 64),
        },
      });
      throw new UnauthorizedException('Invalid email or password');
    }

    if (user.status === UserStatus.SUSPENDED) {
      throw new ForbiddenException({
        code: 'ACCOUNT_SUSPENDED',
        message: 'Your account has been suspended by the platform administrator.',
        reason: user.suspensionReason || 'Please contact support for more details.',
      });
    }

    if (user.status === UserStatus.INACTIVE) {
      throw new ForbiddenException({
        code: 'ACCOUNT_INACTIVE',
        message: 'Your account is currently inactive.',
      });
    }

    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        status: true,
        lastLoginAt: true,
        createdAt: true,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorType: ActorType.USER,
        actorId: user.id,
        action: 'USER_LOGIN_SUCCESS',
        resourceType: 'user',
        resourceId: user.id,
        ipAddress: meta.ipAddress?.slice(0, 64),
      },
    });

    const tokens = await this.issueUserTokens(updated.id, updated.email, meta);
    return {
      user: this.toSanitizedUser(updated),
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    };
  }

  async refreshUserSession(rawRefreshToken: string | undefined, meta: RequestMeta) {
    if (!rawRefreshToken) {
      throw new UnauthorizedException('Missing refresh token');
    }

    let payload: { sub: string; role: string };
    try {
      const secret = this.configService.get<string>('USER_JWT_REFRESH_SECRET');
      payload = await this.jwtService.verifyAsync(rawRefreshToken, { secret });
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }

    if (payload.role !== 'USER') {
      throw new ForbiddenException('Invalid token scope');
    }

    const tokenHash = this.crypto.hashToken(rawRefreshToken);
    const session = await this.prisma.userSession.findFirst({
      where: {
        userId: payload.sub,
        refreshTokenHash: tokenHash,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
            phone: true,
            status: true,
            suspensionReason: true,
            lastLoginAt: true,
            createdAt: true,
          },
        },
      },
    });

    if (!session) {
      throw new UnauthorizedException('Session expired or revoked');
    }

    if (session.user.status === UserStatus.SUSPENDED) {
      throw new ForbiddenException({
        code: 'ACCOUNT_SUSPENDED',
        message: 'Your account has been suspended.',
        reason: session.user.suspensionReason || undefined,
      });
    }

    if (session.user.status === UserStatus.INACTIVE) {
      throw new ForbiddenException({
        code: 'ACCOUNT_INACTIVE',
        message: 'Your account is currently inactive.',
      });
    }

    await this.prisma.userSession.update({
      where: { id: session.id },
      data: { revokedAt: new Date() },
    });

    const tokens = await this.issueUserTokens(session.user.id, session.user.email, meta);
    return {
      user: this.toSanitizedUser(session.user),
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    };
  }

  async probeUserSession(rawRefreshToken: string | undefined, meta: RequestMeta) {
    if (!rawRefreshToken) {
      return { authenticated: false as const, clearCookie: false };
    }
    try {
      const result = await this.refreshUserSession(rawRefreshToken, meta);
      return {
        authenticated: true as const,
        user: result.user,
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
      };
    } catch {
      return { authenticated: false as const, clearCookie: true };
    }
  }

  async logoutUser(rawRefreshToken: string | undefined, userId?: string) {
    if (rawRefreshToken) {
      await this.prisma.userSession.updateMany({
        where: { refreshTokenHash: this.crypto.hashToken(rawRefreshToken), revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    if (userId) {
      await this.prisma.auditLog.create({
        data: {
          actorType: ActorType.USER,
          actorId: userId,
          action: 'USER_LOGOUT',
          resourceType: 'user_session',
        },
      });
    }
    return { message: 'Logged out successfully' };
  }

  async forgotPassword(dto: ForgotPasswordDto, meta: RequestMeta) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true, email: true, fullName: true, status: true },
    });

    if (user && user.status !== UserStatus.SUSPENDED) {
      const rawToken = this.crypto.generateSecureToken(32);
      const tokenHash = this.crypto.hashToken(rawToken);
      const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

      await this.prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt,
        },
      });

      const webBase = this.configService.get<string>('WEB_APP_URL') || 'http://localhost:3000';
      const resetUrl = `${webBase}/reset-password?token=${rawToken}`;
      const appName = this.configService.get<string>('APP_NAME') || 'Listora';

      await this.mailService.sendEmail(
        user.email,
        `${appName} — Password Reset Request`,
        `<p>Hello ${user.fullName},</p><p>Click the link below to reset your password (expires in 30 minutes):</p><p><a href="${resetUrl}">${resetUrl}</a></p>`,
        `Reset your ${appName} password using this link (valid for 30 minutes): ${resetUrl}`,
      );

      await this.prisma.auditLog.create({
        data: {
          actorType: ActorType.USER,
          actorId: user.id,
          action: 'USER_PASSWORD_RESET_REQUESTED',
          resourceType: 'password_reset_token',
          ipAddress: meta.ipAddress?.slice(0, 64),
        },
      });
    }

    return {
      message: 'If an account matches that email, a password reset link has been sent.',
    };
  }

  async resetPassword(dto: ResetPasswordDto, meta: RequestMeta) {
    const tokenHash = this.crypto.hashToken(dto.token);
    const record = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      select: { id: true, userId: true, expiresAt: true, usedAt: true },
    });

    if (!record || record.usedAt || record.expiresAt <= new Date()) {
      throw new BadRequestException('Invalid or expired password reset token');
    }

    const newHash = await this.crypto.hashPassword(dto.newPassword);

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: record.userId },
        data: { passwordHash: newHash },
      });

      await tx.passwordResetToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      });

      await tx.userSession.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      await tx.auditLog.create({
        data: {
          actorType: ActorType.USER,
          actorId: record.userId,
          action: 'USER_PASSWORD_RESET_COMPLETED',
          resourceType: 'user',
          resourceId: record.userId,
          ipAddress: meta.ipAddress?.slice(0, 64),
        },
      });
    });

    return { message: 'Password reset successful. Please sign in with your new password.' };
  }

  async getCurrentUser(userId: string) {
    const user = await this.prisma.user.findUnique({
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
    });
    if (!user) {
      throw new UnauthorizedException('User not found');
    }
    return this.toSanitizedUser(user);
  }

  // =====================================
  // SUPER ADMIN AUTHENTICATION
  // =====================================

  async adminSignIn(dto: SignInDto, meta: RequestMeta) {
    const normalizedEmail = dto.email.trim().toLowerCase();

    const admin = await this.prisma.superAdmin.findUnique({
      where: { email: normalizedEmail },
      select: {
        id: true,
        fullName: true,
        email: true,
        passwordHash: true,
        mfaEnabled: true,
        isActive: true,
        lastLoginAt: true,
      },
    });

    if (!admin || !(await this.crypto.verifyPassword(admin.passwordHash, dto.password))) {
      await this.prisma.auditLog.create({
        data: {
          actorType: ActorType.SYSTEM,
          action: 'ADMIN_LOGIN_FAILED',
          resourceType: 'super_admin',
          metadata: { email: normalizedEmail, userAgent: meta.userAgent },
          ipAddress: meta.ipAddress?.slice(0, 64),
        },
      });
      throw new UnauthorizedException('Invalid Super Admin credentials');
    }

    if (!admin.isActive) {
      throw new ForbiddenException('Super Admin account is disabled');
    }

    const updated = await this.prisma.superAdmin.update({
      where: { id: admin.id },
      data: { lastLoginAt: new Date() },
      select: {
        id: true,
        fullName: true,
        email: true,
        mfaEnabled: true,
        isActive: true,
        lastLoginAt: true,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorType: ActorType.SUPER_ADMIN,
        actorId: admin.id,
        action: 'ADMIN_LOGIN_SUCCESS',
        resourceType: 'super_admin',
        resourceId: admin.id,
        metadata: { userAgent: meta.userAgent },
        ipAddress: meta.ipAddress?.slice(0, 64),
      },
    });

    const tokens = await this.issueAdminTokens(updated.id, updated.email, meta);
    return {
      admin: this.toSanitizedAdmin(updated),
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    };
  }

  async refreshAdminSession(rawRefreshToken: string | undefined, meta: RequestMeta) {
    if (!rawRefreshToken) {
      throw new UnauthorizedException('Missing admin refresh token');
    }

    let payload: { sub: string; role: string };
    try {
      const secret = this.configService.get<string>('ADMIN_JWT_REFRESH_SECRET');
      payload = await this.jwtService.verifyAsync(rawRefreshToken, { secret });
    } catch {
      throw new UnauthorizedException('Invalid admin refresh token');
    }

    if (payload.role !== 'SUPER_ADMIN') {
      throw new ForbiddenException('Invalid admin token scope');
    }

    const tokenHash = this.crypto.hashToken(rawRefreshToken);
    const session = await this.prisma.superAdminSession.findFirst({
      where: {
        adminId: payload.sub,
        refreshTokenHash: tokenHash,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      include: {
        admin: {
          select: {
            id: true,
            fullName: true,
            email: true,
            mfaEnabled: true,
            isActive: true,
            lastLoginAt: true,
          },
        },
      },
    });

    if (!session || !session.admin.isActive) {
      throw new UnauthorizedException('Admin session expired or inactive');
    }

    await this.prisma.superAdminSession.update({
      where: { id: session.id },
      data: { revokedAt: new Date() },
    });

    const tokens = await this.issueAdminTokens(session.admin.id, session.admin.email, meta);
    return {
      admin: this.toSanitizedAdmin(session.admin),
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    };
  }

  async probeAdminSession(rawRefreshToken: string | undefined, meta: RequestMeta) {
    if (!rawRefreshToken) {
      return { authenticated: false as const, clearCookie: false };
    }
    try {
      const result = await this.refreshAdminSession(rawRefreshToken, meta);
      return {
        authenticated: true as const,
        admin: result.admin,
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
      };
    } catch {
      return { authenticated: false as const, clearCookie: true };
    }
  }

  async logoutAdmin(rawRefreshToken: string | undefined, adminId?: string) {
    if (rawRefreshToken) {
      await this.prisma.superAdminSession.updateMany({
        where: { refreshTokenHash: this.crypto.hashToken(rawRefreshToken), revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    if (adminId) {
      await this.prisma.auditLog.create({
        data: {
          actorType: ActorType.SUPER_ADMIN,
          actorId: adminId,
          action: 'ADMIN_LOGOUT',
          resourceType: 'super_admin_session',
        },
      });
    }
    return { message: 'Super Admin logged out successfully' };
  }

  async getCurrentAdmin(adminId: string) {
    const admin = await this.prisma.superAdmin.findUnique({
      where: { id: adminId },
      select: {
        id: true,
        fullName: true,
        email: true,
        mfaEnabled: true,
        isActive: true,
        lastLoginAt: true,
      },
    });
    if (!admin) {
      throw new UnauthorizedException('Admin not found');
    }
    return this.toSanitizedAdmin(admin);
  }
}
