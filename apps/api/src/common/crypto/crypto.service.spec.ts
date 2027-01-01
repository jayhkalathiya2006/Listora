import { ConfigService } from '@nestjs/config';
import { CryptoService } from './crypto.module';

describe('CryptoService', () => {
  const mockConfig = {
    get: jest.fn((key: string) => {
      if (key === 'CREDENTIALS_ENCRYPTION_KEY') {
        return '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
      }
      return undefined;
    }),
  } as unknown as ConfigService;

  const service = new CryptoService(mockConfig);

  it('hashes and verifies passwords with Argon2id without storing plaintext', async () => {
    const plain = 'SellerPass@2026!';
    const hash = await service.hashPassword(plain);

    expect(hash).toMatch(/^\$argon2id\$/);
    expect(hash).not.toContain(plain);
    expect(await service.verifyPassword(hash, plain)).toBe(true);
    expect(await service.verifyPassword(hash, 'WrongPass@2026!')).toBe(false);
  });

  it('encrypts and decrypts seller credentials with AES-256-GCM', () => {
    const payload = JSON.stringify({ accessToken: 'lwa-secret-123', refreshToken: 'ref-456' });
    const encrypted = service.encryptSecret(payload);

    expect(encrypted.ciphertext).not.toContain('lwa-secret-123');
    expect(encrypted.iv).toBeTruthy();
    expect(encrypted.tag).toBeTruthy();

    const decrypted = service.decryptSecret(encrypted.ciphertext, encrypted.iv, encrypted.tag);
    expect(decrypted).toBe(payload);
  });
});
