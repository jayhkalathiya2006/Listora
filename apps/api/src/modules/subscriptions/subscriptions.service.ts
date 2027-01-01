import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ActorType,
  CancellationStatus,
  NotificationType,
  PaymentGateway,
  PaymentStatus,
  Prisma,
  RefundStatus,
  SubscriptionStatus,
  TicketCategory,
  TicketPriority,
  TicketSenderType,
  TicketStatus,
} from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.module';
import { StorageService } from '../../common/storage/storage.module';
import {
  AssignFreePlanDto,
  CancelPlanDto,
  CheckoutPlanDto,
  CreatePlanDto,
  RequestRefundDto,
  ReviewRefundDto,
  UpdatePlanDto,
} from './dto/subscriptions.dto';
import { InvoicePdfService } from './invoice-pdf.service';
import { PlanExpiryService } from './plan-expiry.service';

@Injectable()
export class SubscriptionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly invoicePdf: InvoicePdfService,
    private readonly planExpiry: PlanExpiryService,
    private readonly configService: ConfigService,
  ) {}

  async listAvailablePlans() {
    return this.prisma.pricingPlan.findMany({
      where: { isActive: true },
      orderBy: [{ priceAmount: 'asc' }, { createdAt: 'asc' }],
    });
  }

  async getCurrentSubscription(userId: string) {
    // Check if any subscription passed expiresAt right before reading
    await this.planExpiry.processExpiredPlans();

    const current = await this.prisma.userSubscription.findFirst({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: { plan: true },
    });

    const allSubscriptions = await this.prisma.userSubscription.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 10,
      include: { plan: true },
    });

    return {
      current,
      history: allSubscriptions,
    };
  }

  async checkoutPlan(userId: string, dto: CheckoutPlanDto) {
    const [plan, user] = await Promise.all([
      this.prisma.pricingPlan.findFirst({ where: { id: dto.planId, isActive: true } }),
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, fullName: true, email: true },
      }),
    ]);

    if (!plan) throw new NotFoundException('Pricing plan not found');
    if (!user) throw new NotFoundException('User not found');

    const now = new Date();
    const expiresAt = plan.validityDays
      ? new Date(now.getTime() + plan.validityDays * 86400000)
      : null;

    const amount = Number(plan.priceAmount);
    const invoiceNum = `INV-${now.getFullYear()}-${Date.now().toString(36).toUpperCase()}`;

    const result = await this.prisma.$transaction(async (tx) => {
      await tx.userSubscription.updateMany({
        where: { userId, status: SubscriptionStatus.ACTIVE },
        data: { status: SubscriptionStatus.CANCELLED, cancelledAt: now },
      });

      const sub = await tx.userSubscription.create({
        data: {
          userId,
          planId: plan.id,
          status: SubscriptionStatus.ACTIVE,
          startsAt: now,
          expiresAt,
        },
        include: { plan: true },
      });

      const payment = await tx.payment.create({
        data: {
          userId,
          subscriptionId: sub.id,
          gateway: dto.gateway || PaymentGateway.RAZORPAY,
          gatewayPaymentId: `PAY-${Date.now().toString(36).toUpperCase()}`,
          amount: plan.priceAmount,
          currency: plan.currency,
          status: PaymentStatus.SUCCEEDED,
          paidAt: now,
        },
      });

      return { sub, payment };
    });

    const pdfBuf = await this.invoicePdf.generateInvoicePdf({
      invoiceNumber: invoiceNum,
      issuedAt: now,
      customerName: user.fullName,
      customerEmail: user.email,
      planName: plan.name,
      billingCycle: plan.billingCycle,
      amount,
      currency: plan.currency,
      paymentId: result.payment.gatewayPaymentId || result.payment.id,
      startsAt: now,
      expiresAt,
    });

    const storedInvoice = await this.storage.saveBuffer(`invoices/${userId}`, 'pdf', pdfBuf);

    const invoice = await this.prisma.invoice.create({
      data: {
        paymentId: result.payment.id,
        userId,
        invoiceNumber: invoiceNum,
        pdfStorageKey: storedInvoice.storageKey,
      },
    });

    await this.prisma.notification.create({
      data: {
        userId,
        type: NotificationType.PAYMENT,
        title: `Plan Activated: ${plan.name}`,
        body: `Payment confirmed (${plan.currency} ${amount.toFixed(2)}). Invoice ${invoiceNum} is ready to download.`,
        actionUrl: '/subscription',
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorType: ActorType.USER,
        actorId: userId,
        action: 'SUBSCRIPTION_ACTIVATED',
        resourceType: 'user_subscription',
        resourceId: result.sub.id,
        metadata: { planCode: plan.code, amount },
      },
    });

    return {
      subscription: result.sub,
      payment: result.payment,
      invoice,
    };
  }

  async getPaymentHistory(userId: string) {
    return this.prisma.payment.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: {
        invoice: true,
        subscription: { include: { plan: { select: { name: true, code: true } } } },
      },
    });
  }

  async downloadInvoice(userId: string, invoiceId: string) {
    const invoice = await this.prisma.invoice.findFirst({
      where: { id: invoiceId, userId },
    });
    if (!invoice) {
      throw new NotFoundException('Invoice not found');
    }
    const buffer = await this.storage.readBuffer(invoice.pdfStorageKey);
    return {
      buffer,
      filename: `${invoice.invoiceNumber}.pdf`,
    };
  }

  async requestCancellation(userId: string, dto: CancelPlanDto) {
    const active = await this.prisma.userSubscription.findFirst({
      where: { userId, status: SubscriptionStatus.ACTIVE },
      orderBy: { createdAt: 'desc' },
      include: { plan: true },
    });

    if (!active) {
      throw new BadRequestException('No active subscription to cancel');
    }

    const now = new Date();

    const cancellation = await this.prisma.$transaction(async (tx) => {
      await tx.userSubscription.update({
        where: { id: active.id },
        data: {
          status: SubscriptionStatus.CANCELLED,
          cancelledAt: now,
        },
      });

      const reqRecord = await tx.planCancellationRequest.create({
        data: {
          subscriptionId: active.id,
          userId,
          reason: dto.reason.trim(),
          status: CancellationStatus.PROCESSED,
          processedAt: now,
        },
      });

      await tx.auditLog.create({
        data: {
          actorType: ActorType.USER,
          actorId: userId,
          action: 'SUBSCRIPTION_CANCELLED',
          resourceType: 'user_subscription',
          resourceId: active.id,
          metadata: { reason: dto.reason.trim(), autoRefundTriggered: false },
        },
      });

      return reqRecord;
    });

    return {
      cancellation,
      message:
        'Plan cancelled. Per platform policy, cancellation does not issue an automatic refund; if eligible within 28 hours, submit a refund request via Support.',
    };
  }

  // =====================================
  // 28-HOUR REFUND REQUEST & ADMIN REVIEW
  // =====================================

  async requestRefundThroughSupport(userId: string, dto: RequestRefundDto) {
    const sub = await this.prisma.userSubscription.findFirst({
      where: { id: dto.subscriptionId, userId },
      include: {
        plan: true,
        payments: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });
    if (!sub) {
      throw new NotFoundException('Subscription not found');
    }

    const existingRefund = await this.prisma.refundRequest.findFirst({
      where: { subscriptionId: sub.id, userId },
    });
    if (existingRefund) {
      throw new ConflictException('A refund request has already been submitted for this subscription');
    }

    const anchorMode =
      this.configService.get<string>('REFUND_WINDOW_ANCHOR') || 'PURCHASE_TIME';
    const windowHours = Number(
      this.configService.get<string>('REFUND_WINDOW_HOURS') || 28,
    );

    const anchorDate =
      anchorMode === 'CANCELLATION_TIME' && sub.cancelledAt
        ? sub.cancelledAt
        : sub.payments[0]?.paidAt || sub.startsAt;

    const now = new Date();
    const hoursElapsed = Math.max(0, (now.getTime() - anchorDate.getTime()) / 3600000);
    const isWithin28hWindow = hoursElapsed <= windowHours;
    const ticketNumber = `TKT-${Date.now().toString(36).toUpperCase()}`;

    const result = await this.prisma.$transaction(async (tx) => {
      const ticket = await tx.supportTicket.create({
        data: {
          ticketNumber,
          userId,
          category: TicketCategory.REFUND,
          subject: `Refund Request — ${sub.plan.name}`,
          description: `Refund requested (${hoursElapsed.toFixed(1)}h elapsed since ${anchorMode}). Reason: ${dto.reason.trim()}`,
          priority: isWithin28hWindow ? TicketPriority.HIGH : TicketPriority.MEDIUM,
          status: TicketStatus.OPEN,
          messages: {
            create: {
              senderType: TicketSenderType.USER,
              senderId: userId,
              messageBody: dto.reason.trim(),
            },
          },
        },
      });

      const refundRequest = await tx.refundRequest.create({
        data: {
          userId,
          subscriptionId: sub.id,
          paymentId: dto.paymentId || sub.payments[0]?.id || null,
          ticketId: ticket.id,
          reason: dto.reason.trim(),
          purchaseOrAnchorAt: anchorDate,
          requestedAt: now,
          hoursElapsed: Number(hoursElapsed.toFixed(2)),
          isWithin28hWindow,
          status: RefundStatus.PENDING,
        },
        include: {
          ticket: { select: { id: true, ticketNumber: true, status: true } },
        },
      });

      await tx.auditLog.create({
        data: {
          actorType: ActorType.USER,
          actorId: userId,
          action: 'REFUND_REQUEST_SUBMITTED',
          resourceType: 'refund_request',
          resourceId: refundRequest.id,
          metadata: { hoursElapsed: Number(hoursElapsed.toFixed(2)), isWithin28hWindow },
        },
      });

      return refundRequest;
    });

    return result;
  }

  async listMyRefundRequests(userId: string) {
    return this.prisma.refundRequest.findMany({
      where: { userId },
      orderBy: { requestedAt: 'desc' },
      include: {
        subscription: { include: { plan: { select: { name: true } } } },
        ticket: { select: { id: true, ticketNumber: true, status: true } },
      },
    });
  }

  // =====================================
  // SUPER ADMIN PLAN & REFUND GOVERNANCE
  // =====================================

  async adminListAllPlans() {
    return this.prisma.pricingPlan.findMany({
      orderBy: [{ priceAmount: 'asc' }, { createdAt: 'asc' }],
      include: {
        _count: { select: { subscriptions: true } },
      },
    });
  }

  async adminCreatePlan(adminId: string, dto: CreatePlanDto) {
    const code = dto.code.trim().toUpperCase();
    const exists = await this.prisma.pricingPlan.findUnique({ where: { code } });
    if (exists) {
      throw new ConflictException(`Plan code "${code}" already exists`);
    }

    const plan = await this.prisma.pricingPlan.create({
      data: {
        code,
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
        priceAmount: dto.priceAmount,
        currency: (dto.currency || 'INR').toUpperCase(),
        billingCycle: dto.billingCycle,
        validityDays: dto.validityDays ?? null,
        maxSellerAccounts: null,
        isFreePlan: dto.priceAmount === 0 && dto.billingCycle === 'FREE',
        isPublic: dto.isPublic ?? true,
        isActive: true,
        features: (dto.features || {}) as Prisma.InputJsonValue,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorType: ActorType.SUPER_ADMIN,
        actorId: adminId,
        action: 'ADMIN_PLAN_CREATED',
        resourceType: 'pricing_plan',
        resourceId: plan.id,
        metadata: { code: plan.code },
      },
    });

    return plan;
  }

  async adminUpdatePlan(adminId: string, planId: string, dto: UpdatePlanDto) {
    const existing = await this.prisma.pricingPlan.findUnique({ where: { id: planId } });
    if (!existing) throw new NotFoundException('Plan not found');

    const updated = await this.prisma.pricingPlan.update({
      where: { id: planId },
      data: {
        name: dto.name?.trim(),
        description: dto.description?.trim(),
        priceAmount: dto.priceAmount,
        validityDays: dto.validityDays,
        isPublic: dto.isPublic,
        isActive: dto.isActive,
        features: dto.features as Prisma.InputJsonValue | undefined,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorType: ActorType.SUPER_ADMIN,
        actorId: adminId,
        action: 'ADMIN_PLAN_UPDATED',
        resourceType: 'pricing_plan',
        resourceId: planId,
      },
    });

    return updated;
  }

  async adminAssignFreePlan(adminId: string, dto: AssignFreePlanDto) {
    const [user, freePlan] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: dto.userId }, select: { id: true, email: true } }),
      this.prisma.pricingPlan.findFirst({ where: { isFreePlan: true, isActive: true } }),
    ]);

    if (!user) throw new NotFoundException('User not found');
    if (!freePlan) throw new NotFoundException('Free Plan is not configured');

    const now = new Date();
    const expiresAt = dto.validityDays
      ? new Date(now.getTime() + dto.validityDays * 86400000)
      : null;

    const assigned = await this.prisma.$transaction(async (tx) => {
      await tx.userSubscription.updateMany({
        where: { userId: user.id, status: SubscriptionStatus.ACTIVE },
        data: { status: SubscriptionStatus.CANCELLED, cancelledAt: now },
      });

      const sub = await tx.userSubscription.create({
        data: {
          userId: user.id,
          planId: freePlan.id,
          assignedByAdminId: adminId,
          status: SubscriptionStatus.ACTIVE,
          startsAt: now,
          expiresAt,
        },
        include: { plan: true },
      });

      await tx.notification.create({
        data: {
          userId: user.id,
          type: NotificationType.PLATFORM_UPDATE,
          title: 'Free Plan Assigned',
          body: 'The platform administrator has assigned the Free Plan to your account.',
          actionUrl: '/subscription',
        },
      });

      await tx.auditLog.create({
        data: {
          actorType: ActorType.SUPER_ADMIN,
          actorId: adminId,
          action: 'ADMIN_ASSIGNED_FREE_PLAN',
          resourceType: 'user_subscription',
          resourceId: sub.id,
          metadata: { targetUserId: user.id, validityDays: dto.validityDays || null },
        },
      });

      return sub;
    });

    return assigned;
  }

  async adminListUserSubscriptions() {
    await this.planExpiry.processExpiredPlans();

    return this.prisma.userSubscription.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        user: { select: { id: true, fullName: true, email: true, status: true } },
        plan: { select: { id: true, code: true, name: true, billingCycle: true, isFreePlan: true } },
      },
    });
  }

  async adminListRefundRequests() {
    return this.prisma.refundRequest.findMany({
      orderBy: { requestedAt: 'desc' },
      include: {
        user: { select: { id: true, fullName: true, email: true, status: true } },
        subscription: { include: { plan: true } },
        payment: true,
        ticket: { select: { id: true, ticketNumber: true, status: true } },
        reviewedByAdmin: { select: { id: true, fullName: true, email: true } },
      },
    });
  }

  async adminReviewRefund(adminId: string, refundId: string, dto: ReviewRefundDto) {
    if (dto.status === RefundStatus.PENDING) {
      throw new BadRequestException('Decision status must be APPROVED, REJECTED, or PROCESSED');
    }

    const req = await this.prisma.refundRequest.findUnique({
      where: { id: refundId },
      include: { ticket: true, payment: true },
    });
    if (!req) throw new NotFoundException('Refund request not found');

    const now = new Date();

    const updated = await this.prisma.$transaction(async (tx) => {
      const next = await tx.refundRequest.update({
        where: { id: refundId },
        data: {
          status: dto.status,
          adminDecisionNote: dto.adminDecisionNote.trim(),
          reviewedByAdminId: adminId,
          reviewedAt: now,
        },
      });

      if (
        (dto.status === RefundStatus.APPROVED || dto.status === RefundStatus.PROCESSED) &&
        req.paymentId
      ) {
        await tx.payment.update({
          where: { id: req.paymentId },
          data: { status: PaymentStatus.REFUNDED },
        });
      }

      await tx.ticketMessage.create({
        data: {
          ticketId: req.ticketId,
          senderType: TicketSenderType.SUPER_ADMIN,
          senderId: adminId,
          messageBody: `Refund Decision (${dto.status}): ${dto.adminDecisionNote.trim()}`,
        },
      });

      await tx.supportTicket.update({
        where: { id: req.ticketId },
        data: {
          status:
            dto.status === RefundStatus.PROCESSED || dto.status === RefundStatus.REJECTED
              ? TicketStatus.RESOLVED
              : TicketStatus.IN_PROGRESS,
          lastMessageAt: now,
        },
      });

      await tx.notification.create({
        data: {
          userId: req.userId,
          type: NotificationType.PAYMENT,
          title: `Refund Request ${dto.status}`,
          body: dto.adminDecisionNote.trim(),
          actionUrl: `/support`,
        },
      });

      await tx.auditLog.create({
        data: {
          actorType: ActorType.SUPER_ADMIN,
          actorId: adminId,
          action: 'ADMIN_REVIEWED_REFUND',
          resourceType: 'refund_request',
          resourceId: refundId,
          metadata: { status: dto.status, within28h: req.isWithin28hWindow },
        },
      });

      return next;
    });

    return updated;
  }
}
