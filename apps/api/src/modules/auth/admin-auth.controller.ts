import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import {
  AuthenticatedAdmin,
  CurrentAdmin,
  SuperAdminJwtGuard,
} from '../../common/guards/auth.guards';
import { AuthService } from './auth.service';
import { SignInDto } from './dto/auth.dto';

const ADMIN_REFRESH_COOKIE = 'rt_admin';

function setAdminRefreshCookie(res: Response, value: string) {
  res.cookie(ADMIN_REFRESH_COOKIE, value, {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
    path: '/api/v1/admin/auth',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

@ApiTags('Super Admin Auth')
@Controller('admin/auth')
export class AdminAuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async signIn(@Body() dto: SignInDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const result = await this.authService.adminSignIn(dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    setAdminRefreshCookie(res, result.refreshToken);
    return {
      admin: result.admin,
      accessToken: result.accessToken,
    };
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const rawCookie = req.cookies?.[ADMIN_REFRESH_COOKIE] as string | undefined;
    const result = await this.authService.refreshAdminSession(rawCookie, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    setAdminRefreshCookie(res, result.refreshToken);
    return {
      admin: result.admin,
      accessToken: result.accessToken,
    };
  }

  @Post('session')
  @HttpCode(HttpStatus.OK)
  async session(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const rawCookie = req.cookies?.[ADMIN_REFRESH_COOKIE] as string | undefined;
    const result = await this.authService.probeAdminSession(rawCookie, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    if (!result.authenticated) {
      if (result.clearCookie) {
        res.clearCookie(ADMIN_REFRESH_COOKIE, { path: '/api/v1/admin/auth' });
      }
      return { authenticated: false, accessToken: null, admin: null };
    }
    setAdminRefreshCookie(res, result.refreshToken);
    return {
      authenticated: true,
      admin: result.admin,
      accessToken: result.accessToken,
    };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const rawCookie = req.cookies?.[ADMIN_REFRESH_COOKIE] as string | undefined;
    const result = await this.authService.logoutAdmin(rawCookie);
    res.clearCookie(ADMIN_REFRESH_COOKIE, { path: '/api/v1/admin/auth' });
    return result;
  }

  @Get('me')
  @UseGuards(SuperAdminJwtGuard)
  @ApiBearerAuth()
  async me(@CurrentAdmin() admin: AuthenticatedAdmin) {
    return this.authService.getCurrentAdmin(admin.id);
  }
}
