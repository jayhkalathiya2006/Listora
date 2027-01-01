import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  ActorType,
  ImportFileType,
  ImportJobStatus,
  ImportRowStatus,
  Prisma,
  ProductSource,
  ProductStatus,
} from '@prisma/client';
import { BULK_IMPORT_TEMPLATE_COLUMNS } from '@listing/shared';
import { parse as parseCsv } from 'csv-parse/sync';
import * as ExcelJS from 'exceljs';
import { PrismaService } from '../../common/prisma/prisma.module';
import { StorageService } from '../../common/storage/storage.module';

function sanitizeSpreadsheetValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = String(value).trim();
  // Neutralize spreadsheet formula injection when exporting/persisting untrusted text
  if (/^[=+\-@\t\r]/.test(str) && !/^-\d+(\.\d+)?$/.test(str)) {
    return `'${str}`;
  }
  return str;
}

function escapeCsvCell(value: unknown): string {
  const safe = sanitizeSpreadsheetValue(value);
  if (safe.includes(',') || safe.includes('"') || safe.includes('\n')) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

@Injectable()
export class BulkImportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  async generateTemplate(format: 'xlsx' | 'csv'): Promise<{
    buffer: Buffer;
    mimeType: string;
    filename: string;
  }> {
    const sampleRows = [
      {
        title: 'Classic Cotton Oxford Shirt',
        sku: 'OX-301',
        description: 'Breathable 100% combed cotton slim-fit shirt for daily wear.',
        category: 'APPAREL',
        subcategory: 'Casual Shirts',
        price: 1299,
        currency: 'INR',
        stock_quantity: 45,
        brand: 'UrbanWeave',
        hsn_code: '62052000',
        gst_percent: '12',
        weight_grams: 280,
        country_of_origin: 'India',
        variant_size: 'M',
        variant_color: 'Sky Blue',
        image_url: '',
      },
      {
        title: 'Wireless Noise-Cancelling Earbuds',
        sku: 'EL-512',
        description: 'Bluetooth 5.3 TWS earbuds with 36-hour battery case.',
        category: 'ELECTRONICS',
        subcategory: 'Audio',
        price: 2499,
        currency: 'INR',
        stock_quantity: 30,
        brand: 'SonicCore',
        hsn_code: '85183000',
        gst_percent: '18',
        weight_grams: 120,
        country_of_origin: 'India',
        variant_size: '',
        variant_color: 'Matte Black',
        image_url: '',
      },
    ];

    if (format === 'csv') {
      const header = BULK_IMPORT_TEMPLATE_COLUMNS.join(',');
      const lines = sampleRows.map((row) =>
        BULK_IMPORT_TEMPLATE_COLUMNS.map((col) => escapeCsvCell(row[col])).join(','),
      );
      return {
        buffer: Buffer.from([header, ...lines].join('\n'), 'utf8'),
        mimeType: 'text/csv; charset=utf-8',
        filename: 'product-bulk-import-template.csv',
      };
    }

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Products');
    sheet.columns = BULK_IMPORT_TEMPLATE_COLUMNS.map((col) => ({
      header: col,
      key: col,
      width: Math.max(16, col.length + 4),
    }));
    sheet.getRow(1).font = { bold: true };
    sampleRows.forEach((row) => sheet.addRow(row));

    const arrayBuffer = await workbook.xlsx.writeBuffer();
    return {
      buffer: Buffer.from(arrayBuffer),
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      filename: 'product-bulk-import-template.xlsx',
    };
  }

  async parseUploadedFile(buffer: Buffer, originalName: string): Promise<{
    fileType: ImportFileType;
    headers: string[];
    rows: Record<string, string>[];
  }> {
    const lower = originalName.toLowerCase();
    if (lower.endsWith('.csv')) {
      const records = parseCsv(buffer.toString('utf8'), {
        columns: true,
        skip_empty_lines: true,
        trim: true,
      }) as Record<string, unknown>[];

      if (records.length === 0) {
        throw new BadRequestException('Uploaded CSV file contains no data rows');
      }
      const headers = Object.keys(records[0]);
      const rows = records.map((r) => {
        const clean: Record<string, string> = {};
        for (const h of headers) {
          clean[h] = r[h] !== undefined && r[h] !== null ? String(r[h]).trim() : '';
        }
        return clean;
      });
      return { fileType: ImportFileType.CSV, headers, rows };
    }

    if (lower.endsWith('.xlsx')) {
      const workbook = new ExcelJS.Workbook();
      try {
        await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
      } catch {
        throw new BadRequestException('Invalid or corrupted .xlsx Excel file');
      }
      const sheet = workbook.worksheets[0];
      if (!sheet || sheet.rowCount < 2) {
        throw new BadRequestException('Excel worksheet must include a header row and at least one product row');
      }

      const headerRow = sheet.getRow(1);
      const headers: string[] = [];
      headerRow.eachCell({ includeEmpty: false }, (cell, colIdx) => {
        headers[colIdx - 1] = String(cell.value ?? '').trim();
      });

      const cleanHeaders = headers.filter(Boolean);
      if (cleanHeaders.length === 0) {
        throw new BadRequestException('Excel header row is empty');
      }

      const rows: Record<string, string>[] = [];
      sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
        if (rowNumber === 1) return;
        const record: Record<string, string> = {};
        let hasAnyValue = false;
        headers.forEach((header, idx) => {
          if (!header) return;
          const cellVal = row.getCell(idx + 1).value;
          const strVal =
            cellVal && typeof cellVal === 'object' && 'text' in cellVal
              ? String((cellVal as { text: string }).text).trim()
              : cellVal !== null && cellVal !== undefined
                ? String(cellVal).trim()
                : '';
          if (strVal) hasAnyValue = true;
          record[header] = strVal;
        });
        if (hasAnyValue) rows.push(record);
      });

      if (rows.length === 0) {
        throw new BadRequestException('No product data rows found in Excel file');
      }

      return { fileType: ImportFileType.XLSX, headers: cleanHeaders, rows };
    }

    throw new BadRequestException('Only .xlsx and .csv files are supported');
  }

  private suggestMapping(headers: string[]): Record<string, string> {
    const mapping: Record<string, string> = {};
    const lowerMap = new Map(headers.map((h) => [h.toLowerCase().replace(/[\s-]+/g, '_'), h]));

    for (const target of BULK_IMPORT_TEMPLATE_COLUMNS) {
      const exact = lowerMap.get(target);
      if (exact) {
        mapping[target] = exact;
      }
    }
    return mapping;
  }

  async uploadFile(userId: string, file?: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException('Spreadsheet file (.xlsx or .csv) is required');
    }
    if (file.size > 20 * 1024 * 1024) {
      throw new BadRequestException('File size must not exceed 20 MB');
    }

    const parsed = await this.parseUploadedFile(file.buffer, file.originalname);
    if (parsed.rows.length > 5000) {
      throw new BadRequestException('Maximum 5,000 rows per bulk import file');
    }

    const ext = parsed.fileType === ImportFileType.XLSX ? 'xlsx' : 'csv';
    const stored = await this.storage.saveBuffer(`imports/${userId}`, ext, file.buffer);
    const suggestedMapping = this.suggestMapping(parsed.headers);

    const job = await this.prisma.bulkImportJob.create({
      data: {
        userId,
        originalFilename: file.originalname.slice(0, 255),
        fileType: parsed.fileType,
        storageKey: stored.storageKey,
        columnMapping: suggestedMapping as Prisma.InputJsonValue,
        status: ImportJobStatus.UPLOADED,
        totalRows: parsed.rows.length,
        rows: {
          create: parsed.rows.map((raw, idx) => ({
            rowNumber: idx + 2,
            rawData: raw as Prisma.InputJsonValue,
            status: ImportRowStatus.INVALID,
          })),
        },
      },
      include: {
        rows: { take: 10, orderBy: { rowNumber: 'asc' } },
      },
    });

    return {
      jobId: job.id,
      originalFilename: job.originalFilename,
      fileType: job.fileType,
      totalRows: job.totalRows,
      headers: parsed.headers,
      suggestedMapping,
      templateColumns: BULK_IMPORT_TEMPLATE_COLUMNS,
      sampleRows: job.rows.map((r) => r.rawData),
    };
  }

  async validateAndPreview(
    userId: string,
    jobId: string,
    columnMapping: Record<string, string>,
  ) {
    const job = await this.prisma.bulkImportJob.findFirst({
      where: { id: jobId, userId },
      include: { rows: { orderBy: { rowNumber: 'asc' } } },
    });
    if (!job) {
      throw new NotFoundException('Bulk import job not found');
    }

    const existingProducts = await this.prisma.product.findMany({
      where: { userId },
      select: { sku: true },
    });
    const existingSkus = new Set(existingProducts.map((p) => p.sku.toLowerCase()));
    const seenSkusInFile = new Set<string>();

    let validCount = 0;
    let invalidCount = 0;
    const errorReportLines = ['row_number,sku,title,errors'];
    const previewRows = [];

    for (const row of job.rows) {
      const raw = row.rawData as Record<string, string>;
      const pick = (field: string) => {
        const col = columnMapping[field];
        return col ? String(raw[col] ?? '').trim() : '';
      };

      const title = pick('title');
      const sku = pick('sku');
      const description = pick('description');
      const category = pick('category');
      const subcategory = pick('subcategory');
      const priceRaw = pick('price');
      const currency = (pick('currency') || 'INR').toUpperCase();
      const stockRaw = pick('stock_quantity');

      const errors: string[] = [];
      if (!title || title.length < 2) errors.push('Missing or too-short product title');
      if (!sku) errors.push('Missing SKU');
      if (!description) errors.push('Missing description');
      if (!category) errors.push('Missing category');

      const parsedPrice = Number(priceRaw);
      if (priceRaw === '' || Number.isNaN(parsedPrice) || parsedPrice < 0) {
        errors.push('Invalid price (must be >= 0)');
      }

      const parsedStock = stockRaw === '' ? 0 : Number(stockRaw);
      if (!Number.isInteger(parsedStock) || parsedStock < 0) {
        errors.push('Invalid stock_quantity (must be a non-negative integer)');
      }

      if (sku) {
        const lowerSku = sku.toLowerCase();
        if (existingSkus.has(lowerSku)) {
          errors.push(`SKU "${sku}" already exists in your catalog`);
        } else if (seenSkusInFile.has(lowerSku)) {
          errors.push(`Duplicate SKU "${sku}" within uploaded file`);
        } else {
          seenSkusInFile.add(lowerSku);
        }
      }

      const mappedData = {
        title: sanitizeSpreadsheetValue(title),
        sku,
        description: sanitizeSpreadsheetValue(description),
        category,
        subcategory: subcategory || null,
        price: Number.isNaN(parsedPrice) ? 0 : parsedPrice,
        currency: currency.slice(0, 3) || 'INR',
        stockQuantity: Number.isInteger(parsedStock) && parsedStock >= 0 ? parsedStock : 0,
        attributes: {
          brand: pick('brand') || undefined,
          hsn_code: pick('hsn_code') || undefined,
          gst_percent: pick('gst_percent') || undefined,
          weight_grams: pick('weight_grams') ? Number(pick('weight_grams')) : undefined,
          country_of_origin: pick('country_of_origin') || undefined,
        },
        variant:
          pick('variant_size') || pick('variant_color')
            ? {
                variantSku: `${sku || 'SKU'}-V1`,
                size: pick('variant_size') || null,
                color: pick('variant_color') || null,
                stockQuantity: Number.isInteger(parsedStock) && parsedStock >= 0 ? parsedStock : 0,
              }
            : null,
      };

      const isValid = errors.length === 0;
      if (isValid) {
        validCount++;
      } else {
        invalidCount++;
        errorReportLines.push(
          [
            row.rowNumber,
            escapeCsvCell(sku),
            escapeCsvCell(title),
            escapeCsvCell(errors.join('; ')),
          ].join(','),
        );
      }

      await this.prisma.bulkImportRow.update({
        where: { id: row.id },
        data: {
          mappedData: mappedData as Prisma.InputJsonValue,
          status: isValid ? ImportRowStatus.VALID : ImportRowStatus.INVALID,
          errors: (errors.length ? errors : null) as Prisma.InputJsonValue,
        },
      });

      previewRows.push({
        id: row.id,
        rowNumber: row.rowNumber,
        status: isValid ? ImportRowStatus.VALID : ImportRowStatus.INVALID,
        mappedData,
        errors,
      });
    }

    let errorReportKey: string | null = null;
    if (invalidCount > 0) {
      const savedReport = await this.storage.saveBuffer(
        `import-errors/${userId}`,
        'csv',
        Buffer.from(errorReportLines.join('\n'), 'utf8'),
      );
      errorReportKey = savedReport.storageKey;
    }

    await this.prisma.bulkImportJob.update({
      where: { id: jobId },
      data: {
        columnMapping: columnMapping as Prisma.InputJsonValue,
        status: ImportJobStatus.VALIDATED,
        validRows: validCount,
        invalidRows: invalidCount,
        errorReportKey,
      },
    });

    return {
      jobId,
      totalRows: job.totalRows,
      validRows: validCount,
      invalidRows: invalidCount,
      hasErrorReport: Boolean(errorReportKey),
      previewRows,
    };
  }

  async getErrorReportBuffer(userId: string, jobId: string) {
    const job = await this.prisma.bulkImportJob.findFirst({
      where: { id: jobId, userId },
      select: { errorReportKey: true, originalFilename: true },
    });
    if (!job || !job.errorReportKey) {
      throw new NotFoundException('No error report available for this import job');
    }
    const buffer = await this.storage.readBuffer(job.errorReportKey);
    return {
      buffer,
      filename: `errors-${job.originalFilename.replace(/\.(xlsx|csv)$/i, '')}.csv`,
    };
  }

  async commitImport(userId: string, jobId: string) {
    const job = await this.prisma.bulkImportJob.findFirst({
      where: { id: jobId, userId },
      include: {
        rows: {
          where: { status: ImportRowStatus.VALID },
          orderBy: { rowNumber: 'asc' },
        },
      },
    });
    if (!job) {
      throw new NotFoundException('Bulk import job not found');
    }
    if (job.status === ImportJobStatus.COMPLETED) {
      throw new BadRequestException('This import job has already been committed');
    }
    if (job.rows.length === 0) {
      throw new BadRequestException('No valid rows available to import');
    }

    const source =
      job.fileType === ImportFileType.XLSX ? ProductSource.BULK_EXCEL : ProductSource.BULK_CSV;

    const importedProducts = await this.prisma.$transaction(async (tx) => {
      const createdList = [];

      for (const row of job.rows) {
        const data = row.mappedData as {
          title: string;
          sku: string;
          description: string;
          category: string;
          subcategory: string | null;
          price: number;
          currency: string;
          stockQuantity: number;
          attributes: Record<string, unknown>;
          variant?: {
            variantSku: string;
            size: string | null;
            color: string | null;
            stockQuantity: number;
          } | null;
        };

        const product = await tx.product.create({
          data: {
            userId,
            title: data.title,
            sku: data.sku,
            description: data.description,
            category: data.category,
            subcategory: data.subcategory,
            price: data.price,
            currency: data.currency || 'INR',
            stockQuantity: data.stockQuantity,
            attributes: (data.attributes || {}) as Prisma.InputJsonValue,
            status: ProductStatus.READY,
            source,
            variants: data.variant
              ? {
                  create: [
                    {
                      variantSku: data.variant.variantSku,
                      size: data.variant.size,
                      color: data.variant.color,
                      stockQuantity: data.variant.stockQuantity,
                    },
                  ],
                }
              : undefined,
          },
          select: { id: true, title: true, sku: true, category: true, price: true },
        });

        await tx.bulkImportRow.update({
          where: { id: row.id },
          data: {
            status: ImportRowStatus.IMPORTED,
            createdProductId: product.id,
          },
        });

        createdList.push({ ...product, price: Number(product.price) });
      }

      await tx.bulkImportJob.update({
        where: { id: jobId },
        data: {
          status: ImportJobStatus.COMPLETED,
          importedCount: createdList.length,
          completedAt: new Date(),
        },
      });

      await tx.auditLog.create({
        data: {
          actorType: ActorType.USER,
          actorId: userId,
          action: 'BULK_IMPORT_COMPLETED',
          resourceType: 'bulk_import_job',
          resourceId: jobId,
          metadata: { importedCount: createdList.length, filename: job.originalFilename },
        },
      });

      return createdList;
    });

    return {
      jobId,
      importedCount: importedProducts.length,
      invalidRows: job.invalidRows,
      importedProducts,
    };
  }

  async listImportJobs(userId: string) {
    return this.prisma.bulkImportJob.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 30,
      select: {
        id: true,
        originalFilename: true,
        fileType: true,
        status: true,
        totalRows: true,
        validRows: true,
        invalidRows: true,
        importedCount: true,
        errorReportKey: true,
        createdAt: true,
        completedAt: true,
      },
    });
  }
}
