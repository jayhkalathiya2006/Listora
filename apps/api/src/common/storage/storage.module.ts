import { BadRequestException, Global, Injectable, Module, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';

export interface StoredFileResult {
  storageKey: string;
  sizeBytes: number;
}

@Injectable()
export class StorageService {
  private readonly baseDir: string;

  constructor(private readonly configService: ConfigService) {
    const configured = this.configService.get<string>('LOCAL_STORAGE_PATH') || './storage';
    this.baseDir = path.resolve(process.cwd(), configured);
  }

  private resolveSafePath(storageKey: string): string {
    if (!storageKey || path.isAbsolute(storageKey) || storageKey.includes('\0')) {
      throw new BadRequestException('Invalid storage path');
    }
    const normalized = path.posix.normalize(storageKey.replace(/\\/g, '/'));
    if (normalized === '..' || normalized.startsWith('../') || normalized.includes('/../')) {
      throw new BadRequestException('Invalid storage path');
    }
    const fullPath = path.resolve(this.baseDir, normalized);
    if (!fullPath.startsWith(this.baseDir + path.sep) && fullPath !== this.baseDir) {
      throw new BadRequestException('Invalid storage path');
    }
    return fullPath;
  }

  async saveBuffer(
    folder: string,
    extension: string,
    buffer: Buffer,
  ): Promise<StoredFileResult> {
    const safeFolder = folder.replace(/[^a-zA-Z0-9/_-]/g, '');
    const safeExt = extension.replace(/[^a-zA-Z0-9.]/g, '').replace(/^\./, '');
    const fileName = `${randomUUID()}.${safeExt || 'bin'}`;
    const storageKey = path.posix.join(safeFolder, fileName);
    const fullPath = this.resolveSafePath(storageKey);

    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, buffer);

    return {
      storageKey,
      sizeBytes: buffer.byteLength,
    };
  }

  async readBuffer(storageKey: string): Promise<Buffer> {
    const fullPath = this.resolveSafePath(storageKey);
    try {
      return await fs.readFile(fullPath);
    } catch {
      throw new NotFoundException('Stored file not found');
    }
  }

  async deleteIfExists(storageKey: string): Promise<void> {
    const fullPath = this.resolveSafePath(storageKey);
    try {
      await fs.unlink(fullPath);
    } catch {
      // Ignore already-deleted files during cleanup
    }
  }
}

@Global()
@Module({
  providers: [StorageService],
  exports: [StorageService],
})
export class StorageModule {}
