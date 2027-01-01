import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  AuthenticatedAdmin,
  CurrentAdmin,
  SuperAdminJwtGuard,
} from '../../common/guards/auth.guards';
import {
  AssignFreePlanDto,
  CreatePlanDto,
  ReviewRefundDto,
  UpdatePlanDto,
} from './dto/subscriptions.dto';
import { PlanExpiryService } from './plan-expiry.service';
import { SubscriptionsService } from './subscriptions.service';

@ApiTags('Super Admin Plans & Refunds')
@ApiBearerAuth()
@UseGuards(SuperAdminJwtGuard)
@Controller('admin')
export class AdminPlansController {
  constructor(
    private readonly subscriptionsService: SubscriptionsService,
    private readonly planExpiryService: PlanExpiryService,
  ) {}

  @Get('plans')
  listPlans() {
    return this.subscriptionsService.adminListAllPlans();
  }

  @Post('plans')
  createPlan(@CurrentAdmin() admin: AuthenticatedAdmin, @Body() dto: CreatePlanDto) {
    return this.subscriptionsService.adminCreatePlan(admin.id, dto);
  }

  @Patch('plans/:id')
  updatePlan(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePlanDto,
  ) {
    return this.subscriptionsService.adminUpdatePlan(admin.id, id, dto);
  }

  @Post('plans/assign-free')
  assignFreePlan(@CurrentAdmin() admin: AuthenticatedAdmin, @Body() dto: AssignFreePlanDto) {
    return this.subscriptionsService.adminAssignFreePlan(admin.id, dto);
  }

  @Get('plans/subscriptions')
  listSubscriptions() {
    return this.subscriptionsService.adminListUserSubscriptions();
  }

  @Post('plans/expire-sweep')
  runExpirySweep() {
    return this.planExpiryService.processExpiredPlans();
  }

  @Get('refunds')
  listRefunds() {
    return this.subscriptionsService.adminListRefundRequests();
  }

  @Post('refunds/:id/review')
  reviewRefund(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewRefundDto,
  ) {
    return this.subscriptionsService.adminReviewRefund(admin.id, id, dto);
  }
}
