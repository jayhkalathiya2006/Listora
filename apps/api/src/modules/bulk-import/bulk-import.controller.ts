import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { memoryStorage } from 'multer';
import { AuthenticatedUser, CurrentUser, UserJwtGuard } from '../../common/guards/auth.guards';
import { BulkImportService } from './bulk-import.service';
import { ValidateMappingDto } from './dto/bulk-import.dto';

@ApiTags('Bulk Excel/CSV Import')
@ApiBearerAuth()
@UseGuards(UserJwtGuard)
@Controller('bulk-imports')
export class BulkImportController {
  constructor(private readonly bulkImportService: BulkImportService) {}

  @Get('template')
  async downloadTemplate(@Query('format') format: string = 'xlsx', @Res() res: Response) {
    const normalized = format.toLowerCase() === 'csv' ? 'csv' : 'xlsx';
    const result = await this.bulkImportService.generateTemplate(normalized);
    res.setHeader('Content-Type', result.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
    res.send(result.buffer);
  }

  @Get()
  listJobs(@CurrentUser() user: AuthenticatedUser) {
    return this.bulkImportService.listImportJobs(user.id);
  }

  @Post('upload')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 20 * 1024 * 1024 },
    }),
  )
  uploadFile(@CurrentUser() user: AuthenticatedUser, @UploadedFile() file: Express.Multer.File) {
    return this.bulkImportService.uploadFile(user.id, file);
  }

  @Post(':id/validate')
  validate(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ValidateMappingDto,
  ) {
    return this.bulkImportService.validateAndPreview(user.id, id, dto.columnMapping);
  }

  @Get(':id/error-report')
  async downloadErrorReport(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    const { buffer, filename } = await this.bulkImportService.getErrorReportBuffer(user.id, id);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  }

  @Post(':id/commit')
  commit(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.bulkImportService.commitImport(user.id, id);
  }
}
