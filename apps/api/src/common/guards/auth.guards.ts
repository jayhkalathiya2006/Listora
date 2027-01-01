import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
  createParamDecorator,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { UserStatus } from '@prisma/client';
import { Request } from 'express';
import { PrismaService } from '../prisma/prisma.module';

export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string;
  role: 'USER';
}

export interface AuthenticatedAdmin {
  id: string;
  email: string;
  fullName: string;
  role: 'SUPER_ADMIN';
}

interface JwtPayload {
  sub: string;
  email: string;
  role: 'USER' | 'SUPER_ADMIN';
}

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  return authHeader.slice(7).trim();
}

@Injectable()
export class UserJwtGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request & { user?: AuthenticatedUser }>();
    const token = extractBearerToken(req);
    if (!token) {
      throw new UnauthorizedException('Authentication required');
    }

    let payload: JwtPayload;
    try {
      const secret = this.configService.get<string>('USER_JWT_ACCESS_SECRET');
      payload = await this.jwtService.verifyAsync<JwtPayload>(token, { secret });
    } catch {
      throw new UnauthorizedException('Invalid or expired access token');
    }

    if (payload.role !== 'USER') {
      throw new ForbiddenException('User access only');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        email: true,
        fullName: true,
        status: true,
        suspensionReason: true,
      },
    });

    if (!user) {
      throw new UnauthorizedException('User account no longer exists');
    }

    if (user.status === UserStatus.SUSPENDED) {
      throw new ForbiddenException({
        code: 'ACCOUNT_SUSPENDED',
        message: 'Your account has been suspended by the administrator.',
        reason: user.suspensionReason || undefined,
      });
    }

    if (user.status === UserStatus.INACTIVE) {
      throw new ForbiddenException({
        code: 'ACCOUNT_INACTIVE',
        message: 'Your account is currently inactive.',
      });
    }

    req.user = {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: 'USER',
    };

    return true;
  }
}

@Injectable()
export class SuperAdminJwtGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request & { admin?: AuthenticatedAdmin }>();
    const token = extractBearerToken(req);
    if (!token) {
      throw new UnauthorizedException('Super Admin authentication required');
    }

    let payload: JwtPayload;
    try {
      const secret = this.configService.get<string>('ADMIN_JWT_ACCESS_SECRET');
      payload = await this.jwtService.verifyAsync<JwtPayload>(token, { secret });
    } catch {
      throw new UnauthorizedException('Invalid or expired Super Admin token');
    }

    if (payload.role !== 'SUPER_ADMIN') {
      throw new ForbiddenException('Super Admin privileges required');
    }

    const admin = await this.prisma.superAdmin.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        email: true,
        fullName: true,
        isActive: true,
      },
    });

    if (!admin || !admin.isActive) {
      throw new ForbiddenException('Super Admin account is disabled or missing');
    }

    req.admin = {
      id: admin.id,
      email: admin.email,
      fullName: admin.fullName,
      role: 'SUPER_ADMIN',
    };

    return true;
  }
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedUser => {
    const req = ctx.switchToHttp().getRequest<{ user: AuthenticatedUser }>();
    return req.user;
  },
);

export const CurrentAdmin = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedAdmin => {
    const req = ctx.switchToHttp().getRequest<{ admin: AuthenticatedAdmin }>();
    return req.admin;
  },
);
