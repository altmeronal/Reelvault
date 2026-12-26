/* ==========================================================================
   Movie & TV Vault — "What Should We Watch Tonight?" Smart Discovery & Picker
   Choose Genre, Language, Type, Era, Runtime, Taste Profile & Vibe/Mood to
   get taste-matched picks from the entire movie/TV database OR your vault.
   ========================================================================== */

(function (global) {
  const MV = (global.MovieVault = global.MovieVault || {});

  const STANDARD_GENRES = [
    "Action",
    "Adventure",
    "Animation",
    "Comedy",
    "Crime",
    "Documentary",
    "Drama",
    "Family",
    "Fantasy",
    "History",
    "Horror",
    "Music",
    "Mystery",
    "Romance",
    "Sci-Fi",
    "Thriller",
    "War",
    "Western",
  ];

  const STANDARD_LANGUAGES = [
    "English",
    "Hindi",
    "Korean",
    "Japanese",
    "Tamil",
    "Telugu",
    "Malayalam",
    "Spanish",
    "French",
    "German",
    "Italian",
    "Other",
  ];

  const MOOD_CHIPS = [
    "Date Night",
    "Feel-Good",
    "Mind-Bending",
    "Edge of Seat",
    "Cozy",
    "Epic",
  ];

  const pickerState = {
    mode: "discover", // "discover" | "watchlist" | "all"
    lens: "both", // "both" | "me" | "partner"
    type: "all",
    genre: "all",
    language: "all",
    era: "all",
    maxRuntime: "all",
    keyword: "",
    results: [],
    pickedIndex: 0,
    seenKeys: [],
    loading: false,
    sourceLabel: "",
    error: "",
    requestSeq: 0,
  };

  const posterCache = new Map(); // normTitle -> posterUrl

  function esc(str) {
    return MV.uiLibrary.esc(str);
  }

  function itemKey(item) {
    if (!item) return "";
    if (item.id) return `id:${item.id}`;
    return `${item.type || "movie"}:${MV.recommender.normTitle(item.title)}`;
  }

  function formatDuration(item) {
    if (item.type === "tv") {
      const parts = [];
      if (item.seasons) parts.push(`${item.seasons}S`);
      if (item.runtimeMinutes) parts.push(`~${item.runtimeMinutes}m/ep`);
      return parts.join(" \u00B7 ") || "TV Series";
    }
    if (!item.runtimeMinutes) return "Film";
    const h = Math.floor(item.runtimeMinutes / 60);
    const m = item.runtimeMinutes % 60;
    return h > 0 ? `${h}h ${m}m` : `${m}m`;
  }

  function getPosterSrc(item) {
    if (!item) return "";
    if (item.posterUrl) return item.posterUrl;
    const cached = posterCache.get(MV.recommender.normTitle(item.title));
    if (cached) return cached;
    return MV.store.getFallbackPoster(item);
  }

  function getAllGenreOptions() {
    const set = new Set([...STANDARD_GENRES, ...(MV.store.getAllGenres() || [])]);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }

  function getAllLanguageOptions() {
    const set = new Set(STANDARD_LANGUAGES);
    (MV.store.getAllLanguages() || []).forEach((l) => {
      if (l && l !== "Other") set.add(l);
    });
    const list = Array.from(set).filter((l) => l !== "Other");
    list.sort((a, b) => {
      const aPri = a === "English" ? 0 : a === "Hindi" ? 1 : 2;
      const bPri = b === "English" ? 0 : b === "Hindi" ? 1 : 2;
      if (aPri !== bPri) return aPri - bPri;
      return a.localeCompare(b);
    });
    list.push("Other");
    return list;
  }

  function pickNextIndex(items, preferRandom = false) {
    if (!items.length) {
      pickerState.pickedIndex = 0;
      return 0;
    }
    if (!preferRandom) {
      pickerState.pickedIndex = 0;
      pickerState.seenKeys = [itemKey(items[0])];
      return 0;
    }
    const pool = preferRandom ? items : [];
    const currentKey = itemKey(items[pickerState.pickedIndex]);
    let available = pool
      .map((item, idx) => ({ item, idx, key: itemKey(item) }))
      .filter((x) => !pickerState.seenKeys.includes(x.key));
    if (!available.length) {
      pickerState.seenKeys = [];
      available = pool
        .map((item, idx) => ({ item, idx, key: itemKey(item) }))
        .filter((x) => x.key !== currentKey);
      if (!available.length) available = [{ item: items[0], idx: 0, key: itemKey(items[0]) }];
    }
    const chosen = available[Math.floor(Math.random() * available.length)];
    pickerState.pickedIndex = chosen.idx;
    pickerState.seenKeys.push(chosen.key);
    return chosen.idx;
  }

  function maybeFetchFeaturedPoster(item, reqId) {
    if (!item || item.posterUrl || !MV.api || typeof MV.api.fetchFreeMetadata !== "function") return;
    const norm = MV.recommender.normTitle(item.title);
    if (!norm || posterCache.has(norm)) return;
    MV.api
      .fetchFreeMetadata(item)
      .then((meta) => {
        if (meta && meta.posterUrl) {
          posterCache.set(norm, meta.posterUrl);
          item.posterUrl = meta.posterUrl;
          if (reqId !== pickerState.requestSeq) return;
          const backdrop = document.getElementById("picker-modal");
          const img = document.querySelector("#picker-modal-content .picker-poster");
          if (backdrop && !backdrop.hidden && img && itemKey(pickerState.results[pickerState.pickedIndex]) === itemKey(item)) {
            img.src = meta.posterUrl;
          }
        }
      })
      .catch(() => {});
  }

  function addDiscoveredToVault(item, status = "watchlist") {
    const existing = MV.uiExplore && typeof MV.uiExplore.findVaultMatch === "function"
      ? MV.uiExplore.findVaultMatch(item)
      : null;
    if (existing) {
      if (status === "watching") {
        MV.store.updateEntryStatus(existing.id, "watching");
      }
      return existing;
    }
    const created = MV.store.addEntry({
      title: item.title,
      type: item.type || "movie",
      language: item.language || "English",
      status,
      releaseYear: item.releaseYear || null,
      runtimeMinutes: item.runtimeMinutes || null,
      seasons: item.seasons || null,
      episodes: item.episodes || null,
      director: item.director || "",
      genres: item.genres || [],
      cast: item.cast || [],
      synopsis: item.synopsis || "",
      budget: item.budget || null,
      revenue: item.revenue || null,
      posterUrl: item.posterUrl || posterCache.get(MV.recommender.normTitle(item.title)) || null,
      backdropUrl: item.backdropUrl || null,
      externalIds: item.externalIds || null,
      externalRatings: item.externalRatings || { tmdb: null, imdb: null },
      palette: item.palette,
      motif: item.motif,
      meColorId: "gray",
      partnerColorId: "gray",
    });
    return created;
  }

  async function refreshResults({ autoFetchLive = true } = {}) {
    const reqId = ++pickerState.requestSeq;
    pickerState.error = "";
    pickerState.seenKeys = [];

    if (pickerState.mode !== "discover") {
      pickerState.loading = false;
      const pool = pickerState.mode === "watchlist" ? "watchlist" : "all";
      const candidates = MV.store.getPickerCandidates({
        pool,
        type: pickerState.type,
        genre: pickerState.genre,
        language: pickerState.language,
        era: pickerState.era,
        maxRuntime: pickerState.maxRuntime,
        keyword: pickerState.keyword,
      });
      // In "all" vault mode, still sort nicely if randomized or show random pick
      pickerState.results = candidates;
      pickerState.sourceLabel =
        pickerState.mode === "watchlist" ? "From Your Watchlist" : "From Entire Vault";
      pickNextIndex(candidates, true);
      renderPicker();
      return;
    }

    // Discover Mode: instant offline taste-matched results first, then live whole-database merge
    const instant = await MV.recommender.getTonightRecommendations(
      MV.store.state.entries,
      MV.store.state.apiKeys,
      {
        lens: pickerState.lens,
        type: pickerState.type,
        genre: pickerState.genre,
        language: pickerState.language,
        era: pickerState.era,
        maxRuntime: pickerState.maxRuntime,
        keyword: pickerState.keyword,
        includeLive: false,
      }
    );
    if (reqId !== pickerState.requestSeq) return;
    pickerState.results = instant.items;
    pickerState.sourceLabel = instant.sourceLabel;
    pickerState.pickedIndex = 0;
    pickerState.seenKeys = instant.items[0] ? [itemKey(instant.items[0])] : [];
    pickerState.loading = autoFetchLive;
    renderPicker();

    if (!autoFetchLive) return;

    try {
      const live = await MV.recommender.getTonightRecommendations(
        MV.store.state.entries,
        MV.store.state.apiKeys,
        {
          lens: pickerState.lens,
          type: pickerState.type,
          genre: pickerState.genre,
          language: pickerState.language,
          era: pickerState.era,
          maxRuntime: pickerState.maxRuntime,
          keyword: pickerState.keyword,
          includeLive: true,
        }
      );
      if (reqId !== pickerState.requestSeq) return;
      pickerState.results = live.items;
      pickerState.sourceLabel = live.sourceLabel;
      pickerState.pickedIndex = 0;
      pickerState.seenKeys = live.items[0] ? [itemKey(live.items[0])] : [];
    } catch {
      if (reqId !== pickerState.requestSeq) return;
      pickerState.error = "Live database lookup unavailable — showing curated taste-matched picks.";
    } finally {
      if (reqId === pickerState.requestSeq) {
        pickerState.loading = false;
        renderPicker();
      }
    }
  }

  function renderPicker() {
    const backdrop = document.getElementById("picker-modal");
    const panel = document.getElementById("picker-modal-content");
    if (!backdrop || !panel) return;

    const { reviewers } = MV.store.state;
    const genres = getAllGenreOptions();
    const languages = getAllLanguageOptions();
    const items = pickerState.results || [];
    const safeIdx = items.length ? Math.min(pickerState.pickedIndex, items.length - 1) : 0;
    pickerState.pickedIndex = safeIdx;
    const picked = items[safeIdx] || null;
    const isDiscover = pickerState.mode === "discover";

    const genreOptions =
      `<option value="all"${pickerState.genre === "all" ? " selected" : ""}>Any Genre</option>` +
      genres
        .map(
          (g) =>
            `<option value="${esc(g)}"${pickerState.genre === g ? " selected" : ""}>${esc(g)}</option>`
        )
        .join("");

    const langOptions =
      `<option value="all"${pickerState.language === "all" ? " selected" : ""}>Any Language</option>` +
      languages
        .map(
          (l) =>
            `<option value="${esc(l)}"${pickerState.language === l ? " selected" : ""}>${esc(
              l === "Other" ? "Other World Cinema" : l
            )}</option>`
        )
        .join("");

    const moodChipsHtml = MOOD_CHIPS.map((m) => {
      const active = pickerState.keyword.trim().toLowerCase() === m.toLowerCase();
      return `<button type="button" class="color-filter-chip${active ? " is-active" : ""}" data-picker-mood="${esc(m)}">${esc(m)}</button>`;
    }).join("");

    let resultHtml = "";
    if (!items.length && !pickerState.loading) {
      resultHtml = `
        <div class="picker-empty">
          No titles match those filters yet. Try switching to <strong>All Movies (Discover)</strong> or loosening your genre, language, era, or runtime filter.
        </div>
      `;
    } else if (picked) {
      const fallbackSvg = MV.store.getFallbackPoster(picked);
      const posterSrc = getPosterSrc(picked);
      const rating = picked.externalRatings?.imdb
        ? `IMDb ${Number(picked.externalRatings.imdb).toFixed(1)}`
        : picked.externalRatings?.tmdb
        ? `TMDB ${Number(picked.externalRatings.tmdb).toFixed(1)}`
        : "";
      const lang = MV.store.getEntryLanguage ? MV.store.getEntryLanguage(picked) : picked.language || "English";
      const statusCls =
        picked.status === "watched"
          ? " status-badge--watched"
          : picked.status === "watching"
          ? " status-badge--watching"
          : "";
      const vaultMatch = isDiscover && MV.uiExplore?.findVaultMatch ? MV.uiExplore.findVaultMatch(picked) : null;
      const reasonText = isDiscover
        ? (picked.reasons || [])[0] || "Matches your vault taste DNA"
        : "";

      resultHtml = `
        <div class="picker-result">
          <img class="picker-poster" src="${esc(posterSrc)}" data-fallback-src="${esc(fallbackSvg)}" alt="${esc(picked.title)} poster" />
          <div class="picker-body">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
              ${isDiscover && picked.matchPct ? `<span class="rec-match-badge">${picked.matchPct}% Match</span>` : ""}
              ${!isDiscover && picked.status ? `<span class="status-badge${statusCls}">${esc(picked.status)}</span>` : ""}
              <span class="typeahead-lang-badge">${esc(lang)}</span>
              <span class="tag-chip">${picked.type === "tv" ? "TV Series" : "Movie"}</span>
              ${picked.releaseYear ? `<span class="tag-chip">${picked.releaseYear}</span>` : ""}
              <span class="tag-chip">${esc(formatDuration(picked))}</span>
              ${rating ? `<span class="tag-chip">${esc(rating)}</span>` : ""}
            </div>
            <h3 class="picker-title">${esc(picked.title)}</h3>
            <div class="picker-meta">${esc(
              [picked.director, (picked.genres || []).slice(0, 3).join(", ")].filter(Boolean).join(" \u00B7 ")
            )}</div>
            ${reasonText ? `<div class="rec-reason">${esc(reasonText)}</div>` : ""}
            ${picked.synopsis ? `<p class="picker-synopsis">${esc(picked.synopsis)}</p>` : ""}
            <div class="picker-actions">
              <button type="button" class="btn btn-sm btn-primary" id="btn-picker-spin-again"${items.length > 1 ? "" : " disabled"}>Spin Another</button>
              ${
                isDiscover
                  ? `
                    ${
                      vaultMatch
                        ? `<button type="button" class="btn btn-sm" id="btn-picker-open">In Vault — Open</button>`
                        : `<button type="button" class="btn btn-sm" id="btn-picker-add-watchlist">+ Watchlist</button>`
                    }
                    <button type="button" class="btn btn-sm" id="btn-picker-start">Start Watching</button>
                    <button type="button" class="btn btn-sm btn-ghost" id="btn-picker-preview">Preview Details</button>
                  `
                  : `
                    ${
                      picked.status !== "watching"
                        ? `<button type="button" class="btn btn-sm" id="btn-picker-start">Start Watching</button>`
                        : ""
                    }
                    <button type="button" class="btn btn-sm btn-ghost" id="btn-picker-open">Open Details</button>
                  `
              }
            </div>
          </div>
        </div>
      `;
    }

    const moreItems = items
      .map((it, idx) => ({ it, idx }))
      .filter(({ idx }) => idx !== safeIdx)
      .slice(0, 8);

    const moreHtml = moreItems.length
      ? `
        <div class="picker-more-section">
          <div class="picker-more-head">
            <h4 class="section-title" style="font-size:var(--text-sm)">${
              isDiscover ? "More Taste-Matched Picks" : "Other Matching Titles"
            }</h4>
            <span class="result-count tabular-nums">${items.length} total</span>
          </div>
          <div class="picker-more-grid">
            ${moreItems
              .map(({ it, idx }) => {
                const thumb = getPosterSrc(it);
                const fb = MV.store.getFallbackPoster(it);
                const lang = MV.store.getEntryLanguage ? MV.store.getEntryLanguage(it) : it.language || "English";
                const sub = [it.releaseYear, lang, it.type === "tv" ? "TV" : "Film"].filter(Boolean).join(" \u00B7 ");
                const matchedVault = isDiscover && MV.uiExplore?.findVaultMatch ? MV.uiExplore.findVaultMatch(it) : null;
                return `
                  <div class="picker-more-card" data-picker-select="${idx}" role="button" tabindex="0">
                    <img class="picker-more-thumb" src="${esc(thumb)}" data-fallback-src="${esc(fb)}" alt="" loading="lazy" />
                    <div class="picker-more-info">
                      <div class="picker-more-title">${esc(it.title)}</div>
                      <div class="picker-more-sub">${esc(sub)}</div>
                      ${
                        isDiscover && it.matchPct
                          ? `<div class="picker-more-reason">${it.matchPct}% match${
                              it.reasons?.[0] ? " \u00B7 " + esc(it.reasons[0]) : ""
                            }</div>`
                          : ""
                      }
                    </div>
                    ${
                      isDiscover
                        ? `<button type="button" class="btn btn-sm${matchedVault ? " btn-ghost" : ""}" data-picker-quick-add="${idx}"${
                            matchedVault ? " disabled" : ""
                          }>${matchedVault ? "Saved" : "+ List"}</button>`
                        : ""
                    }
                  </div>
                `;
              })
              .join("")}
          </div>
        </div>
      `
      : "";

    panel.innerHTML = `
      <div class="modal-header">
        <h2 id="picker-modal-title" style="font-size:var(--text-lg)">What Should We Watch Tonight?</h2>
        <button type="button" class="btn btn-sm btn-ghost" id="picker-close">&times; Close</button>
      </div>
      <div class="modal-body">
        <!-- 3-Way Source Switcher -->
        <div class="segmented picker-mode-tabs" role="group" aria-label="Pick source">
          <button type="button" class="segmented-btn${pickerState.mode === "discover" ? " is-active" : ""}" data-picker-mode="discover">All Movies (Discover)</button>
          <button type="button" class="segmented-btn${pickerState.mode === "watchlist" ? " is-active" : ""}" data-picker-mode="watchlist">My Watchlist</button>
          <button type="button" class="segmented-btn${pickerState.mode === "all" ? " is-active" : ""}" data-picker-mode="all">Entire Vault</button>
        </div>

        <!-- Full Filter Grid -->
        <div class="picker-filters picker-filters--extended">
          <div class="form-field">
            <label for="picker-genre">Genre</label>
            <select id="picker-genre" class="select-control">${genreOptions}</select>
          </div>
          <div class="form-field">
            <label for="picker-language">Language</label>
            <select id="picker-language" class="select-control">${langOptions}</select>
          </div>
          <div class="form-field">
            <label for="picker-type">Type</label>
            <select id="picker-type" class="select-control">
              <option value="all"${pickerState.type === "all" ? " selected" : ""}>Movies &amp; TV</option>
              <option value="movie"${pickerState.type === "movie" ? " selected" : ""}>Movies Only</option>
              <option value="tv"${pickerState.type === "tv" ? " selected" : ""}>TV Shows Only</option>
            </select>
          </div>
          <div class="form-field">
            <label for="picker-era">Era / Decade</label>
            <select id="picker-era" class="select-control">
              <option value="all"${pickerState.era === "all" ? " selected" : ""}>Any Era</option>
              <option value="2020s"${pickerState.era === "2020s" ? " selected" : ""}>2020s</option>
              <option value="2010s"${pickerState.era === "2010s" ? " selected" : ""}>2010s</option>
              <option value="2000s"${pickerState.era === "2000s" ? " selected" : ""}>2000s</option>
              <option value="1990s"${pickerState.era === "1990s" ? " selected" : ""}>1990s</option>
              <option value="classic"${pickerState.era === "classic" ? " selected" : ""}>Classic (pre-1990)</option>
            </select>
          </div>
          <div class="form-field">
            <label for="picker-runtime">Max Runtime</label>
            <select id="picker-runtime" class="select-control">
              <option value="all"${pickerState.maxRuntime === "all" ? " selected" : ""}>Any Length</option>
              <option value="90"${pickerState.maxRuntime === "90" ? " selected" : ""}>Under 90 min</option>
              <option value="120"${pickerState.maxRuntime === "120" ? " selected" : ""}>Under 2 hours</option>
              <option value="150"${pickerState.maxRuntime === "150" ? " selected" : ""}>Under 2.5 hours</option>
              <option value="180"${pickerState.maxRuntime === "180" ? " selected" : ""}>Under 3 hours</option>
              <option value="45"${pickerState.maxRuntime === "45" ? " selected" : ""}>Short TV (&le; 45m/ep)</option>
            </select>
          </div>
          <div class="form-field">
            <label for="picker-lens">Taste Profile</label>
            <select id="picker-lens" class="select-control">
              <option value="both"${pickerState.lens === "both" ? " selected" : ""}>Shared Taste</option>
              <option value="me"${pickerState.lens === "me" ? " selected" : ""}>${esc(reviewers.me.name)}</option>
              <option value="partner"${pickerState.lens === "partner" ? " selected" : ""}>${esc(reviewers.partner.name)}</option>
            </select>
          </div>
        </div>

        <!-- Optional Vibe / Actor / Mood Input -->
        <form class="picker-vibe-row" id="picker-vibe-form">
          <input
            type="text"
            id="picker-keyword"
            class="text-input"
            value="${esc(pickerState.keyword)}"
            placeholder="I wanna watch something like... (mood, actor, director, title)"
            autocomplete="off"
          />
          <button type="submit" class="btn btn-primary" id="btn-picker-find">Find Picks</button>
        </form>
        <div class="picker-mood-chips" aria-label="Quick mood picks">${moodChipsHtml}</div>

        <!-- Status & Action Bar -->
        <div class="picker-bar">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <span class="result-count tabular-nums">${items.length} matching title${items.length !== 1 ? "s" : ""}</span>
            ${pickerState.sourceLabel ? `<span class="tag-chip">${esc(pickerState.sourceLabel)}</span>` : ""}
          </div>
          <button type="button" class="btn btn-sm" id="btn-picker-pick"${items.length > 1 ? "" : " disabled"}>
            ${picked ? "Surprise Me" : "Pick Tonight"}
          </button>
        </div>

        ${pickerState.loading ? `<div class="picker-loading-bar">Searching movie &amp; TV database using your watched taste DNA...</div>` : ""}
        ${pickerState.error ? `<div class="tmdb-status tmdb-status--warn" style="margin-bottom:var(--space-3)">${esc(pickerState.error)}</div>` : ""}

        ${resultHtml}
        ${moreHtml}
      </div>
    `;

    // Safe image fallbacks
    panel.querySelectorAll("img[data-fallback-src]").forEach((img) => {
      img.addEventListener(
        "error",
        () => {
          if (img.dataset.fallbackSrc && img.src !== img.dataset.fallbackSrc) {
            img.src = img.dataset.fallbackSrc;
          }
        },
        { once: true }
      );
    });

    if (picked && isDiscover) {
      maybeFetchFeaturedPoster(picked, pickerState.requestSeq);
    }

    const close = () => {
      backdrop.hidden = true;
    };

    panel.querySelector("#picker-close")?.addEventListener("click", close);

    // Mode switch
    panel.querySelectorAll("[data-picker-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextMode = btn.dataset.pickerMode;
        if (nextMode === pickerState.mode) return;
        pickerState.mode = nextMode;
        refreshResults({ autoFetchLive: nextMode === "discover" });
      });
    });

    // Dropdown filter changes
    const onSelectChange = () => {
      pickerState.genre = panel.querySelector("#picker-genre").value;
      pickerState.language = panel.querySelector("#picker-language").value;
      pickerState.type = panel.querySelector("#picker-type").value;
      pickerState.era = panel.querySelector("#picker-era").value;
      pickerState.maxRuntime = panel.querySelector("#picker-runtime").value;
      pickerState.lens = panel.querySelector("#picker-lens").value;
      const kwEl = panel.querySelector("#picker-keyword");
      if (kwEl) pickerState.keyword = kwEl.value;
      refreshResults({ autoFetchLive: pickerState.mode === "discover" });
    };

    [
      "#picker-genre",
      "#picker-language",
      "#picker-type",
      "#picker-era",
      "#picker-runtime",
      "#picker-lens",
    ].forEach((sel) => {
      panel.querySelector(sel)?.addEventListener("change", onSelectChange);
    });

    // Keep keyword value synced locally without re-rendering (keeps phone keyboard open!)
    panel.querySelector("#picker-keyword")?.addEventListener("input", (e) => {
      pickerState.keyword = e.target.value;
    });

    panel.querySelector("#picker-vibe-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const kwEl = panel.querySelector("#picker-keyword");
      if (kwEl) {
        pickerState.keyword = kwEl.value;
        kwEl.blur();
      }
      refreshResults({ autoFetchLive: pickerState.mode === "discover" });
    });

    // Mood chip quick toggle
    panel.querySelectorAll("[data-picker-mood]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mood = btn.dataset.pickerMood;
        pickerState.keyword =
          pickerState.keyword.trim().toLowerCase() === mood.toLowerCase() ? "" : mood;
        refreshResults({ autoFetchLive: pickerState.mode === "discover" });
      });
    });

    const spin = () => {
      if (items.length <= 1) return;
      pickNextIndex(items, true);
      renderPicker();
    };

    panel.querySelector("#btn-picker-pick")?.addEventListener("click", spin);
    panel.querySelector("#btn-picker-spin-again")?.addEventListener("click", spin);

    // Select another pick from the "More Picks" strip
    panel.querySelectorAll("[data-picker-select]").forEach((card) => {
      const choose = (e) => {
        if (e.target.closest("[data-picker-quick-add]")) return;
        const idx = Number(card.dataset.pickerSelect);
        if (!Number.isFinite(idx) || !items[idx]) return;
        pickerState.pickedIndex = idx;
        renderPicker();
      };
      card.addEventListener("click", choose);
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          choose(e);
        }
      });
    });

    // Quick add to watchlist from "More Picks" strip
    panel.querySelectorAll("[data-picker-quick-add]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const item = items[Number(btn.dataset.pickerQuickAdd)];
        if (!item) return;
        addDiscoveredToVault(item, "watchlist");
        MV.toast(`Added "${item.title}" to your Watchlist.`);
        renderPicker();
      });
    });

    // Featured actions
    panel.querySelector("#btn-picker-add-watchlist")?.addEventListener("click", () => {
      if (!picked) return;
      addDiscoveredToVault(picked, "watchlist");
      MV.toast(`Added "${picked.title}" to your Watchlist.`);
      renderPicker();
    });

    panel.querySelector("#btn-picker-preview")?.addEventListener("click", () => {
      if (!picked) return;
      close();
      if (MV.uiExplore && typeof MV.uiExplore.openPreviewModal === "function") {
        MV.uiExplore.openPreviewModal(picked);
      }
    });

    panel.querySelector("#btn-picker-open")?.addEventListener("click", () => {
      if (!picked) return;
      const targetId = isDiscover
        ? MV.uiExplore?.findVaultMatch?.(picked)?.id
        : picked.id;
      if (!targetId) return;
      close();
      MV.store.openDetail(targetId);
    });

    panel.querySelector("#btn-picker-start")?.addEventListener("click", () => {
      if (!picked) return;
      if (isDiscover) {
        const entry = addDiscoveredToVault(picked, "watching");
        MV.toast(`Added "${picked.title}" to Watching.`);
        close();
        if (entry?.id) MV.store.openDetail(entry.id);
      } else {
        MV.store.updateEntryStatus(picked.id, "watching");
        MV.toast(`Moved "${picked.title}" to Watching.`);
        close();
        MV.store.openDetail(picked.id);
      }
    });
  }

  function openPickerModal() {
    const backdrop = document.getElementById("picker-modal");
    if (!backdrop) return;
    backdrop.hidden = false;
    refreshResults({ autoFetchLive: pickerState.mode === "discover" });
  }

  MV.uiPicker = {
    openPickerModal,
  };
})(window);
