const DB_NAME = 'kinoflow_media_db';
const STORE_NAME = 'assets';
const IDB_PREFIX = 'idb://';

const resolvedUrlCache = new Map<string, string>();
const inflightResolves = new Map<string, Promise<string>>();

function openMediaDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function isIdbUrl(url?: string): boolean {
  return Boolean(url && url.startsWith(IDB_PREFIX));
}

export async function saveBlobToMediaStore(blob: Blob, id?: string): Promise<string> {
  const assetId = id || `asset-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const idbUri = `${IDB_PREFIX}${assetId}`;
  const objectUrl = URL.createObjectURL(blob);
  resolvedUrlCache.set(idbUri, objectUrl);

  try {
    const db = await openMediaDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(blob, assetId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return idbUri;
  } catch {
    // Fallback cleanly to ephemeral blob URL if IndexedDB is blocked
    return objectUrl;
  }
}

export async function resolveMediaUrl(url?: string): Promise<string> {
  if (!url) return '';
  if (!url.startsWith(IDB_PREFIX)) return url;

  const cached = resolvedUrlCache.get(url);
  if (cached) return cached;

  const existingPromise = inflightResolves.get(url);
  if (existingPromise) return existingPromise;

  const assetId = url.slice(IDB_PREFIX.length);
  const promise = (async () => {
    try {
      const db = await openMediaDB();
      const blob = await new Promise<Blob | undefined>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(assetId);
        req.onsuccess = () => resolve(req.result as Blob | undefined);
        req.onerror = () => reject(req.error);
      });
      if (blob instanceof Blob) {
        const objUrl = URL.createObjectURL(blob);
        resolvedUrlCache.set(url, objUrl);
        return objUrl;
      }
    } catch {
      // Ignore storage error
    }
    return '';
  })();

  inflightResolves.set(url, promise);
  try {
    return await promise;
  } finally {
    inflightResolves.delete(url);
  }
}

export function getSyncResolvedUrl(url?: string): string {
  if (!url) return '';
  if (!url.startsWith(IDB_PREFIX)) return url;
  return resolvedUrlCache.get(url) ?? '';
}
