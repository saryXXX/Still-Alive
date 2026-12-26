import type { SaveFiles, SaveRecord } from './SaveBook';

const NAME = 'still-alive', STORE = 'saves';

/** Keeps saves in the browser's database (IndexedDB) on this computer. */
export function browserFiles(): SaveFiles {
  let opening: Promise<IDBDatabase> | null = null;
  const open = () => opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' });
    request.onsuccess = () => {
      const db = request.result;
      // The browser may close it, for example when site data is cleared. The next save opens it again.
      db.onclose = () => { opening = null; };
      db.onversionchange = () => { db.close(); opening = null; };
      resolve(db);
    };
    request.onerror = () => reject(request.error ?? new Error('The save database did not open'));
    request.onblocked = () => reject(new Error('The save database is blocked by another tab'));
  }).catch((error: unknown) => { opening = null; throw error; });

  return {
    async all() {
      const db = await open();
      return new Promise((resolve, reject) => {
        const request = db.transaction(STORE).objectStore(STORE).getAll();
        request.onsuccess = () => resolve(request.result as SaveRecord[]);
        request.onerror = () => reject(request.error ?? new Error('Reading saves failed'));
      });
    },
    async change(put, remove) {
      const db = await open();
      return new Promise((resolve, reject) => {
        const work = db.transaction(STORE, 'readwrite');
        const store = work.objectStore(STORE);
        for (const record of put) store.put(record);
        for (const id of remove) store.delete(id);
        // Without this, a page that is closing throws the write away.
        work.commit();
        // Done only when it is really written, not when it was asked for.
        work.oncomplete = () => resolve();
        work.onabort = work.onerror = () => reject(work.error ?? new Error('Writing the save failed'));
      });
    },
  };
}
