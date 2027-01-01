import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Put,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { memoryStorage } from 'multer';
import { AuthenticatedUser, CurrentUser, UserJwtGuard } from '../../common/guards/auth.guards';
import { BrandingService } from './branding.service';
import { UpdateBrandingDto } from './dto/branding.dto';

@ApiTags('Company Profile & Dynamic Branding')
@ApiBearerAuth()
@UseGuards(UserJwtGuard)
@Controller('branding')
export class BrandingController {
  constructor(private readonly brandingService: BrandingService) {}

  @Get()
  getBranding(@CurrentUser() user: AuthenticatedUser) {
    return this.brandingService.getBranding(user.id);
  }

  @Put()
  updateBranding(@CurrentUser() user: AuthenticatedUser, @Body() dto: UpdateBrandingDto) {
    return this.brandingService.updateBranding(user.id, dto);
  }

  @Post('logo')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('logo', {
      storage: memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  uploadLogo(@CurrentUser() user: AuthenticatedUser, @UploadedFile() file: Express.Multer.File) {
    return this.brandingService.uploadLogo(user.id, file);
  }

  @Post('reset')
  @HttpCode(HttpStatus.OK)
  resetTheme(@CurrentUser() user: AuthenticatedUser) {
    return this.brandingService.resetTheme(user.id);
  }
}
