import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import {
  AuthenticatedAdmin,
  CurrentAdmin,
  SuperAdminJwtGuard,
} from '../../common/guards/auth.guards';
import { AdminService } from './admin.service';
import { ActivateUserDto, ListUsersQueryDto, SuspendUserDto } from './dto/admin-users.dto';

@ApiTags('Super Admin Governance')
@ApiBearerAuth()
@UseGuards(SuperAdminJwtGuard)
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('dashboard')
  getDashboard() {
    return this.adminService.getDashboard();
  }

  @Get('users')
  listUsers(@Query() query: ListUsersQueryDto) {
    return this.adminService.listUsers(query);
  }

  @Get('users/:id')
  getUserDetail(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminService.getUserReadOnlyDetail(id);
  }

  @Post('users/:id/suspend')
  suspendUser(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SuspendUserDto,
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Req() req: Request,
  ) {
    return this.adminService.suspendUser(id, admin.id, dto, req.ip);
  }

  @Post('users/:id/activate')
  activateUser(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ActivateUserDto,
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Req() req: Request,
  ) {
    return this.adminService.activateUser(id, admin.id, dto, req.ip);
  }

  @Get('audit-logs')
  listAuditLogs(@Query('limit') limit?: string) {
    return this.adminService.listAuditLogs(limit ? Number(limit) : 50);
  }
}
