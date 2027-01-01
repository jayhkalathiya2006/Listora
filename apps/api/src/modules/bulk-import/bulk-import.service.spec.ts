import { ImportFileType, ImportRowStatus } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.module';
import { StorageService } from '../../common/storage/storage.module';
import { BulkImportService } from './bulk-import.service';

describe('BulkImportService', () => {
  const storageMock = {
    saveBuffer: jest.fn().mockResolvedValue({ storageKey: 'imports/u-1/file.csv', sizeBytes: 100 }),
    readBuffer: jest.fn(),
  } as unknown as StorageService;

  it('generates and parses both .xlsx and .csv templates cleanly', async () => {
    const service = new BulkImportService({} as PrismaService, storageMock);

    const xlsx = await service.generateTemplate('xlsx');
    const parsedXlsx = await service.parseUploadedFile(xlsx.buffer, xlsx.filename);
    expect(parsedXlsx.fileType).toBe(ImportFileType.XLSX);
    expect(parsedXlsx.rows.length).toBe(2);
    expect(parsedXlsx.rows[0].sku).toBe('OX-301');

    const csv = await service.generateTemplate('csv');
    const parsedCsv = await service.parseUploadedFile(csv.buffer, csv.filename);
    expect(parsedCsv.fileType).toBe(ImportFileType.CSV);
    expect(parsedCsv.rows.length).toBe(2);
    expect(parsedCsv.rows[1].sku).toBe('EL-512');
  });

  it('validates missing fields, duplicate SKUs, and neutralizes CSV formula injection in error report', async () => {
    let savedReportCsv = '';
    const saveBuffer = jest.fn().mockImplementation(async (_dir, _ext, buf: Buffer) => {
      savedReportCsv = buf.toString('utf8');
      return { storageKey: 'import-errors/u-1/err.csv', sizeBytes: buf.byteLength };
    });

    const prisma = {
      bulkImportJob: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'job-1',
          userId: 'u-1',
          totalRows: 3,
          rows: [
            {
              id: 'r-1',
              rowNumber: 2,
              rawData: {
                title: 'Valid Shirt',
                sku: 'SKU-NEW-1',
                description: 'Cotton',
                category: 'APPAREL',
                price: '799',
                stock_quantity: '10',
              },
            },
            {
              id: 'r-2',
              rowNumber: 3,
              rawData: {
                title: '=CMD|calc',
                sku: 'EXISTING-SKU',
                description: '',
                category: 'APPAREL',
                price: '-5',
                stock_quantity: '10',
              },
            },
            {
              id: 'r-3',
              rowNumber: 4,
              rawData: {
                title: 'Duplicate in file',
                sku: 'SKU-NEW-1',
                description: 'Cotton',
                category: 'APPAREL',
                price: '799',
                stock_quantity: '10',
              },
            },
          ],
        }),
        update: jest.fn().mockResolvedValue({}),
      },
      product: {
        findMany: jest.fn().mockResolvedValue([{ sku: 'EXISTING-SKU' }]),
      },
      bulkImportRow: {
        update: jest.fn().mockResolvedValue({}),
      },
    } as unknown as PrismaService;

    const service = new BulkImportService(prisma, { saveBuffer } as unknown as StorageService);

    const res = await service.validateAndPreview('u-1', 'job-1', {
      title: 'title',
      sku: 'sku',
      description: 'description',
      category: 'category',
      price: 'price',
      stock_quantity: 'stock_quantity',
    });

    expect(res.validRows).toBe(1);
    expect(res.invalidRows).toBe(2);
    expect(res.hasErrorReport).toBe(true);
    expect(res.previewRows[0].status).toBe(ImportRowStatus.VALID);
    expect(res.previewRows[1].errors.join(' ')).toContain('already exists');
    expect(res.previewRows[2].errors.join(' ')).toContain('Duplicate SKU');
    expect(savedReportCsv).toContain("'=CMD|calc");
  });
});
