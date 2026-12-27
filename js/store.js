/* ==========================================================================
   Movie & TV Vault — State Store (IndexedDB-Backed + Memory Fallback)
   Loads saved entries first; seeds MV.MOCK_ENTRIES only on very first run.
   ========================================================================== */

(function (global) {
  const MV = (global.MovieVault = global.MovieVault || {});
  const LEGACY_PREFS_KEY = "reelvault_v1_prefs";
  const DEMO_ENTRIES_BY_ID = new Map(
    (MV.MOCK_ENTRIES || []).map((e) => [e.id, e])
  );

  function isUntouchedDemoEntry(entry) {
    if (!entry || !DEMO_ENTRIES_BY_ID.has(entry.id)) return false;
    const orig = DEMO_ENTRIES_BY_ID.get(entry.id);

    const sameReview = (a, b) => {
      const ra = a || {};
      const rb = b || {};
      return (
        (ra.colorId || null) === (rb.colorId || null) &&
        (ra.stars ?? null) === (rb.stars ?? null) &&
        (ra.notes || "") === (rb.notes || "")
      );
    };
    if (!sameReview(entry.reviews?.me, orig.reviews?.me)) return false;
    if (!sameReview(entry.reviews?.partner, orig.reviews?.partner)) return false;

    const origMemCount = Array.isArray(orig.memories) ? orig.memories.length : 0;
    const curMemCount = Number(entry.memoryCount) || 0;
    if (curMemCount > origMemCount) return false;

    const origExtra = orig.extraColumns || {};
    const curExtra = entry.extraColumns || {};
    for (const key of Object.keys(curExtra)) {
      if (!(key in origExtra) || String(curExtra[key] ?? "") !== String(origExtra[key] ?? "")) {
        return false;
      }
    }

    return true;
  }

  function createEmptyFavorites() {
    return {
      me: { actors: [], directors: [], genres: [], movies: [], shows: [] },
      partner: { actors: [], directors: [], genres: [], movies: [], shows: [] },
    };
  }

  function normalizeFavorites(raw) {
    const base = createEmptyFavorites();
    ["me", "partner"].forEach((rk) => {
      const src = raw && raw[rk] ? raw[rk] : {};
      base[rk].actors = Array.isArray(src.actors)
        ? src.actors
            .map((a) =>
              typeof a === "string"
                ? { name: a.trim(), note: "" }
                : { name: String(a?.name || "").trim(), note: String(a?.note || "").trim() }
            )
            .filter((a) => a.name)
        : [];
      base[rk].directors = Array.isArray(src.directors)
        ? src.directors
            .map((d) =>
              typeof d === "string"
                ? { name: d.trim(), note: "" }
                : { name: String(d?.name || "").trim(), note: String(d?.note || "").trim() }
            )
            .filter((d) => d.name)
        : [];
      base[rk].genres = Array.isArray(src.genres)
        ? src.genres.map((g) => String(g || "").trim()).filter(Boolean)
        : [];
      base[rk].movies = Array.isArray(src.movies) ? src.movies.filter(Boolean) : [];
      base[rk].shows = Array.isArray(src.shows) ? src.shows.filter(Boolean) : [];
    });
    return base;
  }

  function normPersonKey(name) {
    return String(name || "").trim().toLowerCase().replace(/\s+/g, " ");
  }

  function pruneFavoritesEntryIds(validIdsSet) {
    let changed = false;
    ["me", "partner"].forEach((rk) => {
      const bucket = state.favorites?.[rk];
      if (!bucket) return;
      const nextMovies = (bucket.movies || []).filter((id) => validIdsSet.has(id));
      const nextShows = (bucket.shows || []).filter((id) => validIdsSet.has(id));
      if (nextMovies.length !== (bucket.movies || []).length) {
        bucket.movies = nextMovies;
        changed = true;
      }
      if (nextShows.length !== (bucket.shows || []).length) {
        bucket.shows = nextShows;
        changed = true;
      }
    });
    return changed;
  }

  function getColorByClosestRank(avgRank) {
    if (avgRank == null || Number.isNaN(avgRank)) return null;
    const rounded = Math.round(avgRank);
    const ratedScale = (state.colorScale || []).filter((c) => c.id !== "gray");
    if (!ratedScale.length) return null;
    let best = ratedScale[0];
    let bestDiff = Math.abs(best.rank - rounded);
    for (let i = 1; i < ratedScale.length; i++) {
      const diff = Math.abs(ratedScale[i].rank - rounded);
      if (diff < bestDiff) {
        best = ratedScale[i];
        bestDiff = diff;
      }
    }
    return best;
  }

  function getEntryLensScore(entry, lens = "both") {
    const revKeys = lens === "me" ? ["me"] : lens === "partner" ? ["partner"] : ["me", "partner"];
    const ranks = [];
    const starsList = [];
    let isPurple = false;

    revKeys.forEach((rk) => {
      const r = entry?.reviews?.[rk];
      if (!r) return;
      if (r.colorId && r.colorId !== "gray") {
        const rank = getColorRank(r.colorId);
        if (rank >= 0) ranks.push(rank);
        if (r.colorId === "purple") isPurple = true;
      }
      if (typeof r.stars === "number" && r.stars > 0) {
        starsList.push(r.stars);
      }
    });

    return {
      colorRank: ranks.length ? ranks.reduce((a, b) => a + b, 0) / ranks.length : null,
      stars: starsList.length ? starsList.reduce((a, b) => a + b, 0) / starsList.length : null,
      isPurple,
    };
  }

  function splitDirectorNames(directorStr) {
    return String(directorStr || "")
      .split(/[,;&]/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  function getPeopleStats(kind = "actors", lens = "both") {
    const map = new Map();
    (state.entries || []).forEach((entry) => {
      const names =
        kind === "directors" ? splitDirectorNames(entry.director) : entry.cast || [];
      const seenInEntry = new Set();
      const score = getEntryLensScore(entry, lens);

      names.forEach((rawName) => {
        const displayName = String(rawName || "").trim();
        const key = normPersonKey(displayName);
        if (!key || seenInEntry.has(key)) return;
        seenInEntry.add(key);

        let rec = map.get(key);
        if (!rec) {
          rec = {
            name: displayName,
            count: 0,
            watchedCount: 0,
            entries: [],
            rankSum: 0,
            rankCount: 0,
            starSum: 0,
            starCount: 0,
            purpleCount: 0,
          };
          map.set(key, rec);
        }
        rec.count++;
        if (entry.status === "watched") rec.watchedCount++;
        rec.entries.push(entry);
        if (score.colorRank != null) {
          rec.rankSum += score.colorRank;
          rec.rankCount++;
        }
        if (score.stars != null) {
          rec.starSum += score.stars;
          rec.starCount++;
        }
        if (score.isPurple) rec.purpleCount++;
      });
    });

    return Array.from(map.values())
      .map((rec) => {
        const avgColorRank = rec.rankCount ? rec.rankSum / rec.rankCount : null;
        const avgStars = rec.starCount ? rec.starSum / rec.starCount : null;
        const sortedEntries = rec.entries.slice().sort((a, b) => {
          const sa = getEntryLensScore(a, lens).colorRank ?? -1;
          const sb = getEntryLensScore(b, lens).colorRank ?? -1;
          if (sb !== sa) return sb - sa;
          return (Number(b.releaseYear) || 0) - (Number(a.releaseYear) || 0);
        });
        const qualityScore = (avgColorRank ?? 3) * (1 + Math.log2(Math.max(1, rec.count)));
        return {
          name: rec.name,
          count: rec.count,
          watchedCount: rec.watchedCount,
          entries: sortedEntries,
          avgColorRank,
          avgColorObj: getColorByClosestRank(avgColorRank),
          avgStars,
          purpleCount: rec.purpleCount,
          qualityScore,
        };
      })
      .sort((a, b) => b.qualityScore - a.qualityScore || b.count - a.count || a.name.localeCompare(b.name));
  }

  function getGenreAndDecadeStats(lens = "both") {
    const buildBuckets = (extractKeys) => {
      const map = new Map();
      (state.entries || []).forEach((entry) => {
        const score = getEntryLensScore(entry, lens);
        const keys = extractKeys(entry);
        const seen = new Set();
        keys.forEach((raw) => {
          const label = String(raw || "").trim();
          const k = label.toLowerCase();
          if (!label || seen.has(k)) return;
          seen.add(k);
          let rec = map.get(k);
          if (!rec) {
            rec = { name: label, count: 0, rankSum: 0, rankCount: 0, starSum: 0, starCount: 0 };
            map.set(k, rec);
          }
          rec.count++;
          if (score.colorRank != null) {
            rec.rankSum += score.colorRank;
            rec.rankCount++;
          }
          if (score.stars != null) {
            rec.starSum += score.stars;
            rec.starCount++;
          }
        });
      });

      return Array.from(map.values())
        .map((rec) => {
          const avgColorRank = rec.rankCount ? rec.rankSum / rec.rankCount : null;
          const avgStars = rec.starCount ? rec.starSum / rec.starCount : null;
          return {
            name: rec.name,
            count: rec.count,
            avgColorRank,
            avgColorObj: getColorByClosestRank(avgColorRank),
            avgStars,
          };
        })
        .sort((a, b) => b.count - a.count || (b.avgColorRank ?? -1) - (a.avgColorRank ?? -1) || a.name.localeCompare(b.name));
    };

    return {
      genres: buildBuckets((e) => e.genres || []),
      decades: buildBuckets((e) => {
        const y = Number(e.releaseYear);
        if (!y || y < 1880) return [];
        return [`${Math.floor(y / 10) * 10}s`];
      }),
      languages: buildBuckets((e) => [getEntryLanguage(e)]),
    };
  }

  function getAllKnownPeople(kind = "actors") {
    const map = new Map();
    const add = (n) => {
      const clean = String(n || "").trim();
      const key = normPersonKey(clean);
      if (key && !map.has(key)) map.set(key, clean);
    };
    const scan = (list) => {
      (list || []).forEach((item) => {
        if (kind === "directors") {
          splitDirectorNames(item.director).forEach(add);
        } else {
          (item.cast || []).forEach(add);
        }
      });
    };
    scan(state.entries);
    scan(MV.OFFLINE_CATALOG);
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function loadLegacyPrefs() {
    try {
      const raw = localStorage.getItem(LEGACY_PREFS_KEY);
      if (!raw) return null;
      return JSON.parse(raw) || null;
    } catch {
      return null;
    }
  }

  const SYNCED_SETTINGS_KEYS = new Set([
    "reviewers",
    "colorScale",
    "template",
    "logo",
    "favorites",
    "bannerDismissed",
  ]);

  const state = {
    ready: false,
    storageMode: "indexeddb", // "indexeddb" | "memory"
    view: "library", // "library" | "stats"
    layout: "grid", // "grid" | "table"
    lens: "both", // "both" | "me" | "partner"
    search: "",
    filters: {
      type: "all",
      status: "all",
      genre: "all",
      language: "all",
      colorId: "all",
      memoriesOnly: false,
    },
    sortBy: "dateWatched-desc",
    reviewers: deepClone(MV.DEFAULT_REVIEWERS),
    colorScale: deepClone(MV.DEFAULT_COLOR_SCALE),
    apiKeys: { tmdb: "", omdb: "" },
    template: "obsidian",
    logo: "tier-trio",
    favorites: createEmptyFavorites(),
    bannerDismissed: false,
    settingsUpdatedAt: 0,
    deletedEntries: {},
    deletedMemories: {},
    demoRemovedCount: 0,
    columnsMigratedCount: 0,
    entries: [],
    activeDetailId: null,
    activeDetailSeason: "overall", // "overall" | number (1, 2, ...)
    activeDetailLens: "both", // "both" | "me" | "partner"
    lightbox: {
      entryId: null,
      index: 0,
    },
  };

  const listeners = new Set();
  const objectUrlCache = new Map(); // memId -> { url, entryId }
  const noteTimers = new Map(); // entryId -> timeoutId
  const captionTimers = new Map(); // memId -> timeoutId

  // Memory fallback store when IndexedDB is unavailable
  const memoryFallbackRecords = new Map(); // memId -> record with blob/src

  function emit(reason = "update") {
    listeners.forEach((fn) => fn(state, reason));
  }

  function canUseIdb() {
    return state.storageMode === "indexeddb" && Boolean(MV.db);
  }

  function reportDbError(context, err) {
    console.warn(`[ReelVault] Storage error (${context}):`, err);
    if (typeof MV.toast === "function") {
      MV.toast(`Storage warning: could not save ${context}.`);
    }
  }

  /* ------------------------------------------------------------------------
     Object URL Cache for Binary Memory Blobs
     ------------------------------------------------------------------------ */
  function getMemoryDisplayUrl(memRecord) {
    if (!memRecord) return "";
    const existing = objectUrlCache.get(memRecord.id);
    if (existing) return existing.url;

    if (memRecord.blob && typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
      const url = URL.createObjectURL(memRecord.blob);
      objectUrlCache.set(memRecord.id, { url, entryId: memRecord.entryId });
      return url;
    }
    return memRecord.src || memRecord.dataUrl || "";
  }

  function revokeMemoryUrl(memId) {
    const cached = objectUrlCache.get(memId);
    if (cached) {
      if (typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
        URL.revokeObjectURL(cached.url);
      }
      objectUrlCache.delete(memId);
    }
  }

  function revokeEntryMemoryUrls(entryId) {
    for (const [memId, meta] of objectUrlCache.entries()) {
      if (meta.entryId === entryId) {
        if (typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
          URL.revokeObjectURL(meta.url);
        }
        objectUrlCache.delete(memId);
      }
    }
  }

  function revokeAllMemoryUrls() {
    for (const meta of objectUrlCache.values()) {
      if (typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
        URL.revokeObjectURL(meta.url);
      }
    }
    objectUrlCache.clear();
  }

  /* ------------------------------------------------------------------------
     Normalization & Storage Helpers
     ------------------------------------------------------------------------ */
  function stripForStorage(entry) {
    const clone = deepClone(entry);
    const memCount =
      entry.memoriesLoaded && Array.isArray(entry.memories)
        ? entry.memories.length
        : Number(entry.memoryCount) || 0;
    delete clone.memories;
    delete clone.memoriesLoaded;
    clone.memoryCount = memCount;
    clone.updatedAt = Date.now();
    if (!clone.createdAt) clone.createdAt = clone.updatedAt;
    return clone;
  }

  function ensureArtwork(entry) {
    if (!entry.posterUrl && typeof MV.createPosterSvg === "function") {
      entry.posterUrl = MV.createPosterSvg({
        title: entry.title,
        year: entry.releaseYear,
        director: entry.director,
        type: entry.type,
        palette: entry.palette,
        motif: entry.motif,
      });
    }
    if (!entry.backdropUrl && typeof MV.createBackdropSvg === "function") {
      entry.backdropUrl = MV.createBackdropSvg(entry.palette);
    }
    return entry;
  }

  function normalizeSpreadsheetColumns(entry) {
    if (!entry || !entry.extraColumns || typeof entry.extraColumns !== "object") {
      return false;
    }
    let changed = false;
    const keys = Object.keys(entry.extraColumns);
    keys.forEach((k) => {
      const normK = String(k || "").trim().toLowerCase();
      if (normK === "column p" || normK === "column v") {
        delete entry.extraColumns[k];
        changed = true;
        return;
      }
      if (normK === "column w") {
        const val = String(entry.extraColumns[k] ?? "").trim();
        delete entry.extraColumns[k];
        changed = true;
        if (val) {
          if (!entry.extraColumns["Main Actor"]) {
            entry.extraColumns["Main Actor"] = val;
          }
          entry.cast = Array.isArray(entry.cast) ? entry.cast : [];
          val
            .split(/[,;]+/)
            .map((s) => s.trim())
            .filter(Boolean)
            .reverse()
            .forEach((actor) => {
              if (!entry.cast.some((c) => String(c).toLowerCase() === actor.toLowerCase())) {
                entry.cast.unshift(actor);
              }
            });
        }
        return;
      }
      if (normK === "column m") {
        const val = String(entry.extraColumns[k] ?? "").trim();
        delete entry.extraColumns[k];
        changed = true;
        if (val && !entry.extraColumns["Color Rating (Words)"]) {
          entry.extraColumns["Color Rating (Words)"] = val;
        }
      }
    });
    return changed;
  }

  function ensureSeasonsArray(entry, desiredCount) {
    if (entry.type !== "tv") return;
    entry.seasonsData = Array.isArray(entry.seasonsData) ? entry.seasonsData : [];
    const target = Math.max(1, Number(desiredCount) || Number(entry.seasons) || 1);
    const existingNums = new Set(entry.seasonsData.map((s) => Number(s.seasonNumber)));
    for (let i = 1; i <= target; i++) {
      if (!existingNums.has(i)) {
        entry.seasonsData.push({
          seasonNumber: i,
          label: `Season ${i}`,
          episodes: null,
          year: null,
          reviews: {
            me: { colorId: null, stars: null, dateWatched: "", notes: "" },
            partner: { colorId: null, stars: null, dateWatched: "", notes: "" },
          },
        });
      }
    }
    entry.seasonsData.sort((a, b) => a.seasonNumber - b.seasonNumber);
  }

  function getEntryMemoryCount(entry) {
    if (!entry) return 0;
    if (typeof entry.memoryCount === "number") return entry.memoryCount;
    return Array.isArray(entry.memories) ? entry.memories.length : 0;
  }

  async function persistEntry(entry, opts = {}) {
    if (!entry) return;
    const record = stripForStorage(entry);
    entry.updatedAt = record.updatedAt;
    entry.createdAt = record.createdAt;
    entry.memoryCount = record.memoryCount;
    if (entry.id && state.deletedEntries && state.deletedEntries[entry.id]) {
      delete state.deletedEntries[entry.id];
      if (canUseIdb()) {
        MV.db.setSetting("deletedEntries", deepClone(state.deletedEntries)).catch(() => {});
      }
    }
    if (canUseIdb()) {
      try {
        await MV.db.putEntry(record);
      } catch (err) {
        reportDbError("entry", err);
      }
    }
    if (state.ready && MV.vaultSync) {
      MV.vaultSync.markDirty();
    }
    if (state.ready && MV.cloudSync && !opts.deferCloudSync) {
      MV.cloudSync.schedulePush();
    }
  }

  async function persistSetting(key, value) {
    const isSynced = SYNCED_SETTINGS_KEYS.has(key);
    if (isSynced && state.ready) {
      state.settingsUpdatedAt = Date.now();
    }
    if (canUseIdb()) {
      try {
        await MV.db.setSetting(key, value);
        if (isSynced && state.ready) {
          await MV.db.setSetting("settingsUpdatedAt", state.settingsUpdatedAt);
        }
      } catch (err) {
        reportDbError("settings", err);
      }
    }
    if (state.ready && isSynced && MV.vaultSync) {
      MV.vaultSync.markDirty();
    }
    if (state.ready && isSynced && MV.cloudSync) {
      MV.cloudSync.schedulePush();
    }
  }

  /* ------------------------------------------------------------------------
     Initialization (Load Saved DB First; Seed Mock Data ONLY on First Run)
     ------------------------------------------------------------------------ */
  async function init() {
    try {
      await MV.db.open();
      state.storageMode = "indexeddb";

      const initialized = await MV.db.getSetting("initialized");

      if (!initialized) {
        const legacy = loadLegacyPrefs();
        const reviewers = legacy?.reviewers || deepClone(MV.DEFAULT_REVIEWERS);
        const colorScale = legacy?.colorScale || deepClone(MV.DEFAULT_COLOR_SCALE);
        const bannerDismissed = Boolean(legacy?.bannerDismissed);

        await MV.db.setSetting("reviewers", reviewers);
        await MV.db.setSetting("colorScale", colorScale);
        await MV.db.setSetting("apiKeys", { tmdb: "", omdb: "" });
        await MV.db.setSetting("template", "obsidian");
        await MV.db.setSetting("logo", "tier-trio");
        await MV.db.setSetting("logoMigratedV2", true);
        await MV.db.setSetting("favorites", createEmptyFavorites());
        await MV.db.setSetting("bannerDismissed", bannerDismissed);
        await MV.db.setSetting("settingsUpdatedAt", 0);
        await MV.db.setSetting("deletedEntries", {});
        await MV.db.setSetting("deletedMemories", {});
        await MV.db.setSetting("initialized", true);
        await MV.db.setSetting("demoCleaned", true);

        state.reviewers = reviewers;
        state.colorScale = colorScale;
        state.apiKeys = { tmdb: "", omdb: "" };
        state.template = "obsidian";
        state.logo = "tier-trio";
        state.favorites = createEmptyFavorites();
        state.bannerDismissed = bannerDismissed;
        state.settingsUpdatedAt = 0;
        state.deletedEntries = {};
        state.deletedMemories = {};
        state.demoRemovedCount = 0;
        state.entries = [];
      } else {
        const [savedEntries, savedSettings] = await Promise.all([
          MV.db.getAllEntries(),
          MV.db.getAllSettings(),
        ]);

        let entriesToLoad = savedEntries || [];
        if (!savedSettings.demoCleaned) {
          const toRemove = entriesToLoad.filter(isUntouchedDemoEntry);
          entriesToLoad = entriesToLoad.filter((e) => !isUntouchedDemoEntry(e));
          for (const rem of toRemove) {
            await MV.db.deleteEntry(rem.id);
            await MV.db.deleteMemoriesForEntry(rem.id);
          }
          await MV.db.setSetting("demoCleaned", true);
          state.demoRemovedCount = toRemove.length;
        } else {
          state.demoRemovedCount = 0;
        }

        state.reviewers = savedSettings.reviewers || deepClone(MV.DEFAULT_REVIEWERS);
        state.colorScale = savedSettings.colorScale || deepClone(MV.DEFAULT_COLOR_SCALE);
        state.apiKeys = {
          tmdb: savedSettings.apiKeys?.tmdb || "",
          omdb: savedSettings.apiKeys?.omdb || "",
        };
        state.template = savedSettings.template || "obsidian";
        if (!savedSettings.logoMigratedV2 && (!savedSettings.logo || savedSettings.logo === "vault-reel")) {
          state.logo = "tier-trio";
          await MV.db.setSetting("logo", "tier-trio");
          await MV.db.setSetting("logoMigratedV2", true);
        } else {
          state.logo = savedSettings.logo || "tier-trio";
        }
        state.favorites = normalizeFavorites(savedSettings.favorites);
        state.bannerDismissed = Boolean(savedSettings.bannerDismissed);
        state.settingsUpdatedAt = Number(savedSettings.settingsUpdatedAt) || 0;
        state.deletedEntries =
          savedSettings.deletedEntries && typeof savedSettings.deletedEntries === "object"
            ? deepClone(savedSettings.deletedEntries)
            : {};
        state.deletedMemories =
          savedSettings.deletedMemories && typeof savedSettings.deletedMemories === "object"
            ? deepClone(savedSettings.deletedMemories)
            : {};
        const migratedEntries = [];
        entriesToLoad.forEach((e) => {
          if (normalizeSpreadsheetColumns(e)) {
            e.updatedAt = Date.now();
            migratedEntries.push(e);
          }
        });
        if (migratedEntries.length > 0) {
          await MV.db.putEntries(migratedEntries.map((e) => stripForStorage(e)));
        }
        state.columnsMigratedCount = migratedEntries.length;
        state.entries = entriesToLoad.map((e) => ({
          ...ensureArtwork(e),
          memoryCount: Number(e.memoryCount) || 0,
          memories: [],
          memoriesLoaded: false,
        }));
      }
    } catch (err) {
      console.warn("[ReelVault] IndexedDB unavailable, falling back to in-memory mode:", err);
      state.storageMode = "memory";
      const legacy = loadLegacyPrefs();
      state.reviewers = legacy?.reviewers || deepClone(MV.DEFAULT_REVIEWERS);
      state.colorScale = legacy?.colorScale || deepClone(MV.DEFAULT_COLOR_SCALE);
      state.bannerDismissed = Boolean(legacy?.bannerDismissed);
      state.logo = "tier-trio";
      state.favorites = createEmptyFavorites();
      state.demoRemovedCount = 0;
      state.entries = [];
    }

    state.ready = true;
    emit("init");
    return state;
  }

  /* ------------------------------------------------------------------------
     Lazy Load Memories for Detail Modal
     ------------------------------------------------------------------------ */
  async function loadMemoriesForEntry(entryId) {
    const entry = getEntryById(entryId);
    if (!entry) return [];

    if (!canUseIdb()) {
      entry.memoriesLoaded = true;
      return entry.memories || [];
    }

    try {
      const records = await MV.db.getMemoriesForEntry(entryId);
      records.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      const mapped = records.map((rec) => ({
        id: rec.id,
        entryId: rec.entryId,
        caption: rec.caption || "Untitled memory",
        date: rec.date || "",
        createdAt: rec.createdAt || 0,
        src: getMemoryDisplayUrl(rec),
      }));
      entry.memories = mapped;
      entry.memoriesLoaded = true;

      if (entry.memoryCount !== mapped.length) {
        entry.memoryCount = mapped.length;
        await persistEntry(entry);
      }
      if (state.activeDetailId === entryId) {
        emit("memories");
      }
      return mapped;
    } catch (err) {
      reportDbError("memories", err);
      entry.memories = entry.memories || [];
      entry.memoriesLoaded = true;
      return entry.memories;
    }
  }

  /* ------------------------------------------------------------------------
     Pure Query / Formatting Helpers
     ------------------------------------------------------------------------ */
  function getContrastInk(hex) {
    const clean = String(hex || "#888888").replace("#", "");
    if (clean.length !== 6) return "#ffffff";
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return luminance > 0.58 ? "#0b0e14" : "#ffffff";
  }

  function getColorById(colorId) {
    if (!colorId) return null;
    return state.colorScale.find((c) => c.id === colorId) || null;
  }

  function getColorRank(colorId) {
    const c = getColorById(colorId);
    return c ? c.rank : -1;
  }

  function getEntryLanguage(entry) {
    if (!entry) return "English";
    if (entry.language && String(entry.language).trim()) {
      return String(entry.language).trim();
    }
    if (entry.extraColumns && entry.extraColumns.Language && String(entry.extraColumns.Language).trim()) {
      return String(entry.extraColumns.Language).trim();
    }
    return "English";
  }

  function getAllLanguages() {
    const set = new Set();
    state.entries.forEach((e) => set.add(getEntryLanguage(e)));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }

  function searchOfflineCatalog(query) {
    const rawQ = String(query || "").trim();
    if (!rawQ) return [];
    const norm = (s) => (MV.fuzzy ? MV.fuzzy.normalize(s) : String(s || "").toLowerCase().trim());
    const q = norm(rawQ);
    if (!q) return [];
    const catalog = Array.isArray(MV.CURATED_CATALOG)
      ? MV.CURATED_CATALOG
      : MV.MOCK_TMDB_SUGGESTIONS || [];

    const scored = [];
    catalog.forEach((item) => {
      const titleNorm = norm(item.title || "");
      const aliases = Array.isArray(item.aliases) ? item.aliases : [];
      const aliasMatch = aliases.some((a) => norm(a).includes(q));
      const directorNorm = norm(item.director || "");
      const langNorm = norm(item.language || "English");
      const castArr = item.cast || [];
      const castHit = castArr.some((a) => norm(a).includes(q));
      const genreHit = (item.genres || []).some((g) => norm(g).includes(q));
      const yearHit = String(item.releaseYear || "").includes(q);

      let score = 0;
      if (titleNorm === q) score = 100;
      else if (titleNorm.startsWith(q)) score = 80;
      else if (aliasMatch) score = 70;
      else if (titleNorm.includes(q)) score = 60;
      else if (directorNorm.includes(q)) score = 35;
      else if (castHit) score = 30;
      else if (langNorm.includes(q)) score = 20;
      else if (genreHit || yearHit) score = 15;
      else if (MV.fuzzy && q.length >= 4) {
        const fuzzyTitle = MV.fuzzy.scoreFieldMatch(q, item.title || "");
        const fuzzyDir = MV.fuzzy.scoreFieldMatch(q, item.director || "");
        const fuzzyCast = MV.fuzzy.matchesAnyField(q, castArr);
        const fuzzyAlias = MV.fuzzy.matchesAnyField(q, aliases);
        const bestTitle = Math.max(fuzzyTitle, fuzzyAlias);
        if (bestTitle >= 0.65) score = 25 + bestTitle * 30;
        else if (fuzzyDir >= 0.65) score = 20 + fuzzyDir * 12;
        else if (fuzzyCast >= 0.65) score = 18 + fuzzyCast * 10;
      }

      if (score > 0) {
        scored.push({ item, score });
      }
    });

    scored.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      const ra = a.item.externalRatings?.imdb || a.item.externalRatings?.tmdb || 0;
      const rb = b.item.externalRatings?.imdb || b.item.externalRatings?.tmdb || 0;
      return rb - ra;
    });

    return scored.slice(0, 8).map((s) => s.item);
  }

  function getSearchSuggestion(query) {
    if (!MV.fuzzy) return null;
    return MV.fuzzy.getDidYouMean(query, state.entries, MV.CURATED_CATALOG);
  }

  function getAllGenres() {
    const set = new Set();
    state.entries.forEach((e) => (e.genres || []).forEach((g) => set.add(g)));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }

  function getAllExtraColumnKeys() {
    const set = new Set();
    state.entries.forEach((e) => {
      if (e.extraColumns) {
        Object.keys(e.extraColumns).forEach((k) => set.add(k));
      }
    });
    return Array.from(set);
  }

  function getEntryById(id) {
    return state.entries.find((e) => e.id === id) || null;
  }

  function getActiveReviewScore(entry, metric) {
    const me = entry.reviews?.me || {};
    const partner = entry.reviews?.partner || {};
    if (state.lens === "me") {
      return metric === "color" ? getColorRank(me.colorId) : me.stars ?? -1;
    }
    if (state.lens === "partner") {
      return metric === "color" ? getColorRank(partner.colorId) : partner.stars ?? -1;
    }
    if (metric === "color") {
      const r1 = getColorRank(me.colorId);
      const r2 = getColorRank(partner.colorId);
      if (r1 >= 0 && r2 >= 0) return (r1 + r2) / 2;
      return Math.max(r1, r2);
    }
    const s1 = me.stars ?? -1;
    const s2 = partner.stars ?? -1;
    if (s1 >= 0 && s2 >= 0) return (s1 + s2) / 2;
    return Math.max(s1, s2);
  }

  function getWatchDates(reviewObj) {
    if (!reviewObj) return [];
    let dates = [];
    if (Array.isArray(reviewObj.watchDates)) {
      dates = reviewObj.watchDates.filter((d) => typeof d === "string" && d.trim());
    } else if (reviewObj.dateWatched && String(reviewObj.dateWatched).trim()) {
      dates = [String(reviewObj.dateWatched).trim()];
    }
    const unique = Array.from(new Set(dates.map((d) => d.trim())));
    unique.sort((a, b) => b.localeCompare(a));
    return unique;
  }

  function getLatestDateWatched(entry) {
    const d1 = getWatchDates(entry.reviews?.me)[0] || "";
    const d2 = getWatchDates(entry.reviews?.partner)[0] || "";
    if (state.lens === "me") return d1;
    if (state.lens === "partner") return d2;
    return d1 >= d2 ? d1 : d2;
  }

  function getEarliestDateWatched(entry) {
    const meDates = getWatchDates(entry.reviews?.me);
    const pDates = getWatchDates(entry.reviews?.partner);
    const d1 = meDates.length ? meDates[meDates.length - 1] : "";
    const d2 = pDates.length ? pDates[pDates.length - 1] : "";
    if (state.lens === "me") return d1;
    if (state.lens === "partner") return d2;
    if (d1 && d2) return d1 <= d2 ? d1 : d2;
    return d1 || d2;
  }

  function getRatingGap(entry) {
    const me = entry?.reviews?.me || {};
    const partner = entry?.reviews?.partner || {};
    const hasMeColor = Boolean(me.colorId && me.colorId !== "gray");
    const hasPartnerColor = Boolean(partner.colorId && partner.colorId !== "gray");
    const colorGap =
      hasMeColor && hasPartnerColor
        ? Math.abs(getColorRank(me.colorId) - getColorRank(partner.colorId))
        : null;

    const hasMeStars = typeof me.stars === "number" && me.stars > 0;
    const hasPartnerStars = typeof partner.stars === "number" && partner.stars > 0;
    const starGap =
      hasMeStars && hasPartnerStars
        ? Number(Math.abs(me.stars - partner.stars).toFixed(1))
        : null;

    const comparable = colorGap !== null || starGap !== null;
    let compositeGap = -1;
    if (colorGap !== null) {
      compositeGap = colorGap * 10 + (starGap || 0);
    } else if (starGap !== null) {
      compositeGap = starGap * 10;
    }

    return { colorGap, starGap, compositeGap, comparable };
  }

  function getFallbackPoster(entry) {
    return MV.createPosterSvg({
      title: entry?.title || "Untitled",
      year: entry?.releaseYear,
      director: entry?.director,
      type: entry?.type || "movie",
      palette: entry?.palette,
      motif: entry?.motif,
    });
  }

  function getPickerCandidates({
    pool = "watchlist",
    type = "all",
    genre = "all",
    language = "all",
    era = "all",
    maxRuntime = "all",
    keyword = "",
  } = {}) {
    const q = String(keyword || "").trim().toLowerCase();
    const moodKeywords =
      MV.recommender && typeof MV.recommender.expandMoodKeywords === "function"
        ? MV.recommender.expandMoodKeywords(q)
        : q
        ? [q]
        : [];

    return state.entries.filter((entry) => {
      if (pool === "watchlist") {
        const isWatch =
          entry.status === "watchlist" ||
          entry.status === "watching" ||
          entry.reviews?.me?.colorId === "gray" ||
          entry.reviews?.partner?.colorId === "gray";
        if (!isWatch) return false;
      } else if (pool === "watchlist-only") {
        if (entry.status !== "watchlist") return false;
      }

      if (type !== "all" && entry.type !== type) return false;
      if (genre !== "all") {
        const gOk =
          MV.recommender && typeof MV.recommender.matchesGenreFilter === "function"
            ? MV.recommender.matchesGenreFilter(entry.genres, genre)
            : (entry.genres || []).includes(genre);
        if (!gOk) return false;
      }
      if (language !== "all") {
        const entryLang = getEntryLanguage(entry);
        const lOk =
          language === "Other"
            ? entryLang !== "English" && entryLang !== "Hindi"
            : entryLang.toLowerCase() === language.toLowerCase();
        if (!lOk) return false;
      }
      if (era !== "all") {
        const y = Number(entry.releaseYear) || 0;
        if (era === "2020s" && (y < 2020 || y > 2029)) return false;
        if (era === "2010s" && (y < 2010 || y > 2019)) return false;
        if (era === "2000s" && (y < 2000 || y > 2009)) return false;
        if (era === "1990s" && (y < 1990 || y > 1999)) return false;
        if (era === "classic" && (!y || y > 1989)) return false;
      }
      if (maxRuntime !== "all") {
        const limit = Number(maxRuntime);
        if (entry.runtimeMinutes == null || entry.runtimeMinutes > limit) return false;
      }
      if (q) {
        const haystack = [
          entry.title,
          entry.director,
          ...(entry.cast || []),
          ...(entry.genres || []),
          entry.synopsis,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        const hit = moodKeywords.some((tok) => haystack.includes(tok));
        if (!hit) return false;
      }
      return true;
    });
  }

  function getFilteredEntries() {
    const q = state.search.trim().toLowerCase();
    const { type, status, genre, language, colorId, memoriesOnly } = state.filters;

    const filtered = state.entries.filter((entry) => {
      if (type !== "all" && entry.type !== type) return false;
      if (status !== "all" && entry.status !== status) return false;
      if (genre !== "all" && !(entry.genres || []).includes(genre)) return false;
      if (language !== "all" && getEntryLanguage(entry).toLowerCase() !== language.toLowerCase()) return false;
      if (memoriesOnly && getEntryMemoryCount(entry) <= 0) return false;

      if (colorId !== "all") {
        const meColor = entry.reviews?.me?.colorId;
        const pColor = entry.reviews?.partner?.colorId;
        if (state.lens === "me" && meColor !== colorId) return false;
        if (state.lens === "partner" && pColor !== colorId) return false;
        if (state.lens === "both" && meColor !== colorId && pColor !== colorId) return false;
      }

      if (q) {
        const normQ = MV.fuzzy ? MV.fuzzy.normalize(q) : q;
        const fields = [
          entry.title,
          entry.director,
          getEntryLanguage(entry),
          ...(entry.cast || []),
          ...(entry.genres || []),
          String(entry.releaseYear || ""),
          entry.reviews?.me?.notes || "",
          entry.reviews?.partner?.notes || "",
          ...Object.values(entry.extraColumns || {}),
        ];
        const haystack = fields.join(" ");
        const normHay = MV.fuzzy ? MV.fuzzy.normalize(haystack) : haystack.toLowerCase();
        if (!normHay.includes(normQ)) {
          const fuzzyScore = MV.fuzzy
            ? MV.fuzzy.matchesAnyField(q, [
                entry.title,
                entry.director,
                getEntryLanguage(entry),
                ...(entry.cast || []),
                ...(entry.genres || []),
              ])
            : 0;
          if (fuzzyScore < 0.65) return false;
        }
      }
      return true;
    });

    const sorted = filtered.slice();
    sorted.sort((a, b) => {
      switch (state.sortBy) {
        case "dateWatched-desc": {
          const da = getLatestDateWatched(a);
          const db = getLatestDateWatched(b);
          if (da !== db) return db.localeCompare(da);
          return (b.releaseYear || 0) - (a.releaseYear || 0);
        }
        case "dateWatched-asc": {
          const da = getEarliestDateWatched(a);
          const db = getEarliestDateWatched(b);
          if (Boolean(da) !== Boolean(db)) return da ? -1 : 1;
          if (da !== db) return da.localeCompare(db);
          const yDiff = (a.releaseYear || 9999) - (b.releaseYear || 9999);
          if (yDiff !== 0) return yDiff;
          return a.title.localeCompare(b.title);
        }
        case "colorRank-desc": {
          const diff = getActiveReviewScore(b, "color") - getActiveReviewScore(a, "color");
          if (diff !== 0) return diff;
          return getActiveReviewScore(b, "stars") - getActiveReviewScore(a, "stars");
        }
        case "stars-desc": {
          const diff = getActiveReviewScore(b, "stars") - getActiveReviewScore(a, "stars");
          if (diff !== 0) return diff;
          return getActiveReviewScore(b, "color") - getActiveReviewScore(a, "color");
        }
        case "disagreement-desc": {
          const ga = getRatingGap(a).compositeGap;
          const gb = getRatingGap(b).compositeGap;
          if (gb !== ga) return gb - ga;
          return a.title.localeCompare(b.title);
        }
        case "releaseYear-desc":
          return (b.releaseYear || 0) - (a.releaseYear || 0);
        case "releaseYear-asc": {
          const yDiff = (a.releaseYear || 9999) - (b.releaseYear || 9999);
          if (yDiff !== 0) return yDiff;
          return a.title.localeCompare(b.title);
        }
        case "revenue-desc":
          return (b.revenue || 0) - (a.revenue || 0);
        case "title-asc":
        default:
          return a.title.localeCompare(b.title);
      }
    });

    return sorted;
  }

  /**
   * Client-side Canvas image compression returning a native Blob (for IndexedDB)
   * plus a display URL.
   */
  function compressImageFile(file, maxDim = 1600, quality = 0.82) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = () => {
        const img = new Image();
        img.onerror = reject;
        img.onload = () => {
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            if (width >= height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, width, height);

          if (typeof canvas.toBlob === "function") {
            canvas.toBlob(
              (blob) => {
                if (blob) {
                  resolve({ blob, src: "" });
                } else {
                  const dataUrl = canvas.toDataURL("image/jpeg", quality);
                  resolve({ blob: MV.db.dataUrlToBlob(dataUrl), src: dataUrl });
                }
              },
              "image/jpeg",
              quality
            );
          } else {
            const dataUrl = canvas.toDataURL("image/jpeg", quality);
            resolve({ blob: MV.db.dataUrlToBlob(dataUrl), src: dataUrl });
          }
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  /* ------------------------------------------------------------------------
     JSON Backup Export & Import
     ------------------------------------------------------------------------ */
  async function exportVaultJson({ includeMemories = true } = {}) {
    const cleanEntries = state.entries.map((e) => stripForStorage(e));
    let exportedMemories = [];

    if (includeMemories) {
      if (canUseIdb()) {
        const memRecords = await MV.db.getAllMemories();
        for (const rec of memRecords) {
          const dataUrl = rec.blob ? await MV.db.blobToDataUrl(rec.blob) : rec.src || "";
          exportedMemories.push({
            id: rec.id,
            entryId: rec.entryId,
            caption: rec.caption || "Untitled memory",
            date: rec.date || "",
            createdAt: rec.createdAt || Date.now(),
            dataUrl,
          });
        }
      } else {
        for (const rec of memoryFallbackRecords.values()) {
          const dataUrl = rec.blob ? await MV.db.blobToDataUrl(rec.blob) : rec.src || "";
          exportedMemories.push({
            id: rec.id,
            entryId: rec.entryId,
            caption: rec.caption || "Untitled memory",
            date: rec.date || "",
            createdAt: rec.createdAt || Date.now(),
            dataUrl,
          });
        }
      }
    }

    return {
      app: "ReelVault",
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      settings: {
        reviewers: deepClone(state.reviewers),
        colorScale: deepClone(state.colorScale),
        template: state.template || "obsidian",
        logo: state.logo || "tier-trio",
        favorites: deepClone(state.favorites),
        bannerDismissed: Boolean(state.bannerDismissed),
      },
      entries: cleanEntries,
      memories: exportedMemories,
    };
  }

  function parseImportJson(rawText) {
    let data;
    try {
      data = JSON.parse(rawText);
    } catch {
      throw new Error("The selected file is not valid JSON.");
    }

    if (!data || typeof data !== "object" || !Array.isArray(data.entries)) {
      throw new Error('Invalid backup format: missing an "entries" array.');
    }

    for (let i = 0; i < data.entries.length; i++) {
      const e = data.entries[i];
      if (!e || typeof e !== "object" || !e.id || !e.title) {
        throw new Error(`Invalid entry at index ${i}: each entry must have an "id" and "title".`);
      }
    }

    const memories = Array.isArray(data.memories) ? data.memories : [];
    const hasSettings = Boolean(data.settings && typeof data.settings === "object");

    return {
      payload: data,
      entryCount: data.entries.length,
      memoryCount: memories.length,
      hasSettings,
      exportedAt: data.exportedAt || null,
    };
  }

  async function importVaultJson(payload, mode = "replace") {
    const incomingEntries = (payload.entries || []).map((raw) => {
      const entry = deepClone(raw);
      delete entry.memories;
      delete entry.memoriesLoaded;
      ensureArtwork(entry);
      if (!entry.reviews) {
        entry.reviews = {
          me: { colorId: null, stars: null, dateWatched: "", notes: "" },
          partner: { colorId: null, stars: null, dateWatched: "", notes: "" },
        };
      }
      entry.memoryCount = Number(entry.memoryCount) || 0;
      entry.createdAt = entry.createdAt || Date.now();
      entry.updatedAt = entry.updatedAt || entry.createdAt;
      return entry;
    });

    const incomingMemoriesRaw = Array.isArray(payload.memories) ? payload.memories : [];
    const incomingMemories = incomingMemoriesRaw
      .filter((m) => m && m.id && m.entryId)
      .map((m) => {
        const rawDataUrl = m.dataUrl || m.src || "";
        return {
          id: m.id,
          entryId: m.entryId,
          caption: m.caption || "Untitled memory",
          date: m.date || "",
          createdAt: m.createdAt || Date.now(),
          blob: MV.db ? MV.db.dataUrlToBlob(rawDataUrl) : null,
          src: rawDataUrl,
        };
      });

    if (mode === "replace") {
      revokeAllMemoryUrls();

      // Recompute exact memory counts from incoming memories when provided
      const countMap = new Map();
      incomingMemories.forEach((m) => {
        countMap.set(m.entryId, (countMap.get(m.entryId) || 0) + 1);
      });
      incomingEntries.forEach((e) => {
        e.memoryCount = incomingMemories.length > 0 ? countMap.get(e.id) || 0 : 0;
      });

      if (payload.settings && typeof payload.settings === "object") {
        if (payload.settings.reviewers) {
          state.reviewers = {
            ...deepClone(MV.DEFAULT_REVIEWERS),
            ...deepClone(payload.settings.reviewers),
          };
        }
        if (Array.isArray(payload.settings.colorScale) && payload.settings.colorScale.length > 0) {
          state.colorScale = deepClone(payload.settings.colorScale);
        }
        if (typeof payload.settings.bannerDismissed === "boolean") {
          state.bannerDismissed = payload.settings.bannerDismissed;
        }
        if (typeof payload.settings.template === "string" && payload.settings.template) {
          state.template = payload.settings.template;
        }
        if (typeof payload.settings.logo === "string" && payload.settings.logo) {
          state.logo = payload.settings.logo;
        }
        if (payload.settings.favorites && typeof payload.settings.favorites === "object") {
          state.favorites = normalizeFavorites(payload.settings.favorites);
        }
      }

      if (canUseIdb()) {
        await MV.db.clearEntries();
        await MV.db.clearMemories();
        await MV.db.putEntries(incomingEntries);
        const idbMems = incomingMemories.map(({ src, ...rest }) => rest);
        await MV.db.putMemories(idbMems);
        await MV.db.setSetting("reviewers", state.reviewers);
        await MV.db.setSetting("colorScale", state.colorScale);
        await MV.db.setSetting("template", state.template);
        await MV.db.setSetting("logo", state.logo);
        await MV.db.setSetting("favorites", deepClone(state.favorites));
        await MV.db.setSetting("bannerDismissed", state.bannerDismissed);
        await MV.db.setSetting("initialized", true);
      } else {
        memoryFallbackRecords.clear();
        incomingMemories.forEach((m) => memoryFallbackRecords.set(m.id, m));
      }

      state.entries = incomingEntries.map((e) => ({
        ...e,
        memories: canUseIdb()
          ? []
          : incomingMemories.filter((m) => m.entryId === e.id),
        memoriesLoaded: !canUseIdb(),
      }));
      state.activeDetailId = null;
      state.lightbox = { entryId: null, index: 0 };
      emit("init");
      return { entries: incomingEntries.length, memories: incomingMemories.length, mode };
    }

    // Merge mode: upsert entries & memories by id
    const entryMap = new Map(state.entries.map((e) => [e.id, e]));
    incomingEntries.forEach((e) => {
      entryMap.set(e.id, {
        ...e,
        memories: [],
        memoriesLoaded: false,
      });
    });

    if (canUseIdb()) {
      const idbMems = incomingMemories.map(({ src, ...rest }) => rest);
      if (idbMems.length > 0) await MV.db.putMemories(idbMems);
      const allMems = await MV.db.getAllMemories();
      const countMap = new Map();
      allMems.forEach((m) => {
        countMap.set(m.entryId, (countMap.get(m.entryId) || 0) + 1);
      });

      const mergedEntries = Array.from(entryMap.values()).map((e) => {
        e.memoryCount = countMap.get(e.id) || 0;
        return e;
      });
      await MV.db.putEntries(mergedEntries.map((e) => stripForStorage(e)));
      await MV.db.setSetting("initialized", true);

      revokeAllMemoryUrls();
      state.entries = mergedEntries;
    } else {
      incomingMemories.forEach((m) => memoryFallbackRecords.set(m.id, m));
      const allMems = Array.from(memoryFallbackRecords.values());
      const countMap = new Map();
      allMems.forEach((m) => countMap.set(m.entryId, (countMap.get(m.entryId) || 0) + 1));

      state.entries = Array.from(entryMap.values()).map((e) => {
        const mems = allMems.filter((m) => m.entryId === e.id);
        return {
          ...e,
          memories: mems,
          memoriesLoaded: true,
          memoryCount: countMap.get(e.id) || 0,
        };
      });
    }

    state.activeDetailId = null;
    state.lightbox = { entryId: null, index: 0 };
    emit("init");
    return { entries: incomingEntries.length, memories: incomingMemories.length, mode };
  }

  /* ------------------------------------------------------------------------
     Public Store API
     ------------------------------------------------------------------------ */
  MV.store = {
    state,
    init,
    loadMemoriesForEntry,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    getContrastInk,
    getColorById,
    getColorRank,
    getAllGenres,
    getEntryLanguage,
    getAllLanguages,
    searchOfflineCatalog,
    getSearchSuggestion,
    getAllExtraColumnKeys,
    getEntryById,
    getEntryMemoryCount,
    getFilteredEntries,
    getWatchDates,
    getRatingGap,
    getFallbackPoster,
    getPickerCandidates,
    getPeopleStats,
    getGenreAndDecadeStats,
    getAllKnownPeople,
    getColorByClosestRank,
    getFavorites(reviewerKey = "me") {
      const rk = reviewerKey === "partner" ? "partner" : "me";
      return state.favorites[rk] || createEmptyFavorites()[rk];
    },
    isFavoritePerson(reviewerKey, kind, name) {
      const rk = reviewerKey === "partner" ? "partner" : "me";
      const k = kind === "directors" ? "directors" : "actors";
      const target = normPersonKey(name);
      return Boolean(target && (state.favorites[rk]?.[k] || []).some((p) => normPersonKey(p.name) === target));
    },
    toggleFavoritePerson(reviewerKey, kind, name, note = "") {
      const rk = reviewerKey === "partner" ? "partner" : "me";
      const k = kind === "directors" ? "directors" : "actors";
      const clean = String(name || "").trim();
      const target = normPersonKey(clean);
      if (!target) return { added: false, name: "" };

      const list = state.favorites[rk][k];
      const idx = list.findIndex((p) => normPersonKey(p.name) === target);
      let added = false;
      if (idx >= 0) {
        list.splice(idx, 1);
      } else {
        list.unshift({ name: clean, note: String(note || "").trim() });
        added = true;
      }
      persistSetting("favorites", deepClone(state.favorites));
      emit("favorites");
      return { added, name: clean };
    },
    updateFavoritePersonNote(reviewerKey, kind, name, note) {
      const rk = reviewerKey === "partner" ? "partner" : "me";
      const k = kind === "directors" ? "directors" : "actors";
      const target = normPersonKey(name);
      const item = (state.favorites[rk]?.[k] || []).find((p) => normPersonKey(p.name) === target);
      if (!item) return false;
      item.note = String(note || "").trim();
      persistSetting("favorites", deepClone(state.favorites));
      emit("favorites");
      return true;
    },
    toggleFavoriteGenre(reviewerKey, genre) {
      const rk = reviewerKey === "partner" ? "partner" : "me";
      const clean = String(genre || "").trim();
      const target = clean.toLowerCase();
      if (!target) return { added: false, genre: "" };
      const list = state.favorites[rk].genres;
      const idx = list.findIndex((g) => g.toLowerCase() === target);
      let added = false;
      if (idx >= 0) {
        list.splice(idx, 1);
      } else {
        list.push(clean);
        added = true;
      }
      persistSetting("favorites", deepClone(state.favorites));
      emit("favorites");
      return { added, genre: clean };
    },
    isFavoriteEntry(reviewerKey, entryId) {
      const rk = reviewerKey === "partner" ? "partner" : "me";
      const bucket = state.favorites[rk];
      return Boolean(bucket && (bucket.movies.includes(entryId) || bucket.shows.includes(entryId)));
    },
    toggleFavoriteEntry(reviewerKey, entryId) {
      const rk = reviewerKey === "partner" ? "partner" : "me";
      const entry = getEntryById(entryId);
      if (!entry) return { added: false };
      const slot = entry.type === "tv" ? "shows" : "movies";
      const list = state.favorites[rk][slot];
      const idx = list.indexOf(entryId);
      let added = false;
      if (idx >= 0) {
        list.splice(idx, 1);
      } else {
        list.unshift(entryId);
        added = true;
      }
      persistSetting("favorites", deepClone(state.favorites));
      emit("favorites");
      return { added, slot };
    },
    compressImageFile,
    exportVaultJson,
    parseImportJson,
    importVaultJson,

    updateApiKeys(tmdb, omdb) {
      state.apiKeys = {
        tmdb: String(tmdb || "").trim(),
        omdb: String(omdb || "").trim(),
      };
      persistSetting("apiKeys", deepClone(state.apiKeys));
      emit("settings");
    },

    setView(view) {
      state.view = view;
      emit("view");
    },
    setLayout(layout) {
      state.layout = layout;
      emit("layout");
    },
    setLens(lens) {
      state.lens = lens;
      emit("lens");
    },
    setSearch(q) {
      state.search = q;
      emit("search");
    },
    setFilter(key, value) {
      state.filters[key] = value;
      emit("filter");
    },
    resetFilters() {
      state.search = "";
      state.filters = {
        type: "all",
        status: "all",
        genre: "all",
        language: "all",
        colorId: "all",
        memoriesOnly: false,
      };
      emit("filter");
    },
    setSortBy(sortBy) {
      state.sortBy = sortBy;
      emit("sort");
    },
    updateReviewerNames(meName, partnerName) {
      state.reviewers.me.name = (meName || "").trim() || "Me";
      state.reviewers.partner.name = (partnerName || "").trim() || "Partner";
      persistSetting("reviewers", deepClone(state.reviewers));
      emit("reviewers");
    },
    dismissBanner() {
      state.bannerDismissed = true;
      persistSetting("bannerDismissed", true);
      emit("banner");
    },
    updateColorScale(newScale) {
      state.colorScale = deepClone(newScale);
      persistSetting("colorScale", deepClone(state.colorScale));
      emit("colorScale");
    },
    resetColorScale() {
      state.colorScale = deepClone(MV.DEFAULT_COLOR_SCALE);
      persistSetting("colorScale", deepClone(state.colorScale));
      emit("colorScale");
    },
    setTemplate(templateId) {
      state.template = String(templateId || "obsidian");
      persistSetting("template", state.template);
      emit("template");
    },
    setLogo(logoId) {
      state.logo = String(logoId || "tier-trio");
      persistSetting("logo", state.logo);
      emit("logo");
    },

    openDetail(entryId) {
      state.activeDetailId = entryId;
      state.activeDetailSeason = "overall";
      state.activeDetailLens = state.lens;
      emit("detail");
      const entry = getEntryById(entryId);
      if (entry && !entry.memoriesLoaded) {
        loadMemoriesForEntry(entryId);
      }
    },
    closeDetail() {
      MV.store.flushPendingSaves();
      state.activeDetailId = null;
      emit("detail");
    },
    setDetailSeason(seasonKey) {
      state.activeDetailSeason = seasonKey;
      emit("detail");
    },
    setDetailLens(lens) {
      state.activeDetailLens = lens;
      emit("detail");
    },

    updateEntryStatus(entryId, status) {
      const entry = getEntryById(entryId);
      if (!entry) return;
      entry.status = status;
      persistEntry(entry);
      emit("entry");
    },

    updateReview(entryId, reviewerKey, patch, seasonKey = "overall") {
      const entry = getEntryById(entryId);
      if (!entry) return;
      let target;
      if (seasonKey === "overall") {
        entry.reviews = entry.reviews || { me: {}, partner: {} };
        entry.reviews[reviewerKey] = entry.reviews[reviewerKey] || {};
        target = entry.reviews[reviewerKey];
      } else {
        entry.seasonsData = entry.seasonsData || [];
        const sObj = entry.seasonsData.find((s) => s.seasonNumber === Number(seasonKey));
        if (!sObj) return;
        sObj.reviews = sObj.reviews || { me: {}, partner: {} };
        sObj.reviews[reviewerKey] = sObj.reviews[reviewerKey] || {};
        target = sObj.reviews[reviewerKey];
      }
      Object.assign(target, patch);
      persistEntry(entry);
      emit("entry");
    },

    saveReviewNotes(entryId, reviewerKey, notes, seasonKey = "overall", immediate = false) {
      const entry = getEntryById(entryId);
      if (!entry) return;
      if (seasonKey === "overall") {
        entry.reviews = entry.reviews || { me: {}, partner: {} };
        entry.reviews[reviewerKey] = entry.reviews[reviewerKey] || {};
        entry.reviews[reviewerKey].notes = notes;
      } else {
        entry.seasonsData = entry.seasonsData || [];
        const sObj = entry.seasonsData.find((s) => s.seasonNumber === Number(seasonKey));
        if (!sObj) return;
        sObj.reviews = sObj.reviews || { me: {}, partner: {} };
        sObj.reviews[reviewerKey] = sObj.reviews[reviewerKey] || {};
        sObj.reviews[reviewerKey].notes = notes;
      }

      const prevEntry = noteTimers.get(entryId);
      if (prevEntry) clearTimeout(prevEntry.timer || prevEntry);

      if (immediate) {
        noteTimers.delete(entryId);
        persistEntry(entry);
      } else {
        const flush = (opts = { deferCloudSync: true }) => {
          noteTimers.delete(entryId);
          persistEntry(entry, opts);
        };
        const timer = setTimeout(() => flush({ deferCloudSync: true }), 600);
        noteTimers.set(entryId, { timer, entryId, flush });
      }
    },

    addWatchDate(entryId, reviewerKey, dateStr, seasonKey = "overall") {
      const cleanDate = String(dateStr || "").trim();
      if (!cleanDate) return;
      const entry = getEntryById(entryId);
      if (!entry) return;
      let target;
      if (seasonKey === "overall") {
        entry.reviews = entry.reviews || { me: {}, partner: {} };
        entry.reviews[reviewerKey] = entry.reviews[reviewerKey] || {};
        target = entry.reviews[reviewerKey];
      } else {
        entry.seasonsData = entry.seasonsData || [];
        const sObj = entry.seasonsData.find((s) => s.seasonNumber === Number(seasonKey));
        if (!sObj) return;
        sObj.reviews = sObj.reviews || { me: {}, partner: {} };
        sObj.reviews[reviewerKey] = sObj.reviews[reviewerKey] || {};
        target = sObj.reviews[reviewerKey];
      }
      const next = getWatchDates(target);
      if (!next.includes(cleanDate)) {
        next.push(cleanDate);
      }
      next.sort((a, b) => b.localeCompare(a));
      target.watchDates = next;
      target.dateWatched = next[0] || "";
      persistEntry(entry);
      emit("entry");
    },

    removeWatchDate(entryId, reviewerKey, dateStr, seasonKey = "overall") {
      const entry = getEntryById(entryId);
      if (!entry) return;
      let target;
      if (seasonKey === "overall") {
        entry.reviews = entry.reviews || { me: {}, partner: {} };
        entry.reviews[reviewerKey] = entry.reviews[reviewerKey] || {};
        target = entry.reviews[reviewerKey];
      } else {
        entry.seasonsData = entry.seasonsData || [];
        const sObj = entry.seasonsData.find((s) => s.seasonNumber === Number(seasonKey));
        if (!sObj) return;
        sObj.reviews = sObj.reviews || { me: {}, partner: {} };
        sObj.reviews[reviewerKey] = sObj.reviews[reviewerKey] || {};
        target = sObj.reviews[reviewerKey];
      }
      const next = getWatchDates(target).filter((d) => d !== dateStr);
      target.watchDates = next;
      target.dateWatched = next[0] || "";
      persistEntry(entry);
      emit("entry");
    },

    addSeason(entryId) {
      const entry = getEntryById(entryId);
      if (!entry || entry.type !== "tv") return null;
      entry.seasonsData = entry.seasonsData || [];
      const nextNum =
        entry.seasonsData.reduce((max, s) => Math.max(max, s.seasonNumber), 0) + 1;
      entry.seasonsData.push({
        seasonNumber: nextNum,
        label: `Season ${nextNum}`,
        episodes: null,
        year: null,
        reviews: {
          me: { colorId: null, stars: null, dateWatched: "", notes: "" },
          partner: { colorId: null, stars: null, dateWatched: "", notes: "" },
        },
      });
      entry.seasons = Math.max(entry.seasons || 0, nextNum);
      state.activeDetailSeason = nextNum;
      persistEntry(entry);
      emit("entry");
      return nextNum;
    },

    addExtraColumn(entryId, key, value) {
      const entry = getEntryById(entryId);
      if (!entry || !key.trim()) return;
      entry.extraColumns = entry.extraColumns || {};
      entry.extraColumns[key.trim()] = value.trim();
      persistEntry(entry);
      emit("entry");
    },

    async deleteExtraColumn(entryId, key) {
      const entry = getEntryById(entryId);
      if (!entry || !entry.extraColumns) return;
      delete entry.extraColumns[key];
      await persistEntry(entry);
      emit("entry");
    },

    async addMemory(entryId, memory) {
      const entry = getEntryById(entryId);
      if (!entry) return null;
      entry.memories = entry.memories || [];

      const memId = "mem-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6);
      const createdAt = Date.now();
      const blob =
        memory.blob ||
        (memory.src && MV.db ? MV.db.dataUrlToBlob(memory.src) : null);

      const record = {
        id: memId,
        entryId,
        caption: memory.caption || "Untitled memory",
        date: memory.date || new Date().toISOString().slice(0, 10),
        createdAt,
        updatedAt: createdAt,
        blob,
      };

      const displaySrc = blob
        ? getMemoryDisplayUrl(record)
        : memory.src || "";

      const uiMemory = {
        id: memId,
        entryId,
        caption: record.caption,
        date: record.date,
        createdAt,
        updatedAt: createdAt,
        src: displaySrc,
      };

      entry.memories.unshift(uiMemory);
      entry.memoriesLoaded = true;
      entry.memoryCount = entry.memories.length;

      if (canUseIdb()) {
        try {
          await MV.db.putMemory(record);
        } catch (err) {
          reportDbError("memory", err);
        }
      } else {
        memoryFallbackRecords.set(memId, { ...record, src: displaySrc });
      }
      await persistEntry(entry);
      emit("entry");
      return uiMemory;
    },

    updateMemoryCaption(entryId, memoryId, caption, immediate = false) {
      const entry = getEntryById(entryId);
      if (!entry || !entry.memories) return;
      const mem = entry.memories.find((m) => m.id === memoryId);
      if (!mem) return;
      mem.caption = caption;

      const prevEntry = captionTimers.get(memoryId);
      if (prevEntry) clearTimeout(prevEntry.timer || prevEntry);

      const flush = async (opts = { deferCloudSync: true }) => {
        captionTimers.delete(memoryId);
        const now = Date.now();
        mem.updatedAt = now;
        if (canUseIdb()) {
          try {
            const existing = await MV.db.getMemoriesForEntry(entryId);
            const rec = existing.find((r) => r.id === memoryId);
            if (rec) {
              rec.caption = caption;
              rec.updatedAt = now;
              await MV.db.putMemory(rec);
            }
          } catch (err) {
            reportDbError("memory caption", err);
          }
        } else {
          const rec = memoryFallbackRecords.get(memoryId);
          if (rec) {
            rec.caption = caption;
            rec.updatedAt = now;
          }
        }
        if (state.ready && MV.cloudSync && !opts.deferCloudSync) {
          MV.cloudSync.schedulePush();
        }
      };

      if (immediate) {
        flush({ deferCloudSync: false });
      } else {
        const timer = setTimeout(() => flush({ deferCloudSync: true }), 600);
        captionTimers.set(memoryId, { timer, flush });
      }
    },

    async deleteMemory(entryId, memoryId) {
      const entry = getEntryById(entryId);
      if (!entry) return;
      entry.memories = (entry.memories || []).filter((m) => m.id !== memoryId);
      entry.memoryCount = entry.memories.length;
      revokeMemoryUrl(memoryId);

      state.deletedMemories = state.deletedMemories || {};
      state.deletedMemories[memoryId] = Date.now();
      if (canUseIdb()) {
        try {
          await MV.db.deleteMemory(memoryId);
          await MV.db.setSetting("deletedMemories", deepClone(state.deletedMemories));
        } catch (err) {
          reportDbError("memory deletion", err);
        }
      } else {
        memoryFallbackRecords.delete(memoryId);
      }
      await persistEntry(entry);
      emit("entry");
    },

    async updateEntry(entryId, patch) {
      const entry = getEntryById(entryId);
      if (!entry) return null;

      if (patch.title !== undefined) entry.title = String(patch.title).trim();
      if (patch.type !== undefined) entry.type = patch.type;
      if (patch.language !== undefined) entry.language = String(patch.language || "").trim() || "English";
      if (patch.status !== undefined) entry.status = patch.status;
      if (patch.releaseYear !== undefined) {
        entry.releaseYear = patch.releaseYear !== "" && patch.releaseYear != null ? Number(patch.releaseYear) : null;
      }
      if (patch.runtimeMinutes !== undefined) {
        entry.runtimeMinutes =
          patch.runtimeMinutes !== "" && patch.runtimeMinutes != null ? Number(patch.runtimeMinutes) : null;
      }
      if (patch.seasons !== undefined) {
        entry.seasons =
          entry.type === "tv" && patch.seasons !== "" && patch.seasons != null
            ? Number(patch.seasons)
            : entry.type === "tv"
            ? entry.seasons || 1
            : null;
      }
      if (patch.episodes !== undefined) {
        entry.episodes =
          entry.type === "tv" && patch.episodes !== "" && patch.episodes != null
            ? Number(patch.episodes)
            : null;
      }
      if (patch.director !== undefined) entry.director = String(patch.director).trim();
      if (patch.genres !== undefined) entry.genres = Array.isArray(patch.genres) ? patch.genres : [];
      if (patch.cast !== undefined) entry.cast = Array.isArray(patch.cast) ? patch.cast : [];
      if (patch.synopsis !== undefined) entry.synopsis = String(patch.synopsis).trim();
      if (patch.budget !== undefined) {
        entry.budget = patch.budget !== "" && patch.budget != null ? Number(patch.budget) : null;
      }
      if (patch.revenue !== undefined) {
        entry.revenue = patch.revenue !== "" && patch.revenue != null ? Number(patch.revenue) : null;
      }
      if (patch.externalIds !== undefined) {
        entry.externalIds = {
          ...(entry.externalIds || {}),
          ...patch.externalIds,
        };
      }
      if (patch.externalRatings !== undefined) {
        entry.externalRatings = {
          tmdb:
            patch.externalRatings.tmdb !== "" && patch.externalRatings.tmdb != null
              ? Number(patch.externalRatings.tmdb)
              : null,
          imdb:
            patch.externalRatings.imdb !== "" && patch.externalRatings.imdb != null
              ? Number(patch.externalRatings.imdb)
              : null,
        };
      }

      if (entry.type === "tv") {
        ensureSeasonsArray(entry, entry.seasons || 1);
      }

      if (patch.posterUrl) {
        entry.posterUrl = patch.posterUrl;
      } else if (!entry.posterUrl || entry.posterUrl.startsWith("data:image/svg+xml")) {
        entry.posterUrl = MV.createPosterSvg({
          title: entry.title,
          year: entry.releaseYear,
          director: entry.director,
          type: entry.type,
          palette: entry.palette,
          motif: entry.motif,
        });
      }

      if (patch.backdropUrl) {
        entry.backdropUrl = patch.backdropUrl;
      } else if (!entry.backdropUrl) {
        entry.backdropUrl = MV.createBackdropSvg(entry.palette);
      }

      await persistEntry(entry);
      emit("entry");
      return entry;
    },

    async deleteEntry(entryId) {
      const idx = state.entries.findIndex((e) => e.id === entryId);
      if (idx === -1) return false;
      state.entries.splice(idx, 1);
      revokeEntryMemoryUrls(entryId);

      const pendingTimer = noteTimers.get(entryId);
      if (pendingTimer) {
        clearTimeout(pendingTimer.timer || pendingTimer);
        noteTimers.delete(entryId);
      }

      if (state.activeDetailId === entryId) {
        state.activeDetailId = null;
      }
      if (state.lightbox.entryId === entryId) {
        state.lightbox = { entryId: null, index: 0 };
      }

      if (pruneFavoritesEntryIds(new Set(state.entries.map((e) => e.id)))) {
        persistSetting("favorites", deepClone(state.favorites));
      }

      state.deletedEntries = state.deletedEntries || {};
      state.deletedEntries[entryId] = Date.now();
      if (canUseIdb()) {
        try {
          await MV.db.deleteEntry(entryId);
          await MV.db.deleteMemoriesForEntry(entryId);
          await MV.db.setSetting("deletedEntries", deepClone(state.deletedEntries));
        } catch (err) {
          reportDbError("entry deletion", err);
        }
      } else {
        for (const [memId, rec] of memoryFallbackRecords.entries()) {
          if (rec.entryId === entryId) memoryFallbackRecords.delete(memId);
        }
      }

      if (state.ready && MV.vaultSync) {
        MV.vaultSync.markDirty();
      }
      if (state.ready && MV.cloudSync) {
        MV.cloudSync.schedulePush();
      }
      emit("entry");
      return true;
    },

    addEntry(payload) {
      const id = "entry-" + Date.now();
      const palettes = [
        ["#1e3346", "#0b1118", "#4fadea"],
        ["#3e223d", "#140a14", "#f472b6"],
        ["#243b29", "#0b140d", "#9fce62"],
        ["#4a2c16", "#160d07", "#e5b84b"],
      ];
      const motifs = ["rings", "horizon", "diagonal", "grid", "triangle"];
      const palette = payload.palette || palettes[state.entries.length % palettes.length];
      const motif = payload.motif || motifs[state.entries.length % motifs.length];
      const now = Date.now();

      const newEntry = {
        id,
        title: payload.title.trim(),
        type: payload.type || "movie",
        language: String(payload.language || "").trim() || "English",
        status: payload.status || "watched",
        releaseYear: payload.releaseYear ? Number(payload.releaseYear) : null,
        runtimeMinutes: payload.runtimeMinutes ? Number(payload.runtimeMinutes) : null,
        seasons: payload.type === "tv" ? Number(payload.seasons || 1) : null,
        episodes: payload.type === "tv" ? Number(payload.episodes || 0) || null : null,
        genres: payload.genres || [],
        director: payload.director || "",
        cast: payload.cast || [],
        synopsis: payload.synopsis || "",
        budget: payload.budget ? Number(payload.budget) : null,
        revenue: payload.revenue ? Number(payload.revenue) : null,
        externalIds: payload.externalIds || null,
        externalRatings: payload.externalRatings || { tmdb: null, imdb: null },
        reviews: {
          me: {
            colorId: payload.meColorId || null,
            stars: payload.meStars ? Number(payload.meStars) : null,
            dateWatched: payload.meDateWatched || "",
            watchDates: payload.meDateWatched ? [payload.meDateWatched] : [],
            notes: payload.meNotes || "",
          },
          partner: {
            colorId: payload.partnerColorId || null,
            stars: payload.partnerStars ? Number(payload.partnerStars) : null,
            dateWatched: payload.partnerDateWatched || "",
            watchDates: payload.partnerDateWatched ? [payload.partnerDateWatched] : [],
            notes: payload.partnerNotes || "",
          },
        },
        seasonsData:
          payload.type === "tv"
            ? Array.from({ length: Math.max(1, Number(payload.seasons || 1)) }, (_, idx) => ({
                seasonNumber: idx + 1,
                label: `Season ${idx + 1}`,
                episodes: null,
                year: null,
                reviews: {
                  me: { colorId: null, stars: null, dateWatched: "", watchDates: [], notes: "" },
                  partner: { colorId: null, stars: null, dateWatched: "", watchDates: [], notes: "" },
                },
              }))
            : undefined,
        extraColumns: payload.extraColumns || {},
        memories: [],
        memoriesLoaded: true,
        memoryCount: 0,
        createdAt: now,
        updatedAt: now,
        palette,
        motif,
        posterUrl:
          payload.posterUrl ||
          MV.createPosterSvg({
            title: payload.title.trim(),
            year: payload.releaseYear,
            director: payload.director,
            type: payload.type,
            palette,
            motif,
          }),
        backdropUrl: payload.backdropUrl || MV.createBackdropSvg(palette),
      };

      normalizeSpreadsheetColumns(newEntry);
      state.entries.unshift(newEntry);
      persistEntry(newEntry);
      emit("entry");
      return newEntry;
    },

    openLightbox(entryId, index = 0) {
      state.lightbox = { entryId, index };
      emit("lightbox");
    },
    closeLightbox() {
      state.lightbox = { entryId: null, index: 0 };
      emit("lightbox");
    },

    async importSpreadsheetEntries(incomingEntries, mode = "merge") {
      const list = Array.isArray(incomingEntries) ? incomingEntries : [];
      list.forEach((e) => normalizeSpreadsheetColumns(e));
      const norm = (t) =>
        MV.fuzzy
          ? MV.fuzzy.normalize(t)
          : String(t || "").toLowerCase().replace(/[^a-z0-9]+/g, "");

      if (mode === "replace") {
        revokeAllMemoryUrls();
        if (canUseIdb()) {
          await MV.db.clearEntries();
          await MV.db.clearMemories();
          await MV.db.putEntries(list.map((e) => stripForStorage(e)));
          await MV.db.setSetting("initialized", true);
        } else {
          memoryFallbackRecords.clear();
        }
        state.entries = list.map((e) => ({
          ...ensureArtwork(e),
          memories: [],
          memoriesLoaded: true,
          memoryCount: 0,
        }));
      } else {
        const byNormTitle = new Map(state.entries.map((e) => [norm(e.title), e]));
        const toSave = [];

        list.forEach((imp) => {
          const key = norm(imp.title);
          const existing = byNormTitle.get(key);
          if (existing) {
            // Merge without wiping existing memories or written reviews
            existing.extraColumns = {
              ...(existing.extraColumns || {}),
              ...(imp.extraColumns || {}),
            };
            normalizeSpreadsheetColumns(existing);
            if (!existing.reviews?.me?.colorId && imp.reviews?.me?.colorId) {
              existing.reviews.me.colorId = imp.reviews.me.colorId;
            }
            if (!existing.reviews?.partner?.colorId && imp.reviews?.partner?.colorId) {
              existing.reviews.partner.colorId = imp.reviews.partner.colorId;
            }
            if (!existing.director && imp.director) existing.director = imp.director;
            if (!(existing.cast && existing.cast.length) && imp.cast?.length) existing.cast = imp.cast;
            if (!(existing.genres && existing.genres.length) && imp.genres?.length) existing.genres = imp.genres;
            if (!existing.releaseYear && imp.releaseYear) existing.releaseYear = imp.releaseYear;
            toSave.push(existing);
          } else {
            const added = {
              ...ensureArtwork(imp),
              memories: [],
              memoriesLoaded: true,
              memoryCount: 0,
            };
            state.entries.push(added);
            byNormTitle.set(key, added);
            toSave.push(added);
          }
        });

        if (canUseIdb() && toSave.length > 0) {
          await MV.db.putEntries(toSave.map((e) => stripForStorage(e)));
          await MV.db.setSetting("initialized", true);
        }
      }

      if (state.ready && MV.vaultSync) {
        MV.vaultSync.markDirty();
      }
      state.activeDetailId = null;
      emit("init");
      return { imported: list.length, total: state.entries.length, mode };
    },

    getRemainingDemoCount() {
      return state.entries.filter((e) => DEMO_ENTRIES_BY_ID.has(e.id)).length;
    },

    async removeAllDemoEntries() {
      const toRemove = state.entries.filter((e) => DEMO_ENTRIES_BY_ID.has(e.id));
      for (const entry of toRemove) {
        revokeEntryMemoryUrls(entry.id);
        if (canUseIdb()) {
          await MV.db.deleteEntry(entry.id);
          await MV.db.deleteMemoriesForEntry(entry.id);
        } else {
          for (const [memId, rec] of memoryFallbackRecords.entries()) {
            if (rec.entryId === entry.id) memoryFallbackRecords.delete(memId);
          }
        }
      }
      state.entries = state.entries.filter((e) => !DEMO_ENTRIES_BY_ID.has(e.id));
      if (canUseIdb()) {
        await MV.db.setSetting("demoCleaned", true);
      }
      if (state.activeDetailId && DEMO_ENTRIES_BY_ID.has(state.activeDetailId)) {
        state.activeDetailId = null;
      }
      if (state.ready && MV.vaultSync) {
        MV.vaultSync.markDirty();
      }
      emit("init");
      return { removed: toRemove.length };
    },

    async clearAllEntries() {
      const prevCount = state.entries.length;
      revokeAllMemoryUrls();
      if (canUseIdb()) {
        await MV.db.clearEntries();
        await MV.db.clearMemories();
      } else {
        memoryFallbackRecords.clear();
      }
      state.entries = [];
      state.activeDetailId = null;
      if (pruneFavoritesEntryIds(new Set())) {
        persistSetting("favorites", deepClone(state.favorites));
      }
      if (state.ready && MV.vaultSync) {
        MV.vaultSync.markDirty();
      }
      emit("init");
      return { removed: prevCount };
    },

    flushPendingSaves() {
      let flushedAny = false;
      for (const [entryId, pending] of Array.from(noteTimers.entries())) {
        clearTimeout(pending?.timer || pending);
        noteTimers.delete(entryId);
        flushedAny = true;
        if (typeof pending?.flush === "function") {
          pending.flush({ deferCloudSync: true });
        } else {
          const entry = getEntryById(entryId);
          if (entry) persistEntry(entry, { deferCloudSync: true });
        }
      }
      for (const [memoryId, pending] of Array.from(captionTimers.entries())) {
        clearTimeout(pending?.timer || pending);
        captionTimers.delete(memoryId);
        flushedAny = true;
        if (typeof pending?.flush === "function") {
          pending.flush({ deferCloudSync: true });
        }
      }
      if (flushedAny && state.ready && MV.cloudSync) {
        MV.cloudSync.schedulePush();
      }
    },

    async applyCloudState({
      entries,
      memories,
      settings,
      settingsUpdatedAt,
      deletedEntries,
      deletedMemories,
    }) {
      // Apply remote-merged state directly to IndexedDB + memory WITHOUT calling schedulePush()
      const cleanEntries = (entries || []).map((e) => {
        const copy = deepClone(e);
        delete copy.memories;
        delete copy.memoriesLoaded;
        normalizeSpreadsheetColumns(copy);
        return copy;
      });
      const incomingMems = Array.isArray(memories) ? memories : [];

      // Preserve any live in-progress review notes (pending timer or focused textarea)
      const preserveNotesInto = (targetEntry, liveEntry, revKey, seasonKey, liveVal) => {
        if (!targetEntry || !revKey) return;
        const applyVal = (val) => {
          if (seasonKey === "overall" || seasonKey == null) {
            targetEntry.reviews = targetEntry.reviews || { me: {}, partner: {} };
            targetEntry.reviews[revKey] = targetEntry.reviews[revKey] || {};
            targetEntry.reviews[revKey].notes = val;
          } else {
            targetEntry.seasonsData = targetEntry.seasonsData || [];
            const sObj = targetEntry.seasonsData.find((s) => s.seasonNumber === Number(seasonKey));
            if (sObj) {
              sObj.reviews = sObj.reviews || { me: {}, partner: {} };
              sObj.reviews[revKey] = sObj.reviews[revKey] || {};
              sObj.reviews[revKey].notes = val;
            }
          }
        };
        if (typeof liveVal === "string") {
          applyVal(liveVal);
          return;
        }
        if (liveEntry) {
          if (seasonKey === "overall" || seasonKey == null) {
            const n = liveEntry.reviews?.[revKey]?.notes;
            if (typeof n === "string") applyVal(n);
          } else {
            const liveS = (liveEntry.seasonsData || []).find((s) => s.seasonNumber === Number(seasonKey));
            const n = liveS?.reviews?.[revKey]?.notes;
            if (typeof n === "string") applyVal(n);
          }
        }
      };

      for (const pendingId of noteTimers.keys()) {
        const liveEntry = getEntryById(pendingId);
        const target = cleanEntries.find((e) => e.id === pendingId);
        if (liveEntry && target) {
          preserveNotesInto(target, liveEntry, "me", "overall");
          preserveNotesInto(target, liveEntry, "partner", "overall");
          (liveEntry.seasonsData || []).forEach((s) => {
            preserveNotesInto(target, liveEntry, "me", s.seasonNumber);
            preserveNotesInto(target, liveEntry, "partner", s.seasonNumber);
          });
        }
      }

      if (typeof document !== "undefined" && state.activeDetailId) {
        const activeEl = document.activeElement;
        const panelEl = document.getElementById("detail-modal-content");
        if (
          activeEl &&
          panelEl &&
          panelEl.contains &&
          panelEl.contains(activeEl) &&
          activeEl.dataset &&
          activeEl.dataset.revNotes
        ) {
          const target = cleanEntries.find((e) => e.id === state.activeDetailId);
          if (target) {
            preserveNotesInto(
              target,
              null,
              activeEl.dataset.revNotes,
              state.activeDetailSeason,
              activeEl.value
            );
          }
        }
      }

      if (deletedEntries && typeof deletedEntries === "object") {
        state.deletedEntries = deepClone(deletedEntries);
      }
      if (deletedMemories && typeof deletedMemories === "object") {
        state.deletedMemories = deepClone(deletedMemories);
      }
      if (settings && typeof settings === "object") {
        if (settings.reviewers) {
          state.reviewers = { ...deepClone(MV.DEFAULT_REVIEWERS), ...deepClone(settings.reviewers) };
        }
        if (Array.isArray(settings.colorScale) && settings.colorScale.length > 0) {
          state.colorScale = deepClone(settings.colorScale);
        }
        if (typeof settings.template === "string" && settings.template) {
          state.template = settings.template;
        }
        if (typeof settings.logo === "string" && settings.logo) {
          state.logo = settings.logo;
        }
        if (settings.favorites && typeof settings.favorites === "object") {
          state.favorites = normalizeFavorites(settings.favorites);
        }
        if (typeof settings.bannerDismissed === "boolean") {
          state.bannerDismissed = settings.bannerDismissed;
        }
      }
      if (typeof settingsUpdatedAt === "number") {
        state.settingsUpdatedAt = settingsUpdatedAt;
      }

      // Compute exact memory counts from final memory list
      const countMap = new Map();
      incomingMems.forEach((m) => {
        countMap.set(m.entryId, (countMap.get(m.entryId) || 0) + 1);
      });
      cleanEntries.forEach((e) => {
        e.memoryCount = countMap.get(e.id) || 0;
      });

      if (canUseIdb()) {
        await MV.db.clearEntries();
        await MV.db.clearMemories();
        if (cleanEntries.length) await MV.db.putEntries(cleanEntries);
        if (incomingMems.length) {
          await MV.db.putMemories(
            incomingMems.map((m) => ({
              id: m.id,
              entryId: m.entryId,
              caption: m.caption || "Untitled memory",
              date: m.date || "",
              createdAt: m.createdAt || Date.now(),
              updatedAt: m.updatedAt || m.createdAt || Date.now(),
              blob: m.blob || null,
            }))
          );
        }
        await MV.db.setSetting("reviewers", deepClone(state.reviewers));
        await MV.db.setSetting("colorScale", deepClone(state.colorScale));
        await MV.db.setSetting("template", state.template);
        await MV.db.setSetting("logo", state.logo);
        await MV.db.setSetting("favorites", deepClone(state.favorites));
        await MV.db.setSetting("bannerDismissed", Boolean(state.bannerDismissed));
        await MV.db.setSetting("settingsUpdatedAt", state.settingsUpdatedAt);
        await MV.db.setSetting("deletedEntries", deepClone(state.deletedEntries));
        await MV.db.setSetting("deletedMemories", deepClone(state.deletedMemories));
        await MV.db.setSetting("initialized", true);
      } else {
        memoryFallbackRecords.clear();
        incomingMems.forEach((m) => {
          memoryFallbackRecords.set(m.id, { ...m, src: m.src || "" });
        });
      }

      revokeAllMemoryUrls();
      state.entries = cleanEntries.map((e) => ({
        ...ensureArtwork(e),
        memories: canUseIdb()
          ? []
          : incomingMems
              .filter((m) => m.entryId === e.id)
              .map((m) => ({
                id: m.id,
                entryId: m.entryId,
                caption: m.caption || "Untitled memory",
                date: m.date || "",
                createdAt: m.createdAt || 0,
                updatedAt: m.updatedAt || m.createdAt || 0,
                src: m.blob ? getMemoryDisplayUrl(m) : m.src || "",
              })),
        memoriesLoaded: !canUseIdb(),
      }));

      if (state.activeDetailId && !getEntryById(state.activeDetailId)) {
        state.activeDetailId = null;
      }
      if (state.lightbox.entryId && !getEntryById(state.lightbox.entryId)) {
        state.lightbox = { entryId: null, index: 0 };
      }

      emit("init");
      if (state.activeDetailId && canUseIdb()) {
        loadMemoriesForEntry(state.activeDetailId);
      }
    },
  };
})(window);
