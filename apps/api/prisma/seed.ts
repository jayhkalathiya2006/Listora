import { PrismaClient, MarketplaceCode, BillingCycle } from '@prisma/client';
import * as argon2 from 'argon2';
import { MARKETPLACE_DEFINITIONS } from '@listing/shared';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding Online Seller Listing Platform database...');

  // 1. Seed Marketplaces & Category Schemas
  for (const def of Object.values(MARKETPLACE_DEFINITIONS)) {
    const marketplace = await prisma.marketplace.upsert({
      where: { code: def.code as MarketplaceCode },
      update: {
        displayName: def.displayName,
        supportsVariants: def.supportsVariants,
        apiAvailabilityStatus: def.apiAvailabilityStatus,
        rateLimitRpm: def.rateLimitRpm,
        isActive: true,
      },
      create: {
        code: def.code as MarketplaceCode,
        displayName: def.displayName,
        supportsVariants: def.supportsVariants,
        apiAvailabilityStatus: def.apiAvailabilityStatus,
        rateLimitRpm: def.rateLimitRpm,
        isActive: true,
      },
    });

    for (const cat of def.supportedCategories) {
      await prisma.marketplaceCategorySchema.upsert({
        where: {
          marketplaceId_categoryCode: {
            marketplaceId: marketplace.id,
            categoryCode: cat.code,
          },
        },
        update: {
          categoryName: cat.name,
          requiredFieldsSchema: cat.requiredFields as unknown as object,
          variantAxes: cat.variantAxes as unknown as object,
        },
        create: {
          marketplaceId: marketplace.id,
          categoryCode: cat.code,
          categoryName: cat.name,
          requiredFieldsSchema: cat.requiredFields as unknown as object,
          variantAxes: cat.variantAxes as unknown as object,
        },
      });
    }
  }

  // 2. Seed Free Plan (unlimited seller accounts initially per PRD Section 5.2 & 6.4)
  await prisma.pricingPlan.upsert({
    where: { code: 'FREE' },
    update: {
      name: 'Free Plan',
      description: 'Default starter access with multi-marketplace connection and catalog tools.',
      priceAmount: 0,
      currency: 'INR',
      billingCycle: BillingCycle.FREE,
      validityDays: null,
      maxSellerAccounts: null,
      isFreePlan: true,
      isPublic: true,
      isActive: true,
      features: {
        manualListing: true,
        bulkCsvExcelImport: true,
        multiPlatformPublish: true,
        customBranding: true,
        supportTickets: true,
        maxSellerAccountsLabel: 'Unlimited (Initial Release)',
      },
    },
    create: {
      code: 'FREE',
      name: 'Free Plan',
      description: 'Default starter access with multi-marketplace connection and catalog tools.',
      priceAmount: 0,
      currency: 'INR',
      billingCycle: BillingCycle.FREE,
      validityDays: null,
      maxSellerAccounts: null,
      isFreePlan: true,
      isPublic: true,
      isActive: true,
      features: {
        manualListing: true,
        bulkCsvExcelImport: true,
        multiPlatformPublish: true,
        customBranding: true,
        supportTickets: true,
        maxSellerAccountsLabel: 'Unlimited (Initial Release)',
      },
    },
  });

  // Seed optional Growth Plan (prepared for future pricing; PRD Section 4.1 & 6.4)
  await prisma.pricingPlan.upsert({
    where: { code: 'PRO_MONTHLY' },
    update: {},
    create: {
      code: 'PRO_MONTHLY',
      name: 'Growth Pro (Upcoming)',
      description: 'Extended automation, priority support SLA, and advanced bulk publishing tiers.',
      priceAmount: 999,
      currency: 'INR',
      billingCycle: BillingCycle.MONTHLY,
      validityDays: 30,
      maxSellerAccounts: null,
      isFreePlan: false,
      isPublic: false,
      isActive: true,
      features: {
        manualListing: true,
        bulkCsvExcelImport: true,
        multiPlatformPublish: true,
        customBranding: true,
        prioritySupport: true,
        maxSellerAccountsLabel: 'Unlimited (Initial Release)',
      },
    },
  });

  // 3. Seed Initial Super Admin (from environment or local dev defaults)
  const adminEmail = (process.env.SEED_ADMIN_EMAIL || 'admin@platform.local').toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'ChangeMe@Admin123!';
  const adminName = process.env.SEED_ADMIN_NAME || 'Platform Super Admin';

  const existingAdmin = await prisma.superAdmin.findUnique({ where: { email: adminEmail } });
  if (!existingAdmin) {
    const passwordHash = await argon2.hash(adminPassword, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 1,
    });
    await prisma.superAdmin.create({
      data: {
        email: adminEmail,
        fullName: adminName,
        passwordHash,
        isActive: true,
      },
    });
  }

  console.log('Seed completed cleanly.');
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
