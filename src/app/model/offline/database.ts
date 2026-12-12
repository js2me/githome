export interface Snapshot {
  hash: string;
  scope: string;
  updatedAt: number;
  data: unknown;
  size: number;
}

const store = 'queries';

export function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('githome.offline.v1', 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore(store, { keyPath: 'hash' });
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

export function readSnapshots(db: IDBDatabase): Promise<Snapshot[]> {
  return new Promise((resolve, reject) => {
    const request = db.transaction(store).objectStore(store).getAll();
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

export function writeSnapshot(db: IDBDatabase, hash: string, entry?: Snapshot) {
  try {
    const records = db.transaction(store, 'readwrite').objectStore(store);
    if (entry) records.put(entry);
    else records.delete(hash);
  } catch {
    // A closed database or non-cloneable response must not break a live query.
  }
}
