/** IndexedDB copy of private shots, so recording does not stop at localStorage's quota. */
let database: Promise<IDBDatabase | undefined> | undefined;
const store = "shots";
let generation = 0;
const changes = new Set<() => void>();

export function onShotHistoryChange(listener: () => void): () => void {
  changes.add(listener);
  return () => {
    changes.delete(listener);
  };
}

/** Identifies new writes within this tab for cached rating announcements. */
export const historyGeneration = (): number => generation;
export const localShotKeyPrefix = "gopher-local-shot-v1:";

function open(): Promise<IDBDatabase | undefined> {
  if (typeof indexedDB === "undefined") return Promise.resolve(undefined);
  database ??= new Promise((resolve) => {
    const request = globalThis.indexedDB.open("gopher-shot-history", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(store);
    };
    request.onerror = () => {
      database = undefined;
      resolve(undefined);
    };
    request.onblocked = () => {
      resolve(undefined);
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        database = undefined;
      };
      resolve(db);
    };
  });
  return database;
}

/** Store the unchanged local snapshot, keyed by the accepted shot's original ID. */
export async function appendShot(key: string, payload: string): Promise<void> {
  try {
    const db = await open();
    if (!db) return; // Storage-disabled browsers can still play.
    await new Promise<void>((resolve) => {
      const tx = db.transaction(store, "readwrite");
      tx.oncomplete = () => {
        resolve();
      };
      tx.onabort = () => {
        resolve();
      }; // The legacy copy may still be available.
      tx.objectStore(store).put(payload, key);
    });
  } finally {
    generation += 1;
    for (const listener of changes) listener();
  }
}

function readLegacy(rows: Map<string, string>): void {
  try {
    const storage = globalThis.localStorage;
    for (let index = 0; index < storage.length; index++) {
      const key = storage.key(index);
      if (!key?.startsWith(localShotKeyPrefix) || rows.has(key)) continue;
      const payload = storage.getItem(key);
      if (payload) rows.set(key, payload);
    }
  } catch {
    // Browser storage can be disabled; keep the available IndexedDB records.
  }
}

/** Merge existing records with the newer store, counting each accepted shot once. */
export async function readShotRows(): Promise<Map<string, string>> {
  const rows = new Map<string, string>();
  try {
    const db = await open();
    if (db)
      await new Promise<void>((resolve) => {
        const request = db.transaction(store).objectStore(store).openCursor();
        request.onerror = () => {
          resolve();
        };
        request.onsuccess = () => {
          const cursor = request.result;
          if (!cursor) {
            resolve();
            return;
          }
          const value: unknown = cursor.value;
          if (typeof cursor.key === "string" && typeof value === "string")
            rows.set(cursor.key, value);
          cursor.continue();
        };
      });
  } catch {
    // A browser can revoke database access mid-session; try legacy storage too.
  }
  readLegacy(rows);
  return rows;
}
