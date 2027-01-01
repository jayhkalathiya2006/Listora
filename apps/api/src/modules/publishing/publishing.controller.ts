import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser, CurrentUser, UserJwtGuard } from '../../common/guards/auth.guards';
import {
  ListListingsQueryDto,
  StartBulkPublishDto,
  UpsertProductMappingDto,
  ValidatePreviewDto,
} from './dto/publishing.dto';
import { PublishingService } from './publishing.service';

@ApiTags('Smart Publishing & Listings')
@ApiBearerAuth()
@UseGuards(UserJwtGuard)
@Controller()
export class PublishingController {
  constructor(private readonly publishingService: PublishingService) {}

  @Post('publishing/validate-preview')
  validatePreview(@CurrentUser() user: AuthenticatedUser, @Body() dto: ValidatePreviewDto) {
    return this.publishingService.validateAndPreview(user.id, dto);
  }

  @Put('publishing/mapping')
  upsertMapping(@CurrentUser() user: AuthenticatedUser, @Body() dto: UpsertProductMappingDto) {
    return this.publishingService.upsertMapping(user.id, dto);
  }

  @Post('publishing/batches')
  startBulkPublish(@CurrentUser() user: AuthenticatedUser, @Body() dto: StartBulkPublishDto) {
    return this.publishingService.startBulkPublish(user.id, dto);
  }

  @Get('listings')
  listListings(@CurrentUser() user: AuthenticatedUser, @Query() query: ListListingsQueryDto) {
    return this.publishingService.listListings(user.id, query);
  }

  @Post('listings/:id/retry')
  retryListing(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.publishingService.retryListing(user.id, id);
  }

  @Get('listings/history')
  getHistory(@CurrentUser() user: AuthenticatedUser) {
    return this.publishingService.getListingHistory(user.id);
  }
}
