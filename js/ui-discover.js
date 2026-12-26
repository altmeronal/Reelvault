/* ==========================================================================
   Movie & TV Vault — "For You" Taste-Based Recommendations View
   ========================================================================== */

(function (global) {
  const MV = (global.MovieVault = global.MovieVault || {});

  const discoverState = {
    lens: "both", // "both" | "me" | "partner"
    language: "all", // "all" | "Hindi" | "English" | "Other"
    type: "all", // "all" | "movie" | "tv"
    mode: "offline", // "offline" | "live"
    liveItems: null,
    liveLoading: false,
    liveError: "",
  };

  function esc(str) {
    return MV.uiLibrary.esc(str);
  }

  function formatRuntime(item) {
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

  function getPosterForRec(item) {
    if (item.posterUrl) return item.posterUrl;
    return MV.createPosterSvg({
      title: item.title,
      year: item.releaseYear,
      director: item.director,
      type: item.type,
      palette: item.palette,
      motif: item.motif,
    });
  }

  function renderChipList(items, fallbackText) {
    if (!items || !items.length) {
      return `<span style="font-size:var(--text-xs);color:var(--text-muted)">${esc(fallbackText)}</span>`;
    }
    return items
      .map((x) => `<span class="tag-chip">${esc(x.name)}</span>`)
      .join("");
  }

  function renderDiscover() {
    const container = document.getElementById("view-discover");
    if (!container) return;

    const { entries, reviewers, apiKeys } = MV.store.state;
    const hasTmdb = MV.api && MV.api.hasTmdbKey(apiKeys);

    const offlineResult = MV.recommender.getOfflineRecommendations(entries, {
      lens: discoverState.lens,
      language: discoverState.language,
      type: discoverState.type,
      limit: 12,
    });

    const profile = offlineResult.profile;
    const recs =
      discoverState.mode === "live" && Array.isArray(discoverState.liveItems)
        ? discoverState.liveItems
        : offlineResult.recommendations;

    const lensLabel =
      discoverState.lens === "me"
        ? reviewers.me.name
        : discoverState.lens === "partner"
        ? reviewers.partner.name
        : "Shared Taste";

    const cardsHtml = recs.length
      ? `<div class="rec-grid">
          ${recs
            .map((item, idx) => {
              const poster = getPosterForRec(item);
              const fallbackSvg = MV.store.getFallbackPoster(item);
              const rating = item.externalRatings?.imdb
                ? `IMDb ${item.externalRatings.imdb.toFixed(1)}`
                : item.externalRatings?.tmdb
                ? `TMDB ${item.externalRatings.tmdb.toFixed(1)}`
                : "";
              return `
                <article class="rec-card">
                  <div class="rec-card-top">
                    <img class="rec-poster" src="${esc(poster)}" data-fallback-src="${esc(fallbackSvg)}" alt="${esc(item.title)} poster" loading="lazy" />
                    <div class="rec-card-head">
                      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                        <span class="rec-match-badge">${item.matchPct}% Match</span>
                        <span class="typeahead-lang-badge">${esc(item.language || "English")}</span>
                        <span class="poster-chip">${item.type === "tv" ? "TV" : "Film"}</span>
                      </div>
                      <h3 class="rec-title">${esc(item.title)}</h3>
                      <div class="rec-meta">${esc(
                        [item.releaseYear, formatRuntime(item), rating].filter(Boolean).join(" \u00B7 ")
                      )}</div>
                      ${item.director ? `<div class="rec-meta">Dir. ${esc(item.director)}</div>` : ""}
                      <div class="chip-list" style="margin-top:4px">
                        ${(item.genres || []).slice(0, 3).map((g) => `<span class="tag-chip">${esc(g)}</span>`).join("")}
                      </div>
                    </div>
                  </div>
                  <div class="rec-reason">${esc((item.reasons || [])[0] || "Matches your vault taste")}</div>
                  ${item.synopsis ? `<p class="rec-synopsis">${esc(item.synopsis)}</p>` : ""}
                  <div class="rec-actions">
                    <button type="button" class="btn btn-sm btn-primary" data-rec-watchlist="${idx}">+ Add to Watchlist</button>
                    <button type="button" class="btn btn-sm" data-rec-rate="${idx}">Rate / Log Watched</button>
                  </div>
                </article>
              `;
            })
            .join("")}
        </div>`
      : `<div class="empty-state">
          <h3>No matching recommendations</h3>
          <p>Try switching to <strong>All Languages</strong> or <strong>All Types</strong>${
            hasTmdb ? `, or fetch fresh picks from TMDB.` : "."
          }</p>
        </div>`;

    container.innerHTML = `
      <!-- Taste DNA Summary -->
      <section class="taste-dna-card">
        <div class="section-header" style="margin-bottom:var(--space-4)">
          <div>
            <h2 style="font-size:var(--text-xl)">Recommendations For You</h2>
            <p class="stats-panel-desc" style="margin-bottom:0">
              Built from <strong>${esc(lensLabel)}</strong> — prioritizing your Purple, Blue &amp; Green favorites while steering away from Red/Yellow picks.
            </p>
          </div>
          <div class="segmented" id="discover-lens-toggle" role="group" aria-label="Recommendation taste profile">
            <button type="button" class="segmented-btn${discoverState.lens === "both" ? " is-active" : ""}" data-dlens="both">Shared</button>
            <button type="button" class="segmented-btn${discoverState.lens === "me" ? " is-active" : ""}" data-dlens="me">
              <span class="rev-dot rev-dot--me"></span>${esc(reviewers.me.name)}
            </button>
            <button type="button" class="segmented-btn${discoverState.lens === "partner" ? " is-active" : ""}" data-dlens="partner">
              <span class="rev-dot rev-dot--partner"></span>${esc(reviewers.partner.name)}
            </button>
          </div>
        </div>

        <div class="taste-dna-grid">
          <div class="meta-tile">
            <div class="meta-tile-label">Top Genres</div>
            <div class="chip-list" style="margin-top:6px">${renderChipList(profile.topGenres, "Rate more titles")}</div>
          </div>
          <div class="meta-tile">
            <div class="meta-tile-label">Favorite Directors</div>
            <div class="chip-list" style="margin-top:6px">${renderChipList(profile.topDirectors, "Rate more titles")}</div>
          </div>
          <div class="meta-tile">
            <div class="meta-tile-label">Favorite Actors</div>
            <div class="chip-list" style="margin-top:6px">${renderChipList(profile.topActors.slice(0, 4), "Rate more titles")}</div>
          </div>
          <div class="meta-tile">
            <div class="meta-tile-label">Preferred Languages</div>
            <div class="chip-list" style="margin-top:6px">${renderChipList(profile.topLanguages, "All languages")}</div>
          </div>
        </div>
      </section>

      <!-- Filters & Live TMDB Boost -->
      <div class="toolbar" style="margin-bottom:var(--space-5)">
        <div class="toolbar-row">
          <div class="filter-group">
            <div class="segmented" id="discover-lang-toggle" role="group" aria-label="Filter recommendations by language">
              <button type="button" class="segmented-btn${discoverState.language === "all" ? " is-active" : ""}" data-dlang="all">All Languages</button>
              <button type="button" class="segmented-btn${discoverState.language === "Hindi" ? " is-active" : ""}" data-dlang="Hindi">Hindi</button>
              <button type="button" class="segmented-btn${discoverState.language === "English" ? " is-active" : ""}" data-dlang="English">English</button>
              <button type="button" class="segmented-btn${discoverState.language === "Other" ? " is-active" : ""}" data-dlang="Other">Korean / World</button>
            </div>

            <select id="discover-type" class="select-control" aria-label="Filter recommendations by type">
              <option value="all"${discoverState.type === "all" ? " selected" : ""}>Movies &amp; TV</option>
              <option value="movie"${discoverState.type === "movie" ? " selected" : ""}>Movies Only</option>
              <option value="tv"${discoverState.type === "tv" ? " selected" : ""}>TV Shows Only</option>
            </select>
          </div>

          <div class="toolbar-meta">
            <span class="tag-chip">${discoverState.mode === "live" ? "Live TMDB Picks" : "Offline Curated Picks"}</span>
            ${
              hasTmdb
                ? `<button type="button" class="btn btn-sm ${discoverState.mode === "live" ? "" : "btn-primary"}" id="btn-fetch-live-recs"${
                    discoverState.liveLoading ? " disabled" : ""
                  }>${discoverState.liveLoading ? "Fetching..." : "Fetch Live TMDB Picks"}</button>`
                : `<button type="button" class="link-btn" id="btn-discover-tmdb-settings" style="font-size:var(--text-xs)">Add TMDB key for live picks</button>`
            }
            ${
              discoverState.mode === "live"
                ? `<button type="button" class="btn btn-sm btn-ghost" id="btn-show-curated-recs">Show Offline Picks</button>`
                : ""
            }
          </div>
        </div>
        ${
          discoverState.liveError
            ? `<div class="tmdb-status tmdb-status--warn">${esc(discoverState.liveError)}</div>`
            : ""
        }
      </div>

      ${cardsHtml}
    `;

    // Safe SVG fallback on poster errors
    container.querySelectorAll("img[data-fallback-src]").forEach((img) => {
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

    // Taste lens toggle
    container.querySelectorAll("[data-dlens]").forEach((btn) => {
      btn.addEventListener("click", () => {
        discoverState.lens = btn.dataset.dlens;
        discoverState.mode = "offline";
        discoverState.liveItems = null;
        renderDiscover();
      });
    });

    // Language filter pills
    container.querySelectorAll("[data-dlang]").forEach((btn) => {
      btn.addEventListener("click", () => {
        discoverState.language = btn.dataset.dlang;
        if (discoverState.mode === "live") {
          fetchLive();
        } else {
          renderDiscover();
        }
      });
    });

    // Type filter
    container.querySelector("#discover-type")?.addEventListener("change", (e) => {
      discoverState.type = e.target.value;
      if (discoverState.mode === "live") {
        fetchLive();
      } else {
        renderDiscover();
      }
    });

    container.querySelector("#btn-discover-tmdb-settings")?.addEventListener("click", () => {
      MV.uiSettings.openSettingsModal();
    });

    container.querySelector("#btn-show-curated-recs")?.addEventListener("click", () => {
      discoverState.mode = "offline";
      discoverState.liveError = "";
      renderDiscover();
    });

    const fetchLive = async () => {
      discoverState.liveLoading = true;
      discoverState.liveError = "";
      renderDiscover();
      try {
        const res = await MV.recommender.getLiveTmdbRecommendations(
          MV.store.state.entries,
          MV.store.state.apiKeys,
          {
            lens: discoverState.lens,
            language: discoverState.language,
            type: discoverState.type,
            limit: 12,
          }
        );
        if (!res.recommendations.length) {
          discoverState.mode = "offline";
          discoverState.liveError = "No live TMDB matches for that filter — showing curated offline picks.";
        } else {
          discoverState.liveItems = res.recommendations;
          discoverState.mode = "live";
        }
      } catch (err) {
        discoverState.mode = "offline";
        discoverState.liveError = `${err.message || "Could not reach TMDB"} — showing curated offline picks.`;
      } finally {
        discoverState.liveLoading = false;
        renderDiscover();
      }
    };

    container.querySelector("#btn-fetch-live-recs")?.addEventListener("click", fetchLive);

    // One-click Add to Watchlist
    container.querySelectorAll("[data-rec-watchlist]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const item = recs[Number(btn.dataset.recWatchlist)];
        if (!item) return;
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
        MV.toast(`Added "${item.title}" to your Watchlist.`);
        if (discoverState.mode === "live" && Array.isArray(discoverState.liveItems)) {
          discoverState.liveItems = discoverState.liveItems.filter(
            (x) => MV.recommender.normTitle(x.title) !== MV.recommender.normTitle(item.title)
          );
        }
        renderDiscover();
      });
    });

    // Rate / Log Watched (opens Add modal pre-filled with recommendation)
    container.querySelectorAll("[data-rec-rate]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const item = recs[Number(btn.dataset.recRate)];
        if (!item) return;
        MV.uiSettings.openAddModal(item);
      });
    });
  }

  MV.uiDiscover = {
    render: renderDiscover,
  };
})(window);
