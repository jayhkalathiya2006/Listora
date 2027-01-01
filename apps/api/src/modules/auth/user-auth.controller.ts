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
import { AuthenticatedUser, CurrentUser, UserJwtGuard } from '../../common/guards/auth.guards';
import { AuthService } from './auth.service';
import { ForgotPasswordDto, ResetPasswordDto, SignInDto, SignUpDto } from './dto/auth.dto';

const USER_REFRESH_COOKIE = 'rt_user';

function setRefreshCookie(res: Response, name: string, value: string, cookiePath: string) {
  res.cookie(name, value, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: cookiePath,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

@ApiTags('User Auth')
@Controller('auth')
export class UserAuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('signup')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  async signUp(@Body() dto: SignUpDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const result = await this.authService.signUp(dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    setRefreshCookie(res, USER_REFRESH_COOKIE, result.refreshToken, '/api/v1/auth');
    return {
      user: result.user,
      accessToken: result.accessToken,
    };
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  async signIn(@Body() dto: SignInDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const result = await this.authService.signIn(dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    setRefreshCookie(res, USER_REFRESH_COOKIE, result.refreshToken, '/api/v1/auth');
    return {
      user: result.user,
      accessToken: result.accessToken,
    };
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const rawCookie = req.cookies?.[USER_REFRESH_COOKIE] as string | undefined;
    const result = await this.authService.refreshUserSession(rawCookie, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    setRefreshCookie(res, USER_REFRESH_COOKIE, result.refreshToken, '/api/v1/auth');
    return {
      user: result.user,
      accessToken: result.accessToken,
    };
  }

  @Post('session')
  @HttpCode(HttpStatus.OK)
  async session(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const rawCookie = req.cookies?.[USER_REFRESH_COOKIE] as string | undefined;
    const result = await this.authService.probeUserSession(rawCookie, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    if (!result.authenticated) {
      if (result.clearCookie) {
        res.clearCookie(USER_REFRESH_COOKIE, { path: '/api/v1/auth' });
      }
      return { authenticated: false, accessToken: null, user: null };
    }
    setRefreshCookie(res, USER_REFRESH_COOKIE, result.refreshToken, '/api/v1/auth');
    return {
      authenticated: true,
      user: result.user,
      accessToken: result.accessToken,
    };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const rawCookie = req.cookies?.[USER_REFRESH_COOKIE] as string | undefined;
    const result = await this.authService.logoutUser(rawCookie);
    res.clearCookie(USER_REFRESH_COOKIE, { path: '/api/v1/auth' });
    return result;
  }

  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async forgotPassword(@Body() dto: ForgotPasswordDto, @Req() req: Request) {
    return this.authService.forgotPassword(dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
  }

  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async resetPassword(@Body() dto: ResetPasswordDto, @Req() req: Request) {
    return this.authService.resetPassword(dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
  }

  @Get('me')
  @UseGuards(UserJwtGuard)
  @ApiBearerAuth()
  async me(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.getCurrentUser(user.id);
  }
}
