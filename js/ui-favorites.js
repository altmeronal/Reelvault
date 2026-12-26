/* ==========================================================================
   Movie & TV Vault — Favorites & Hall of Fame View
   Fav Actors, Directors, Movies, TV Shows, Genres, Languages & Decades
   ========================================================================== */

(function (global) {
  const MV = (global.MovieVault = global.MovieVault || {});

  const POPULAR_GENRES = [
    "Sci-Fi",
    "Thriller",
    "Drama",
    "Action",
    "Comedy",
    "Crime",
    "Romance",
    "Horror",
    "Animation",
    "Mystery",
    "Fantasy",
    "Adventure",
  ];

  const favState = {
    lens: "me", // "me" | "partner" | "both"
  };

  function esc(str) {
    return MV.uiLibrary.esc(str);
  }

  function normKey(str) {
    return String(str || "").trim().toLowerCase().replace(/\s+/g, " ");
  }

  function getInitials(name) {
    const parts = String(name || "")
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (!parts.length) return "?";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function navigateToSearch(query) {
    MV.store.setView("library");
    MV.store.setSearch(query);
    const searchEl = document.getElementById("global-search");
    if (searchEl) searchEl.value = query;
  }

  function navigateToGenre(genre) {
    MV.store.resetFilters();
    MV.store.setFilter("genre", genre);
    const el = document.getElementById("filter-genre");
    if (el) el.value = genre;
    MV.store.setView("library");
  }

  function navigateToLanguage(lang) {
    MV.store.resetFilters();
    MV.store.setFilter("language", lang);
    const el = document.getElementById("filter-language");
    if (el) el.value = lang;
    MV.store.setView("library");
  }

  function findPersonStat(statsList, name) {
    const key = normKey(name);
    return statsList.find((s) => normKey(s.name) === key) || null;
  }

  function renderPersonCard(item, kind, statsList, lens) {
    const stat = findPersonStat(statsList, item.name);
    const count = stat ? stat.count : 0;
    const avgPill = stat?.avgColorObj
      ? MV.uiLibrary.renderColorPill(stat.avgColorObj, true)
      : "";

    const swatchDots = stat
      ? stat.entries
          .slice(0, 8)
          .map((e) => {
            const revColorId =
              lens === "partner" ? e.reviews?.partner?.colorId : e.reviews?.me?.colorId;
            const c = MV.store.getColorById(revColorId);
            const bg = c ? c.hex : "rgba(255,255,255,0.14)";
            const ring = c?.bordered ? "box-shadow:inset 0 0 0 1.5px #090b0f;" : "";
            return `<span class="season-mini-dot" style="background:${bg};${ring}" title="${esc(
              e.title + (c ? ": " + c.shortLabel : ": Unrated")
            )}"></span>`;
          })
          .join("")
      : "";

    const miniPosters = stat
      ? stat.entries
          .slice(0, 4)
          .map((e) => {
            const fallback = MV.store.getFallbackPoster(e);
            return `
              <button type="button" class="fav-mini-poster" data-fav-open-entry="${esc(e.id)}" title="${esc(e.title)}">
                <img src="${esc(e.posterUrl || fallback)}" data-fallback-src="${esc(fallback)}" alt="${esc(e.title)}" loading="lazy" />
              </button>
            `;
          })
          .join("")
      : "";

    return `
      <article class="fav-person-card">
        <div class="fav-person-head">
          <div class="fav-avatar" aria-hidden="true">${esc(getInitials(item.name))}</div>
          <div class="fav-person-meta">
            <h4 class="fav-person-name">${esc(item.name)}</h4>
            <div class="fav-person-sub">
              ${
                count > 0
                  ? `<span class="tabular-nums">${count} title${count !== 1 ? "s" : ""} in vault</span>${avgPill}`
                  : `<span>Pinned &mdash; no titles logged yet</span>`
              }
            </div>
          </div>
          <button
            type="button"
            class="pin-icon-btn"
            data-unpin-kind="${kind}"
            data-unpin-person="${esc(item.name)}"
            title="Remove from favorites"
            aria-label="Remove ${esc(item.name)} from favorites"
          >&times;</button>
        </div>

        ${
          count > 0
            ? `
              <div class="fav-swatch-strip">
                <div class="fav-swatch-dots">${swatchDots}</div>
                ${stat.avgStars != null ? `<span class="card-stars">\u2605 ${stat.avgStars.toFixed(1)} avg</span>` : ""}
              </div>
              <div class="fav-mini-posters">${miniPosters}</div>
            `
            : ""
        }

        <input
          type="text"
          class="text-input fav-note-input"
          data-fav-person-note="${esc(item.name)}"
          data-fav-person-note-kind="${kind}"
          value="${esc(item.note || "")}"
          placeholder="Add a note (e.g. Always delivers)..."
          aria-label="Note for ${esc(item.name)}"
        />

        <div class="fav-person-foot">
          <button type="button" class="link-btn" data-fav-search-person="${esc(item.name)}">
            See Movies &amp; Filmography &rarr;
          </button>
        </div>
      </article>
    `;
  }

  function renderQuickPinStrip(kind, statsList, lens) {
    const suggestions = statsList
      .filter((s) => !MV.store.isFavoritePerson(lens, kind, s.name))
      .slice(0, 8);

    if (!suggestions.length) return "";
    const heading = kind === "directors" ? "Top-Rated Directors in Your Vault" : "Top-Rated Actors in Your Vault";

    const items = suggestions
      .map(
        (s, idx) => `
          <div class="fav-quick-row">
            <span class="leaderboard-rank">#${idx + 1}</span>
            <button type="button" class="fav-quick-name" data-fav-search-person="${esc(s.name)}">${esc(s.name)}</button>
            <span class="fav-quick-meta tabular-nums">${s.count}</span>
            ${s.avgColorObj ? MV.uiLibrary.renderSwatch(s.avgColorObj) : ""}
            <button
              type="button"
              class="btn btn-sm pin-quick-btn"
              data-quick-pin-kind="${kind}"
              data-quick-pin-person="${esc(s.name)}"
              title="Pin ${esc(s.name)} to Favorites"
            >&#9734; Pin</button>
          </div>
        `
      )
      .join("");

    return `
      <div class="fav-quick-block">
        <div class="fav-quick-title">${heading}</div>
        <div class="fav-quick-grid">${items}</div>
      </div>
    `;
  }

  function renderShelfCard(entry, lens) {
    const fallback = MV.store.getFallbackPoster(entry);
    const rev = entry.reviews?.[lens];
    const colorObj = MV.store.getColorById(rev?.colorId);
    return `
      <article class="fav-shelf-card">
        <button
          type="button"
          class="fav-shelf-unpin"
          data-unpin-entry="${esc(entry.id)}"
          title="Unpin ${esc(entry.title)}"
          aria-label="Unpin ${esc(entry.title)}"
        >&times;</button>
        <button type="button" class="fav-shelf-trigger" data-fav-open-entry="${esc(entry.id)}">
          <img src="${esc(entry.posterUrl || fallback)}" data-fallback-src="${esc(fallback)}" alt="${esc(entry.title)} poster" loading="lazy" />
          <div class="fav-shelf-info">
            <span class="fav-shelf-title">${esc(entry.title)}</span>
            <span class="fav-shelf-sub">
              ${entry.releaseYear ? esc(String(entry.releaseYear)) : ""}
              ${colorObj ? MV.uiLibrary.renderSwatch(colorObj) : ""}
              ${rev?.stars ? `<span class="card-stars">\u2605 ${rev.stars.toFixed(1)}</span>` : ""}
            </span>
          </div>
        </button>
      </article>
    `;
  }

  function renderStatsMiniList(items, clickAttr) {
    if (!items.length) {
      return `<p style="font-size:var(--text-xs);color:var(--text-muted)">Add or import titles to see your highest-rated breakdowns.</p>`;
    }
    return `
      <div class="fav-stats-list">
        ${items
          .slice(0, 6)
          .map((item) => {
            const pill = item.avgColorObj
              ? MV.uiLibrary.renderColorPill(item.avgColorObj, true)
              : `<span class="card-unrated">Unrated</span>`;
            const nameEl = clickAttr
              ? `<button type="button" class="fav-stats-name-btn" ${clickAttr}="${esc(item.name)}">${esc(item.name)}</button>`
              : `<span class="fav-stats-name">${esc(item.name)}</span>`;
            return `
              <div class="fav-stats-row">
                ${nameEl}
                <span class="fav-stats-count tabular-nums">${item.count} title${item.count !== 1 ? "s" : ""}</span>
                ${pill}
              </div>
            `;
          })
          .join("")}
      </div>
    `;
  }

  function renderSharedView() {
    const { reviewers } = MV.store.state;
    const meFav = MV.store.getFavorites("me");
    const pFav = MV.store.getFavorites("partner");

    const intersectPeople = (a, b) => {
      const bSet = new Set((b || []).map((x) => normKey(x.name)));
      return (a || []).filter((x) => bSet.has(normKey(x.name)));
    };
    const intersectIds = (a, b) => {
      const bSet = new Set(b || []);
      return (a || []).filter((id) => bSet.has(id));
    };
    const intersectGenres = (a, b) => {
      const bSet = new Set((b || []).map((g) => g.toLowerCase()));
      return (a || []).filter((g) => bSet.has(g.toLowerCase()));
    };

    const sharedActors = intersectPeople(meFav.actors, pFav.actors);
    const sharedDirectors = intersectPeople(meFav.directors, pFav.directors);
    const sharedEntries = [
      ...intersectIds(meFav.movies, pFav.movies),
      ...intersectIds(meFav.shows, pFav.shows),
    ]
      .map((id) => MV.store.getEntryById(id))
      .filter(Boolean);
    const sharedGenres = intersectGenres(meFav.genres, pFav.genres);
    const totalShared =
      sharedActors.length + sharedDirectors.length + sharedEntries.length + sharedGenres.length;

    const renderSideColumn = (rk) => {
      const fav = MV.store.getFavorites(rk);
      const rev = reviewers[rk];
      const titleItems = [...fav.movies, ...fav.shows]
        .map((id) => MV.store.getEntryById(id))
        .filter(Boolean);

      return `
        <section class="stats-panel fav-shared-col">
          <div class="section-header" style="margin-bottom:var(--space-4)">
            <h3 style="display:flex;align-items:center;gap:8px">
              <span class="rev-dot rev-dot--${rk}"></span>
              ${esc(rev.name)}&rsquo;s Hall of Fame
            </h3>
            <button type="button" class="btn btn-sm" data-fav-lens="${rk}">Edit Picks</button>
          </div>

          <div class="fav-shared-group">
            <div class="fav-quick-title">Favorite Actors (${fav.actors.length})</div>
            <div class="chip-list">
              ${
                fav.actors.length
                  ? fav.actors
                      .map(
                        (a) =>
                          `<button type="button" class="tag-chip tag-chip--clickable" data-fav-search-person="${esc(a.name)}">&#9733; ${esc(a.name)}</button>`
                      )
                      .join("")
                  : `<span class="fav-empty-inline">None pinned yet</span>`
              }
            </div>
          </div>

          <div class="fav-shared-group">
            <div class="fav-quick-title">Favorite Directors (${fav.directors.length})</div>
            <div class="chip-list">
              ${
                fav.directors.length
                  ? fav.directors
                      .map(
                        (d) =>
                          `<button type="button" class="tag-chip tag-chip--clickable" data-fav-search-person="${esc(d.name)}">&#9733; ${esc(d.name)}</button>`
                      )
                      .join("")
                  : `<span class="fav-empty-inline">None pinned yet</span>`
              }
            </div>
          </div>

          <div class="fav-shared-group">
            <div class="fav-quick-title">Favorite Titles (${titleItems.length})</div>
            ${
              titleItems.length
                ? `<div class="fav-mini-posters">${titleItems
                    .map((e) => {
                      const fb = MV.store.getFallbackPoster(e);
                      return `<button type="button" class="fav-mini-poster" data-fav-open-entry="${esc(e.id)}" title="${esc(e.title)}"><img src="${esc(e.posterUrl || fb)}" data-fallback-src="${esc(fb)}" alt="${esc(e.title)}" /></button>`;
                    })
                    .join("")}</div>`
                : `<span class="fav-empty-inline">None pinned yet</span>`
            }
          </div>

          <div class="fav-shared-group">
            <div class="fav-quick-title">Favorite Genres (${fav.genres.length})</div>
            <div class="chip-list">
              ${
                fav.genres.length
                  ? fav.genres
                      .map(
                        (g) =>
                          `<button type="button" class="tag-chip tag-chip--clickable" data-fav-filter-genre="${esc(g)}">${esc(g)}</button>`
                      )
                      .join("")
                  : `<span class="fav-empty-inline">None pinned yet</span>`
              }
            </div>
          </div>
        </section>
      `;
    };

    return `
      <section class="stats-panel fav-overlap-banner">
        <div class="section-header" style="margin-bottom:var(--space-2)">
          <div>
            <h3>Shared Favorites Overlap</h3>
            <p class="stats-panel-desc" style="margin-bottom:0">
              Picks that both <span style="color:var(--rev-me)">${esc(reviewers.me.name)}</span> and <span style="color:var(--rev-partner)">${esc(reviewers.partner.name)}</span> pinned
            </p>
          </div>
          <span class="tag-chip tabular-nums">${totalShared} shared pick${totalShared !== 1 ? "s" : ""}</span>
        </div>
        ${
          totalShared > 0
            ? `
              <div class="chip-list" style="margin-top:var(--space-3)">
                ${sharedActors
                  .map(
                    (a) =>
                      `<button type="button" class="tag-chip tag-chip--clickable is-fav-active" data-fav-search-person="${esc(a.name)}">&#9733; ${esc(a.name)}</button>`
                  )
                  .join("")}
                ${sharedDirectors
                  .map(
                    (d) =>
                      `<button type="button" class="tag-chip tag-chip--clickable is-fav-active" data-fav-search-person="${esc(d.name)}">&#9733; Dir. ${esc(d.name)}</button>`
                  )
                  .join("")}
                ${sharedEntries
                  .map(
                    (e) =>
                      `<button type="button" class="tag-chip tag-chip--clickable is-fav-active" data-fav-open-entry="${esc(e.id)}">&#9733; ${esc(e.title)}</button>`
                  )
                  .join("")}
                ${sharedGenres
                  .map(
                    (g) =>
                      `<button type="button" class="tag-chip tag-chip--clickable is-fav-active" data-fav-filter-genre="${esc(g)}">${esc(g)}</button>`
                  )
                  .join("")}
              </div>
            `
            : `<p style="font-size:var(--text-sm);color:var(--text-muted);margin-top:var(--space-2)">Pin actors, directors, titles, or genres under each profile to reveal your shared favorites!</p>`
        }
      </section>

      <div class="fav-shared-grid">
        ${renderSideColumn("me")}
        ${renderSideColumn("partner")}
      </div>
    `;
  }

  function renderPersonalView(lens) {
    const { entries } = MV.store.state;
    const fav = MV.store.getFavorites(lens);
    const actorStats = MV.store.getPeopleStats("actors", lens);
    const directorStats = MV.store.getPeopleStats("directors", lens);
    const { genres, decades, languages } = MV.store.getGenreAndDecadeStats(lens);

    const knownActors = MV.store.getAllKnownPeople("actors");
    const knownDirectors = MV.store.getAllKnownPeople("directors");

    // All-time favorite movies & TV shows
    const favMovies = fav.movies.map((id) => MV.store.getEntryById(id)).filter(Boolean);
    const favShows = fav.shows.map((id) => MV.store.getEntryById(id)).filter(Boolean);

    const unpinnedEntries = entries
      .filter((e) => !MV.store.isFavoriteEntry(lens, e.id))
      .slice()
      .sort((a, b) => {
        const ra = MV.store.getColorRank(a.reviews?.[lens]?.colorId);
        const rb = MV.store.getColorRank(b.reviews?.[lens]?.colorId);
        if (rb !== ra) return rb - ra;
        return String(a.title || "").localeCompare(String(b.title || ""));
      });

    const unpinnedPurples = entries.filter(
      (e) => e.reviews?.[lens]?.colorId === "purple" && !MV.store.isFavoriteEntry(lens, e.id)
    );

    // Combined genre chip options
    const genreMap = new Map();
    [...MV.store.getAllGenres(), ...POPULAR_GENRES, ...fav.genres].forEach((g) => {
      const clean = String(g || "").trim();
      if (clean && !genreMap.has(clean.toLowerCase())) {
        genreMap.set(clean.toLowerCase(), clean);
      }
    });
    const allGenreOptions = Array.from(genreMap.values()).sort((a, b) => a.localeCompare(b));
    const favGenreSet = new Set(fav.genres.map((g) => g.toLowerCase()));

    return `
      <!-- Favorite Actors -->
      <section class="stats-panel fav-section">
        <div class="section-header" style="margin-bottom:var(--space-3)">
          <div>
            <h3>Favorite Actors</h3>
            <p class="stats-panel-desc" style="margin-bottom:0">Spotlight cards automatically pull matching movies, ratings &amp; mini posters from your vault</p>
          </div>
          <span class="tag-chip tabular-nums">${fav.actors.length} pinned</span>
        </div>

        <form class="fav-add-bar" id="fav-add-actor-form">
          <input
            type="text"
            id="fav-actor-input"
            class="text-input"
            list="fav-actor-datalist"
            placeholder="Add favorite actor (e.g. Jake Gyllenhaal, Shah Rukh Khan)..."
            autocomplete="off"
          />
          <datalist id="fav-actor-datalist">
            ${knownActors.map((n) => `<option value="${esc(n)}"></option>`).join("")}
          </datalist>
          <input
            type="text"
            id="fav-actor-note"
            class="text-input"
            placeholder="Optional note (e.g. Always delivers)"
            autocomplete="off"
          />
          <button type="submit" class="btn btn-primary">+ Pin Actor</button>
        </form>

        ${
          fav.actors.length
            ? `<div class="fav-people-grid">${fav.actors
                .map((item) => renderPersonCard(item, "actors", actorStats, lens))
                .join("")}</div>`
            : `<p class="fav-empty-box">No favorite actors pinned yet — type a name above or click <strong>&#9734; Pin</strong> on any actor below or inside a movie&rsquo;s details.</p>`
        }

        ${renderQuickPinStrip("actors", actorStats, lens)}
      </section>

      <!-- Favorite Directors -->
      <section class="stats-panel fav-section">
        <div class="section-header" style="margin-bottom:var(--space-3)">
          <div>
            <h3>Favorite Directors &amp; Creators</h3>
            <p class="stats-panel-desc" style="margin-bottom:0">Track your go-to filmmakers &amp; showrunners alongside their average color tier</p>
          </div>
          <span class="tag-chip tabular-nums">${fav.directors.length} pinned</span>
        </div>

        <form class="fav-add-bar" id="fav-add-director-form">
          <input
            type="text"
            id="fav-director-input"
            class="text-input"
            list="fav-director-datalist"
            placeholder="Add favorite director (e.g. Christopher Nolan, Sriram Raghavan)..."
            autocomplete="off"
          />
          <datalist id="fav-director-datalist">
            ${knownDirectors.map((n) => `<option value="${esc(n)}"></option>`).join("")}
          </datalist>
          <input
            type="text"
            id="fav-director-note"
            class="text-input"
            placeholder="Optional note (e.g. Master of suspense)"
            autocomplete="off"
          />
          <button type="submit" class="btn btn-primary">+ Pin Director</button>
        </form>

        ${
          fav.directors.length
            ? `<div class="fav-people-grid">${fav.directors
                .map((item) => renderPersonCard(item, "directors", directorStats, lens))
                .join("")}</div>`
            : `<p class="fav-empty-box">No favorite directors pinned yet — add one above or quick-pin from your vault below.</p>`
        }

        ${renderQuickPinStrip("directors", directorStats, lens)}
      </section>

      <!-- All-Time Favorite Movies & TV Shows -->
      <section class="stats-panel fav-section">
        <div class="section-header" style="margin-bottom:var(--space-3)">
          <div>
            <h3>All-Time Favorite Movies &amp; TV Shows</h3>
            <p class="stats-panel-desc" style="margin-bottom:0">Your personal Hall of Fame shelf &mdash; pin any title here or click <strong>&#9734; Fav</strong> inside its detail view</p>
          </div>
          <div style="display:flex;gap:var(--space-2);flex-wrap:wrap">
            ${
              unpinnedPurples.length > 0
                ? `<button type="button" class="btn btn-sm" id="btn-fav-autofill-purple">Pin Purple-Tier Titles (${unpinnedPurples.length})</button>`
                : ""
            }
          </div>
        </div>

        ${
          unpinnedEntries.length > 0
            ? `
              <div class="fav-add-bar fav-add-bar--compact">
                <select id="fav-title-select" class="select-control" aria-label="Choose a title to pin">
                  <option value="">Choose a movie or show from your vault...</option>
                  ${unpinnedEntries
                    .map((e) => {
                      const c = MV.store.getColorById(e.reviews?.[lens]?.colorId);
                      const label = [
                        e.title,
                        e.releaseYear ? `(${e.releaseYear})` : "",
                        c ? `· ${c.shortLabel}` : "",
                      ]
                        .filter(Boolean)
                        .join(" ");
                      return `<option value="${esc(e.id)}">${esc(label)}</option>`;
                    })
                    .join("")}
                </select>
                <button type="button" class="btn btn-primary" id="btn-fav-pin-title">+ Pin Title</button>
              </div>
            `
            : ""
        }

        ${
          favMovies.length || favShows.length
            ? `
              ${
                favMovies.length
                  ? `
                    <div class="fav-shelf-group">
                      <div class="fav-quick-title">Favorite Movies (${favMovies.length})</div>
                      <div class="fav-shelf-grid">${favMovies.map((e) => renderShelfCard(e, lens)).join("")}</div>
                    </div>
                  `
                  : ""
              }
              ${
                favShows.length
                  ? `
                    <div class="fav-shelf-group">
                      <div class="fav-quick-title">Favorite TV Shows (${favShows.length})</div>
                      <div class="fav-shelf-grid">${favShows.map((e) => renderShelfCard(e, lens)).join("")}</div>
                    </div>
                  `
                  : ""
              }
            `
            : `<p class="fav-empty-box">No favorite movies or shows pinned yet. Use the dropdown above${
                unpinnedPurples.length > 0 ? ", click <strong>Pin Purple-Tier Titles</strong>," : ""
              } or open any title and click <strong>&#9734; Fav</strong>.</p>`
        }
      </section>

      <!-- Favorite Genres, Languages & Decades -->
      <section class="stats-panel fav-section">
        <div class="section-header" style="margin-bottom:var(--space-3)">
          <div>
            <h3>Favorite Genres, Languages &amp; Decades</h3>
            <p class="stats-panel-desc" style="margin-bottom:0">Star your favorite genres below &mdash; click a genre or language name to filter your Library</p>
          </div>
          <span class="tag-chip tabular-nums">${fav.genres.length} starred</span>
        </div>

        <div class="chip-list" style="margin-bottom:var(--space-5)">
          ${allGenreOptions
            .map((g) => {
              const active = favGenreSet.has(g.toLowerCase());
              return `
                <span class="chip-pair${active ? " is-fav-active" : ""}">
                  <button
                    type="button"
                    class="chip-pair-star"
                    data-fav-toggle-genre="${esc(g)}"
                    title="${active ? "Unstar" : "Star"} ${esc(g)}"
                    aria-label="${active ? "Remove" : "Add"} ${esc(g)} ${active ? "from" : "to"} favorite genres"
                  >${active ? "&#9733;" : "&#9734;"}</button>
                  <button type="button" class="chip-pair-label" data-fav-filter-genre="${esc(g)}">${esc(g)}</button>
                </span>
              `;
            })
            .join("")}
        </div>

        <div class="fav-stats-grid">
          <div class="fav-stats-col">
            <div class="fav-quick-title">Top Genres in Your Vault</div>
            ${renderStatsMiniList(genres, "data-fav-filter-genre")}
          </div>
          <div class="fav-stats-col">
            <div class="fav-quick-title">Favorite Decades &amp; Eras</div>
            ${renderStatsMiniList(decades, null)}
          </div>
          <div class="fav-stats-col">
            <div class="fav-quick-title">Languages</div>
            ${renderStatsMiniList(languages, "data-fav-filter-lang")}
          </div>
        </div>
      </section>
    `;
  }

  function renderFavorites() {
    const container = document.getElementById("view-favorites");
    if (!container) return;

    const { reviewers } = MV.store.state;
    const lens = favState.lens;
    const subtitle =
      lens === "both"
        ? `Comparing ${reviewers.me.name} & ${reviewers.partner.name}'s all-time favorites`
        : `${reviewers[lens].name}'s personal picks — actors, directors, movies, shows & genres`;

    container.innerHTML = `
      <div class="fav-header">
        <div>
          <h2 style="font-size:var(--text-2xl);margin-bottom:4px">Favorites &amp; Hall of Fame</h2>
          <p style="font-size:var(--text-sm);color:var(--text-muted)">${esc(subtitle)}</p>
        </div>
        <div class="segmented" id="fav-lens-toggle" role="group" aria-label="Favorites reviewer switcher">
          <button type="button" class="segmented-btn${lens === "me" ? " is-active" : ""}" data-fav-lens="me">
            <span class="rev-dot rev-dot--me"></span><span>${esc(reviewers.me.name)}</span>
          </button>
          <button type="button" class="segmented-btn${lens === "partner" ? " is-active" : ""}" data-fav-lens="partner">
            <span class="rev-dot rev-dot--partner"></span><span>${esc(reviewers.partner.name)}</span>
          </button>
          <button type="button" class="segmented-btn${lens === "both" ? " is-active" : ""}" data-fav-lens="both">
            Both / Shared
          </button>
        </div>
      </div>

      ${lens === "both" ? renderSharedView() : renderPersonalView(lens)}
    `;

    // Poster fallbacks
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

    // Lens switching
    container.querySelectorAll("[data-fav-lens]").forEach((btn) => {
      btn.addEventListener("click", () => {
        favState.lens = btn.dataset.favLens;
        renderFavorites();
      });
    });

    // Add Actor / Director forms
    const wireAddForm = (formId, inputId, noteId, kind, label) => {
      container.querySelector(formId)?.addEventListener("submit", (e) => {
        e.preventDefault();
        const inp = container.querySelector(inputId);
        const noteInp = container.querySelector(noteId);
        const name = (inp?.value || "").trim();
        const note = (noteInp?.value || "").trim();
        if (!name) {
          MV.toast(`Enter ${label.toLowerCase()} name first.`);
          return;
        }
        if (MV.store.isFavoritePerson(lens, kind, name)) {
          if (note) {
            MV.store.updateFavoritePersonNote(lens, kind, name, note);
            MV.toast(`Updated note for ${name}.`);
          } else {
            MV.toast(`${name} is already pinned.`);
          }
        } else {
          MV.store.toggleFavoritePerson(lens, kind, name, note);
          MV.toast(`Pinned ${name} to Favorite ${label}s!`);
        }
        renderFavorites();
      });
    };

    wireAddForm("#fav-add-actor-form", "#fav-actor-input", "#fav-actor-note", "actors", "Actor");
    wireAddForm("#fav-add-director-form", "#fav-director-input", "#fav-director-note", "directors", "Director");

    // Unpin & Quick-Pin people
    container.querySelectorAll("[data-unpin-person]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const name = btn.dataset.unpinPerson;
        const kind = btn.dataset.unpinKind;
        MV.store.toggleFavoritePerson(lens, kind, name);
        MV.toast(`Removed ${name} from favorites.`);
        renderFavorites();
      });
    });

    container.querySelectorAll("[data-quick-pin-person]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const name = btn.dataset.quickPinPerson;
        const kind = btn.dataset.quickPinKind;
        MV.store.toggleFavoritePerson(lens, kind, name);
        MV.toast(`Pinned ${name} to Favorites!`);
        renderFavorites();
      });
    });

    // Editable note saved on blur / Enter
    container.querySelectorAll("[data-fav-person-note]").forEach((inp) => {
      const save = () => {
        MV.store.updateFavoritePersonNote(
          lens,
          inp.dataset.favPersonNoteKind,
          inp.dataset.favPersonNote,
          inp.value
        );
      };
      inp.addEventListener("blur", save);
      inp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          inp.blur();
        }
      });
    });

    // Pin Title dropdown & Purple-Tier autofill
    container.querySelector("#btn-fav-pin-title")?.addEventListener("click", () => {
      const sel = container.querySelector("#fav-title-select");
      const entryId = sel?.value;
      if (!entryId) {
        MV.toast("Select a title from the dropdown first.");
        return;
      }
      const entry = MV.store.getEntryById(entryId);
      MV.store.toggleFavoriteEntry(lens, entryId);
      if (entry) MV.toast(`Pinned "${entry.title}" to Hall of Fame!`);
      renderFavorites();
    });

    container.querySelector("#btn-fav-autofill-purple")?.addEventListener("click", () => {
      const purples = MV.store.state.entries.filter(
        (e) => e.reviews?.[lens]?.colorId === "purple" && !MV.store.isFavoriteEntry(lens, e.id)
      );
      purples.forEach((e) => MV.store.toggleFavoriteEntry(lens, e.id));
      MV.toast(`Pinned ${purples.length} Purple-tier title${purples.length !== 1 ? "s" : ""}!`);
      renderFavorites();
    });

    // Unpin entry from shelf
    container.querySelectorAll("[data-unpin-entry]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const entry = MV.store.getEntryById(btn.dataset.unpinEntry);
        MV.store.toggleFavoriteEntry(lens, btn.dataset.unpinEntry);
        if (entry) MV.toast(`Removed "${entry.title}" from Hall of Fame.`);
        renderFavorites();
      });
    });

    // Open Detail Modal
    container.querySelectorAll("[data-fav-open-entry]").forEach((btn) => {
      btn.addEventListener("click", () => {
        MV.store.openDetail(btn.dataset.favOpenEntry);
      });
    });

    // Filter Library by person, genre, or language
    container.querySelectorAll("[data-fav-search-person]").forEach((btn) => {
      btn.addEventListener("click", () => navigateToSearch(btn.dataset.favSearchPerson));
    });

    container.querySelectorAll("[data-fav-toggle-genre]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const g = btn.dataset.favToggleGenre;
        const res = MV.store.toggleFavoriteGenre(lens, g);
        MV.toast(res.added ? `Starred ${g}!` : `Unstarred ${g}.`);
        renderFavorites();
      });
    });

    container.querySelectorAll("[data-fav-filter-genre]").forEach((btn) => {
      btn.addEventListener("click", () => navigateToGenre(btn.dataset.favFilterGenre));
    });

    container.querySelectorAll("[data-fav-filter-lang]").forEach((btn) => {
      btn.addEventListener("click", () => navigateToLanguage(btn.dataset.favFilterLang));
    });
  }

  MV.uiFavorites = {
    render: renderFavorites,
  };
})(window);
