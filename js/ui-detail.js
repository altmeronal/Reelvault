/* ==========================================================================
   Movie & TV Vault — Detail Modal, Dual Reviewer Editor, Season Dropdown & Memories
   ========================================================================== */

(function (global) {
  const MV = (global.MovieVault = global.MovieVault || {});

  function esc(str) {
    return MV.uiLibrary.esc(str);
  }

  function formatRuntime(entry) {
    if (entry.type === "tv") {
      const parts = [];
      if (entry.seasons) parts.push(`${entry.seasons} Season${entry.seasons > 1 ? "s" : ""}`);
      if (entry.episodes) parts.push(`${entry.episodes} Episodes`);
      if (entry.runtimeMinutes) parts.push(`~${entry.runtimeMinutes}m/ep`);
      return parts.join(" \u00B7 ") || "TV Series";
    }
    if (!entry.runtimeMinutes) return "Feature Film";
    const h = Math.floor(entry.runtimeMinutes / 60);
    const m = entry.runtimeMinutes % 60;
    return h > 0 ? `${h}h ${m}m` : `${m}m`;
  }

  function renderStarSvg(fillState) {
    // fillState: "full" | "half" | "empty"
    const starPath =
      "M12 2.4l2.92 5.92 6.53.95-4.72 4.6 1.11 6.5L12 17.3l-5.84 3.07 1.11-6.5-4.72-4.6 6.53-.95L12 2.4z";
    if (fillState === "full") {
      return `<svg class="star-svg" viewBox="0 0 24 24"><path d="${starPath}" fill="#e5b84b" stroke="#e5b84b" stroke-width="1.2"/></svg>`;
    }
    if (fillState === "half") {
      const clipId = "half-" + Math.random().toString(36).slice(2, 8);
      return `<svg class="star-svg" viewBox="0 0 24 24">
        <defs><clipPath id="${clipId}"><rect x="0" y="0" width="12" height="24"/></clipPath></defs>
        <path d="${starPath}" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="1.4"/>
        <path d="${starPath}" fill="#e5b84b" clip-path="url(#${clipId})"/>
      </svg>`;
    }
    return `<svg class="star-svg" viewBox="0 0 24 24"><path d="${starPath}" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="1.4"/></svg>`;
  }

  function renderStarPicker(reviewerKey, value) {
    const val = Number(value) || 0;
    let slots = "";
    for (let i = 1; i <= 5; i++) {
      let state = "empty";
      if (val >= i) state = "full";
      else if (val >= i - 0.5) state = "half";

      slots += `
        <span class="star-slot">
          <button type="button" class="star-half-hit star-half-hit--left" data-star-rev="${reviewerKey}" data-star-val="${i - 0.5}" title="${i - 0.5} stars" aria-label="Rate ${i - 0.5} stars"></button>
          <button type="button" class="star-half-hit star-half-hit--right" data-star-rev="${reviewerKey}" data-star-val="${i}" title="${i} stars" aria-label="Rate ${i} stars"></button>
          ${renderStarSvg(state)}
        </span>
      `;
    }
    return `
      <div class="star-picker">
        <div class="star-row">${slots}</div>
        <span class="star-value-label">${val > 0 ? val.toFixed(1) + " / 5" : "None"}</span>
        ${
          val > 0
            ? `<button type="button" class="swatch-clear-btn" data-star-rev="${reviewerKey}" data-star-val="0">Clear</button>`
            : ""
        }
      </div>
    `;
  }

  function renderReviewCard(entry, reviewerKey, reviewObj, scopeLabel) {
    const { reviewers, colorScale } = MV.store.state;
    const revMeta = reviewers[reviewerKey];
    const selectedColor = MV.store.getColorById(reviewObj?.colorId);

    const swatches = colorScale
      .map((c) => {
        const isSel = reviewObj?.colorId === c.id ? " is-selected" : "";
        const isBordered = c.bordered ? " swatch-option--bordered" : "";
        return `
          <button
            type="button"
            class="swatch-option${isBordered}${isSel}"
            style="background:${esc(c.hex)}"
            data-pick-rev="${reviewerKey}"
            data-pick-color="${esc(c.id)}"
            title="${esc(c.label)}"
            aria-label="${esc(c.label)}"
          ></button>
        `;
      })
      .join("");

    return `
      <div class="review-card">
        <div class="review-card-head">
          <div class="reviewer-heading">
            <span class="rev-dot rev-dot--${reviewerKey}"></span>
            <span>${esc(revMeta.name)}</span>
          </div>
          <span class="tag-chip">${esc(scopeLabel)}</span>
        </div>

        <div>
          <span class="field-label">Color Rating (Spreadsheet Scale)</span>
          <div class="color-picker-grid">
            ${swatches}
            ${
              selectedColor
                ? `<button type="button" class="swatch-clear-btn" data-pick-rev="${reviewerKey}" data-pick-color="">Clear</button>`
                : ""
            }
          </div>
          <div class="swatch-selected-caption">
            ${
              selectedColor
                ? `<strong>${esc(selectedColor.shortLabel)}:</strong> ${esc(selectedColor.label)}`
                : `<span style="color:var(--text-muted)">No color rating selected</span>`
            }
          </div>
        </div>

        <div>
          <span class="field-label">Optional Star Rating (0.5 – 5.0)</span>
          ${renderStarPicker(reviewerKey, reviewObj?.stars)}
        </div>

        <div class="form-field">
          <div class="watch-log-header">
            <label for="rev-date-${reviewerKey}" class="field-label">Watch Log (Rewatches)</label>
            <span class="watch-log-count">${(() => {
              const dates = MV.store.getWatchDates(reviewObj);
              if (!dates.length) return "No dates logged";
              if (dates.length === 1) return "1 watch";
              return `${dates.length} watches (${dates.length - 1} rewatch${dates.length > 2 ? "es" : ""})`;
            })()}</span>
          </div>
          <div class="watch-log-controls">
            <input
              type="date"
              id="rev-date-${reviewerKey}"
              class="text-input"
              data-watch-input="${reviewerKey}"
              value=""
            />
            <button type="button" class="btn btn-sm" data-add-watch="${reviewerKey}">+ Log</button>
            <button type="button" class="btn btn-sm btn-ghost" data-add-watch-today="${reviewerKey}">Today</button>
          </div>
          ${(() => {
            const dates = MV.store.getWatchDates(reviewObj);
            if (!dates.length) return "";
            const total = dates.length;
            const chips = dates
              .map((d, idx) => {
                // dates are sorted newest-first; oldest is 1st watch
                const chronoIndex = total - idx;
                const tag =
                  total === 1
                    ? ""
                    : chronoIndex === 1
                    ? `<span class="watch-date-tag">1st</span>`
                    : `<span class="watch-date-tag">Rewatch #${chronoIndex - 1}</span>`;
                return `
                  <span class="watch-date-chip">
                    ${tag}
                    <span>${esc(d)}</span>
                    <button type="button" class="watch-date-remove" data-remove-watch-rev="${reviewerKey}" data-remove-watch-date="${esc(d)}" title="Remove ${esc(d)}" aria-label="Remove watch date ${esc(d)}">&times;</button>
                  </span>
                `;
              })
              .join("");
            return `<div class="watch-date-list">${chips}</div>`;
          })()}
        </div>

        <div class="form-field">
          <label for="rev-notes-${reviewerKey}">Written Review / Notes</label>
          <textarea
            id="rev-notes-${reviewerKey}"
            class="textarea-control"
            data-rev-notes="${reviewerKey}"
            placeholder="Add thoughts, favorite scenes, who you watched with..."
          >${esc(reviewObj?.notes || "")}</textarea>
        </div>
      </div>
    `;
  }

  function renderSeasonBar(entry) {
    if (entry.type !== "tv") return "";
    const { activeDetailSeason } = MV.store.state;
    const seasons = entry.seasonsData || [];

    const options =
      `<option value="overall"${activeDetailSeason === "overall" ? " selected" : ""}>Overall Series</option>` +
      seasons
        .map(
          (s) =>
            `<option value="${s.seasonNumber}"${
              Number(activeDetailSeason) === s.seasonNumber ? " selected" : ""
            }>${esc(s.label)}${s.year ? " (" + s.year + ")" : ""}${
              s.episodes ? " \u00B7 " + s.episodes + " eps" : ""
            }</option>`
        )
        .join("");

    const pills = seasons
      .map((s) => {
        const isActive = Number(activeDetailSeason) === s.seasonNumber ? " is-active" : "";
        const cMe = MV.store.getColorById(s.reviews?.me?.colorId);
        const cPartner = MV.store.getColorById(s.reviews?.partner?.colorId);
        return `
          <button type="button" class="season-pill-btn${isActive}" data-season-jump="${s.seasonNumber}">
            <span>S${s.seasonNumber}</span>
            ${cMe ? MV.uiLibrary.renderSwatch(cMe) : ""}
            ${cPartner ? MV.uiLibrary.renderSwatch(cPartner) : ""}
          </button>
        `;
      })
      .join("");

    return `
      <div class="season-bar">
        <div class="season-bar-left">
          <label for="detail-season-select" style="font-size:var(--text-xs);font-weight:700;text-transform:uppercase;letter-spacing:0.04em;color:var(--text-muted)">
            Series Scope
          </label>
          <select id="detail-season-select" class="select-control">
            ${options}
          </select>
          <button type="button" class="btn btn-sm" id="btn-add-season">+ Add Season</button>
        </div>
        <div class="season-overview-pills">
          <button type="button" class="season-pill-btn${activeDetailSeason === "overall" ? " is-active" : ""}" data-season-jump="overall">Overall</button>
          ${pills}
        </div>
      </div>
    `;
  }

  function renderMemoriesSection(entry) {
    const memories = entry.memories || [];
    const displayCount = MV.store.getEntryMemoryCount(entry);
    const isLoading = !entry.memoriesLoaded && displayCount > 0;
    const cardsHtml = isLoading
      ? `<p style="font-size:var(--text-sm);color:var(--text-muted)">Loading ${displayCount} saved memor${displayCount > 1 ? "ies" : "y"} from IndexedDB...</p>`
      : memories.length
      ? `<div class="memories-grid">
          ${memories
            .map(
              (mem, idx) => `
              <div class="memory-card">
                <button type="button" class="memory-thumb-btn" data-open-lightbox="${idx}" title="Open full-screen viewer">
                  <img src="${mem.src}" alt="${esc(mem.caption)}" />
                </button>
                <div class="memory-meta">
                  <input
                    type="text"
                    class="memory-caption-input"
                    data-memory-caption="${esc(mem.id)}"
                    value="${esc(mem.caption)}"
                    aria-label="Memory caption"
                  />
                  <div class="memory-meta-row">
                    <span>${esc(mem.date || "")}</span>
                    <button type="button" class="btn btn-sm btn-ghost" data-delete-memory="${esc(mem.id)}" title="Remove memory">Remove</button>
                  </div>
                </div>
              </div>
            `
            )
            .join("")}
        </div>`
      : `<p style="font-size:var(--text-sm);color:var(--text-muted)">No tickets, receipts, or photos attached yet. Drop an image above to save it straight to your offline vault.</p>`;

    return `
      <section class="detail-section">
        <div class="section-header">
          <h3 class="section-title">Memories &amp; Receipts (${displayCount})</h3>
          <span style="font-size:var(--text-xs);color:var(--text-muted)">Auto-compressed via Canvas &middot; Saved in IndexedDB</span>
        </div>

        <div class="dropzone" id="memory-dropzone">
          <p class="dropzone-title">Drag &amp; drop ticket stubs, receipts, or date photos here</p>
          <p class="dropzone-sub">Images are resized &amp; compressed client-side and stored locally in IndexedDB</p>
          <input type="file" id="memory-file-input" accept="image/*" multiple hidden />
          <button type="button" class="btn btn-sm btn-primary" id="btn-trigger-memory-upload">Choose Images</button>
        </div>

        ${cardsHtml}
      </section>
    `;
  }

  function renderDetailModal() {
    const backdrop = document.getElementById("detail-modal");
    const panel = document.getElementById("detail-modal-content");
    const { activeDetailId, activeDetailSeason, activeDetailLens, reviewers } = MV.store.state;

    if (!activeDetailId) {
      delete panel.dataset.renderedKey;
      backdrop.hidden = true;
      return;
    }

    const entry = MV.store.getEntryById(activeDetailId);
    if (!entry) {
      delete panel.dataset.renderedKey;
      backdrop.hidden = true;
      return;
    }

    backdrop.hidden = false;

    const renderKey = `${entry.id}|${activeDetailSeason}|${activeDetailLens}`;
    const activeEl = typeof document !== "undefined" ? document.activeElement : null;
    const isTypingInPanel = Boolean(
      activeEl &&
        panel.contains &&
        panel.contains(activeEl) &&
        activeEl.matches &&
        activeEl.matches('textarea, input[type="text"], input:not([type]), input[type="search"], input[type="url"]')
    );
    if (panel.dataset.renderedKey === renderKey && isTypingInPanel) {
      renderMemoriesOnly();
      return;
    }

    let activeReviews = entry.reviews || { me: {}, partner: {} };
    let scopeLabel = entry.type === "tv" ? "Overall Series" : "Film Review";

    if (entry.type === "tv" && activeDetailSeason !== "overall") {
      const seasonObj = (entry.seasonsData || []).find(
        (s) => s.seasonNumber === Number(activeDetailSeason)
      );
      if (seasonObj) {
        activeReviews = seasonObj.reviews || { me: {}, partner: {} };
        scopeLabel = seasonObj.label;
      }
    }

    const extraEntries = Object.entries(entry.extraColumns || {});
    const pinRev = activeDetailLens === "partner" ? "partner" : "me";
    const isFavEntry = MV.store.isFavoriteEntry(pinRev, entry.id);
    const favTypeLabel = entry.type === "tv" ? "TV Show" : "Movie";
    const isDirFav = entry.director ? MV.store.isFavoritePerson(pinRev, "directors", entry.director) : false;

    const reviewsHtml =
      activeDetailLens === "both"
        ? `
          <div class="reviews-grid">
            ${renderReviewCard(entry, "me", activeReviews.me, scopeLabel)}
            ${renderReviewCard(entry, "partner", activeReviews.partner, scopeLabel)}
          </div>
        `
        : `
          <div class="reviews-grid reviews-grid--single">
            ${renderReviewCard(entry, activeDetailLens, activeReviews[activeDetailLens], scopeLabel)}
          </div>
        `;

    panel.innerHTML = `
      <div class="detail-hero" style="background-image:url('${entry.backdropUrl}')">
        <button type="button" class="detail-close-btn" id="detail-close-btn" aria-label="Close details">&times;</button>
        <img class="detail-poster" src="${entry.posterUrl}" alt="${esc(entry.title)} poster" />
        <div class="detail-hero-meta">
          <div class="detail-kicker">
            <span class="poster-chip">${entry.type === "tv" ? "TV Series" : "Movie"}</span>
            <span class="poster-chip">${esc(MV.store.getEntryLanguage(entry))}</span>
            ${entry.releaseYear ? `<span class="poster-chip">${entry.releaseYear}</span>` : ""}
            <span class="poster-chip">${esc(formatRuntime(entry))}</span>
            ${
              entry.externalRatings?.imdb
                ? `<span class="poster-chip">IMDb ${entry.externalRatings.imdb.toFixed(1)}</span>`
                : ""
            }
            ${
              entry.externalRatings?.tmdb
                ? `<span class="poster-chip">TMDB ${entry.externalRatings.tmdb.toFixed(1)}</span>`
                : ""
            }
          </div>
          <h2 class="detail-title" id="detail-modal-title">${esc(entry.title)}</h2>
          <div class="detail-facts">
            ${
              entry.director
                ? `<span style="display:inline-flex;align-items:center;gap:4px">Directed / Created by <button type="button" class="btn btn-sm btn-ghost" style="padding:0 4px;min-height:auto;color:var(--accent)" data-filter-person="${esc(entry.director)}">${esc(entry.director)}</button><button type="button" class="pin-inline-btn${isDirFav ? " is-fav-active" : ""}" data-detail-pin-kind="directors" data-detail-pin-person="${esc(entry.director)}" title="${isDirFav ? "Remove from" : "Pin to"} ${esc(reviewers[pinRev].name)}'s Favorite Directors" aria-label="${isDirFav ? "Unpin" : "Pin"} ${esc(entry.director)}">${isDirFav ? "&#9733;" : "&#9734;"}</button></span>`
                : ""
            }
            <label style="display:inline-flex;align-items:center;gap:6px">
              <span style="color:var(--text-muted)">Status:</span>
              <select id="detail-status-select" class="select-control" style="min-height:30px;padding:0.15rem 0.5rem;font-size:var(--text-xs)">
                <option value="watched"${entry.status === "watched" ? " selected" : ""}>Watched</option>
                <option value="watching"${entry.status === "watching" ? " selected" : ""}>Watching</option>
                <option value="watchlist"${entry.status === "watchlist" ? " selected" : ""}>Watchlist</option>
              </select>
            </label>
          </div>
          <div class="detail-hero-actions">
            <button type="button" class="btn btn-sm${isFavEntry ? " is-fav-active" : ""}" id="btn-detail-toggle-fav">
              ${isFavEntry ? "&#9733;" : "&#9734;"} Fav ${favTypeLabel}
            </button>
            ${
              MV.importer && MV.importer.needsEnrichment(entry)
                ? `<button type="button" class="btn btn-sm btn-primary" id="btn-detail-fetch-meta">Fetch Poster &amp; Info</button>`
                : ""
            }
            <button type="button" class="btn btn-sm" id="btn-edit-entry">Edit Details</button>
            <button type="button" class="btn btn-sm btn-danger" id="btn-delete-entry">Delete</button>
          </div>
        </div>
      </div>

      <div class="modal-body">
        <div class="delete-confirm-bar" id="detail-delete-confirm" hidden>
          <span>Delete <strong>${esc(entry.title)}</strong>${
            MV.store.getEntryMemoryCount(entry) > 0
              ? ` and its ${MV.store.getEntryMemoryCount(entry)} attached memor${
                  MV.store.getEntryMemoryCount(entry) > 1 ? "ies" : "y"
                }`
              : ""
          }? This cannot be undone.</span>
          <div class="delete-confirm-actions">
            <button type="button" class="btn btn-sm" id="btn-cancel-delete">Cancel</button>
            <button type="button" class="btn btn-sm btn-danger" id="btn-confirm-delete">Confirm Delete</button>
          </div>
        </div>

        <!-- Overview & Cast -->
        <section class="detail-section">
          ${entry.synopsis ? `<p class="synopsis-text">${esc(entry.synopsis)}</p>` : ""}

          <div class="chip-list" style="margin-bottom:var(--space-4)">
            ${(entry.genres || [])
              .map(
                (g) =>
                  `<button type="button" class="tag-chip tag-chip--clickable" data-filter-genre="${esc(g)}">${esc(g)}</button>`
              )
              .join("")}
          </div>

          <div class="meta-grid">
            <div class="meta-tile" style="grid-column: span 2">
              <div class="meta-tile-label">Top Cast (Click to filter)</div>
              <div class="chip-list" style="margin-top:6px">
                ${
                  (entry.cast || []).length
                    ? entry.cast
                        .map((actor) => {
                          const pinned = MV.store.isFavoritePerson(pinRev, "actors", actor);
                          return `
                            <span class="chip-pair${pinned ? " is-fav-active" : ""}">
                              <button type="button" class="chip-pair-label" data-filter-person="${esc(actor)}">${esc(actor)}</button>
                              <button
                                type="button"
                                class="chip-pair-star"
                                data-detail-pin-kind="actors"
                                data-detail-pin-person="${esc(actor)}"
                                title="${pinned ? "Remove from" : "Pin to"} ${esc(reviewers[pinRev].name)}'s Favorite Actors"
                                aria-label="${pinned ? "Unpin" : "Pin"} ${esc(actor)}"
                              >${pinned ? "&#9733;" : "&#9734;"}</button>
                            </span>
                          `;
                        })
                        .join("")
                    : `<span style="color:var(--text-muted);font-size:var(--text-xs)">Not listed</span>`
                }
              </div>
            </div>
            ${
              entry.type === "movie"
                ? `
                  <div class="meta-tile">
                    <div class="meta-tile-label">Budget</div>
                    <div class="meta-tile-value tabular-nums">${MV.uiLibrary.formatMoney(entry.budget)}</div>
                  </div>
                  <div class="meta-tile">
                    <div class="meta-tile-label">Box Office Revenue</div>
                    <div class="meta-tile-value tabular-nums">${MV.uiLibrary.formatMoney(entry.revenue)}</div>
                  </div>
                `
                : ""
            }
          </div>
        </section>

        <!-- Dual Reviewer Ratings & TV Season Selector -->
        <section class="detail-section">
          <div class="section-header">
            <h3 class="section-title">Ratings &amp; Reviews</h3>
            <div class="segmented" id="detail-lens-toggle">
              <button type="button" class="segmented-btn${activeDetailLens === "both" ? " is-active" : ""}" data-detail-lens="both">Side-by-Side</button>
              <button type="button" class="segmented-btn${activeDetailLens === "me" ? " is-active" : ""}" data-detail-lens="me">
                <span class="rev-dot rev-dot--me"></span>${esc(reviewers.me.name)}
              </button>
              <button type="button" class="segmented-btn${activeDetailLens === "partner" ? " is-active" : ""}" data-detail-lens="partner">
                <span class="rev-dot rev-dot--partner"></span>${esc(reviewers.partner.name)}
              </button>
            </div>
          </div>

          ${renderSeasonBar(entry)}
          ${reviewsHtml}
        </section>

        <!-- Spreadsheet Extra Columns (Preserves every column from user's sheet) -->
        <section class="detail-section">
          <div class="section-header">
            <h3 class="section-title">Spreadsheet &amp; Custom Columns</h3>
            <span style="font-size:var(--text-xs);color:var(--text-muted)">Every extra column from your sheet is preserved here &amp; in Table View</span>
          </div>
          <div class="meta-grid" style="margin-bottom:var(--space-3)">
            ${
              extraEntries.length
                ? extraEntries
                    .map(
                      ([k, v]) => `
                      <div class="meta-tile">
                        <div class="meta-tile-head">
                          <div class="meta-tile-label">${esc(k)}</div>
                          <button type="button" class="meta-tile-remove" data-delete-extra-col="${esc(k)}" title="Remove column ${esc(k)}" aria-label="Remove ${esc(k)}">&times;</button>
                        </div>
                        <div class="meta-tile-value">${esc(v)}</div>
                      </div>
                    `
                    )
                    .join("")
                : `<p style="font-size:var(--text-xs);color:var(--text-muted)">No extra spreadsheet columns on this entry yet.</p>`
            }
          </div>
          <form id="extra-col-form" style="display:flex;gap:var(--space-2);flex-wrap:wrap">
            <input type="text" id="extra-col-key" class="text-input" placeholder="Column name (e.g., Platform)" style="flex:1 1 160px;min-height:34px" />
            <input type="text" id="extra-col-val" class="text-input" placeholder="Value (e.g., IMAX, Netflix)" style="flex:1 1 180px;min-height:34px" />
            <button type="submit" class="btn btn-sm">+ Add Field</button>
          </form>
        </section>

        <!-- Memories & Receipts -->
        <div id="detail-memories-host">${renderMemoriesSection(entry)}</div>
      </div>
    `;

    panel.dataset.renderedKey = renderKey;
    bindDetailEvents(entry);
  }

  function bindMemoryEvents(host, entry) {
    if (!host || !entry) return;
    // Memory uploads (file picker + drag-and-drop)
    const fileInput = host.querySelector("#memory-file-input");
    const dropzone = host.querySelector("#memory-dropzone");
    host.querySelector("#btn-trigger-memory-upload")?.addEventListener("click", () => {
      fileInput?.click();
    });

    async function handleFiles(fileList) {
      const files = Array.from(fileList || []).filter((f) => f.type.startsWith("image/"));
      if (!files.length) return;
      for (const file of files) {
        try {
          const compressed = await MV.store.compressImageFile(file);
          await MV.store.addMemory(entry.id, {
            caption: file.name.replace(/\.[^.]+$/, ""),
            date: new Date().toISOString().slice(0, 10),
            blob: compressed.blob,
            src: compressed.src,
          });
        } catch {
          MV.toast(`Could not read ${file.name}`);
        }
      }
      MV.toast(`Attached ${files.length} compressed memor${files.length > 1 ? "ies" : "y"}`);
    }

    fileInput?.addEventListener("change", (e) => {
      handleFiles(e.target.files);
      e.target.value = "";
    });

    if (dropzone) {
      ["dragenter", "dragover"].forEach((ev) => {
        dropzone.addEventListener(ev, (e) => {
          e.preventDefault();
          dropzone.classList.add("is-dragover");
        });
      });
      ["dragleave", "drop"].forEach((ev) => {
        dropzone.addEventListener(ev, (e) => {
          e.preventDefault();
          dropzone.classList.remove("is-dragover");
        });
      });
      dropzone.addEventListener("drop", (e) => {
        handleFiles(e.dataTransfer?.files);
      });
    }

    // Memory captions (debounced IDB save on input, immediate flush + cloud sync on blur), delete, lightbox
    host.querySelectorAll("[data-memory-caption]").forEach((inp) => {
      inp.addEventListener("input", () => {
        MV.store.updateMemoryCaption(entry.id, inp.dataset.memoryCaption, inp.value, false);
      });
      inp.addEventListener("blur", () => {
        MV.store.updateMemoryCaption(entry.id, inp.dataset.memoryCaption, inp.value, true);
      });
    });

    host.querySelectorAll("[data-delete-memory]").forEach((btn) => {
      btn.addEventListener("click", () => {
        MV.store.deleteMemory(entry.id, btn.dataset.deleteMemory);
        MV.toast("Memory removed.");
      });
    });

    host.querySelectorAll("[data-open-lightbox]").forEach((btn) => {
      btn.addEventListener("click", () => {
        MV.store.openLightbox(entry.id, Number(btn.dataset.openLightbox));
      });
    });
  }

  function renderMemoriesOnly() {
    const entry = MV.store.getEntryById(MV.store.state.activeDetailId);
    const host = document.getElementById("detail-memories-host");
    if (!entry || !host) return;
    const activeEl = typeof document !== "undefined" ? document.activeElement : null;
    if (activeEl && host.contains && host.contains(activeEl)) {
      return;
    }
    host.innerHTML = renderMemoriesSection(entry);
    bindMemoryEvents(host, entry);
  }

  function bindDetailEvents(entry) {
    const panel = document.getElementById("detail-modal-content");
    const { activeDetailSeason, activeDetailLens, reviewers } = MV.store.state;
    const pinRev = activeDetailLens === "partner" ? "partner" : "me";

    panel.querySelector(".detail-poster")?.addEventListener(
      "error",
      (e) => {
        const fallback = MV.store.getFallbackPoster(entry);
        if (e.target.src !== fallback) e.target.src = fallback;
      },
      { once: true }
    );

    panel.querySelector("#detail-close-btn")?.addEventListener("click", () => {
      MV.store.closeDetail();
    });

    panel.querySelector("#btn-detail-fetch-meta")?.addEventListener("click", async () => {
      const btn = panel.querySelector("#btn-detail-fetch-meta");
      if (btn) {
        btn.disabled = true;
        btn.textContent = "Fetching...";
      }
      try {
        const res = await MV.importer.enrichSingleEntry(entry, MV.store.state.apiKeys);
        if (res.updated) {
          MV.toast(`Updated poster & details for "${entry.title}"!`);
        } else {
          MV.toast(`Couldn't find newer poster or details for "${entry.title}".`);
        }
      } catch (err) {
        MV.toast(err?.message || "Fetch failed.");
      }
    });

    panel.querySelector("#btn-detail-toggle-fav")?.addEventListener("click", () => {
      const res = MV.store.toggleFavoriteEntry(pinRev, entry.id);
      MV.toast(
        res.added
          ? `Pinned "${entry.title}" to ${reviewers[pinRev].name}'s Favorites!`
          : `Removed "${entry.title}" from ${reviewers[pinRev].name}'s Favorites.`
      );
    });

    panel.querySelectorAll("[data-detail-pin-person]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const person = btn.dataset.detailPinPerson;
        const kind = btn.dataset.detailPinKind;
        const label = kind === "directors" ? "Favorite Directors" : "Favorite Actors";
        const res = MV.store.toggleFavoritePerson(pinRev, kind, person);
        MV.toast(
          res.added
            ? `Pinned ${person} to ${reviewers[pinRev].name}'s ${label}!`
            : `Removed ${person} from ${reviewers[pinRev].name}'s ${label}.`
        );
      });
    });

    panel.querySelector("#btn-edit-entry")?.addEventListener("click", () => {
      MV.uiSettings.openEditModal(entry.id);
    });

    const deleteConfirmBar = panel.querySelector("#detail-delete-confirm");
    panel.querySelector("#btn-delete-entry")?.addEventListener("click", () => {
      if (deleteConfirmBar) deleteConfirmBar.hidden = false;
    });
    panel.querySelector("#btn-cancel-delete")?.addEventListener("click", () => {
      if (deleteConfirmBar) deleteConfirmBar.hidden = true;
    });
    panel.querySelector("#btn-confirm-delete")?.addEventListener("click", async () => {
      const title = entry.title;
      await MV.store.deleteEntry(entry.id);
      MV.toast(`Deleted "${title}".`);
    });

    panel.querySelector("#detail-status-select")?.addEventListener("change", (e) => {
      MV.store.updateEntryStatus(entry.id, e.target.value);
      MV.toast("Status updated.");
    });

    // Detail reviewer lens toggle
    panel.querySelectorAll("[data-detail-lens]").forEach((btn) => {
      btn.addEventListener("click", () => {
        MV.store.setDetailLens(btn.dataset.detailLens);
      });
    });

    // TV Season dropdown & quick pills
    panel.querySelector("#detail-season-select")?.addEventListener("change", (e) => {
      const val = e.target.value;
      MV.store.setDetailSeason(val === "overall" ? "overall" : Number(val));
    });

    panel.querySelectorAll("[data-season-jump]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const val = btn.dataset.seasonJump;
        MV.store.setDetailSeason(val === "overall" ? "overall" : Number(val));
      });
    });

    panel.querySelector("#btn-add-season")?.addEventListener("click", () => {
      const num = MV.store.addSeason(entry.id);
      if (num) MV.toast(`Added Season ${num}`);
    });

    // Color rating pickers
    panel.querySelectorAll("[data-pick-color]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const rev = btn.dataset.pickRev;
        const colorId = btn.dataset.pickColor || null;
        MV.store.updateReview(entry.id, rev, { colorId }, activeDetailSeason);
      });
    });

    // Half-star pickers
    panel.querySelectorAll("[data-star-val]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const rev = btn.dataset.starRev;
        const val = Number(btn.dataset.starVal);
        MV.store.updateReview(entry.id, rev, { stars: val > 0 ? val : null }, activeDetailSeason);
      });
    });

    // Rewatch log controls (+ Log, Today, Enter key, Remove)
    panel.querySelectorAll("[data-add-watch]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const rev = btn.dataset.addWatch;
        const inp = panel.querySelector(`[data-watch-input="${rev}"]`);
        if (!inp || !inp.value) {
          MV.toast("Pick a watch date first (or click Today).");
          return;
        }
        MV.store.addWatchDate(entry.id, rev, inp.value, activeDetailSeason);
        MV.toast(`Logged watch date ${inp.value}.`);
      });
    });

    panel.querySelectorAll("[data-watch-input]").forEach((inp) => {
      inp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          const rev = inp.dataset.watchInput;
          if (inp.value) {
            MV.store.addWatchDate(entry.id, rev, inp.value, activeDetailSeason);
            MV.toast(`Logged watch date ${inp.value}.`);
          }
        }
      });
    });

    panel.querySelectorAll("[data-add-watch-today]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const rev = btn.dataset.addWatchToday;
        const today = new Date().toISOString().slice(0, 10);
        MV.store.addWatchDate(entry.id, rev, today, activeDetailSeason);
        MV.toast(`Logged today (${today}).`);
      });
    });

    panel.querySelectorAll("[data-remove-watch-date]").forEach((btn) => {
      btn.addEventListener("click", () => {
        MV.store.removeWatchDate(
          entry.id,
          btn.dataset.removeWatchRev,
          btn.dataset.removeWatchDate,
          activeDetailSeason
        );
      });
    });

    // Written notes (debounced IndexedDB save on input, immediate flush on blur)
    panel.querySelectorAll("[data-rev-notes]").forEach((ta) => {
      const rev = ta.dataset.revNotes;
      ta.addEventListener("input", (e) => {
        MV.store.saveReviewNotes(entry.id, rev, e.target.value, activeDetailSeason, false);
      });
      ta.addEventListener("blur", (e) => {
        MV.store.saveReviewNotes(entry.id, rev, e.target.value, activeDetailSeason, true);
      });
    });

    // Clickable person/genre cross-filtering
    panel.querySelectorAll("[data-filter-person]").forEach((btn) => {
      btn.addEventListener("click", () => {
        MV.store.closeDetail();
        MV.store.setView("library");
        MV.store.setSearch(btn.dataset.filterPerson);
        const searchEl = document.getElementById("global-search");
        if (searchEl) searchEl.value = btn.dataset.filterPerson;
      });
    });

    panel.querySelectorAll("[data-filter-genre]").forEach((btn) => {
      btn.addEventListener("click", () => {
        MV.store.closeDetail();
        MV.store.setView("library");
        MV.store.setFilter("genre", btn.dataset.filterGenre);
      });
    });

    // Extra spreadsheet column form & removal
    panel.querySelector("#extra-col-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const keyEl = panel.querySelector("#extra-col-key");
      const valEl = panel.querySelector("#extra-col-val");
      if (!keyEl.value.trim()) return;
      MV.store.addExtraColumn(entry.id, keyEl.value, valEl.value);
      MV.toast(`Added column "${keyEl.value.trim()}"`);
    });

    panel.querySelectorAll("[data-delete-extra-col]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const key = btn.dataset.deleteExtraCol;
        await MV.store.deleteExtraColumn(entry.id, key);
        MV.toast(`Removed column "${key}".`);
      });
    });

    // Isolated memory events
    bindMemoryEvents(panel.querySelector("#detail-memories-host"), entry);
  }

  function renderLightbox() {
    const lb = document.getElementById("lightbox");
    const { entryId, index } = MV.store.state.lightbox;
    if (!entryId) {
      lb.hidden = true;
      return;
    }
    const entry = MV.store.getEntryById(entryId);
    const memories = entry?.memories || [];
    if (!memories.length) {
      lb.hidden = true;
      return;
    }
    const safeIdx = ((index % memories.length) + memories.length) % memories.length;
    MV.store.state.lightbox.index = safeIdx;
    const mem = memories[safeIdx];

    document.getElementById("lightbox-img").src = mem.src;
    document.getElementById("lightbox-img").alt = mem.caption || "";
    document.getElementById("lightbox-title").textContent = mem.caption || entry.title;
    document.getElementById("lightbox-date").textContent = `${entry.title}${
      mem.date ? " \u00B7 " + mem.date : ""
    } (${safeIdx + 1} / ${memories.length})`;
    document.getElementById("lightbox-prev").hidden = memories.length <= 1;
    document.getElementById("lightbox-next").hidden = memories.length <= 1;
    lb.hidden = false;
  }

  MV.uiDetail = {
    render: renderDetailModal,
    renderMemoriesOnly,
    renderLightbox,
  };
})(window);
