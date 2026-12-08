// Keeps the terminal's files and history across visits: files in IndexedDB
// (they can be megabytes of occ output), history in localStorage.

import type { Snapshot } from './filesystem';

const DB = 'occ-terminal';
const STORE = 'kv';
const FILES_KEY = 'files';
const HISTORY_KEY = 'occ-terminal-history';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function withStore<T>(mode: IDBTransactionMode, use: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const request = use(db.transaction(STORE, mode).objectStore(STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

export async function loadFiles(): Promise<Snapshot | null> {
  const stored = await withStore<Snapshot | undefined>('readonly', (store) => store.get(FILES_KEY));
  return stored ?? null;
}

export async function saveFiles(snapshot: Snapshot): Promise<void> {
  await withStore('readwrite', (store) => store.put(snapshot, FILES_KEY));
}

export function loadHistory(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

export function saveHistory(history: string[]): void {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  } catch {
    // Storage full or disabled: history just won't outlive the tab.
  }
}
