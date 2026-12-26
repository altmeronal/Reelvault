/* ==========================================================================
   Movie & TV Vault — IndexedDB Persistence Layer (MovieVaultDB v1)
   Pure-JS Blob/DataURL helpers avoid fetch(dataUrl) issues on file:// origins.
   ========================================================================== */

(function (global) {
  const MV = (global.MovieVault = global.MovieVault || {});

  const DB_NAME = "MovieVaultDB";
  const DB_VERSION = 1;

  let dbPromise = null;

  /**
   * Parses both base64 and URL-encoded data URLs (e.g., SVG stubs) into a Blob.
   */
  function dataUrlToBlob(dataUrl) {
    if (typeof dataUrl !== "string" || !dataUrl.startsWith("data:")) {
      return new Blob([], { type: "application/octet-stream" });
    }
    const commaIdx = dataUrl.indexOf(",");
    if (commaIdx === -1) {
      return new Blob([], { type: "application/octet-stream" });
    }
    const meta = dataUrl.slice(5, commaIdx);
    const body = dataUrl.slice(commaIdx + 1);
    const isBase64 = /;base64/i.test(meta);
    const mimeMatch = meta.match(/^([^;]+)/);
    const mimeType = mimeMatch ? mimeMatch[1] : "application/octet-stream";

    if (isBase64) {
      const binary = atob(body);
      const len = binary.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      return new Blob([bytes], { type: mimeType });
    }

    const decoded = decodeURIComponent(body);
    return new Blob([decoded], { type: mimeType });
  }

  /**
   * Converts a Blob to a base64 Data URL via FileReader.
   */
  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      if (!blob) {
        resolve("");
        return;
      }
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error || new Error("Failed to read Blob"));
      reader.readAsDataURL(blob);
    });
  }

  function open() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!global.indexedDB) {
        reject(new Error("IndexedDB is not supported in this browser."));
        return;
      }
      const req = global.indexedDB.open(DB_NAME, DB_VERSION);

      req.onupgradeneeded = (event) => {
        const db = event.target.result;

        if (!db.objectStoreNames.contains("entries")) {
          const entriesStore = db.createObjectStore("entries", { keyPath: "id" });
          entriesStore.createIndex("type", "type", { unique: false });
          entriesStore.createIndex("status", "status", { unique: false });
          entriesStore.createIndex("releaseYear", "releaseYear", { unique: false });
          entriesStore.createIndex("updatedAt", "updatedAt", { unique: false });
        }

        if (!db.objectStoreNames.contains("memories")) {
          const memoriesStore = db.createObjectStore("memories", { keyPath: "id" });
          memoriesStore.createIndex("entryId", "entryId", { unique: false });
        }

        if (!db.objectStoreNames.contains("settings")) {
          db.createObjectStore("settings", { keyPath: "key" });
        }
      };

      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error("Failed to open IndexedDB."));
    });
    return dbPromise;
  }

  function reqToPromise(req) {
    return new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  function txDone(tx) {
    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error("Transaction aborted"));
    });
  }

  /* ------------------------------------------------------------------------
     Entries CRUD
     ------------------------------------------------------------------------ */
  async function getAllEntries() {
    const db = await open();
    const tx = db.transaction("entries", "readonly");
    const store = tx.objectStore("entries");
    const result = await reqToPromise(store.getAll());
    await txDone(tx);
    return result || [];
  }

  async function putEntry(entry) {
    const db = await open();
    const tx = db.transaction("entries", "readwrite");
    tx.objectStore("entries").put(entry);
    await txDone(tx);
    return entry;
  }

  async function putEntries(entries) {
    if (!entries || !entries.length) return;
    const db = await open();
    const tx = db.transaction("entries", "readwrite");
    const store = tx.objectStore("entries");
    entries.forEach((e) => store.put(e));
    await txDone(tx);
  }

  async function deleteEntry(id) {
    const db = await open();
    const tx = db.transaction("entries", "readwrite");
    tx.objectStore("entries").delete(id);
    await txDone(tx);
  }

  async function clearEntries() {
    const db = await open();
    const tx = db.transaction("entries", "readwrite");
    tx.objectStore("entries").clear();
    await txDone(tx);
  }

  /* ------------------------------------------------------------------------
     Memories CRUD
     ------------------------------------------------------------------------ */
  async function getMemoriesForEntry(entryId) {
    const db = await open();
    const tx = db.transaction("memories", "readonly");
    const idx = tx.objectStore("memories").index("entryId");
    const result = await reqToPromise(idx.getAll(entryId));
    await txDone(tx);
    return result || [];
  }

  async function getAllMemories() {
    const db = await open();
    const tx = db.transaction("memories", "readonly");
    const result = await reqToPromise(tx.objectStore("memories").getAll());
    await txDone(tx);
    return result || [];
  }

  async function putMemory(mem) {
    const db = await open();
    const tx = db.transaction("memories", "readwrite");
    tx.objectStore("memories").put(mem);
    await txDone(tx);
    return mem;
  }

  async function putMemories(mems) {
    if (!mems || !mems.length) return;
    const db = await open();
    const tx = db.transaction("memories", "readwrite");
    const store = tx.objectStore("memories");
    mems.forEach((m) => store.put(m));
    await txDone(tx);
  }

  async function deleteMemory(id) {
    const db = await open();
    const tx = db.transaction("memories", "readwrite");
    tx.objectStore("memories").delete(id);
    await txDone(tx);
  }

  async function deleteMemoriesForEntry(entryId) {
    const db = await open();
    const tx = db.transaction("memories", "readwrite");
    const store = tx.objectStore("memories");
    const idx = store.index("entryId");
    const keys = await reqToPromise(idx.getAllKeys(entryId));
    (keys || []).forEach((k) => store.delete(k));
    await txDone(tx);
  }

  async function clearMemories() {
    const db = await open();
    const tx = db.transaction("memories", "readwrite");
    tx.objectStore("memories").clear();
    await txDone(tx);
  }

  /* ------------------------------------------------------------------------
     Settings CRUD
     ------------------------------------------------------------------------ */
  async function getSetting(key) {
    const db = await open();
    const tx = db.transaction("settings", "readonly");
    const record = await reqToPromise(tx.objectStore("settings").get(key));
    await txDone(tx);
    return record ? record.value : undefined;
  }

  async function setSetting(key, value) {
    const db = await open();
    const tx = db.transaction("settings", "readwrite");
    tx.objectStore("settings").put({ key, value });
    await txDone(tx);
    return value;
  }

  async function getAllSettings() {
    const db = await open();
    const tx = db.transaction("settings", "readonly");
    const records = await reqToPromise(tx.objectStore("settings").getAll());
    await txDone(tx);
    const out = {};
    (records || []).forEach((r) => {
      out[r.key] = r.value;
    });
    return out;
  }

  MV.db = {
    DB_NAME,
    DB_VERSION,
    dataUrlToBlob,
    blobToDataUrl,
    open,
    getAllEntries,
    putEntry,
    putEntries,
    deleteEntry,
    clearEntries,
    getMemoriesForEntry,
    getAllMemories,
    putMemory,
    putMemories,
    deleteMemory,
    deleteMemoriesForEntry,
    clearMemories,
    getSetting,
    setSetting,
    getAllSettings,
  };
})(window);
