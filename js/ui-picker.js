/* ==========================================================================
   Movie & TV Vault — "What Should We Watch Tonight?" Picker Modal
   ========================================================================== */

(function (global) {
  const MV = (global.MovieVault = global.MovieVault || {});

  const pickerState = {
    pool: "watchlist",
    type: "all",
    genre: "all",
    maxRuntime: "all",
    pickedId: null,
    seenIds: [],
  };

  function esc(str) {
    return MV.uiLibrary.esc(str);
  }

  function formatDuration(entry) {
    if (entry.type === "tv") {
      const parts = [];
      if (entry.seasons) parts.push(`${entry.seasons}S`);
      if (entry.runtimeMinutes) parts.push(`~${entry.runtimeMinutes}m/ep`);
      return parts.join(" \u00B7 ") || "TV Series";
    }
    if (!entry.runtimeMinutes) return "Film";
    const h = Math.floor(entry.runtimeMinutes / 60);
    const m = entry.runtimeMinutes % 60;
    return h > 0 ? `${h}h ${m}m` : `${m}m`;
  }

  function pickRandom(candidates) {
    if (!candidates.length) {
      pickerState.pickedId = null;
      return null;
    }
    let available = candidates.filter((e) => !pickerState.seenIds.includes(e.id));
    if (!available.length) {
      pickerState.seenIds = [];
      available = candidates.filter((e) => e.id !== pickerState.pickedId);
      if (!available.length) available = candidates;
    }
    const chosen = available[Math.floor(Math.random() * available.length)];
    pickerState.pickedId = chosen.id;
    pickerState.seenIds.push(chosen.id);
    return chosen;
  }

  function renderPicker() {
    const backdrop = document.getElementById("picker-modal");
    const panel = document.getElementById("picker-modal-content");
    if (!backdrop || !panel) return;

    const genres = MV.store.getAllGenres();
    const candidates = MV.store.getPickerCandidates({
      pool: pickerState.pool,
      type: pickerState.type,
      genre: pickerState.genre,
      maxRuntime: pickerState.maxRuntime,
    });

    const picked = candidates.find((e) => e.id === pickerState.pickedId) || null;
    const genreOptions =
      `<option value="all"${pickerState.genre === "all" ? " selected" : ""}>Any Genre</option>` +
      genres
        .map(
          (g) =>
            `<option value="${esc(g)}"${pickerState.genre === g ? " selected" : ""}>${esc(g)}</option>`
        )
        .join("");

    let resultHtml = "";
    if (!candidates.length) {
      resultHtml = `
        <div class="picker-empty">
          No titles match those filters yet. Try switching the pool to <strong>Entire Vault</strong> or loosening your runtime/genre filter.
        </div>
      `;
    } else if (picked) {
      const statusCls =
        picked.status === "watched"
          ? " status-badge--watched"
          : picked.status === "watching"
          ? " status-badge--watching"
          : "";
      const fallbackSvg = MV.store.getFallbackPoster(picked);

      resultHtml = `
        <div class="picker-result">
          <img class="picker-poster" src="${esc(picked.posterUrl)}" data-fallback-src="${esc(fallbackSvg)}" alt="${esc(picked.title)} poster" />
          <div class="picker-body">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
              <span class="status-badge${statusCls}">${esc(picked.status)}</span>
              <span class="tag-chip">${picked.type === "tv" ? "TV Series" : "Movie"}</span>
              ${picked.releaseYear ? `<span class="tag-chip">${picked.releaseYear}</span>` : ""}
              <span class="tag-chip">${esc(formatDuration(picked))}</span>
            </div>
            <h3 class="picker-title">${esc(picked.title)}</h3>
            <div class="picker-meta">${esc(
              [picked.director, (picked.genres || []).join(", ")].filter(Boolean).join(" \u00B7 ")
            )}</div>
            ${
              picked.synopsis
                ? `<p class="picker-synopsis">${esc(picked.synopsis)}</p>`
                : ""
            }
            <div class="picker-actions">
              <button type="button" class="btn btn-sm btn-primary" id="btn-picker-spin-again">Spin Again</button>
              ${
                picked.status !== "watching"
                  ? `<button type="button" class="btn btn-sm" id="btn-picker-start">Start Watching</button>`
                  : ""
              }
              <button type="button" class="btn btn-sm btn-ghost" id="btn-picker-open">Open Details</button>
            </div>
          </div>
        </div>
      `;
    }

    panel.innerHTML = `
      <div class="modal-header">
        <h2 id="picker-modal-title" style="font-size:var(--text-lg)">What Should We Watch Tonight?</h2>
        <button type="button" class="btn btn-sm btn-ghost" id="picker-close">&times; Close</button>
      </div>
      <div class="modal-body">
        <div class="picker-filters">
          <div class="form-field">
            <label for="picker-pool">Pick From</label>
            <select id="picker-pool" class="select-control">
              <option value="watchlist"${pickerState.pool === "watchlist" ? " selected" : ""}>Watchlist &amp; Watching</option>
              <option value="watchlist-only"${pickerState.pool === "watchlist-only" ? " selected" : ""}>Watchlist Only</option>
              <option value="all"${pickerState.pool === "all" ? " selected" : ""}>Entire Vault (Include Rewatches)</option>
            </select>
          </div>
          <div class="form-field">
            <label for="picker-type">Type</label>
            <select id="picker-type" class="select-control">
              <option value="all"${pickerState.type === "all" ? " selected" : ""}>Any Type</option>
              <option value="movie"${pickerState.type === "movie" ? " selected" : ""}>Movies</option>
              <option value="tv"${pickerState.type === "tv" ? " selected" : ""}>TV Shows</option>
            </select>
          </div>
          <div class="form-field">
            <label for="picker-genre">Genre</label>
            <select id="picker-genre" class="select-control">${genreOptions}</select>
          </div>
          <div class="form-field">
            <label for="picker-runtime">Max Runtime</label>
            <select id="picker-runtime" class="select-control">
              <option value="all"${pickerState.maxRuntime === "all" ? " selected" : ""}>Any Length</option>
              <option value="90"${pickerState.maxRuntime === "90" ? " selected" : ""}>Under 90 min</option>
              <option value="120"${pickerState.maxRuntime === "120" ? " selected" : ""}>Under 2 hours</option>
              <option value="150"${pickerState.maxRuntime === "150" ? " selected" : ""}>Under 2.5 hours</option>
              <option value="45"${pickerState.maxRuntime === "45" ? " selected" : ""}>Short TV (&le; 45m/ep)</option>
            </select>
          </div>
        </div>

        <div class="picker-bar">
          <span class="result-count tabular-nums">${candidates.length} matching title${candidates.length !== 1 ? "s" : ""}</span>
          <button type="button" class="btn btn-primary" id="btn-picker-pick"${candidates.length ? "" : " disabled"}>
            ${picked ? "Pick Another Tonight" : "Pick Something Tonight"}
          </button>
        </div>

        ${resultHtml}
      </div>
    `;

    // Attach poster fallback safely
    const posterImg = panel.querySelector(".picker-poster");
    if (posterImg) {
      posterImg.addEventListener("error", () => {
        if (posterImg.dataset.fallbackSrc && posterImg.src !== posterImg.dataset.fallbackSrc) {
          posterImg.src = posterImg.dataset.fallbackSrc;
        }
      });
    }

    const close = () => {
      backdrop.hidden = true;
    };

    panel.querySelector("#picker-close")?.addEventListener("click", close);

    const onFilterChange = () => {
      pickerState.pool = panel.querySelector("#picker-pool").value;
      pickerState.type = panel.querySelector("#picker-type").value;
      pickerState.genre = panel.querySelector("#picker-genre").value;
      pickerState.maxRuntime = panel.querySelector("#picker-runtime").value;
      pickerState.seenIds = [];
      const nextCandidates = MV.store.getPickerCandidates({
        pool: pickerState.pool,
        type: pickerState.type,
        genre: pickerState.genre,
        maxRuntime: pickerState.maxRuntime,
      });
      pickRandom(nextCandidates);
      renderPicker();
    };

    panel.querySelector("#picker-pool")?.addEventListener("change", onFilterChange);
    panel.querySelector("#picker-type")?.addEventListener("change", onFilterChange);
    panel.querySelector("#picker-genre")?.addEventListener("change", onFilterChange);
    panel.querySelector("#picker-runtime")?.addEventListener("change", onFilterChange);

    const spin = () => {
      pickRandom(candidates);
      renderPicker();
    };

    panel.querySelector("#btn-picker-pick")?.addEventListener("click", spin);
    panel.querySelector("#btn-picker-spin-again")?.addEventListener("click", spin);

    panel.querySelector("#btn-picker-open")?.addEventListener("click", () => {
      if (!picked) return;
      close();
      MV.store.openDetail(picked.id);
    });

    panel.querySelector("#btn-picker-start")?.addEventListener("click", () => {
      if (!picked) return;
      MV.store.updateEntryStatus(picked.id, "watching");
      MV.toast(`Moved "${picked.title}" to Watching.`);
      close();
      MV.store.openDetail(picked.id);
    });
  }

  function openPickerModal() {
    const backdrop = document.getElementById("picker-modal");
    if (!backdrop) return;
    pickerState.seenIds = [];
    const candidates = MV.store.getPickerCandidates({
      pool: pickerState.pool,
      type: pickerState.type,
      genre: pickerState.genre,
      maxRuntime: pickerState.maxRuntime,
    });
    pickRandom(candidates);
    backdrop.hidden = false;
    renderPicker();
  }

  MV.uiPicker = {
    openPickerModal,
  };
})(window);
