/* ==========================================================================
   Movie & TV Vault — Zero-Dependency Supabase Cloud Sync
   Two-way conflict-free sync across Mac, iPhone, and Partner's phone using
   pure fetch() against Supabase Auth, PostgREST, and private Storage.
   Uses ONLY the public publishable key (never embeds any secret/service key).
   ========================================================================== */

(function (global) {
  const MV = (global.MovieVault = global.MovieVault || {});

  const SUPABASE_URL = "https://ckspcjmcxcmhqeuspohv.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_a00326sS-JaTCrT9HMYigg_0qUj5pAN";
  const STORAGE_BUCKET = "reelvault-memories";
  const SESSION_SETTING_KEY = "cloudSession";
  const LAST_SYNC_SETTING_KEY = "cloudLastSyncedAt";

  const cloudState = {
    configured: Boolean(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY),
    status: "signed-out", // "signed-out" | "signed-in" | "syncing" | "error"
    email: "",
    userId: "",
    lastSyncedAt: null,
    lastError: "",
    pendingPush: false,
  };

  let session = null; // { access_token, refresh_token, expires_at, user: { id, email } }
  let pushTimer = null;
  let syncInFlight = null;
  let lastAutoPullAt = 0;
  const listeners = new Set();

  function emit() {
    listeners.forEach((fn) => fn(cloudState));
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function mimeToExt(mimeType) {
    const m = String(mimeType || "").toLowerCase();
    if (m.includes("png")) return "png";
    if (m.includes("webp")) return "webp";
    if (m.includes("gif")) return "gif";
    if (m.includes("svg")) return "svg";
    return "jpg";
  }

  function buildStoragePath(userId, memId, mimeType) {
    const safeMem = String(memId || "").replace(/[^a-zA-Z0-9._-]/g, "_");
    return `${userId}/${safeMem}.${mimeToExt(mimeType)}`;
  }

  function isSessionValid() {
    return Boolean(session && session.access_token && session.user?.id);
  }

  async function saveSession(nextSession) {
    session = nextSession || null;
    if (session && session.user) {
      cloudState.userId = session.user.id || "";
      cloudState.email = session.user.email || "";
      cloudState.status = "signed-in";
      cloudState.lastError = "";
    } else {
      cloudState.userId = "";
      cloudState.email = "";
      cloudState.status = "signed-out";
      cloudState.lastError = "";
    }
    if (MV.db && MV.store?.state?.storageMode === "indexeddb") {
      try {
        await MV.db.setSetting(SESSION_SETTING_KEY, session);
      } catch {
        // Non-fatal
      }
    }
    emit();
  }

  async function saveLastSynced(ts) {
    cloudState.lastSyncedAt = ts || null;
    if (MV.db && MV.store?.state?.storageMode === "indexeddb") {
      try {
        await MV.db.setSetting(LAST_SYNC_SETTING_KEY, cloudState.lastSyncedAt);
      } catch {
        // Non-fatal
      }
    }
  }

  function baseHeaders(token, extra = {}) {
    const h = {
      apikey: SUPABASE_PUBLISHABLE_KEY,
      ...extra,
    };
    if (token) h.Authorization = `Bearer ${token}`;
    return h;
  }

  async function parseJsonError(res, fallback) {
    try {
      const data = await res.json();
      return data.error_description || data.msg || data.message || data.error || fallback;
    } catch {
      return fallback;
    }
  }

  /* ------------------------------------------------------------------------
     Authentication (Email + Password, Session Refresh, Sign Out)
     ------------------------------------------------------------------------ */
  async function ensureValidToken() {
    if (!session || !session.access_token) return null;
    const nowSec = Math.floor(Date.now() / 1000);
    const exp = Number(session.expires_at) || 0;
    if (exp && exp - nowSec > 60) {
      return session.access_token;
    }
    if (!session.refresh_token) {
      return session.access_token;
    }
    try {
      const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
        method: "POST",
        headers: baseHeaders(null, { "Content-Type": "application/json" }),
        body: JSON.stringify({ refresh_token: session.refresh_token }),
      });
      if (!res.ok) {
        if (res.status === 400 || res.status === 401) {
          await saveSession(null);
          throw new Error("Session expired — please sign in again.");
        }
        return session.access_token;
      }
      const data = await res.json();
      const next = {
        access_token: data.access_token,
        refresh_token: data.refresh_token || session.refresh_token,
        expires_at: data.expires_at || Math.floor(Date.now() / 1000) + (data.expires_in || 3600),
        user: data.user || session.user,
      };
      await saveSession(next);
      return next.access_token;
    } catch (err) {
      if (err?.message?.includes("Session expired")) throw err;
      return session?.access_token || null;
    }
  }

  async function signUp(email, password) {
    const cleanEmail = String(email || "").trim().toLowerCase();
    const cleanPw = String(password || "");
    if (!cleanEmail || !cleanEmail.includes("@")) {
      throw new Error("Enter a valid email address.");
    }
    if (cleanPw.length < 6) {
      throw new Error("Password must be at least 6 characters.");
    }

    const res = await fetch(`${SUPABASE_URL}/auth/v1/signup`, {
      method: "POST",
      headers: baseHeaders(null, { "Content-Type": "application/json" }),
      body: JSON.stringify({ email: cleanEmail, password: cleanPw }),
    });
    if (!res.ok) {
      throw new Error(await parseJsonError(res, "Could not create account."));
    }
    const data = await res.json();
    if (data.access_token && data.user) {
      await saveSession({
        access_token: data.access_token,
        refresh_token: data.refresh_token,
        expires_at: data.expires_at || Math.floor(Date.now() / 1000) + (data.expires_in || 3600),
        user: data.user,
      });
      await syncNow();
      return { needsConfirmation: false, email: cleanEmail };
    }
    return {
      needsConfirmation: true,
      email: cleanEmail,
      message: "Account created! Check your email to confirm, then click Sign In.",
    };
  }

  async function signIn(email, password) {
    const cleanEmail = String(email || "").trim().toLowerCase();
    const cleanPw = String(password || "");
    if (!cleanEmail || !cleanPw) {
      throw new Error("Enter both your email and password.");
    }

    const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: baseHeaders(null, { "Content-Type": "application/json" }),
      body: JSON.stringify({ email: cleanEmail, password: cleanPw }),
    });
    if (!res.ok) {
      throw new Error(await parseJsonError(res, "Invalid email or password."));
    }
    const data = await res.json();
    await saveSession({
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: data.expires_at || Math.floor(Date.now() / 1000) + (data.expires_in || 3600),
      user: data.user,
    });
    await syncNow();
    return { email: data.user?.email || cleanEmail };
  }

  async function signOut() {
    if (pushTimer) {
      clearTimeout(pushTimer);
      pushTimer = null;
    }
    cloudState.pendingPush = false;
    try {
      if (session?.access_token) {
        await fetch(`${SUPABASE_URL}/auth/v1/logout`, {
          method: "POST",
          headers: baseHeaders(session.access_token),
        });
      }
    } catch {
      // Clear local session even if offline
    }
    await saveSession(null);
  }

  /* ------------------------------------------------------------------------
     Review & Entry Conflict-Free Merge Helpers
     ------------------------------------------------------------------------ */
  function reviewHasContent(rev) {
    if (!rev || typeof rev !== "object") return false;
    if (rev.colorId) return true;
    if (typeof rev.stars === "number" && rev.stars > 0) return true;
    if (String(rev.notes || "").trim()) return true;
    if (String(rev.dateWatched || "").trim()) return true;
    if (Array.isArray(rev.watchDates) && rev.watchDates.length > 0) return true;
    return false;
  }

  function mergeReviewObj(baseRev, otherRev) {
    const a = baseRev || {};
    const b = otherRev || {};
    if (reviewHasContent(a) && !reviewHasContent(b)) return clone(a);
    if (!reviewHasContent(a) && reviewHasContent(b)) return clone(b);
    return {
      colorId: a.colorId ?? b.colorId ?? null,
      stars: a.stars ?? b.stars ?? null,
      dateWatched: a.dateWatched || b.dateWatched || "",
      watchDates: Array.from(
        new Set([...(Array.isArray(a.watchDates) ? a.watchDates : []), ...(Array.isArray(b.watchDates) ? b.watchDates : [])])
      ).sort((x, y) => String(y).localeCompare(String(x))),
      notes: String(a.notes || "").trim() ? a.notes : b.notes || "",
    };
  }

  function mergeEntriesPair(localEntry, remoteEntry) {
    const lTime = Number(localEntry.updatedAt) || 0;
    const rTime = Number(remoteEntry.updatedAt) || 0;
    const newer = lTime >= rTime ? localEntry : remoteEntry;
    const older = lTime >= rTime ? remoteEntry : localEntry;

    const merged = clone(newer);
    merged.reviews = {
      me: mergeReviewObj(newer.reviews?.me, older.reviews?.me),
      partner: mergeReviewObj(newer.reviews?.partner, older.reviews?.partner),
    };
    merged.extraColumns = {
      ...(older.extraColumns || {}),
      ...(newer.extraColumns || {}),
    };
    merged.updatedAt = Math.max(lTime, rTime);
    return {
      merged,
      needsPush: lTime > rTime || JSON.stringify(merged.reviews) !== JSON.stringify(remoteEntry.reviews || {}),
    };
  }

  /* ------------------------------------------------------------------------
     REST & Storage API Helpers
     ------------------------------------------------------------------------ */
  async function restGet(token, path) {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
      headers: baseHeaders(token),
    });
    if (!res.ok) {
      throw new Error(await parseJsonError(res, `Cloud read failed (${res.status}).`));
    }
    return res.json();
  }

  async function restUpsertBatch(token, table, rows, onConflict) {
    if (!rows || !rows.length) return;
    const CHUNK = 50;
    for (let i = 0; i < rows.length; i += CHUNK) {
      const slice = rows.slice(i, i + CHUNK);
      const query = onConflict ? `?on_conflict=${encodeURIComponent(onConflict)}` : "";
      const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}${query}`, {
        method: "POST",
        headers: baseHeaders(token, {
          "Content-Type": "application/json",
          Prefer: "resolution=merge-duplicates,return=minimal",
        }),
        body: JSON.stringify(slice),
      });
      if (!res.ok) {
        throw new Error(await parseJsonError(res, `Cloud save failed on ${table} (${res.status}).`));
      }
    }
  }

  async function uploadMemoryBlob(token, storagePath, blob) {
    if (!blob) return false;
    const contentType = blob.type || "image/jpeg";
    const encodedPath = storagePath
      .split("/")
      .map(encodeURIComponent)
      .join("/");
    const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${STORAGE_BUCKET}/${encodedPath}`, {
      method: "POST",
      headers: baseHeaders(token, {
        "Content-Type": contentType,
        "x-upsert": "true",
      }),
      body: blob,
    });
    if (!res.ok) {
      throw new Error(await parseJsonError(res, `Photo upload failed (${res.status}).`));
    }
    return true;
  }

  async function downloadMemoryBlob(token, storagePath) {
    const encodedPath = storagePath
      .split("/")
      .map(encodeURIComponent)
      .join("/");
    const res = await fetch(
      `${SUPABASE_URL}/storage/v1/object/authenticated/${STORAGE_BUCKET}/${encodedPath}`,
      { headers: baseHeaders(token) }
    );
    if (!res.ok) return null;
    return res.blob();
  }

  async function deleteMemoryObject(token, storagePath) {
    const encodedPath = storagePath
      .split("/")
      .map(encodeURIComponent)
      .join("/");
    try {
      await fetch(`${SUPABASE_URL}/storage/v1/object/${STORAGE_BUCKET}/${encodedPath}`, {
        method: "DELETE",
        headers: baseHeaders(token),
      });
    } catch {
      // Ignore missing object / transient errors on tombstone cleanup
    }
  }

  function stripEntryForCloud(entry) {
    const copy = clone(entry);
    delete copy.memories;
    delete copy.memoriesLoaded;
    return copy;
  }

  function pickSyncedSettings(stateObj) {
    return {
      reviewers: clone(stateObj.reviewers),
      colorScale: clone(stateObj.colorScale),
      template: stateObj.template || "obsidian",
      logo: stateObj.logo || "tier-trio",
      favorites: clone(stateObj.favorites),
      bannerDismissed: Boolean(stateObj.bannerDismissed),
    };
  }

  /* ------------------------------------------------------------------------
     Two-Way Conflict-Free Sync
     ------------------------------------------------------------------------ */
  async function runSync() {
    if (!isSessionValid()) return { skipped: true };
    const token = await ensureValidToken();
    if (!token || !session?.user?.id) return { skipped: true };
    const userId = session.user.id;

    cloudState.status = "syncing";
    cloudState.lastError = "";
    emit();

    const storeState = MV.store.state;
    const localEntries = storeState.entries || [];
    const localDelEntries = clone(storeState.deletedEntries || {});
    const localDelMems = clone(storeState.deletedMemories || {});
    const localMemories =
      MV.db && storeState.storageMode === "indexeddb"
        ? await MV.db.getAllMemories()
        : [];

    // 1. Pull remote state
    const [remoteEntryRows, remoteMemRows, remoteSettingsRows] = await Promise.all([
      restGet(token, "vault_entries?select=id,data,updated_at,deleted_at"),
      restGet(token, "vault_memories?select=id,entry_id,caption,date,storage_path,mime_type,created_at,updated_at,deleted_at"),
      restGet(token, "vault_settings?select=data,updated_at"),
    ]);

    // 2. Merge entries + deletion tombstones
    const localEntryMap = new Map(localEntries.map((e) => [e.id, e]));
    const remoteEntryMap = new Map((remoteEntryRows || []).map((r) => [r.id, r]));
    const allEntryIds = new Set([
      ...localEntryMap.keys(),
      ...remoteEntryMap.keys(),
      ...Object.keys(localDelEntries),
    ]);

    const finalEntries = [];
    const entriesToPush = [];
    const finalDelEntries = {};

    for (const id of allEntryIds) {
      const lEntry = localEntryMap.get(id);
      const rRow = remoteEntryMap.get(id);
      const lDel = Number(localDelEntries[id]) || 0;
      const rDel = Number(rRow?.deleted_at) || 0;
      const lUpd = Number(lEntry?.updatedAt) || 0;
      const rUpd = Number(rRow?.updated_at) || 0;

      const latestDel = Math.max(lDel, rDel);
      const latestLive = Math.max(lEntry ? lUpd : 0, rRow && !rRow.deleted_at ? rUpd : 0);

      if (latestDel > 0 && latestDel >= latestLive) {
        finalDelEntries[id] = latestDel;
        if (lDel > rDel) {
          entriesToPush.push({
            user_id: userId,
            id,
            data: rRow?.data || {},
            updated_at: lDel,
            deleted_at: lDel,
          });
        }
        continue;
      }

      if (lEntry && rRow && !rRow.deleted_at) {
        const { merged, needsPush } = mergeEntriesPair(lEntry, { ...rRow.data, updatedAt: rUpd });
        finalEntries.push(merged);
        if (needsPush) {
          entriesToPush.push({
            user_id: userId,
            id,
            data: stripEntryForCloud(merged),
            updated_at: merged.updatedAt,
            deleted_at: null,
          });
        }
      } else if (lEntry) {
        const clean = stripEntryForCloud(lEntry);
        const ts = Number(clean.updatedAt) || Date.now();
        clean.updatedAt = ts;
        finalEntries.push(clean);
        entriesToPush.push({
          user_id: userId,
          id,
          data: clean,
          updated_at: ts,
          deleted_at: null,
        });
      } else if (rRow && !rRow.deleted_at) {
        finalEntries.push({ ...rRow.data, id, updatedAt: rUpd });
      }
    }

    // 3. Merge memories + sync Storage photo blobs
    const finalEntryIdSet = new Set(finalEntries.map((e) => e.id));
    const localMemMap = new Map(localMemories.map((m) => [m.id, m]));
    const remoteMemMap = new Map((remoteMemRows || []).map((r) => [r.id, r]));
    const allMemIds = new Set([
      ...localMemMap.keys(),
      ...remoteMemMap.keys(),
      ...Object.keys(localDelMems),
    ]);

    const finalMemories = [];
    const memRowsToPush = [];
    const finalDelMems = {};

    for (const memId of allMemIds) {
      const lMem = localMemMap.get(memId);
      const rRow = remoteMemMap.get(memId);
      const lDel = Number(localDelMems[memId]) || 0;
      const rDel = Number(rRow?.deleted_at) || 0;
      const lUpd = Number(lMem?.updatedAt || lMem?.createdAt) || 0;
      const rUpd = Number(rRow?.updated_at || rRow?.created_at) || 0;
      const entryId = lMem?.entryId || rRow?.entry_id || "";

      const latestDel = Math.max(lDel, rDel);
      const latestLive = Math.max(lMem ? lUpd : 0, rRow && !rRow.deleted_at ? rUpd : 0);

      if ((latestDel > 0 && latestDel >= latestLive) || !finalEntryIdSet.has(entryId)) {
        if (latestDel > 0) finalDelMems[memId] = latestDel;
        if (lDel > rDel) {
          const storagePath =
            rRow?.storage_path || buildStoragePath(userId, memId, lMem?.blob?.type || "image/jpeg");
          memRowsToPush.push({
            user_id: userId,
            id: memId,
            entry_id: entryId || rRow?.entry_id || "",
            caption: rRow?.caption || "",
            date: rRow?.date || "",
            storage_path: storagePath,
            mime_type: rRow?.mime_type || "image/jpeg",
            created_at: rRow?.created_at || lDel,
            updated_at: lDel,
            deleted_at: lDel,
          });
          if (rRow?.storage_path) {
            await deleteMemoryObject(token, rRow.storage_path);
          }
        }
        continue;
      }

      if (lMem && (!rRow || rRow.deleted_at)) {
        // Upload local photo blob & metadata
        const mimeType = lMem.blob?.type || "image/jpeg";
        const storagePath = buildStoragePath(userId, memId, mimeType);
        await uploadMemoryBlob(token, storagePath, lMem.blob);
        const ts = lUpd || Date.now();
        memRowsToPush.push({
          user_id: userId,
          id: memId,
          entry_id: lMem.entryId,
          caption: lMem.caption || "",
          date: lMem.date || "",
          storage_path: storagePath,
          mime_type: mimeType,
          created_at: lMem.createdAt || ts,
          updated_at: ts,
          deleted_at: null,
        });
        finalMemories.push({ ...lMem, updatedAt: ts });
      } else if (!lMem && rRow && !rRow.deleted_at) {
        // Download remote photo blob
        const blob = await downloadMemoryBlob(token, rRow.storage_path);
        if (blob) {
          finalMemories.push({
            id: rRow.id,
            entryId: rRow.entry_id,
            caption: rRow.caption || "",
            date: rRow.date || "",
            createdAt: Number(rRow.created_at) || Date.now(),
            updatedAt: rUpd || Date.now(),
            blob,
          });
        }
      } else if (lMem && rRow && !rRow.deleted_at) {
        if (lUpd > rUpd) {
          const mimeType = lMem.blob?.type || rRow.mime_type || "image/jpeg";
          const storagePath = rRow.storage_path || buildStoragePath(userId, memId, mimeType);
          memRowsToPush.push({
            user_id: userId,
            id: memId,
            entry_id: lMem.entryId,
            caption: lMem.caption || "",
            date: lMem.date || "",
            storage_path: storagePath,
            mime_type: mimeType,
            created_at: lMem.createdAt || rRow.created_at || lUpd,
            updated_at: lUpd,
            deleted_at: null,
          });
          finalMemories.push(lMem);
        } else {
          finalMemories.push({
            ...lMem,
            caption: rRow.caption || "",
            date: rRow.date || "",
            updatedAt: rUpd,
          });
        }
      }
    }

    // 4. Merge synced settings (NEVER includes apiKeys or cloudSession)
    const remoteSettingsRow = Array.isArray(remoteSettingsRows) ? remoteSettingsRows[0] : null;
    const localSettingsTs = Number(storeState.settingsUpdatedAt) || 0;
    const remoteSettingsTs = Number(remoteSettingsRow?.updated_at) || 0;
    let finalSettings = pickSyncedSettings(storeState);
    let finalSettingsTs = localSettingsTs;

    if (remoteSettingsRow && remoteSettingsTs > localSettingsTs) {
      finalSettings = { ...finalSettings, ...(remoteSettingsRow.data || {}) };
      finalSettingsTs = remoteSettingsTs;
    } else if (!remoteSettingsRow || localSettingsTs > remoteSettingsTs) {
      const pushTs = localSettingsTs || Date.now();
      finalSettingsTs = pushTs;
      await restUpsertBatch(
        token,
        "vault_settings",
        [{ user_id: userId, data: finalSettings, updated_at: pushTs }],
        "user_id"
      );
    }

    // 5. Push changed entries & memory rows
    if (entriesToPush.length) {
      await restUpsertBatch(token, "vault_entries", entriesToPush, "user_id,id");
    }
    if (memRowsToPush.length) {
      await restUpsertBatch(token, "vault_memories", memRowsToPush, "user_id,id");
    }

    // 6. Apply merged result locally (does NOT re-trigger schedulePush)
    await MV.store.applyCloudState({
      entries: finalEntries,
      memories: finalMemories,
      settings: finalSettings,
      settingsUpdatedAt: finalSettingsTs,
      deletedEntries: finalDelEntries,
      deletedMemories: finalDelMems,
    });

    const syncedAt = Date.now();
    await saveLastSynced(syncedAt);
    cloudState.status = "signed-in";
    cloudState.pendingPush = false;
    cloudState.lastError = "";
    emit();

    return {
      entries: finalEntries.length,
      memories: finalMemories.length,
      pushedEntries: entriesToPush.length,
      pushedMemories: memRowsToPush.length,
    };
  }

  async function syncNow() {
    if (!isSessionValid()) return { skipped: true };
    if (syncInFlight) return syncInFlight;
    syncInFlight = runSync()
      .catch((err) => {
        cloudState.status = isSessionValid() ? "error" : "signed-out";
        cloudState.lastError = err?.message || "Sync failed.";
        emit();
        throw err;
      })
      .finally(() => {
        syncInFlight = null;
      });
    return syncInFlight;
  }

  function isUserActivelyTyping() {
    if (typeof document === "undefined") return false;
    const el = document.activeElement;
    if (!el || !el.tagName) return false;
    const tag = el.tagName.toUpperCase();
    const isTextLike =
      tag === "TEXTAREA" ||
      (tag === "INPUT" &&
        (!el.type || ["text", "search", "url", "email", "password"].includes(el.type.toLowerCase())));
    if (!isTextLike) return false;
    if (typeof el.closest !== "function") return false;
    return Boolean(el.closest("#detail-modal, #add-modal, #settings-modal, #view-favorites"));
  }

  function schedulePush(delayMs = 2500) {
    if (!isSessionValid()) return;
    cloudState.pendingPush = true;
    emit();
    if (pushTimer) clearTimeout(pushTimer);
    pushTimer = setTimeout(() => {
      pushTimer = null;
      if (isUserActivelyTyping()) {
        schedulePush(3000);
        return;
      }
      syncNow().catch(() => {});
    }, delayMs);
  }

  async function init() {
    if (!MV.db || MV.store?.state?.storageMode !== "indexeddb") {
      emit();
      return cloudState;
    }
    try {
      const saved = await MV.db.getSetting(SESSION_SETTING_KEY);
      const lastTs = await MV.db.getSetting(LAST_SYNC_SETTING_KEY);
      if (lastTs) cloudState.lastSyncedAt = Number(lastTs) || null;
      if (saved && saved.access_token && saved.user?.id) {
        session = saved;
        cloudState.userId = saved.user.id;
        cloudState.email = saved.user.email || "";
        cloudState.status = "signed-in";
      }
    } catch {
      session = null;
    }
    emit();

    if (global.addEventListener) {
      global.addEventListener("online", () => {
        if (isSessionValid()) syncNow().catch(() => {});
      });
    }
    if (global.document?.addEventListener) {
      global.document.addEventListener("visibilitychange", () => {
        if (
          global.document.visibilityState === "visible" &&
          isSessionValid() &&
          !isUserActivelyTyping() &&
          Date.now() - lastAutoPullAt > 20000
        ) {
          lastAutoPullAt = Date.now();
          syncNow().catch(() => {});
        }
      });
    }

    if (isSessionValid()) {
      lastAutoPullAt = Date.now();
      syncNow().catch(() => {});
    }
    return cloudState;
  }

  MV.cloudSync = {
    state: cloudState,
    SUPABASE_URL,
    init,
    signUp,
    signIn,
    signOut,
    syncNow,
    schedulePush,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
})(window);
