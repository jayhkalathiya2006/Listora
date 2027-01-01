import { Global, Module } from '@nestjs/common';
import { ValidationMappingService } from './validation-mapping.service';

@Global()
@Module({
  providers: [ValidationMappingService],
  exports: [ValidationMappingService],
})
export class ValidationMappingModule {}
