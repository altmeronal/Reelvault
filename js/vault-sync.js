/* ==========================================================================
   Movie & TV Vault — Browser-Wipe-Proof Local Disk File Auto-Sync
   Uses the File System Access API (Chrome/Edge on HTTPS or localhost) to
   continuously save a real JSON file on disk (e.g., iCloud / Google Drive).
   Gracefully degrades on file://, Safari, and Firefox with snapshot status.
   ========================================================================== */

(function (global) {
  const MV = (global.MovieVault = global.MovieVault || {});

  const syncState = {
    supported: false,
    status: "unlinked", // "unlinked" | "connected" | "saving" | "needs-permission" | "error"
    fileName: "",
    lastSavedAt: null,
    unsavedCount: 0,
    persistedStorage: false,
    lastError: "",
  };

  let activeHandle = null;
  let saveTimer = null;
  const listeners = new Set();

  function isSupported() {
    return (
      typeof global.showSaveFilePicker === "function" &&
      typeof global.showOpenFilePicker === "function"
    );
  }

  function emit() {
    listeners.forEach((fn) => fn(syncState));
  }

  async function saveHandleToDb(handle) {
    if (!MV.db || MV.store?.state?.storageMode !== "indexeddb") return;
    try {
      await MV.db.setSetting("vaultFileHandle", handle || null);
    } catch {
      // Some environments cannot structured-clone file handles; keep active for session
    }
  }

  async function writeToHandle(handle) {
    if (!handle || !MV.store) return false;
    syncState.status = "saving";
    syncState.lastError = "";
    emit();

    try {
      const payload = await MV.store.exportVaultJson({ includeMemories: true });
      const jsonText = JSON.stringify(payload, null, 2);
      const writable = await handle.createWritable();
      await writable.write(jsonText);
      await writable.close();

      syncState.status = "connected";
      syncState.fileName = handle.name || syncState.fileName || "reelvault-data.json";
      syncState.lastSavedAt = Date.now();
      syncState.unsavedCount = 0;
      syncState.lastError = "";
      emit();
      return true;
    } catch (err) {
      syncState.status = "error";
      syncState.lastError = err?.message || "Failed to write vault file.";
      emit();
      return false;
    }
  }

  async function init() {
    syncState.supported = isSupported();

    // Ask browser to protect IndexedDB from automatic eviction where supported
    if (global.navigator?.storage && typeof global.navigator.storage.persist === "function") {
      try {
        syncState.persistedStorage = Boolean(await global.navigator.storage.persist());
      } catch {
        syncState.persistedStorage = false;
      }
    }

    if (syncState.supported && MV.db && MV.store?.state?.storageMode === "indexeddb") {
      try {
        const savedHandle = await MV.db.getSetting("vaultFileHandle");
        if (savedHandle && typeof savedHandle.queryPermission === "function") {
          activeHandle = savedHandle;
          syncState.fileName = savedHandle.name || "reelvault-data.json";
          const perm = await savedHandle.queryPermission({ mode: "readwrite" });
          if (perm === "granted") {
            syncState.status = "connected";
          } else {
            syncState.status = "needs-permission";
          }
        }
      } catch {
        activeHandle = null;
        syncState.status = "unlinked";
      }
    }

    emit();
    return syncState;
  }

  async function linkNewVaultFile() {
    if (!isSupported()) {
      throw new Error("Live disk sync requires Chrome or Edge over https:// or http://localhost.");
    }
    const handle = await global.showSaveFilePicker({
      suggestedName: "reelvault-data.json",
      types: [
        {
          description: "ReelVault JSON Backup",
          accept: { "application/json": [".json"] },
        },
      ],
    });
    activeHandle = handle;
    syncState.fileName = handle.name || "reelvault-data.json";
    await saveHandleToDb(handle);
    const ok = await writeToHandle(handle);
    if (!ok) {
      throw new Error(syncState.lastError || "Could not write initial vault file.");
    }
    return { fileName: syncState.fileName };
  }

  async function openExistingVaultFile() {
    if (!isSupported()) {
      throw new Error("Live disk sync requires Chrome or Edge over https:// or http://localhost.");
    }
    const [handle] = await global.showOpenFilePicker({
      multiple: false,
      types: [
        {
          description: "ReelVault JSON Backup",
          accept: { "application/json": [".json"] },
        },
      ],
    });
    if (!handle) return null;

    const file = await handle.getFile();
    const text = await file.text();
    const parsed = MV.store.parseImportJson(text);
    await MV.store.importVaultJson(parsed.payload, "replace");

    if (typeof handle.requestPermission === "function") {
      try {
        await handle.requestPermission({ mode: "readwrite" });
      } catch {
        // Handle stays readable; user can reconnect for write access
      }
    }

    activeHandle = handle;
    syncState.fileName = handle.name || file.name || "reelvault-data.json";
    syncState.status = "connected";
    syncState.lastSavedAt = Date.now();
    syncState.unsavedCount = 0;
    syncState.lastError = "";
    await saveHandleToDb(handle);
    emit();
    return {
      fileName: syncState.fileName,
      entryCount: parsed.entryCount,
      memoryCount: parsed.memoryCount,
    };
  }

  async function reconnectSavedHandle() {
    if (!activeHandle || typeof activeHandle.requestPermission !== "function") {
      return false;
    }
    const perm = await activeHandle.requestPermission({ mode: "readwrite" });
    if (perm === "granted") {
      syncState.status = "connected";
      syncState.lastError = "";
      emit();
      if (syncState.unsavedCount > 0) {
        await writeToHandle(activeHandle);
      }
      return true;
    }
    return false;
  }

  async function unlinkVaultFile() {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    activeHandle = null;
    syncState.status = "unlinked";
    syncState.fileName = "";
    syncState.lastError = "";
    await saveHandleToDb(null);
    emit();
  }

  function markDirty() {
    syncState.unsavedCount += 1;
    emit();

    if (activeHandle && (syncState.status === "connected" || syncState.status === "saving")) {
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        saveTimer = null;
        writeToHandle(activeHandle);
      }, 900);
    }
  }

  function markManualBackupSaved() {
    syncState.unsavedCount = 0;
    syncState.lastSavedAt = Date.now();
    syncState.lastError = "";
    emit();
  }

  MV.vaultSync = {
    state: syncState,
    isSupported,
    init,
    linkNewVaultFile,
    openExistingVaultFile,
    reconnectSavedHandle,
    unlinkVaultFile,
    markDirty,
    markManualBackupSaved,
    writeNow: () => (activeHandle ? writeToHandle(activeHandle) : Promise.resolve(false)),
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
})(window);
