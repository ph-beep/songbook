// Αποθήκευση στη συσκευή (IndexedDB). Τα τραγούδια δεν φεύγουν ποτέ από το κινητό.

const DB_NAME = 'songbook';
const DB_VERSION = 1;
let dbPromise = null;

function open() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('songs')) db.createObjectStore('songs', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('settings')) db.createObjectStore('settings');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

async function tx(store, mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const result = fn(t.objectStore(store));
    t.oncomplete = () => resolve(result?.result ?? result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

export const loadSongs = () => tx('songs', 'readonly', (s) => s.getAll());

/** Αποθηκεύει (προσθέτει/ενημερώνει) τραγούδια σε μία συναλλαγή. Δεν σβήνει τίποτα. */
export const saveSongs = (songs) => tx('songs', 'readwrite', (s) => { for (const song of songs) s.put(song); });

export const saveSong = (song) => saveSongs([song]);

/** Σβήνει ένα τραγούδι. Καλείται μόνο μετά από επιβεβαίωση του χρήστη. */
export const deleteSong = (id) => tx('songs', 'readwrite', (s) => { s.delete(id); });

export async function loadSettings() {
  const entries = await tx('settings', 'readonly', (s) => {
    const out = {};
    const req = s.openCursor();
    req.onsuccess = () => {
      const c = req.result;
      if (c) { out[c.key] = c.value; c.continue(); }
    };
    return out;
  });
  return entries;
}

export const saveSetting = (key, value) => tx('settings', 'readwrite', (s) => { s.put(value, key); });

/** Ζητά από τον Chrome να μη σβήνει τα δεδομένα όταν γεμίζει ο χώρος (χωρίς popup). */
export async function requestPersistence() {
  try {
    if (navigator.storage?.persisted && (await navigator.storage.persisted())) return true;
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}
