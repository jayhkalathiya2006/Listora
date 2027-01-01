import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { UserStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';
import { SuperAdminJwtGuard, UserJwtGuard } from './auth.guards';

describe('RBAC Auth Guards (UserJwtGuard & SuperAdminJwtGuard)', () => {
  const jwtService = new JwtService({});
  const configService = {
    get: jest.fn((key: string) => {
      if (key === 'USER_JWT_ACCESS_SECRET') return 'user-secret';
      if (key === 'ADMIN_JWT_ACCESS_SECRET') return 'admin-secret';
      return undefined;
    }),
  } as unknown as ConfigService;

  function mockContext(token?: string): ExecutionContext {
    return {
      switchToHttp: () => ({
        getRequest: () => ({
          headers: token ? { authorization: `Bearer ${token}` } : {},
        }),
      }),
    } as unknown as ExecutionContext;
  }

  it('rejects a User token on SuperAdminJwtGuard and an Admin token on UserJwtGuard', async () => {
    const userToken = await jwtService.signAsync(
      { sub: 'u-1', email: 'u@test.com', role: 'USER' },
      { secret: 'user-secret' },
    );
    const adminToken = await jwtService.signAsync(
      { sub: 'a-1', email: 'a@test.com', role: 'SUPER_ADMIN' },
      { secret: 'admin-secret' },
    );

    const prisma = {} as PrismaService;
    const userGuard = new UserJwtGuard(jwtService, configService, prisma);
    const adminGuard = new SuperAdminJwtGuard(jwtService, configService, prisma);

    await expect(adminGuard.canActivate(mockContext(userToken))).rejects.toThrow(
      UnauthorizedException,
    );
    await expect(userGuard.canActivate(mockContext(adminToken))).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('immediately blocks suspended user requests on UserJwtGuard', async () => {
    const userToken = await jwtService.signAsync(
      { sub: 'u-1', email: 'u@test.com', role: 'USER' },
      { secret: 'user-secret' },
    );

    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'u-1',
          email: 'u@test.com',
          fullName: 'Suspended Seller',
          status: UserStatus.SUSPENDED,
          suspensionReason: 'Abuse detected',
        }),
      },
    } as unknown as PrismaService;

    const userGuard = new UserJwtGuard(jwtService, configService, prisma);
    await expect(userGuard.canActivate(mockContext(userToken))).rejects.toThrow(ForbiddenException);
  });
});
