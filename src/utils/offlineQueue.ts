// Lightweight IndexedDB offline queue for Study Hub writes so offline work syncs later.

export interface OfflineQueueItem {
  id: string;
  collection: string;
  docId: string;
  op: 'upsert' | 'delete';
  payload?: Record<string, unknown>;
  createdAtMs: number;
}

const DB_NAME = 'bindexel_offline_queue_v1';
const STORE_NAME = 'study_ops';

function openQueueDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, {keyPath: 'id'});
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function enqueueOfflineOp(item: Omit<OfflineQueueItem, 'id' | 'createdAtMs'>): Promise<void> {
  const db = await openQueueDb();
  if (!db) return;
  const full: OfflineQueueItem = {
    ...item,
    id: `${item.collection}:${item.docId}`,
    createdAtMs: Date.now(),
  };
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(full);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function listOfflineOps(): Promise<OfflineQueueItem[]> {
  const db = await openQueueDb();
  if (!db) return [];
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => resolve((req.result as OfflineQueueItem[]) || []);
    req.onerror = () => resolve([]);
  });
}

export async function removeOfflineOp(id: string): Promise<void> {
  const db = await openQueueDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function clearOfflineQueue(): Promise<void> {
  const db = await openQueueDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}
