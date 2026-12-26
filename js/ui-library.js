/* ==========================================================================
   Movie & TV Vault — Library UI (Poster Grid, Compact Table & Color Legend)
   ========================================================================== */

(function (global) {
  const MV = (global.MovieVault = global.MovieVault || {});

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatMoney(num) {
    if (!num) return "—";
    if (num >= 1e9) return "$" + (num / 1e9).toFixed(2) + "B";
    if (num >= 1e6) return "$" + Math.round(num / 1e6) + "M";
    return "$" + num.toLocaleString();
  }

  function renderColorPill(colorObj, compact = false) {
    if (!colorObj) {
      return `<span class="card-unrated">—</span>`;
    }
    const ink = MV.store.getContrastInk(colorObj.hex);
    const borderCls = colorObj.bordered ? " color-pill--bordered" : "";
    const text = compact ? colorObj.shortLabel : colorObj.label;
    return `<span class="color-pill${borderCls}" style="background:${esc(colorObj.hex)};color:${ink}" title="${esc(
      colorObj.label
    )}">${esc(text)}</span>`;
  }

  function renderSwatch(colorObj) {
    if (!colorObj) return "";
    const borderCls = colorObj.bordered ? " rating-swatch--bordered" : "";
    return `<span class="rating-swatch${borderCls}" style="background:${esc(colorObj.hex)}" title="${esc(
      colorObj.label
    )}"></span>`;
  }

  function renderReviewerSlot(reviewerKey, review, singleMode = false) {
    const { reviewers } = MV.store.state;
    const rev = reviewers[reviewerKey];
    const colorObj = MV.store.getColorById(review?.colorId);
    const stars = review?.stars;

    if (singleMode) {
      return `
        <div class="card-rating-slot card-rating-slot--single">
          <div class="card-rev-score">
            ${colorObj ? renderColorPill(colorObj, true) : `<span class="card-unrated">Unrated</span>`}
          </div>
          ${stars ? `<span class="card-stars">\u2605 ${stars.toFixed(1)}</span>` : ""}
        </div>
      `;
    }

    return `
      <div class="card-rating-slot">
        <span class="card-rev-label">
          <span class="rev-dot rev-dot--${reviewerKey}"></span>
          ${esc(rev.name)}
        </span>
        <div class="card-rev-score">
          ${colorObj ? renderSwatch(colorObj) : `<span class="card-unrated">—</span>`}
          ${stars ? `<span class="card-stars">\u2605 ${stars.toFixed(1)}</span>` : colorObj ? `<span class="card-unrated card-color-short">${esc(colorObj.shortLabel)}</span>` : ""}
        </div>
      </div>
    `;
  }

  function renderSeasonMiniStrip(entry, lens) {
    if (entry.type !== "tv" || !entry.seasonsData || entry.seasonsData.length === 0) return "";
    const dots = entry.seasonsData
      .map((s) => {
        const revKey = lens === "partner" ? "partner" : "me";
        const c = MV.store.getColorById(s.reviews?.[revKey]?.colorId);
        const bg = c ? c.hex : "rgba(255,255,255,0.16)";
        const ring = c?.bordered ? "box-shadow: inset 0 0 0 1.5px #090b0f;" : "";
        return `<span class="season-mini-dot" style="background:${bg};${ring}" title="${esc(
          s.label + (c ? ": " + c.label : ": Unrated")
        )}"></span>`;
      })
      .join("");
    return `<div class="card-season-strip"><span>Seasons:</span>${dots}</div>`;
  }

  function formatGapInfo(entry) {
    const gap = MV.store.getRatingGap(entry);
    if (!gap.comparable) {
      return { label: "1 rating", cls: "gap-badge--muted", isMatch: false };
    }
    if (gap.colorGap !== null && gap.colorGap > 0) {
      return {
        label: `Gap: ${gap.colorGap} tier${gap.colorGap > 1 ? "s" : ""}`,
        cls: "",
        isMatch: false,
      };
    }
    if (gap.starGap !== null && gap.starGap > 0) {
      return {
        label: `\u2605 ${gap.starGap.toFixed(1)} gap`,
        cls: "",
        isMatch: false,
      };
    }
    return { label: "Exact match", cls: "gap-badge--match", isMatch: true };
  }

  function renderPosterCard(entry) {
    const { lens, sortBy } = MV.store.state;
    const memCount = MV.store.getEntryMemoryCount(entry);
    const lang = MV.store.getEntryLanguage(entry);
    const typeChip =
      entry.type === "tv"
        ? `TV${entry.seasons ? " \u00B7 " + entry.seasons + "S" : ""}`
        : "Film";
    const chipLabel = lang && lang !== "English" ? `${typeChip} \u00B7 ${lang}` : typeChip;
    const showGap = sortBy === "disagreement-desc";
    const gapInfo = showGap ? formatGapInfo(entry) : null;
    const fallbackSvg = MV.store.getFallbackPoster(entry);

    let footerRatings = "";
    if (lens === "both") {
      footerRatings = `
        <div class="card-ratings-dual">
          ${renderReviewerSlot("me", entry.reviews?.me, false)}
          ${renderReviewerSlot("partner", entry.reviews?.partner, false)}
        </div>
      `;
    } else {
      footerRatings = renderReviewerSlot(lens, entry.reviews?.[lens], true);
    }

    const snippetText =
      (entry.reviews?.me?.notes || entry.reviews?.partner?.notes || "").trim();

    return `
      <article class="poster-card" data-entry-id="${esc(entry.id)}" tabindex="0" role="button" aria-label="Open details for ${esc(entry.title)}">
        <div class="poster-media">
          <img src="${esc(entry.posterUrl)}" data-fallback-src="${esc(fallbackSvg)}" alt="${esc(entry.title)} poster" loading="lazy" />
          <div class="poster-top-badges">
            <span class="poster-chip">${esc(chipLabel)}</span>
            <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px">
              ${
                showGap
                  ? `<span class="poster-chip ${
                      gapInfo.isMatch ? "poster-chip--gap-match" : gapInfo.cls === "gap-badge--muted" ? "" : "poster-chip--gap"
                    }">${esc(gapInfo.label)}</span>`
                  : ""
              }
              ${
                memCount > 0
                  ? `<span class="poster-chip poster-chip--memories" title="${memCount} memory attachment${memCount > 1 ? "s" : ""}">\u{1F4F7} ${memCount}</span>`
                  : ""
              }
            </div>
          </div>
          <div class="poster-scrim">
            <h3 class="poster-title">${esc(entry.title)}</h3>
            <div class="poster-sub">${esc(
              [entry.releaseYear, entry.director].filter(Boolean).join(" \u00B7 ")
            )}</div>
          </div>
        </div>
        <div class="poster-footer">
          <div class="poster-card-ledger-head">
            <h3 class="poster-title">${esc(entry.title)}</h3>
            <div class="poster-sub">${esc(
              [entry.releaseYear, entry.director, lang !== "English" ? lang : ""].filter(Boolean).join(" \u00B7 ")
            )}</div>
          </div>
          ${snippetText ? `<p class="poster-review-snippet">&ldquo;${esc(snippetText)}&rdquo;</p>` : ""}
          ${footerRatings}
          ${renderSeasonMiniStrip(entry, lens)}
        </div>
      </article>
    `;
  }

  function renderTable(entries) {
    const { reviewers, lens, sortBy } = MV.store.state;
    const extraKeys = MV.store.getAllExtraColumnKeys();

    const showMe = lens === "both" || lens === "me";
    const showPartner = lens === "both" || lens === "partner";
    const showGapCol = sortBy === "disagreement-desc";

    const headerHtml = `
      <thead>
        <tr>
          <th>Title</th>
          <th>Type</th>
          <th class="num">Year</th>
          <th>Status</th>
          ${showMe ? `<th><span class="rev-dot rev-dot--me"></span> ${esc(reviewers.me.name)}</th>` : ""}
          ${showPartner ? `<th><span class="rev-dot rev-dot--partner"></span> ${esc(reviewers.partner.name)}</th>` : ""}
          ${showGapCol ? `<th>Gap</th>` : ""}
          <th>Top Cast</th>
          <th class="num">Box Office</th>
          <th class="num">Memories</th>
          ${extraKeys.map((k) => `<th>${esc(k)}</th>`).join("")}
        </tr>
      </thead>
    `;

    const rowsHtml = entries
      .map((entry) => {
        const meRev = entry.reviews?.me || {};
        const pRev = entry.reviews?.partner || {};
        const meCol = MV.store.getColorById(meRev.colorId);
        const pCol = MV.store.getColorById(pRev.colorId);
        const gapInfo = showGapCol ? formatGapInfo(entry) : null;
        const fallbackSvg = MV.store.getFallbackPoster(entry);
        const statusCls =
          entry.status === "watched"
            ? " status-badge--watched"
            : entry.status === "watching"
            ? " status-badge--watching"
            : "";

        return `
          <tr data-entry-id="${esc(entry.id)}" tabindex="0">
            <td>
              <div class="table-title-cell">
                <img class="table-thumb" src="${esc(entry.posterUrl)}" data-fallback-src="${esc(fallbackSvg)}" alt="" />
                <div>
                  <span class="table-title-name">${esc(entry.title)}</span>
                  <span class="table-title-sub">${esc(entry.director || (entry.genres || []).slice(0, 2).join(", "))}</span>
                </div>
              </div>
            </td>
            <td>${entry.type === "tv" ? `TV (${entry.seasons || 1}S)` : "Movie"}</td>
            <td class="num">${entry.releaseYear || "—"}</td>
            <td><span class="status-badge${statusCls}">${esc(entry.status)}</span></td>
            ${
              showMe
                ? `<td><div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">${renderColorPill(
                    meCol,
                    true
                  )}${meRev.stars ? `<span class="card-stars">\u2605 ${meRev.stars.toFixed(1)}</span>` : ""}</div></td>`
                : ""
            }
            ${
              showPartner
                ? `<td><div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">${renderColorPill(
                    pCol,
                    true
                  )}${pRev.stars ? `<span class="card-stars">\u2605 ${pRev.stars.toFixed(1)}</span>` : ""}</div></td>`
                : ""
            }
            ${
              showGapCol
                ? `<td><span class="gap-badge ${gapInfo.cls}">${esc(gapInfo.label)}</span></td>`
                : ""
            }
            <td style="max-width:210px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(
              (entry.cast || []).slice(0, 3).join(", ") || "—"
            )}</td>
            <td class="num">${formatMoney(entry.revenue)}</td>
            <td class="num">${MV.store.getEntryMemoryCount(entry) || "—"}</td>
            ${extraKeys
              .map((k) => `<td style="white-space:nowrap">${esc(entry.extraColumns?.[k] || "—")}</td>`)
              .join("")}
          </tr>
        `;
      })
      .join("");

    return `<table class="data-table">${headerHtml}<tbody>${rowsHtml}</tbody></table>`;
  }

  function renderColorLegendBar() {
    const bar = document.getElementById("color-legend-bar");
    if (!bar) return;
    const { colorScale, filters } = MV.store.state;

    const allActive = filters.colorId === "all" ? " is-active" : "";
    const chips = colorScale
      .map((c) => {
        const active = filters.colorId === c.id ? " is-active" : "";
        return `
          <button
            type="button"
            class="color-filter-chip${active}"
            data-color-filter="${esc(c.id)}"
            title="${esc(c.label)}"
          >
            ${renderSwatch(c)}
            <span>${esc(c.shortLabel)}</span>
          </button>
        `;
      })
      .join("");

    bar.innerHTML = `
      <span class="color-legend-label">Color Scale</span>
      <button type="button" class="color-filter-chip${allActive}" data-color-filter="all">All</button>
      ${chips}
    `;
  }

  function populateGenreFilter() {
    const sel = document.getElementById("filter-genre");
    if (!sel) return;
    const current = MV.store.state.filters.genre;
    const genres = MV.store.getAllGenres();
    sel.innerHTML =
      `<option value="all">All Genres</option>` +
      genres.map((g) => `<option value="${esc(g)}">${esc(g)}</option>`).join("");
    sel.value = genres.includes(current) ? current : "all";
  }

  function populateLanguageFilter() {
    const sel = document.getElementById("filter-language");
    if (!sel) return;
    const current = MV.store.state.filters.language;
    const langs = MV.store.getAllLanguages();
    sel.innerHTML =
      `<option value="all">All Languages</option>` +
      langs.map((l) => `<option value="${esc(l)}">${esc(l)}</option>`).join("");
    sel.value = langs.includes(current) ? current : "all";
  }

  function renderLibrary() {
    const { state } = MV.store;
    populateGenreFilter();
    populateLanguageFilter();
    renderColorLegendBar();

    // Update reviewer lens button names
    const meBtn = document.getElementById("lens-btn-me");
    const pBtn = document.getElementById("lens-btn-partner");
    if (meBtn) meBtn.querySelector("span:last-child").textContent = state.reviewers.me.name;
    if (pBtn) pBtn.querySelector("span:last-child").textContent = state.reviewers.partner.name;

    // Sync active segmented controls
    document.querySelectorAll("#lens-toggle .segmented-btn").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.lens === state.lens);
    });
    document.querySelectorAll("#layout-toggle .segmented-btn").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.layout === state.layout);
    });

    // Sync filter controls
    const hasActiveFilter =
      state.search.trim() !== "" ||
      state.filters.type !== "all" ||
      state.filters.status !== "all" ||
      state.filters.genre !== "all" ||
      state.filters.language !== "all" ||
      state.filters.colorId !== "all" ||
      state.filters.memoriesOnly;

    const resetBtn = document.getElementById("btn-reset-filters");
    if (resetBtn) resetBtn.hidden = !hasActiveFilter;

    const memToggle = document.getElementById("filter-memories");
    if (memToggle) {
      memToggle.classList.toggle("is-active", state.filters.memoriesOnly);
      memToggle.setAttribute("aria-pressed", String(state.filters.memoriesOnly));
    }

    const entries = MV.store.getFilteredEntries();
    const countEl = document.getElementById("result-count");
    if (countEl) {
      countEl.textContent = `${entries.length} of ${state.entries.length} titles`;
    }

    const mobileCountEl = document.getElementById("mobile-result-count");
    if (mobileCountEl) {
      mobileCountEl.textContent =
        entries.length === state.entries.length
          ? `${entries.length} title${entries.length === 1 ? "" : "s"}`
          : `${entries.length} of ${state.entries.length}`;
    }

    const secondaryFilterCount =
      (state.filters.type !== "all" ? 1 : 0) +
      (state.filters.status !== "all" ? 1 : 0) +
      (state.filters.genre !== "all" ? 1 : 0) +
      (state.filters.language !== "all" ? 1 : 0) +
      (state.filters.memoriesOnly ? 1 : 0);
    const mobileFilterBadge = document.getElementById("mobile-filter-badge");
    if (mobileFilterBadge) {
      mobileFilterBadge.hidden = secondaryFilterCount === 0;
      mobileFilterBadge.textContent = String(secondaryFilterCount);
    }
    const mobileFilterBtn = document.getElementById("btn-mobile-filters");
    if (mobileFilterBtn) {
      mobileFilterBtn.classList.toggle("is-active", secondaryFilterCount > 0);
    }

    // Prominent 1-click "Fetch Posters & Info (N)" button whenever titles need posters/meta
    const fetchBtn = document.getElementById("btn-fetch-all-posters");
    if (fetchBtn && MV.importer) {
      const needCount = state.entries.filter((e) => MV.importer.needsEnrichment(e)).length;
      fetchBtn.hidden = needCount === 0;
      if (needCount > 0) {
        fetchBtn.textContent = `Fetch Posters & Info (${needCount})`;
      }
    }

    // "Did you mean?" fuzzy autocorrect banner
    const dymEl = document.getElementById("search-did-you-mean");
    if (dymEl) {
      const suggestion = MV.store.getSearchSuggestion(state.search);
      if (suggestion) {
        dymEl.hidden = false;
        dymEl.innerHTML = `<span>Did you mean</span><button type="button" class="link-btn" id="btn-apply-dym">${esc(
          suggestion
        )}</button><span>?</span>`;
        dymEl.querySelector("#btn-apply-dym")?.addEventListener("click", () => {
          const searchEl = document.getElementById("global-search");
          if (searchEl) searchEl.value = suggestion;
          MV.store.setSearch(suggestion);
        });
      } else {
        dymEl.hidden = true;
        dymEl.innerHTML = "";
      }
    }

    const gridEl = document.getElementById("poster-grid");
    const tableEl = document.getElementById("table-container");
    const emptyEl = document.getElementById("library-empty");

    if (entries.length === 0) {
      gridEl.hidden = true;
      tableEl.hidden = true;
      emptyEl.hidden = false;
      if (state.entries.length === 0) {
        emptyEl.innerHTML = `
          <h3>Your vault is ready for your list</h3>
          <p>No fake sample movies here — import your Excel (<code>.xlsx</code>) or CSV spreadsheet (cell fill colors &amp; borders are read automatically) or add your first title.</p>
          <div style="display:flex;gap:var(--space-2);justify-content:center;flex-wrap:wrap">
            <button type="button" class="btn btn-primary" id="btn-empty-import-sheet">Import Excel / CSV Sheet</button>
            <button type="button" class="btn" id="btn-empty-add-title">+ Add First Title</button>
          </div>
        `;
      } else {
        emptyEl.innerHTML = `
          <h3>No matching titles in your vault</h3>
          <p>Try clearing a filter or check the unowned matches below.</p>
          <button type="button" class="btn btn-primary" id="btn-empty-reset">Clear All Filters</button>
        `;
      }
      if (MV.uiExplore) MV.uiExplore.render();
      return;
    }

    emptyEl.hidden = true;
    const attachFallbacks = (root) => {
      root.querySelectorAll("img[data-fallback-src]").forEach((img) => {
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
    };

    if (state.layout === "grid") {
      tableEl.hidden = true;
      gridEl.hidden = false;
      gridEl.innerHTML = entries.map(renderPosterCard).join("");
      attachFallbacks(gridEl);
    } else {
      gridEl.hidden = true;
      tableEl.hidden = false;
      tableEl.innerHTML = renderTable(entries);
      attachFallbacks(tableEl);
    }

    if (MV.uiExplore) MV.uiExplore.render();
  }

  MV.uiLibrary = {
    render: renderLibrary,
    renderColorPill,
    renderSwatch,
    formatMoney,
    esc,
  };
})(window);
