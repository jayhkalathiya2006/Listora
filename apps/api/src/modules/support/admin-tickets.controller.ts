import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { TicketPriority, TicketStatus } from '@prisma/client';
import { Response } from 'express';
import { memoryStorage } from 'multer';
import {
  AuthenticatedAdmin,
  CurrentAdmin,
  SuperAdminJwtGuard,
} from '../../common/guards/auth.guards';
import { AdminUpdateTicketDto, PostTicketMessageDto } from './dto/support.dto';
import { SupportService } from './support.service';

@ApiTags('Super Admin Support Management')
@ApiBearerAuth()
@UseGuards(SuperAdminJwtGuard)
@Controller('admin/tickets')
export class AdminTicketsController {
  constructor(private readonly supportService: SupportService) {}

  @Get()
  listAll(@Query('status') status?: TicketStatus, @Query('priority') priority?: TicketPriority) {
    return this.supportService.adminListTickets(status, priority);
  }

  @Get(':id')
  getDetail(@Param('id', ParseUUIDPipe) id: string) {
    return this.supportService.adminGetTicketDetail(id);
  }

  @Patch(':id')
  updateMeta(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminUpdateTicketDto,
  ) {
    return this.supportService.adminUpdateTicket(admin.id, id, dto);
  }

  @Post(':id/messages')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FilesInterceptor('attachments', 5, {
      storage: memoryStorage(),
      limits: { fileSize: 10 * 1024 * 1024 },
    }),
  )
  reply(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PostTicketMessageDto,
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    return this.supportService.adminReply(admin.id, id, dto, files);
  }

  @Get('attachments/:attachmentId')
  async downloadAttachment(
    @Param('attachmentId', ParseUUIDPipe) attachmentId: string,
    @Res() res: Response,
  ) {
    const { buffer, attachment } = await this.supportService.adminDownloadAttachment(attachmentId);
    res.setHeader('Content-Type', attachment.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${attachment.originalFilename}"`);
    res.send(buffer);
  }
}
