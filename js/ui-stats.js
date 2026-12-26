/* ==========================================================================
   Movie & TV Vault — Stats Dashboard UI
   Color breakdown, Me vs. Partner comparison, Top Actors & Directors
   ========================================================================== */

(function (global) {
  const MV = (global.MovieVault = global.MovieVault || {});

  function esc(str) {
    return MV.uiLibrary.esc(str);
  }

  function renderStats() {
    const container = document.getElementById("view-stats");
    if (!container) return;

    const { entries, colorScale, reviewers } = MV.store.state;
    const moviesCount = entries.filter((e) => e.type === "movie").length;
    const tvCount = entries.filter((e) => e.type === "tv").length;
    const watchedCount = entries.filter((e) => e.status === "watched").length;
    const activeWatchlistCount = entries.filter((e) => e.status !== "watched").length;
    const totalMemories = entries.reduce((sum, e) => sum + MV.store.getEntryMemoryCount(e), 0);
    const totalRewatches = entries.reduce((sum, e) => {
      const mDates = MV.store.getWatchDates(e.reviews?.me);
      const pDates = MV.store.getWatchDates(e.reviews?.partner);
      return sum + Math.max(0, mDates.length - 1) + Math.max(0, pDates.length - 1);
    }, 0);

    // Color counts per reviewer
    const meCounts = {};
    const partnerCounts = {};
    colorScale.forEach((c) => {
      meCounts[c.id] = 0;
      partnerCounts[c.id] = 0;
    });

    entries.forEach((e) => {
      const m = e.reviews?.me?.colorId;
      const p = e.reviews?.partner?.colorId;
      if (m && meCounts[m] != null) meCounts[m]++;
      if (p && partnerCounts[p] != null) partnerCounts[p]++;
    });

    const maxColorCount = Math.max(
      1,
      ...Object.values(meCounts),
      ...Object.values(partnerCounts)
    );

    // Shared comparisons (excluding gray watchlist/watching)
    const sharedRated = entries.filter((e) => {
      const m = e.reviews?.me?.colorId;
      const p = e.reviews?.partner?.colorId;
      return m && p && m !== "gray" && p !== "gray";
    });

    const exactMatches = sharedRated.filter(
      (e) => e.reviews.me.colorId === e.reviews.partner.colorId
    ).length;

    const matchPct = sharedRated.length
      ? Math.round((exactMatches / sharedRated.length) * 100)
      : 0;

    const disagreements = sharedRated
      .map((e) => {
        const r1 = MV.store.getColorRank(e.reviews.me.colorId);
        const r2 = MV.store.getColorRank(e.reviews.partner.colorId);
        return { entry: e, gap: Math.abs(r1 - r2) };
      })
      .filter((x) => x.gap > 0)
      .sort((a, b) => b.gap - a.gap)
      .slice(0, 5);

    // Actors & Directors leaderboard (powered by store analytics with avg color tier)
    const topActors = MV.store
      .getPeopleStats("actors", "both")
      .slice()
      .sort((a, b) => b.count - a.count || (b.avgColorRank ?? -1) - (a.avgColorRank ?? -1) || a.name.localeCompare(b.name))
      .slice(0, 8);

    const topDirectors = MV.store
      .getPeopleStats("directors", "both")
      .slice()
      .sort((a, b) => b.count - a.count || (b.avgColorRank ?? -1) - (a.avgColorRank ?? -1) || a.name.localeCompare(b.name))
      .slice(0, 8);

    const colorBarsHtml = colorScale
      .map((c) => {
        const cMe = meCounts[c.id] || 0;
        const cP = partnerCounts[c.id] || 0;
        const wMe = (cMe / maxColorCount) * 100;
        const wP = (cP / maxColorCount) * 100;
        return `
          <div class="bar-row">
            <div class="bar-row-label" title="${esc(c.label)}">
              ${MV.uiLibrary.renderSwatch(c)}
              <span>${esc(c.label)}</span>
            </div>
            <div class="bar-dual-track">
              <div class="bar-track" title="${esc(reviewers.me.name)}: ${cMe}">
                <div class="bar-fill" style="width:${wMe}%;background:var(--rev-me)"></div>
              </div>
              <div class="bar-track" title="${esc(reviewers.partner.name)}: ${cP}">
                <div class="bar-fill" style="width:${wP}%;background:var(--rev-partner)"></div>
              </div>
            </div>
            <div class="bar-counts">
              <span style="color:var(--rev-me)">${cMe}</span> / <span style="color:var(--rev-partner)">${cP}</span>
            </div>
          </div>
        `;
      })
      .join("");

    container.innerHTML = `
      <div class="stats-grid">
        <div class="kpi-card">
          <div class="kpi-label">Total Catalog</div>
          <div class="kpi-value">${entries.length}</div>
          <div class="kpi-sub">${moviesCount} Movies &middot; ${tvCount} TV Shows</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Watched</div>
          <div class="kpi-value">${watchedCount}</div>
          <div class="kpi-sub">${activeWatchlistCount} active/watchlist${
            totalRewatches > 0 ? ` &middot; ${totalRewatches} rewatch${totalRewatches > 1 ? "es" : ""}` : ""
          }</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Color Agreement</div>
          <div class="kpi-value">${matchPct}%</div>
          <div class="kpi-sub">${exactMatches} of ${sharedRated.length} shared ratings match exactly</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Memory Vault</div>
          <div class="kpi-value">${totalMemories}</div>
          <div class="kpi-sub">Tickets, receipts &amp; photos stored</div>
        </div>
      </div>

      <div class="stats-panels">
        <!-- Color Distribution -->
        <section class="stats-panel stats-panel-full">
          <div class="section-header" style="margin-bottom:var(--space-2)">
            <div>
              <h3>Color Rating Breakdown</h3>
              <p class="stats-panel-desc">Comparing <span style="color:var(--rev-me)">${esc(reviewers.me.name)}</span> vs. <span style="color:var(--rev-partner)">${esc(reviewers.partner.name)}</span> across your 9-tier scale</p>
            </div>
            <div style="display:flex;gap:var(--space-4);font-size:var(--text-xs)">
              <span style="display:inline-flex;align-items:center;gap:6px"><span class="rev-dot rev-dot--me"></span>${esc(reviewers.me.name)}</span>
              <span style="display:inline-flex;align-items:center;gap:6px"><span class="rev-dot rev-dot--partner"></span>${esc(reviewers.partner.name)}</span>
            </div>
          </div>
          <div class="bar-chart">${colorBarsHtml}</div>
        </section>

        <!-- Biggest Rating Splits -->
        <section class="stats-panel stats-panel-full">
          <div class="section-header" style="margin-bottom:var(--space-2)">
            <div>
              <h3>Biggest Rating Splits (${esc(reviewers.me.name)} vs. ${esc(reviewers.partner.name)})</h3>
              <p class="stats-panel-desc" style="margin-bottom:0">Titles where your color tiers diverged the most — click any row to inspect reviews</p>
            </div>
            <button type="button" class="btn btn-sm" id="btn-stats-disagreement">Sort Library by Disagreement &rarr;</button>
          </div>
          <div class="comparison-list">
            ${
              disagreements.length
                ? disagreements
                    .map(({ entry }) => {
                      const c1 = MV.store.getColorById(entry.reviews.me.colorId);
                      const c2 = MV.store.getColorById(entry.reviews.partner.colorId);
                      return `
                        <div class="comparison-row" data-stats-open="${esc(entry.id)}" tabindex="0" role="button">
                          <div>
                            <strong style="font-size:var(--text-sm)">${esc(entry.title)}</strong>
                            <span style="font-size:var(--text-xs);color:var(--text-muted);margin-left:8px">${entry.releaseYear || ""}</span>
                          </div>
                          <div style="display:flex;align-items:center;gap:var(--space-3);flex-wrap:wrap">
                            <span style="display:inline-flex;align-items:center;gap:6px;font-size:var(--text-xs)">
                              <span class="rev-dot rev-dot--me"></span>
                              ${MV.uiLibrary.renderColorPill(c1, true)}
                            </span>
                            <span style="color:var(--text-muted);font-size:var(--text-xs)">vs</span>
                            <span style="display:inline-flex;align-items:center;gap:6px;font-size:var(--text-xs)">
                              <span class="rev-dot rev-dot--partner"></span>
                              ${MV.uiLibrary.renderColorPill(c2, true)}
                            </span>
                          </div>
                        </div>
                      `;
                    })
                    .join("")
                : `<p style="font-size:var(--text-sm);color:var(--text-muted)">You two agree on every shared title so far!</p>`
            }
          </div>
        </section>

        <!-- Most-Watched Actors -->
        <section class="stats-panel">
          <div class="section-header" style="margin-bottom:var(--space-1)">
            <h3 style="margin-bottom:0">Most-Watched Actors</h3>
            <button type="button" class="link-btn" data-open-favorites style="font-size:var(--text-xs)">Favorites Hall of Fame &rarr;</button>
          </div>
          <p class="stats-panel-desc">Click a name to filter Library, or &#9734; to pin to ${esc(reviewers.me.name)}&rsquo;s Favorites</p>
          <div class="leaderboard-list">
            ${
              topActors.length
                ? topActors
                    .map((p, i) => {
                      const pinned = MV.store.isFavoritePerson("me", "actors", p.name);
                      return `
                        <div class="leaderboard-row">
                          <button type="button" class="leaderboard-item" data-stats-search="${esc(p.name)}">
                            <span class="leaderboard-rank">#${i + 1}</span>
                            <span class="leaderboard-name">${esc(p.name)}</span>
                            ${p.avgColorObj ? MV.uiLibrary.renderSwatch(p.avgColorObj) : ""}
                            <span class="leaderboard-meta">${p.count} title${p.count > 1 ? "s" : ""}</span>
                          </button>
                          <button
                            type="button"
                            class="pin-icon-btn${pinned ? " is-fav-active" : ""}"
                            data-stats-pin-kind="actors"
                            data-stats-pin-person="${esc(p.name)}"
                            title="${pinned ? "Remove from" : "Pin to"} ${esc(reviewers.me.name)}'s Favorite Actors"
                            aria-label="${pinned ? "Unpin" : "Pin"} ${esc(p.name)}"
                          >${pinned ? "&#9733;" : "&#9734;"}</button>
                        </div>
                      `;
                    })
                    .join("")
                : `<p style="font-size:var(--text-xs);color:var(--text-muted)">Add titles with cast info to build this leaderboard.</p>`
            }
          </div>
        </section>

        <!-- Most-Watched Directors -->
        <section class="stats-panel">
          <div class="section-header" style="margin-bottom:var(--space-1)">
            <h3 style="margin-bottom:0">Most-Watched Directors &amp; Creators</h3>
            <button type="button" class="link-btn" data-open-favorites style="font-size:var(--text-xs)">Favorites Hall of Fame &rarr;</button>
          </div>
          <p class="stats-panel-desc">Click a name to filter Library, or &#9734; to pin to ${esc(reviewers.me.name)}&rsquo;s Favorites</p>
          <div class="leaderboard-list">
            ${
              topDirectors.length
                ? topDirectors
                    .map((p, i) => {
                      const pinned = MV.store.isFavoritePerson("me", "directors", p.name);
                      return `
                        <div class="leaderboard-row">
                          <button type="button" class="leaderboard-item" data-stats-search="${esc(p.name)}">
                            <span class="leaderboard-rank">#${i + 1}</span>
                            <span class="leaderboard-name">${esc(p.name)}</span>
                            ${p.avgColorObj ? MV.uiLibrary.renderSwatch(p.avgColorObj) : ""}
                            <span class="leaderboard-meta">${p.count} title${p.count > 1 ? "s" : ""}</span>
                          </button>
                          <button
                            type="button"
                            class="pin-icon-btn${pinned ? " is-fav-active" : ""}"
                            data-stats-pin-kind="directors"
                            data-stats-pin-person="${esc(p.name)}"
                            title="${pinned ? "Remove from" : "Pin to"} ${esc(reviewers.me.name)}'s Favorite Directors"
                            aria-label="${pinned ? "Unpin" : "Pin"} ${esc(p.name)}"
                          >${pinned ? "&#9733;" : "&#9734;"}</button>
                        </div>
                      `;
                    })
                    .join("")
                : `<p style="font-size:var(--text-xs);color:var(--text-muted)">Add titles with directors to build this leaderboard.</p>`
            }
          </div>
        </section>
      </div>
    `;

    // Wire clickable stats interactions
    container.querySelector("#btn-stats-disagreement")?.addEventListener("click", () => {
      MV.store.setLens("both");
      MV.store.setSortBy("disagreement-desc");
      MV.store.setView("library");
      const sortEl = document.getElementById("sort-by");
      if (sortEl) sortEl.value = "disagreement-desc";
    });

    container.querySelectorAll("[data-stats-open]").forEach((row) => {
      row.addEventListener("click", () => {
        MV.store.openDetail(row.dataset.statsOpen);
      });
    });

    container.querySelectorAll("[data-stats-search]").forEach((btn) => {
      btn.addEventListener("click", () => {
        MV.store.setView("library");
        MV.store.setSearch(btn.dataset.statsSearch);
        const searchEl = document.getElementById("global-search");
        if (searchEl) searchEl.value = btn.dataset.statsSearch;
      });
    });

    container.querySelectorAll("[data-open-favorites]").forEach((btn) => {
      btn.addEventListener("click", () => {
        MV.store.setView("favorites");
      });
    });

    container.querySelectorAll("[data-stats-pin-person]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const name = btn.dataset.statsPinPerson;
        const kind = btn.dataset.statsPinKind;
        const res = MV.store.toggleFavoritePerson("me", kind, name);
        MV.toast(
          res.added
            ? `Pinned ${name} to ${reviewers.me.name}'s Favorites!`
            : `Removed ${name} from ${reviewers.me.name}'s Favorites.`
        );
        renderStats();
      });
    });
  }

  MV.uiStats = {
    render: renderStats,
  };
})(window);
