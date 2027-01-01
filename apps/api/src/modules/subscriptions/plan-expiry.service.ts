import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ActorType, NotificationType, SubscriptionStatus } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.module';

@Injectable()
export class PlanExpiryService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PlanExpiryService.name);
  private intervalHandle: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  onModuleInit() {
    this.intervalHandle = setInterval(() => {
      this.processExpiredPlans().catch((err) =>
        this.logger.error(`Plan expiry sweep failed: ${String(err)}`),
      );
    }, 15 * 60 * 1000);
  }

  onModuleDestroy() {
    if (this.intervalHandle) {
      clearInterval(this.intervalHandle);
      this.intervalHandle = null;
    }
  }

  async processExpiredPlans(now = new Date()): Promise<{ expiredCount: number }> {
    const expiredSubs = await this.prisma.userSubscription.findMany({
      where: {
        status: SubscriptionStatus.ACTIVE,
        expiresAt: { lte: now },
      },
      include: {
        plan: { select: { name: true, isFreePlan: true } },
      },
    });

    if (expiredSubs.length === 0) {
      return { expiredCount: 0 };
    }

    const behavior =
      this.configService.get<string>('EXPIRED_PLAN_BEHAVIOR') || 'MOVE_TO_FREE_PLAN';
    const freePlan =
      behavior === 'MOVE_TO_FREE_PLAN'
        ? await this.prisma.pricingPlan.findFirst({
            where: { isFreePlan: true, isActive: true },
          })
        : null;

    let count = 0;

    for (const sub of expiredSubs) {
      await this.prisma.$transaction(async (tx) => {
        await tx.userSubscription.update({
          where: { id: sub.id },
          data: { status: SubscriptionStatus.EXPIRED },
        });

        // PRD 6.5: Never delete the user's account; remove paid access and optionally move to Free Plan
        if (freePlan && !sub.plan.isFreePlan) {
          await tx.userSubscription.create({
            data: {
              userId: sub.userId,
              planId: freePlan.id,
              status: SubscriptionStatus.ACTIVE,
              startsAt: now,
              expiresAt: null,
            },
          });
        }

        await tx.notification.create({
          data: {
            userId: sub.userId,
            type: NotificationType.PLAN_EXPIRY,
            title: `Plan Expired: ${sub.plan.name}`,
            body: freePlan
              ? `Your ${sub.plan.name} validity period ended. Your account remains active on the Free Plan.`
              : `Your ${sub.plan.name} validity period ended and paid features are disabled.`,
            actionUrl: '/subscription',
          },
        });

        await tx.auditLog.create({
          data: {
            actorType: ActorType.SYSTEM,
            actorId: sub.userId,
            action: 'SUBSCRIPTION_AUTO_EXPIRED',
            resourceType: 'user_subscription',
            resourceId: sub.id,
            metadata: {
              expiredPlan: sub.plan.name,
              movedToFreePlan: Boolean(freePlan && !sub.plan.isFreePlan),
            },
          },
        });
      });

      count++;
    }

    this.logger.log(`Processed ${count} expired user subscription(s).`);
    return { expiredCount: count };
  }
}
