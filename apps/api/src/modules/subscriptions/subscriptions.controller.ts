import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { AuthenticatedUser, CurrentUser, UserJwtGuard } from '../../common/guards/auth.guards';
import { CancelPlanDto, CheckoutPlanDto, RequestRefundDto } from './dto/subscriptions.dto';
import { SubscriptionsService } from './subscriptions.service';

@ApiTags('User Subscriptions & Billing')
@ApiBearerAuth()
@UseGuards(UserJwtGuard)
@Controller('subscriptions')
export class SubscriptionsController {
  constructor(private readonly subscriptionsService: SubscriptionsService) {}

  @Get('plans')
  listPlans() {
    return this.subscriptionsService.listAvailablePlans();
  }

  @Get('current')
  getCurrent(@CurrentUser() user: AuthenticatedUser) {
    return this.subscriptionsService.getCurrentSubscription(user.id);
  }

  @Post('checkout')
  checkout(@CurrentUser() user: AuthenticatedUser, @Body() dto: CheckoutPlanDto) {
    return this.subscriptionsService.checkoutPlan(user.id, dto);
  }

  @Get('payments')
  getPayments(@CurrentUser() user: AuthenticatedUser) {
    return this.subscriptionsService.getPaymentHistory(user.id);
  }

  @Get('invoices/:id/download')
  async downloadInvoice(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    const { buffer, filename } = await this.subscriptionsService.downloadInvoice(user.id, id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  }

  @Post('cancel')
  cancel(@CurrentUser() user: AuthenticatedUser, @Body() dto: CancelPlanDto) {
    return this.subscriptionsService.requestCancellation(user.id, dto);
  }

  @Post('refund-requests')
  requestRefund(@CurrentUser() user: AuthenticatedUser, @Body() dto: RequestRefundDto) {
    return this.subscriptionsService.requestRefundThroughSupport(user.id, dto);
  }

  @Get('refund-requests')
  listMyRefunds(@CurrentUser() user: AuthenticatedUser) {
    return this.subscriptionsService.listMyRefundRequests(user.id);
  }
}
