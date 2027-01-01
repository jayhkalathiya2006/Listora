import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { StorageService } from './storage.module';

describe('StorageService', () => {
  let tempDir: string;
  let service: StorageService;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'listing-storage-test-'));
    const mockConfig = {
      get: jest.fn((key: string) => (key === 'LOCAL_STORAGE_PATH' ? tempDir : undefined)),
    } as unknown as ConfigService;
    service = new StorageService(mockConfig);
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('saves, reads, and deletes buffers cleanly inside configured root', async () => {
    const buf = Buffer.from('hello-seller-platform', 'utf8');
    const saved = await service.saveBuffer('products', 'txt', buf);

    expect(saved.sizeBytes).toBe(buf.byteLength);
    expect(saved.storageKey).toMatch(/^products\/.+\.txt$/);

    const readBack = await service.readBuffer(saved.storageKey);
    expect(readBack.toString('utf8')).toBe('hello-seller-platform');

    await service.deleteIfExists(saved.storageKey);
    await expect(service.readBuffer(saved.storageKey)).rejects.toThrow();
  });

  it('rejects path traversal escapes', async () => {
    await expect(service.readBuffer('../../etc/passwd')).rejects.toThrow(BadRequestException);
  });
});
