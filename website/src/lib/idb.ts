// Tiny IndexedDB helper — no external dependency. Stores uploaded file blobs
// plus their catalog metadata. Everything is local to the browser.

const DB_NAME = "honest-companion-library";
const DB_VERSION = 1;
const STORE_FILES = "files"; // { id, blob, mime, name }
const STORE_META = "meta"; // { id, item: ContentItem }

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_FILES)) {
        db.createObjectStore(STORE_FILES, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(
  store: string,
  mode: IDBTransactionMode,
  fn: (s: IDBObjectStore) => IDBRequest,
): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const t = db.transaction(store, mode);
    const req = fn(t.objectStore(store));
    req.onsuccess = () => resolve(req.result as T);
    req.onerror = () => reject(req.error);
    t.oncomplete = () => db.close();
  });
}

export interface StoredUpload {
  id: string;
  name: string;
  mime: string;
  blob: Blob;
}

export async function putUpload(record: StoredUpload, meta: unknown): Promise<void> {
  await tx(STORE_FILES, "readwrite", (s) => s.put(record));
  await tx(STORE_META, "readwrite", (s) => s.put({ id: record.id, meta }));
}

export async function getUploadMetaAll(): Promise<{ id: string; meta: any }[]> {
  return tx<{ id: string; meta: any }[]>(STORE_META, "readonly", (s) => s.getAll());
}

export async function getUploadBlob(id: string): Promise<StoredUpload | undefined> {
  return tx<StoredUpload | undefined>(STORE_FILES, "readonly", (s) => s.get(id));
}

export async function deleteUpload(id: string): Promise<void> {
  await tx(STORE_FILES, "readwrite", (s) => s.delete(id));
  await tx(STORE_META, "readwrite", (s) => s.delete(id));
}

export async function clearUploads(): Promise<void> {
  await tx(STORE_FILES, "readwrite", (s) => s.clear());
  await tx(STORE_META, "readwrite", (s) => s.clear());
}
