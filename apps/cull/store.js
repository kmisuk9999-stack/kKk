/* Cull — the archive that survives a refresh: IndexedDB, on this device. */

const DB_NAME = 'cull';
const DB_VERSION = 1;
const STORE = 'items';
const META = 'meta';

let dbPromise = null;
let memoryFallback = null;

function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('no-indexeddb')); return; }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: 'id' });
        store.createIndex('folder', 'folder');
        store.createIndex('ts', 'ts');
      }
      if (!db.objectStoreNames.contains(META)) db.createObjectStore(META, { keyPath: 'k' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return dbPromise;
}

async function withStore(name, mode, fn) {
  const db = await openDB();
  return await new Promise((resolve, reject) => {
    const tx = db.transaction(name, mode);
    const store = tx.objectStore(name);
    let out;
    try { out = fn(store); } catch (err) { reject(err); return; }
    tx.oncomplete = () => resolve(out);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('aborted'));
  });
}

export const archive = {
  fallback: false,

  async put(item) {
    if (memoryFallback) { memoryFallback.set(item.id, item); return; }
    try {
      await withStore(STORE, 'readwrite', (store) => store.put(item));
    } catch (err) {
      if (err && /no-indexeddb/.test(err.message)) {
        this.fallback = true;
        memoryFallback = new Map([[item.id, item]]);
        return;
      }
      throw err;
    }
  },

  async all() {
    if (memoryFallback) return [...memoryFallback.values()].sort((a, b) => b.ts - a.ts);
    try {
      return await new Promise((resolve, reject) => {
        openDB().then((db) => {
          const req = db.transaction(STORE, 'readonly').objectStore(STORE).getAll();
          req.onsuccess = () => resolve(req.result.sort((a, b) => b.ts - a.ts));
          req.onerror = () => reject(req.error);
        }, reject);
      });
    } catch (err) {
      this.fallback = true;
      memoryFallback = new Map();
      return [];
    }
  },

  async get(id) {
    if (memoryFallback) return memoryFallback.get(id);
    return await new Promise((resolve, reject) => {
      openDB().then((db) => {
        const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(id);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      }, reject);
    });
  },

  async remove(id) {
    if (memoryFallback) { memoryFallback.delete(id); return; }
    await withStore(STORE, 'readwrite', (store) => store.delete(id));
  },

  async clear() {
    if (memoryFallback) { memoryFallback.clear(); return; }
    await withStore(STORE, 'readwrite', (store) => store.clear());
  },

  async meta(key, fallbackValue) {
    try {
      const row = await new Promise((resolve, reject) => {
        openDB().then((db) => {
          const req = db.transaction(META, 'readonly').objectStore(META).get(key);
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        }, reject);
      });
      return row ? row.v : fallbackValue;
    } catch (err) {
      return fallbackValue;
    }
  },

  async setMeta(key, value) {
    try {
      await withStore(META, 'readwrite', (store) => store.put({ k: key, v: value }));
    } catch (err) { /* storage full or private mode: the session still works */ }
  },

  async usage() {
    if (navigator.storage && navigator.storage.estimate) {
      try {
        const { usage = 0, quota = 0 } = await navigator.storage.estimate();
        return { usage, quota };
      } catch (err) { /* ignore */ }
    }
    return { usage: 0, quota: 0 };
  },
};
