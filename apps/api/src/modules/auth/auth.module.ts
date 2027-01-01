import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { SuperAdminJwtGuard, UserJwtGuard } from '../../common/guards/auth.guards';
import { AdminAuthController } from './admin-auth.controller';
import { AuthService } from './auth.service';
import { UserAuthController } from './user-auth.controller';

@Global()
@Module({
  imports: [JwtModule.register({})],
  controllers: [UserAuthController, AdminAuthController],
  providers: [AuthService, UserJwtGuard, SuperAdminJwtGuard],
  exports: [JwtModule, UserJwtGuard, SuperAdminJwtGuard, AuthService],
})
export class AuthModule {}
