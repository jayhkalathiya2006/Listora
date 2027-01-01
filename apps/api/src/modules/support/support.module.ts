import { Module } from '@nestjs/common';
import { AdminTicketsController } from './admin-tickets.controller';
import { SupportController } from './support.controller';
import { SupportGateway } from './support.gateway';
import { SupportService } from './support.service';

@Module({
  controllers: [SupportController, AdminTicketsController],
  providers: [SupportService, SupportGateway],
  exports: [SupportService, SupportGateway],
})
export class SupportModule {}
