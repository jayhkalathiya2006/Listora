import { openDB, type DBSchema, type IDBPDatabase } from 'idb';

export interface LocalDraftProduct {
  id: string;
  title: string;
  description: string;
  sku: string;
  category: string;
  subcategory?: string;
  price: number;
  currency: string;
  stockQuantity: number;
  attributes: Record<string, unknown>;
  updatedAt: string;
}

export interface LocalCachedBranding {
  userId: string;
  companyName: string;
  primaryColorHex: string;
  secondaryColorHex: string;
  logoDataUrl?: string;
  updatedAt: string;
}

export interface LocalBulkFileRecord {
  id: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  savedAt: string;
  blob: Blob;
}

interface ListingLocalDB extends DBSchema {
  productDrafts: {
    key: string;
    value: LocalDraftProduct;
  };
  brandingCache: {
    key: string;
    value: LocalCachedBranding;
  };
  bulkFiles: {
    key: string;
    value: LocalBulkFileRecord;
  };
}

let dbPromise: Promise<IDBPDatabase<ListingLocalDB>> | null = null;

function getDb() {
  if (typeof window === 'undefined') {
    throw new Error('IndexedDB is only available in the browser');
  }
  if (!dbPromise) {
    dbPromise = openDB<ListingLocalDB>('seller-listing-local-first', 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('productDrafts')) {
          db.createObjectStore('productDrafts', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('brandingCache')) {
          db.createObjectStore('brandingCache', { keyPath: 'userId' });
        }
        if (!db.objectStoreNames.contains('bulkFiles')) {
          db.createObjectStore('bulkFiles', { keyPath: 'id' });
        }
      },
    });
  }
  return dbPromise;
}

export const localFirstStore = {
  async saveProductDraft(draft: LocalDraftProduct): Promise<void> {
    const db = await getDb();
    await db.put('productDrafts', draft);
  },
  async getAllProductDrafts(): Promise<LocalDraftProduct[]> {
    const db = await getDb();
    return db.getAll('productDrafts');
  },
  async deleteProductDraft(id: string): Promise<void> {
    const db = await getDb();
    await db.delete('productDrafts', id);
  },
  async saveBrandingCache(branding: LocalCachedBranding): Promise<void> {
    const db = await getDb();
    await db.put('brandingCache', branding);
  },
  async getBrandingCache(userId: string): Promise<LocalCachedBranding | undefined> {
    const db = await getDb();
    return db.get('brandingCache', userId);
  },
  async saveBulkFile(file: LocalBulkFileRecord): Promise<void> {
    const db = await getDb();
    await db.put('bulkFiles', file);
  },
};
