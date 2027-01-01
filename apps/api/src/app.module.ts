import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { workspaceEnvConfig } from './common/config/env-loader';
import { CryptoModule } from './common/crypto/crypto.module';
import { MailModule } from './common/mail/mail.module';
import { PrismaModule } from './common/prisma/prisma.module';
import { StorageModule } from './common/storage/storage.module';
import { HealthController } from './health/health.controller';
import { AdminModule } from './modules/admin/admin.module';
import { AuthModule } from './modules/auth/auth.module';
import { BrandingModule } from './modules/branding/branding.module';
import { BulkImportModule } from './modules/bulk-import/bulk-import.module';
import { MarketplacesModule } from './modules/marketplaces/marketplaces.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { ProductsModule } from './modules/products/products.module';
import { PublicModule } from './modules/public/public.module';
import { PublishingModule } from './modules/publishing/publishing.module';
import { SellerAccountsModule } from './modules/seller-accounts/seller-accounts.module';
import { SubscriptionsModule } from './modules/subscriptions/subscriptions.module';
import { SupportModule } from './modules/support/support.module';
import { UsersModule } from './modules/users/users.module';
import { ValidationMappingModule } from './modules/validation-mapping/validation-mapping.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      ignoreEnvFile: true,
      load: [workspaceEnvConfig],
    }),
    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: process.env.NODE_ENV === 'production' ? 200 : 600,
      },
    ]),
    PrismaModule,
    CryptoModule,
    StorageModule,
    MailModule,
    AuthModule,
    UsersModule,
    AdminModule,
    BrandingModule,
    MarketplacesModule,
    SellerAccountsModule,
    ProductsModule,
    BulkImportModule,
    ValidationMappingModule,
    PublishingModule,
    SubscriptionsModule,
    NotificationsModule,
    SupportModule,
    PublicModule,
  ],
  controllers: [HealthController],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
