/** Device-only pack library; remote packs are passive data and never become outbound offers. */
export const localPackLimit = 16;
const byteLimit = 192 * 1024 * 1024;
const storeName = "packs";
const change = "gopher-pack-library-change";
const revisionKey = "gopher-pack-library-revision";

export interface SavedPack {
  hash: string;
  id: string;
  version: string;
  name: string;
  savedAt: number;
  source: "mine" | "room" | "download";
  file: Blob;
  enabled?: boolean;
  isolate?: boolean;
  download?: { url: string; sha256: string };
}

function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("gopher-creator-packs-v1", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(storeName, { keyPath: "hash" });
    };
    request.onsuccess = () => {
      resolve(request.result);
    };
    request.onerror = () => {
      reject(request.error ?? Error("Pack storage is unavailable."));
    };
  });
}
function sorted(rows: SavedPack[]): SavedPack[] {
  return rows.sort((a, b) => b.savedAt - a.savedAt);
}

export async function savedPacks(): Promise<SavedPack[]> {
  const db = await database();
  try {
    return await new Promise((resolve, reject) => {
      const req = db.transaction(storeName).objectStore(storeName).getAll();
      req.onsuccess = () => {
        resolve(sorted(req.result as SavedPack[]));
      };
      req.onerror = () => {
        reject(req.error ?? Error("Pack storage is unavailable."));
      };
    });
  } finally {
    db.close();
  }
}

export async function savePack(pack: SavedPack): Promise<void> {
  const db = await database();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, "readwrite");
      const store = tx.objectStore(storeName);
      let failure: Error | undefined;
      tx.oncomplete = () => {
        resolve();
      };
      tx.onabort = () => {
        reject(failure ?? tx.error ?? Error("Pack could not be saved."));
      };
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = req.result as SavedPack[];
        const existing = rows.find((row) => row.hash === pack.hash);
        if (existing && pack.source === "room") return;
        if (
          !existing &&
          pack.source === "room" &&
          rows.filter((row) => row.source === "room").length >= 8
        ) {
          failure = Error("Room pack inbox is full.");
          tx.abort();
          return;
        }
        const rest = rows.filter((row) => row.hash !== pack.hash);
        if (
          rest.length >= localPackLimit ||
          rest.reduce((sum, row) => sum + row.file.size, pack.file.size) > byteLimit
        ) {
          failure = Error("Pack library is full. Remove a pack to make room.");
          tx.abort();
          return;
        }
        store.put(pack);
      };
    });
  } finally {
    db.close();
  }
  notifyLibrary();
}

export async function deleteSavedPack(hash: string): Promise<void> {
  const db = await database();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, "readwrite");
      tx.oncomplete = () => {
        resolve();
      };
      tx.onabort = () => {
        reject(tx.error ?? Error("Pack could not be removed."));
      };
      tx.objectStore(storeName).delete(hash);
    });
  } finally {
    db.close();
  }
  notifyLibrary();
}

export function packEnabled(pack: SavedPack): boolean {
  return pack.enabled !== false;
}

export async function setPackEnabled(hash: string, enabled: boolean): Promise<void> {
  const db = await database();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, "readwrite");
      const store = tx.objectStore(storeName);
      tx.oncomplete = () => {
        resolve();
      };
      tx.onabort = () => {
        reject(tx.error ?? Error("Could not update this pack."));
      };
      const request = store.get(hash) as IDBRequest<SavedPack | undefined>;
      request.onsuccess = () => {
        const row = request.result;
        if (row) store.put({ ...row, enabled });
      };
    });
  } finally {
    db.close();
  }
  notifyLibrary();
}

function notifyLibrary(): void {
  window.dispatchEvent(new Event(change));
  try {
    localStorage.setItem(revisionKey, String(Date.now()) + ":" + Math.random().toString(36));
  } catch {
    /* No cross-tab notifications when localStorage is unavailable. */
  }
}

export function watchPackLibrary(refresh: () => void): () => void {
  function crossTab(event: StorageEvent): void {
    if (event.key === revisionKey) refresh();
  }
  window.addEventListener(change, refresh);
  window.addEventListener("focus", refresh);
  window.addEventListener("storage", crossTab);
  return () => {
    window.removeEventListener(change, refresh);
    window.removeEventListener("focus", refresh);
    window.removeEventListener("storage", crossTab);
  };
}
