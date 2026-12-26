/* ==========================================================================
   Movie & TV Vault — "Not in Your Vault" Search Discovery & Preview Modal
   Instant offline catalog matches + explicit 1-click TMDB title/filmography fetch.
   ========================================================================== */

(function (global) {
  const MV = (global.MovieVault = global.MovieVault || {});

  const exploreState = {
    query: "",
    liveLoading: false,
    liveFetchedFor: "",
    autoCorrectedTo: "",
    liveError: "",
    liveTitles: [],
    livePeople: [],
    activePersonId: null,
    filmography: [],
    filmographyLoading: false,
    filmographyFilter: "missing", // "missing" | "all"
  };

  function esc(str) {
    return MV.uiLibrary.esc(str);
  }

  function normTitle(title) {
    return MV.recommender
      ? MV.recommender.normTitle(title)
      : String(title || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
  }

  function findVaultMatch(item) {
    const entries = MV.store.state.entries || [];
    if (item.tmdbId) {
      const byId = entries.find((e) => e.externalIds?.tmdbId === item.tmdbId && e.type === item.type);
      if (byId) return byId;
    }
    const targetNorm = normTitle(item.title);
    return entries.find((e) => normTitle(e.title) === targetNorm) || null;
  }

  function resetIfQueryChanged(q) {
    if (exploreState.query !== q) {
      exploreState.query = q;
      exploreState.liveLoading = false;
      exploreState.liveFetchedFor = "";
      exploreState.autoCorrectedTo = "";
      exploreState.liveError = "";
      exploreState.liveTitles = [];
      exploreState.livePeople = [];
      exploreState.activePersonId = null;
      exploreState.filmography = [];
      exploreState.filmographyLoading = false;
      exploreState.filmographyFilter = "missing";
    }
  }

  function getPosterForExplore(item) {
    if (item.posterUrl) return item.posterUrl;
    return MV.store.getFallbackPoster(item);
  }

  function formatRuntime(item) {
    if (item.type === "tv") {
      const parts = [];
      if (item.seasons) parts.push(`${item.seasons} Season${item.seasons > 1 ? "s" : ""}`);
      if (item.episodes) parts.push(`${item.episodes} Episodes`);
      if (item.runtimeMinutes) parts.push(`~${item.runtimeMinutes}m/ep`);
      return parts.join(" \u00B7 ") || "TV Series";
    }
    if (!item.runtimeMinutes) return "Feature Film";
    const h = Math.floor(item.runtimeMinutes / 60);
    const m = item.runtimeMinutes % 60;
    return h > 0 ? `${h}h ${m}m` : `${m}m`;
  }

  function getOfflineMissingMatches(q) {
    return MV.store
      .searchOfflineCatalog(q)
      .filter((item) => !findVaultMatch(item))
      .map((item) => ({ ...item, _source: "offline" }));
  }

  function renderExploreCard(item, idx, listName) {
    const owned = findVaultMatch(item);
    const poster = getPosterForExplore(item);
    const fallbackSvg = MV.store.getFallbackPoster(item);
    const lang = item.language || "English";
    const rating = item.externalRatings?.imdb
      ? `IMDb ${item.externalRatings.imdb.toFixed(1)}`
      : item.externalRatings?.tmdb
      ? `TMDB ${item.externalRatings.tmdb.toFixed(1)}`
      : "";

    const badge = owned
      ? `<span class="poster-chip" style="background:rgba(21,128,61,0.88);border-color:rgba(134,239,172,0.5)">In Vault</span>`
      : `<span class="poster-chip" style="background:rgba(11,14,20,0.85);color:var(--accent);border-color:rgba(229,184,75,0.45)">Not in Vault</span>`;

    return `
      <button type="button" class="explore-card${owned ? " explore-card--owned" : ""}" data-explore-list="${listName}" data-explore-idx="${idx}">
        <div class="explore-card-media">
          <img src="${esc(poster)}" data-fallback-src="${esc(fallbackSvg)}" alt="${esc(item.title)} poster" loading="lazy" />
          <div class="poster-top-badges">
            ${badge}
            ${lang !== "English" ? `<span class="poster-chip">${esc(lang)}</span>` : ""}
          </div>
        </div>
        <div class="explore-card-body">
          <span class="explore-card-title">${esc(item.title)}</span>
          <span class="explore-card-sub">${esc(
            [item.releaseYear, item.type === "tv" ? "TV" : "Film", rating].filter(Boolean).join(" \u00B7 ")
          )}</span>
          ${
            item.roleLabel || item.director
              ? `<span class="explore-card-sub">${esc(item.roleLabel || "Dir. " + item.director)}</span>`
              : ""
          }
        </div>
      </button>
    `;
  }

  async function loadPersonCredits(personId) {
    exploreState.activePersonId = personId;
    exploreState.filmographyLoading = true;
    exploreState.filmography = [];
    renderExplore();
    try {
      const credits = await MV.api.fetchPersonFilmography(personId, MV.store.state.apiKeys);
      if (exploreState.activePersonId !== personId) return;
      exploreState.filmography = credits;
    } catch (err) {
      exploreState.liveError = err?.message || "Could not load filmography from TMDB.";
    } finally {
      exploreState.filmographyLoading = false;
      renderExplore();
    }
  }

  async function fetchLiveForQuery(q) {
    exploreState.liveLoading = true;
    exploreState.liveError = "";
    exploreState.liveTitles = [];
    exploreState.livePeople = [];
    exploreState.filmography = [];
    exploreState.activePersonId = null;
    renderExplore();

    try {
      let effectiveQuery = q;
      let res = await MV.api.searchTmdbAll(q, MV.store.state.apiKeys);
      if (exploreState.query !== q) return;

      // Auto-retry TMDB search with fuzzy "Did you mean?" suggestion when misspelled
      if ((!res.titles || !res.titles.length) && (!res.people || !res.people.length)) {
        const suggestion = MV.store.getSearchSuggestion(q);
        if (suggestion) {
          effectiveQuery = suggestion;
          res = await MV.api.searchTmdbAll(suggestion, MV.store.state.apiKeys);
          if (exploreState.query !== q) return;
          exploreState.autoCorrectedTo = suggestion;
        }
      }

      exploreState.liveFetchedFor = q;
      exploreState.liveTitles = res.titles || [];
      exploreState.livePeople = res.people || [];

      if (exploreState.livePeople.length > 0) {
        await loadPersonCredits(exploreState.livePeople[0].personId);
        return;
      }
    } catch (err) {
      exploreState.liveError = err?.message || "Could not reach TMDB. Check your connection or key.";
    } finally {
      exploreState.liveLoading = false;
      renderExplore();
    }
  }

  function renderExplore() {
    const panel = document.getElementById("external-search-panel");
    if (!panel) return;

    const q = (MV.store.state.search || "").trim();
    if (q.length < 2) {
      resetIfQueryChanged("");
      panel.hidden = true;
      panel.innerHTML = "";
      return;
    }

    resetIfQueryChanged(q);
    panel.hidden = false;

    const hasTmdb = MV.api && MV.api.hasTmdbKey(MV.store.state.apiKeys);
    const offlineMatches = getOfflineMissingMatches(q);

    const activePerson = exploreState.livePeople.find(
      (p) => p.personId === exploreState.activePersonId
    );

    const filmographyOwnedCount = exploreState.filmography.filter((c) => findVaultMatch(c)).length;
    const filmographyToShow =
      exploreState.filmographyFilter === "all"
        ? exploreState.filmography
        : exploreState.filmography.filter((c) => !findVaultMatch(c));

    const filmographyKeys = new Set(
      exploreState.filmography.map((c) => `${c.type}:${c.tmdbId || normTitle(c.title)}`)
    );

    const extraLiveTitles = exploreState.liveTitles.filter((t) => {
      if (findVaultMatch(t)) return false;
      if (filmographyKeys.has(`${t.type}:${t.tmdbId || normTitle(t.title)}`)) return false;
      return true;
    });

    const displayedLists = {
      filmography: filmographyToShow,
      live: extraLiveTitles,
      offline: offlineMatches,
    };

    const dymSuggestion = MV.store.getSearchSuggestion(q);
    const fetchTargetLabel = dymSuggestion || q;

    const actionHtml = hasTmdb
      ? `<button type="button" class="btn btn-sm btn-primary" id="btn-explore-fetch-tmdb"${
          exploreState.liveLoading ? " disabled" : ""
        }>${
          exploreState.liveLoading
            ? "Fetching from TMDB..."
            : exploreState.liveFetchedFor === q
            ? `Refresh "${esc(fetchTargetLabel)}" from TMDB`
            : `Fetch "${esc(fetchTargetLabel)}" Details &amp; Filmography from TMDB`
        }</button>`
      : `<button type="button" class="link-btn" id="btn-explore-open-settings" style="font-size:var(--text-xs)">Add a free TMDB key in Settings to fetch full filmographies &amp; any title</button>`;

    let personSectionHtml = "";
    if (exploreState.livePeople.length > 0 && activePerson) {
      const otherPeoplePills =
        exploreState.livePeople.length > 1
          ? `<div class="chip-list" style="margin-bottom:var(--space-3)">
              ${exploreState.livePeople
                .map(
                  (p) => `
                  <button type="button" class="tag-chip tag-chip--clickable${
                    p.personId === activePerson.personId ? " is-active" : ""
                  }" style="${
                    p.personId === activePerson.personId
                      ? "border-color:var(--accent);color:var(--accent);background:var(--accent-soft)"
                      : ""
                  }" data-explore-person="${p.personId}">${esc(p.name)}${
                    p.department ? ` (${esc(p.department)})` : ""
                  }</button>
                `
                )
                .join("")}
            </div>`
          : "";

      personSectionHtml = `
        ${otherPeoplePills}
        <div class="explore-person-bar">
          <div class="explore-person-info">
            ${
              activePerson.profileUrl
                ? `<img class="explore-avatar" src="${esc(activePerson.profileUrl)}" alt="${esc(activePerson.name)}" />`
                : `<div class="explore-avatar">${esc(activePerson.name.slice(0, 2).toUpperCase())}</div>`
            }
            <div>
              <strong style="font-size:var(--text-base)">${esc(activePerson.name)}</strong>
              <div style="font-size:var(--text-xs);color:var(--text-muted)">
                ${esc(activePerson.department || "Creator / Cast")}
                ${
                  exploreState.filmography.length
                    ? ` &middot; <span style="color:var(--accent);font-weight:700">${filmographyOwnedCount} of ${exploreState.filmography.length}</span> top credits in your vault`
                    : ""
                }
              </div>
            </div>
          </div>
          <div class="segmented" role="group" aria-label="Filmography filter">
            <button type="button" class="segmented-btn${
              exploreState.filmographyFilter === "missing" ? " is-active" : ""
            }" data-film-filter="missing">Missing Only (${exploreState.filmography.length - filmographyOwnedCount})</button>
            <button type="button" class="segmented-btn${
              exploreState.filmographyFilter === "all" ? " is-active" : ""
            }" data-film-filter="all">All Credits (${exploreState.filmography.length})</button>
          </div>
        </div>
        ${
          exploreState.filmographyLoading
            ? `<p style="font-size:var(--text-sm);color:var(--text-muted);margin-bottom:var(--space-4)">Loading full filmography from TMDB...</p>`
            : filmographyToShow.length
            ? `<div class="explore-grid" style="margin-bottom:var(--space-5)">
                ${filmographyToShow.map((item, idx) => renderExploreCard(item, idx, "filmography")).join("")}
              </div>`
            : `<p style="font-size:var(--text-sm);color:var(--text-muted);margin-bottom:var(--space-4)">You already have every top credit for ${esc(activePerson.name)} in your vault!</p>`
        }
      `;
    }

    const liveTitlesHtml = extraLiveTitles.length
      ? `
        <h4 style="font-size:var(--text-sm);color:var(--text-secondary);margin-bottom:var(--space-3)">TMDB Title Matches Not in Your Vault</h4>
        <div class="explore-grid" style="margin-bottom:var(--space-5)">
          ${extraLiveTitles.map((item, idx) => renderExploreCard(item, idx, "live")).join("")}
        </div>
      `
      : "";

    const showOffline =
      offlineMatches.length > 0 &&
      (exploreState.liveFetchedFor !== q ||
        (extraLiveTitles.length === 0 && exploreState.filmography.length === 0));

    const offlineHtml = showOffline
      ? `
        <h4 style="font-size:var(--text-sm);color:var(--text-secondary);margin-bottom:var(--space-3)">
          Offline Catalog Matches Not in Your Vault (${offlineMatches.length})
        </h4>
        <div class="explore-grid">
          ${offlineMatches.map((item, idx) => renderExploreCard(item, idx, "offline")).join("")}
        </div>
      `
      : "";

    const nothingYet =
      !personSectionHtml &&
      !liveTitlesHtml &&
      !offlineHtml &&
      !exploreState.liveLoading &&
      !exploreState.liveError;

    panel.innerHTML = `
      <div class="explore-header">
        <div>
          <h3 class="section-title">Not in Your Vault &mdash; Explore &ldquo;${esc(q)}&rdquo;</h3>
          <p style="font-size:var(--text-xs);color:var(--text-muted)">
            Preview details or pull a full director/actor filmography without adding anything until you choose to.
          </p>
        </div>
        ${actionHtml}
      </div>
      ${
        exploreState.autoCorrectedTo
          ? `<div class="tmdb-status tmdb-status--ok" style="margin-bottom:var(--space-3)">Auto-corrected TMDB search to <strong>${esc(exploreState.autoCorrectedTo)}</strong>.</div>`
          : ""
      }
      ${
        exploreState.liveError
          ? `<div class="tmdb-status tmdb-status--warn" style="margin-bottom:var(--space-4)">${esc(exploreState.liveError)}</div>`
          : ""
      }
      ${personSectionHtml}
      ${liveTitlesHtml}
      ${offlineHtml}
      ${
        nothingYet
          ? `<p style="font-size:var(--text-sm);color:var(--text-muted)">${
              exploreState.liveFetchedFor === q
                ? `No additional titles found on TMDB for "${esc(q)}".`
                : hasTmdb
                ? `No offline matches yet — click <strong>Fetch from TMDB</strong> above to search live titles &amp; filmographies.`
                : `No offline matches for "${esc(q)}". Add a free TMDB key in Settings to search any movie, show, actor, or director.`
            }</p>`
          : ""
      }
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

    panel.querySelector("#btn-explore-fetch-tmdb")?.addEventListener("click", () => {
      if (dymSuggestion) {
        const searchEl = document.getElementById("global-search");
        if (searchEl) searchEl.value = dymSuggestion;
        MV.store.setSearch(dymSuggestion);
        fetchLiveForQuery(dymSuggestion);
      } else {
        fetchLiveForQuery(q);
      }
    });

    panel.querySelector("#btn-explore-open-settings")?.addEventListener("click", () => {
      MV.uiSettings.openSettingsModal();
    });

    panel.querySelectorAll("[data-explore-person]").forEach((btn) => {
      btn.addEventListener("click", () => {
        loadPersonCredits(Number(btn.dataset.explorePerson));
      });
    });

    panel.querySelectorAll("[data-film-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        exploreState.filmographyFilter = btn.dataset.filmFilter;
        renderExplore();
      });
    });

    panel.querySelectorAll("[data-explore-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const list = displayedLists[btn.dataset.exploreList] || [];
        const item = list[Number(btn.dataset.exploreIdx)];
        if (!item) return;
        const owned = findVaultMatch(item);
        if (owned) {
          MV.store.openDetail(owned.id);
        } else {
          openPreviewModal(item);
        }
      });
    });
  }

  function renderPreviewContent(item, loadingExtra = false) {
    const backdrop = document.getElementById("preview-modal");
    const panel = document.getElementById("preview-modal-content");
    if (!backdrop || !panel) return;

    const poster = getPosterForExplore(item);
    const bg = item.backdropUrl || MV.createBackdropSvg(item.palette);
    const fallbackSvg = MV.store.getFallbackPoster(item);

    panel.innerHTML = `
      <div class="detail-hero" style="background-image:url('${esc(bg)}')">
        <button type="button" class="detail-close-btn" id="preview-close-btn" aria-label="Close preview">&times;</button>
        <img class="detail-poster" src="${esc(poster)}" data-fallback-src="${esc(fallbackSvg)}" alt="${esc(item.title)} poster" />
        <div class="detail-hero-meta">
          <div class="detail-kicker">
            <span class="poster-chip" style="color:var(--accent);border-color:rgba(229,184,75,0.45)">Not in Vault</span>
            <span class="poster-chip">${item.type === "tv" ? "TV Series" : "Movie"}</span>
            <span class="poster-chip">${esc(item.language || "English")}</span>
            ${item.releaseYear ? `<span class="poster-chip">${item.releaseYear}</span>` : ""}
            <span class="poster-chip">${esc(formatRuntime(item))}</span>
            ${
              item.externalRatings?.imdb
                ? `<span class="poster-chip">IMDb ${item.externalRatings.imdb.toFixed(1)}</span>`
                : ""
            }
            ${
              item.externalRatings?.tmdb
                ? `<span class="poster-chip">TMDB ${item.externalRatings.tmdb.toFixed(1)}</span>`
                : ""
            }
          </div>
          <h2 class="detail-title" id="preview-modal-title">${esc(item.title)}</h2>
          <div class="detail-facts">
            ${item.director ? `<span>Directed / Created by <strong>${esc(item.director)}</strong></span>` : ""}
            ${loadingExtra ? `<span style="color:var(--accent)">Loading full cast &amp; box office from TMDB...</span>` : ""}
          </div>
        </div>
      </div>

      <div class="modal-body">
        <div class="preview-vault-banner">
          <span>This title isn&rsquo;t in your vault yet. Preview the details below or add it in one click:</span>
          <div style="display:flex;gap:var(--space-2);flex-wrap:wrap">
            <button type="button" class="btn btn-sm btn-primary" id="btn-preview-watchlist">+ Add to Watchlist</button>
            <button type="button" class="btn btn-sm" id="btn-preview-rate">+ Log &amp; Rate Now</button>
          </div>
        </div>

        ${item.synopsis ? `<p class="synopsis-text">${esc(item.synopsis)}</p>` : ""}

        <div class="chip-list" style="margin-bottom:var(--space-4)">
          ${(item.genres || []).map((g) => `<span class="tag-chip">${esc(g)}</span>`).join("")}
        </div>

        <div class="meta-grid">
          <div class="meta-tile" style="grid-column: span 2">
            <div class="meta-tile-label">Top Cast</div>
            <div class="chip-list" style="margin-top:6px">
              ${
                (item.cast || []).length
                  ? item.cast.map((a) => `<span class="tag-chip">${esc(a)}</span>`).join("")
                  : `<span style="color:var(--text-muted);font-size:var(--text-xs)">${
                      loadingExtra ? "Fetching cast..." : "Not loaded"
                    }</span>`
              }
            </div>
          </div>
          ${
            item.type === "movie"
              ? `
                <div class="meta-tile">
                  <div class="meta-tile-label">Budget</div>
                  <div class="meta-tile-value tabular-nums">${MV.uiLibrary.formatMoney(item.budget)}</div>
                </div>
                <div class="meta-tile">
                  <div class="meta-tile-label">Box Office Revenue</div>
                  <div class="meta-tile-value tabular-nums">${MV.uiLibrary.formatMoney(item.revenue)}</div>
                </div>
              `
              : ""
          }
        </div>
      </div>
    `;

    panel.querySelector(".detail-poster")?.addEventListener(
      "error",
      (e) => {
        if (e.target.src !== fallbackSvg) e.target.src = fallbackSvg;
      },
      { once: true }
    );

    const close = () => {
      backdrop.hidden = true;
    };

    panel.querySelector("#preview-close-btn")?.addEventListener("click", close);

    panel.querySelector("#btn-preview-watchlist")?.addEventListener("click", () => {
      MV.store.addEntry({
        title: item.title,
        type: item.type,
        language: item.language || "English",
        status: "watchlist",
        releaseYear: item.releaseYear,
        runtimeMinutes: item.runtimeMinutes || null,
        seasons: item.seasons || null,
        episodes: item.episodes || null,
        director: item.director || "",
        genres: item.genres || [],
        cast: item.cast || [],
        synopsis: item.synopsis || "",
        budget: item.budget || null,
        revenue: item.revenue || null,
        posterUrl: item.posterUrl || null,
        backdropUrl: item.backdropUrl || null,
        externalIds: item.externalIds || null,
        externalRatings: item.externalRatings || { tmdb: null, imdb: null },
        palette: item.palette,
        motif: item.motif,
        meColorId: "gray",
        partnerColorId: "gray",
      });
      close();
      MV.toast(`Added "${item.title}" to your Watchlist.`);
      renderExplore();
    });

    panel.querySelector("#btn-preview-rate")?.addEventListener("click", () => {
      close();
      MV.uiSettings.openAddModal(item);
    });
  }

  async function openPreviewModal(item) {
    const backdrop = document.getElementById("preview-modal");
    if (!backdrop) return;
    backdrop.hidden = false;

    const needsTmdbFetch =
      Boolean(item.tmdbId) &&
      (!item.director || !(item.cast && item.cast.length)) &&
      MV.api &&
      MV.api.hasTmdbKey(MV.store.state.apiKeys);

    renderPreviewContent(item, needsTmdbFetch);

    if (needsTmdbFetch) {
      try {
        const full = await MV.api.fetchTmdbDetails(
          item.tmdbId,
          item.type,
          MV.store.state.apiKeys
        );
        if (!backdrop.hidden) {
          renderPreviewContent(full, false);
        }
      } catch {
        if (!backdrop.hidden) {
          renderPreviewContent(item, false);
        }
      }
    }
  }

  MV.uiExplore = {
    render: renderExplore,
    openPreviewModal,
    findVaultMatch,
    getOfflineMissingMatches,
  };
})(window);
