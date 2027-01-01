import { ConfigService } from '@nestjs/config';
import { BillingCycle, SubscriptionStatus } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.module';
import { StorageService } from '../../common/storage/storage.module';
import { InvoicePdfService } from './invoice-pdf.service';
import { PlanExpiryService } from './plan-expiry.service';
import { SubscriptionsService } from './subscriptions.service';

describe('Module 8: Plans, Automatic Expiry, PDF Invoices & 28h Refunds', () => {
  const config = {
    get: jest.fn((key: string) => {
      if (key === 'REFUND_WINDOW_HOURS') return '28';
      if (key === 'REFUND_WINDOW_ANCHOR') return 'PURCHASE_TIME';
      if (key === 'EXPIRED_PLAN_BEHAVIOR') return 'MOVE_TO_FREE_PLAN';
      if (key === 'APP_NAME') return 'Listora';
      return undefined;
    }),
  } as unknown as ConfigService;

  it('expires overdue plans without deleting the user account and transitions cleanly to Free Plan', async () => {
    const subUpdate = jest.fn().mockResolvedValue({});
    const subCreate = jest.fn().mockResolvedValue({});
    const notifCreate = jest.fn().mockResolvedValue({});
    const auditCreate = jest.fn().mockResolvedValue({});
    const userDelete = jest.fn();

    const prisma = {
      userSubscription: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'sub-paid-1',
            userId: 'u-1',
            plan: { name: 'Growth Pro', isFreePlan: false },
          },
        ]),
      },
      pricingPlan: {
        findFirst: jest.fn().mockResolvedValue({ id: 'plan-free', isFreePlan: true }),
      },
      user: { delete: userDelete },
      $transaction: jest.fn(async (cb: (tx: unknown) => Promise<void>) =>
        cb({
          userSubscription: { update: subUpdate, create: subCreate },
          notification: { create: notifCreate },
          auditLog: { create: auditCreate },
        }),
      ),
    } as unknown as PrismaService;

    const expiryService = new PlanExpiryService(prisma, config);
    const res = await expiryService.processExpiredPlans(new Date());

    expect(res.expiredCount).toBe(1);
    expect(subUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ data: { status: SubscriptionStatus.EXPIRED } }),
    );
    expect(subCreate).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ planId: 'plan-free' }) }),
    );
    expect(userDelete).not.toHaveBeenCalled();
  });

  it('evaluates 28-hour refund eligibility accurately for <= 28h vs > 28h requests', async () => {
    const createRefund = jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'ref-1', ...data }));
    const createTicket = jest.fn().mockResolvedValue({ id: 'tkt-1', ticketNumber: 'TKT-1', status: 'OPEN' });

    const makePrisma = (hoursAgo: number) =>
      ({
        userSubscription: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'sub-1',
            userId: 'u-1',
            startsAt: new Date(Date.now() - hoursAgo * 3600000),
            cancelledAt: null,
            plan: { name: 'Growth Pro' },
            payments: [
              { id: 'pay-1', paidAt: new Date(Date.now() - hoursAgo * 3600000) },
            ],
          }),
        },
        refundRequest: { findFirst: jest.fn().mockResolvedValue(null) },
        $transaction: jest.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
          cb({
            supportTicket: { create: createTicket },
            refundRequest: { create: createRefund },
            auditLog: { create: jest.fn().mockResolvedValue({}) },
          }),
        ),
      }) as unknown as PrismaService;

    const invoicePdf = new InvoicePdfService(config);

    // Within 10 hours -> eligible
    const serviceEligible = new SubscriptionsService(
      makePrisma(10),
      {} as StorageService,
      invoicePdf,
      new PlanExpiryService(makePrisma(10), config),
      config,
    );
    const eligibleRes = await serviceEligible.requestRefundThroughSupport('u-1', {
      subscriptionId: 'sub-1',
      reason: 'Purchased wrong billing tier',
    });
    expect(eligibleRes.isWithin28hWindow).toBe(true);

    // After 35 hours -> outside 28h window
    const serviceIneligible = new SubscriptionsService(
      makePrisma(35),
      {} as StorageService,
      invoicePdf,
      new PlanExpiryService(makePrisma(35), config),
      config,
    );
    const ineligibleRes = await serviceIneligible.requestRefundThroughSupport('u-1', {
      subscriptionId: 'sub-1',
      reason: 'Late cancellation refund inquiry',
    });
    expect(ineligibleRes.isWithin28hWindow).toBe(false);
  });

  it('generates a valid PDF invoice buffer via pdfkit', async () => {
    const invoicePdf = new InvoicePdfService(config);
    const buf = await invoicePdf.generateInvoicePdf({
      invoiceNumber: 'INV-2026-001',
      issuedAt: new Date(),
      customerName: 'Aarav Patel',
      customerEmail: 'aarav@example.com',
      planName: 'Growth Pro',
      billingCycle: BillingCycle.MONTHLY,
      amount: 999,
      currency: 'INR',
      paymentId: 'PAY-XYZ',
      startsAt: new Date(),
      expiresAt: new Date(Date.now() + 30 * 86400000),
    });

    expect(buf.subarray(0, 4).toString('utf8')).toBe('%PDF');
    expect(buf.byteLength).toBeGreaterThan(500);
  });
});
