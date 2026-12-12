// Lightweight IndexedDB + localStorage helper for offline-first catalog caching, drafts, and cart persistence

const DB_NAME = 'mpt_offline_store';
const DB_VERSION = 1;
const STORE_KV = 'kv';

function openOfflineDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_KV)) {
        db.createObjectStore(STORE_KV);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function cacheSet<T>(key: string, value: T): Promise<void> {
  try {
    const db = await openOfflineDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_KV, 'readwrite');
      tx.objectStore(STORE_KV).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Gracefully fall back if IndexedDB is blocked
  }
}

export async function cacheGet<T>(key: string): Promise<T | null> {
  try {
    const db = await openOfflineDB();
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(STORE_KV, 'readonly');
      const req = tx.objectStore(STORE_KV).get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export function loadLocalCart(): string[] {
  try {
    const raw = localStorage.getItem('mpt_cart_ids');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function saveLocalCart(ids: string[]): void {
  try {
    localStorage.setItem('mpt_cart_ids', JSON.stringify(Array.from(new Set(ids))));
  } catch {
    // ignore quota issues
  }
}

export function loadUploadDraft(): Record<string, string> | null {
  try {
    const raw = localStorage.getItem('mpt_seller_upload_draft');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveUploadDraft(draft: Record<string, string>): void {
  try {
    localStorage.setItem('mpt_seller_upload_draft', JSON.stringify(draft));
  } catch {
    // ignore
  }
}

export function clearUploadDraft(): void {
  try {
    localStorage.removeItem('mpt_seller_upload_draft');
  } catch {
    // ignore
  }
}
