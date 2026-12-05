import { apiRequest } from './api';

export interface OutboxEventItem {
  idempotencyKey: string;
  eventType: 'order:check_in' | 'order:status_update';
  payload: Record<string, unknown>;
  clientTimestamp: string;
}

const DB_NAME = 'sudsflow-outbox';
const STORE_NAME = 'events';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'idempotencyKey' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function enqueueOutboxEvent(event: OutboxEventItem): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(event);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getPendingOutboxEvents(): Promise<OutboxEventItem[]> {
  if (typeof indexedDB === 'undefined') return [];
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => resolve((req.result as OutboxEventItem[]) ?? []);
    req.onerror = () => reject(req.error);
  });
}

export async function removeOutboxEvents(keys: string[]): Promise<void> {
  if (keys.length === 0) return;
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    for (const k of keys) store.delete(k);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function flushOutbox(): Promise<number> {
  if (!navigator.onLine) return 0;
  const pending = await getPendingOutboxEvents();
  if (pending.length === 0) return 0;

  const res = await apiRequest<{
    results: Array<{ idempotencyKey: string; status: 'processed' | 'duplicate' | 'error' }>;
  }>('/api/sync/outbox', {
    method: 'POST',
    body: JSON.stringify({ events: pending }),
  });

  const doneKeys = res.results
    .filter((r) => r.status === 'processed' || r.status === 'duplicate')
    .map((r) => r.idempotencyKey);

  await removeOutboxEvents(doneKeys);
  return doneKeys.length;
}
