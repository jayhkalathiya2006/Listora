import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { memoryStorage } from 'multer';
import { AuthenticatedUser, CurrentUser, UserJwtGuard } from '../../common/guards/auth.guards';
import { CreateTicketDto, PostTicketMessageDto } from './dto/support.dto';
import { SupportService } from './support.service';

@ApiTags('User Support Center')
@ApiBearerAuth()
@UseGuards(UserJwtGuard)
@Controller('support')
export class SupportController {
  constructor(private readonly supportService: SupportService) {}

  @Get('tickets')
  listMyTickets(@CurrentUser() user: AuthenticatedUser) {
    return this.supportService.listUserTickets(user.id);
  }

  @Post('tickets')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FilesInterceptor('attachments', 5, {
      storage: memoryStorage(),
      limits: { fileSize: 10 * 1024 * 1024 },
    }),
  )
  createTicket(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateTicketDto,
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    return this.supportService.createUserTicket(user.id, dto, files);
  }

  @Get('tickets/:id')
  getTicketDetail(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.supportService.getUserTicketDetail(user.id, id);
  }

  @Post('tickets/:id/messages')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FilesInterceptor('attachments', 5, {
      storage: memoryStorage(),
      limits: { fileSize: 10 * 1024 * 1024 },
    }),
  )
  postMessage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PostTicketMessageDto,
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    return this.supportService.replyAsUser(user.id, id, dto, files);
  }

  @Get('attachments/:attachmentId')
  async downloadAttachment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('attachmentId', ParseUUIDPipe) attachmentId: string,
    @Res() res: Response,
  ) {
    const { buffer, attachment } = await this.supportService.downloadAttachmentForUser(
      user.id,
      attachmentId,
    );
    res.setHeader('Content-Type', attachment.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${attachment.originalFilename}"`);
    res.send(buffer);
  }
}
