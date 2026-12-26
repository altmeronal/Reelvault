/* ==========================================================================
   Movie & TV Vault — TMDB & OMDb Hybrid API Client
   Supports both TMDB v3 API keys (query param) and v4 Read Access Tokens (Bearer).
   ========================================================================== */

(function (global) {
  const MV = (global.MovieVault = global.MovieVault || {});

  const TMDB_BASE = "https://api.themoviedb.org/3";
  const TMDB_IMG_THUMB = "https://image.tmdb.org/t/p/w92";
  const TMDB_IMG_POSTER = "https://image.tmdb.org/t/p/w500";
  const TMDB_IMG_BACKDROP = "https://image.tmdb.org/t/p/w1280";

  const LANG_CODE_MAP = {
    en: "English",
    hi: "Hindi",
    ko: "Korean",
    ja: "Japanese",
    ta: "Tamil",
    te: "Telugu",
    ml: "Malayalam",
    mr: "Marathi",
    pa: "Punjabi",
    bn: "Bengali",
    fr: "French",
    es: "Spanish",
    de: "German",
    it: "Italian",
    zh: "Chinese",
    cn: "Cantonese",
    pt: "Portuguese",
    ru: "Russian",
  };

  const TMDB_GENRE_ID_MAP = {
    28: "Action",
    12: "Adventure",
    16: "Animation",
    35: "Comedy",
    80: "Crime",
    99: "Documentary",
    18: "Drama",
    10751: "Family",
    14: "Fantasy",
    36: "History",
    27: "Horror",
    10402: "Music",
    9648: "Mystery",
    10749: "Romance",
    878: "Sci-Fi",
    53: "Thriller",
    10752: "War",
    37: "Western",
    10759: "Action",
    10765: "Sci-Fi",
  };

  function mapLanguageCode(code) {
    if (!code) return "English";
    const key = String(code).toLowerCase();
    return LANG_CODE_MAP[key] || key.toUpperCase();
  }

  function mapGenreIds(ids) {
    if (!Array.isArray(ids)) return [];
    const seen = new Set();
    ids.forEach((id) => {
      if (TMDB_GENRE_ID_MAP[id]) seen.add(TMDB_GENRE_ID_MAP[id]);
    });
    return Array.from(seen);
  }

  function buildTmdbRequest(path, params, rawKey) {
    const key = String(rawKey || "").trim();
    const isBearer = key.length > 60 && key.includes(".");
    const queryParts = [];
    const p = params || {};
    Object.keys(p).forEach((k) => {
      if (p[k] !== undefined && p[k] !== null && p[k] !== "") {
        queryParts.push(encodeURIComponent(k) + "=" + encodeURIComponent(String(p[k])));
      }
    });
    if (!isBearer && key) {
      queryParts.push("api_key=" + encodeURIComponent(key));
    }
    const qs = queryParts.length ? "?" + queryParts.join("&") : "";
    const url = TMDB_BASE + path + qs;
    const headers = { Accept: "application/json" };
    if (isBearer) {
      headers.Authorization = "Bearer " + key;
    }
    return { url, headers, authMode: isBearer ? "v4-bearer" : "v3-query" };
  }

  function hasTmdbKey(apiKeys) {
    return Boolean(apiKeys && typeof apiKeys.tmdb === "string" && apiKeys.tmdb.trim().length > 0);
  }

  async function fetchJson(url, headers) {
    const res = await global.fetch(url, { headers });
    if (!res.ok) {
      if (res.status === 401) {
        throw new Error("Invalid TMDB key (401 Unauthorized).");
      }
      if (res.status === 404) {
        throw new Error("Title not found on TMDB (404).");
      }
      throw new Error(`TMDB request failed (${res.status}).`);
    }
    return res.json();
  }

  async function testTmdbKey(rawKey) {
    const key = String(rawKey || "").trim();
    if (!key) throw new Error("Enter a TMDB API key or Read Access Token first.");
    const { url, headers } = buildTmdbRequest("/configuration", {}, key);
    await fetchJson(url, headers);
    return { ok: true };
  }

  async function searchTmdb(query, apiKeys) {
    const q = String(query || "").trim();
    if (!q || !hasTmdbKey(apiKeys)) return [];

    const { url, headers } = buildTmdbRequest(
      "/search/multi",
      {
        query: q,
        include_adult: "false",
        language: "en-US",
        page: 1,
      },
      apiKeys.tmdb
    );

    const data = await fetchJson(url, headers);
    const rawResults = Array.isArray(data.results) ? data.results : [];

    return rawResults
      .filter((item) => item.media_type === "movie" || item.media_type === "tv")
      .slice(0, 6)
      .map((item) => ({
        tmdbId: item.id,
        type: item.media_type,
        title: item.title || item.name || "Untitled",
        releaseYear: (item.release_date || item.first_air_date || "").slice(0, 4),
        language: mapLanguageCode(item.original_language),
        languageCode: item.original_language || "",
        posterThumbUrl: item.poster_path ? TMDB_IMG_THUMB + item.poster_path : null,
        voteAverage: item.vote_average ? Number(item.vote_average.toFixed(1)) : null,
        overview: item.overview || "",
      }));
  }

  async function fetchTmdbDetails(tmdbId, type, apiKeys) {
    const cleanType = type === "tv" ? "tv" : "movie";
    const { url, headers } = buildTmdbRequest(
      `/${cleanType}/${tmdbId}`,
      {
        append_to_response: "credits,external_ids",
        language: "en-US",
      },
      apiKeys.tmdb
    );

    const data = await fetchJson(url, headers);

    const dateStr = cleanType === "tv" ? data.first_air_date : data.release_date;
    const releaseYear = dateStr ? Number(String(dateStr).slice(0, 4)) || null : null;

    let runtimeMinutes = null;
    if (cleanType === "movie") {
      runtimeMinutes = data.runtime > 0 ? Number(data.runtime) : null;
    } else if (Array.isArray(data.episode_run_time) && data.episode_run_time.length > 0) {
      runtimeMinutes = Number(data.episode_run_time[0]) || null;
    }

    const genres = Array.isArray(data.genres)
      ? data.genres.map((g) => g.name).filter(Boolean)
      : [];

    let director = "";
    const crew = data.credits && Array.isArray(data.credits.crew) ? data.credits.crew : [];
    if (cleanType === "movie") {
      const directors = crew.filter((p) => p.job === "Director").map((p) => p.name);
      director = directors.join(", ");
    } else {
      const creators = Array.isArray(data.created_by) ? data.created_by.map((p) => p.name) : [];
      if (creators.length) {
        director = creators.join(", ");
      } else {
        const ep = crew.find((p) => p.job === "Executive Producer");
        director = ep ? ep.name : "";
      }
    }

    const cast =
      data.credits && Array.isArray(data.credits.cast)
        ? data.credits.cast.slice(0, 8).map((c) => c.name).filter(Boolean)
        : [];

    const imdbId = data.external_ids && data.external_ids.imdb_id ? data.external_ids.imdb_id : null;
    const tmdbRating = data.vote_average > 0 ? Number(data.vote_average.toFixed(1)) : null;

    let imdbRating = null;
    const omdbKey = apiKeys && typeof apiKeys.omdb === "string" ? apiKeys.omdb.trim() : "";
    if (omdbKey && imdbId) {
      try {
        const omdbUrl =
          "https://www.omdbapi.com/?i=" +
          encodeURIComponent(imdbId) +
          "&apikey=" +
          encodeURIComponent(omdbKey);
        const omdbRes = await global.fetch(omdbUrl);
        if (omdbRes.ok) {
          const omdbData = await omdbRes.json();
          if (omdbData && omdbData.imdbRating && omdbData.imdbRating !== "N/A") {
            const parsed = Number(omdbData.imdbRating);
            if (!Number.isNaN(parsed)) imdbRating = parsed;
          }
        }
      } catch {
        // Optional OMDb enrichment — fail silently if offline or rate-limited
      }
    }

    return {
      title: data.title || data.name || "Untitled",
      type: cleanType,
      language: mapLanguageCode(data.original_language),
      languageCode: data.original_language || "",
      releaseYear,
      runtimeMinutes,
      seasons: cleanType === "tv" ? Number(data.number_of_seasons) || 1 : null,
      episodes: cleanType === "tv" ? Number(data.number_of_episodes) || null : null,
      genres,
      director,
      cast,
      synopsis: data.overview || "",
      budget: data.budget > 0 ? Number(data.budget) : null,
      revenue: data.revenue > 0 ? Number(data.revenue) : null,
      posterUrl: data.poster_path ? TMDB_IMG_POSTER + data.poster_path : null,
      backdropUrl: data.backdrop_path ? TMDB_IMG_BACKDROP + data.backdrop_path : null,
      externalIds: {
        tmdbId: data.id,
        imdbId,
      },
      externalRatings: {
        tmdb: tmdbRating,
        imdb: imdbRating,
      },
    };
  }

  function normalizeTmdbListItem(item, typeHint) {
    const type = item.media_type || typeHint || "movie";
    const dateStr = type === "tv" ? item.first_air_date : item.release_date;
    return {
      tmdbId: item.id,
      type: type === "tv" ? "tv" : "movie",
      title: item.title || item.name || "Untitled",
      releaseYear: dateStr ? Number(String(dateStr).slice(0, 4)) || null : null,
      language: mapLanguageCode(item.original_language),
      languageCode: item.original_language || "",
      genres: mapGenreIds(item.genre_ids),
      synopsis: item.overview || "",
      posterUrl: item.poster_path ? TMDB_IMG_POSTER + item.poster_path : null,
      backdropUrl: item.backdrop_path ? TMDB_IMG_BACKDROP + item.backdrop_path : null,
      externalIds: { tmdbId: item.id, imdbId: null },
      externalRatings: {
        tmdb: item.vote_average > 0 ? Number(item.vote_average.toFixed(1)) : null,
        imdb: null,
      },
    };
  }

  async function fetchTmdbRecommendations(tmdbId, type, apiKeys) {
    if (!tmdbId || !hasTmdbKey(apiKeys)) return [];
    const cleanType = type === "tv" ? "tv" : "movie";
    const { url, headers } = buildTmdbRequest(
      `/${cleanType}/${tmdbId}/recommendations`,
      { language: "en-US", page: 1 },
      apiKeys.tmdb
    );
    const data = await fetchJson(url, headers);
    const raw = Array.isArray(data.results) ? data.results : [];
    return raw.slice(0, 10).map((item) => normalizeTmdbListItem(item, cleanType));
  }

  async function discoverTmdbByLanguage(languageCode, type, apiKeys) {
    if (!hasTmdbKey(apiKeys)) return [];
    const cleanType = type === "tv" ? "tv" : "movie";
    const { url, headers } = buildTmdbRequest(
      `/discover/${cleanType}`,
      {
        with_original_language: languageCode || "hi",
        sort_by: "vote_average.desc",
        "vote_count.gte": cleanType === "tv" ? 50 : 150,
        language: "en-US",
        page: 1,
      },
      apiKeys.tmdb
    );
    const data = await fetchJson(url, headers);
    const raw = Array.isArray(data.results) ? data.results : [];
    return raw.slice(0, 10).map((item) => normalizeTmdbListItem(item, cleanType));
  }

  async function searchTmdbAll(query, apiKeys) {
    const q = String(query || "").trim();
    if (!q || !hasTmdbKey(apiKeys)) return { titles: [], people: [] };

    const { url, headers } = buildTmdbRequest(
      "/search/multi",
      {
        query: q,
        include_adult: "false",
        language: "en-US",
        page: 1,
      },
      apiKeys.tmdb
    );

    const data = await fetchJson(url, headers);
    const rawResults = Array.isArray(data.results) ? data.results : [];

    const titles = rawResults
      .filter((item) => item.media_type === "movie" || item.media_type === "tv")
      .slice(0, 8)
      .map((item) => normalizeTmdbListItem(item, item.media_type));

    const people = rawResults
      .filter((item) => item.media_type === "person")
      .slice(0, 3)
      .map((p) => ({
        personId: p.id,
        name: p.name || "Unknown",
        department: p.known_for_department || "",
        profileUrl: p.profile_path ? TMDB_IMG_THUMB + p.profile_path : null,
        knownFor: Array.isArray(p.known_for)
          ? p.known_for.map((k) => k.title || k.name).filter(Boolean).slice(0, 3)
          : [],
      }));

    return { titles, people };
  }

  async function fetchPersonFilmography(personId, apiKeys) {
    if (!personId || !hasTmdbKey(apiKeys)) return [];
    const { url, headers } = buildTmdbRequest(
      `/person/${personId}/combined_credits`,
      { language: "en-US" },
      apiKeys.tmdb
    );
    const data = await fetchJson(url, headers);

    const KEY_CREW_JOBS = new Set(["Director", "Creator", "Writer", "Screenplay", "Producer"]);
    const map = new Map();

    const castList = Array.isArray(data.cast) ? data.cast : [];
    castList.forEach((item) => {
      const mType = item.media_type === "tv" ? "tv" : item.media_type === "movie" ? "movie" : null;
      if (!mType || !item.id) return;
      const key = `${mType}:${item.id}`;
      const norm = normalizeTmdbListItem(item, mType);
      map.set(key, {
        ...norm,
        roleLabel: item.character ? `as ${item.character}` : "Cast",
        isDirecting: false,
        popularity: Number(item.popularity) || 0,
        voteCount: Number(item.vote_count) || 0,
      });
    });

    const crewList = Array.isArray(data.crew) ? data.crew : [];
    crewList.forEach((item) => {
      const mType = item.media_type === "tv" ? "tv" : item.media_type === "movie" ? "movie" : null;
      if (!mType || !item.id) return;
      const job = item.job || "";
      if (!KEY_CREW_JOBS.has(job)) return;
      const key = `${mType}:${item.id}`;
      const existing = map.get(key);
      const isDir = job === "Director" || job === "Creator";

      if (existing) {
        if (isDir) {
          existing.roleLabel = job;
          existing.isDirecting = true;
        }
        return;
      }

      const norm = normalizeTmdbListItem(item, mType);
      map.set(key, {
        ...norm,
        roleLabel: job,
        isDirecting: isDir,
        popularity: Number(item.popularity) || 0,
        voteCount: Number(item.vote_count) || 0,
      });
    });

    const credits = Array.from(map.values());
    credits.sort((a, b) => {
      if (a.isDirecting !== b.isDirecting) return a.isDirecting ? -1 : 1;
      if (b.voteCount !== a.voteCount) return b.voteCount - a.voteCount;
      if (b.popularity !== a.popularity) return b.popularity - a.popularity;
      return (b.releaseYear || 0) - (a.releaseYear || 0);
    });

    return credits.slice(0, 24);
  }

  /* ------------------------------------------------------------------------
     Zero-Key Free Metadata & Poster Fetchers (iTunes JSONP + TVMaze + Catalog)
     Works immediately on both file:// and https:// with NO API key required!
     ------------------------------------------------------------------------ */
  function jsonpRequest(url, timeoutMs = 8000) {
    return new Promise((resolve, reject) => {
      if (!global.document || !global.document.createElement) {
        reject(new Error("JSONP unavailable in this environment."));
        return;
      }
      const cbName = "__rvJsonp_" + Date.now() + "_" + Math.floor(Math.random() * 1e6);
      let settled = false;
      const script = global.document.createElement("script");

      const cleanup = () => {
        if (timer) clearTimeout(timer);
        if (script && script.parentNode) script.parentNode.removeChild(script);
        try {
          delete global[cbName];
        } catch {
          global[cbName] = undefined;
        }
      };

      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error("Request timed out."));
      }, timeoutMs);

      global[cbName] = (data) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(data);
      };

      script.onerror = () => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error("Failed to load external metadata."));
      };

      const sep = url.includes("?") ? "&" : "?";
      script.src = url + sep + "callback=" + encodeURIComponent(cbName);
      (global.document.head || global.document.body).appendChild(script);
    });
  }

  function stripHtml(html) {
    return String(html || "")
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&quot;/g, '"')
      .replace(/&#039;|&apos;/g, "'")
      .replace(/\s+/g, " ")
      .trim();
  }

  function normSimple(s) {
    return String(s || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "");
  }

  async function fetchItunesMovie(title, { releaseYear, language } = {}) {
    const query = String(title || "").trim();
    if (!query) return null;

    const countries = language === "Hindi" ? ["IN", "US"] : ["US", "IN"];
    let results = [];

    for (const country of countries) {
      try {
        const url =
          "https://itunes.apple.com/search?term=" +
          encodeURIComponent(query) +
          "&media=movie&entity=movie&limit=6&country=" +
          country;
        const data = await jsonpRequest(url);
        if (data && Array.isArray(data.results) && data.results.length > 0) {
          results = data.results;
          break;
        }
      } catch {
        // Try next storefront
      }
    }

    if (!results.length) return null;

    const targetNorm = normSimple(query);
    let best = results.find(
      (r) =>
        normSimple(r.trackName) === targetNorm &&
        releaseYear &&
        String(r.releaseDate || "").startsWith(String(releaseYear))
    );
    if (!best) best = results.find((r) => normSimple(r.trackName) === targetNorm);
    if (!best) best = results[0];

    const rawArt = best.artworkUrl100 || best.artworkUrl60 || "";
    const posterUrl = rawArt ? rawArt.replace(/\d+x\d+bb\./, "600x900bb.") : null;
    const year = best.releaseDate ? Number(String(best.releaseDate).slice(0, 4)) || null : null;
    const runtimeMinutes = best.trackTimeMillis
      ? Math.round(Number(best.trackTimeMillis) / 60000) || null
      : null;

    return {
      title: best.trackName || query,
      type: "movie",
      posterUrl,
      backdropUrl: null,
      releaseYear: year,
      runtimeMinutes,
      director: best.artistName || "",
      genres: best.primaryGenreName ? [best.primaryGenreName] : [],
      cast: [],
      synopsis: best.longDescription || best.shortDescription || "",
      language: null,
      externalIds: null,
      externalRatings: { tmdb: null, imdb: null },
      source: "itunes",
    };
  }

  async function fetchTvMazeShow(title) {
    const query = String(title || "").trim();
    if (!query) return null;

    const url =
      "https://api.tvmaze.com/singlesearch/shows?q=" +
      encodeURIComponent(query) +
      "&embed=cast";
    const res = await global.fetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || !data.name) return null;

    const cast =
      data._embedded && Array.isArray(data._embedded.cast)
        ? Array.from(
            new Set(
              data._embedded.cast
                .map((c) => c?.person?.name)
                .filter(Boolean)
            )
          ).slice(0, 8)
        : [];

    const ratingVal =
      data.rating && typeof data.rating.average === "number"
        ? Number(data.rating.average.toFixed(1))
        : null;

    return {
      title: data.name,
      type: "tv",
      posterUrl: data.image?.original || data.image?.medium || null,
      backdropUrl: null,
      releaseYear: data.premiered ? Number(String(data.premiered).slice(0, 4)) || null : null,
      runtimeMinutes: data.averageRuntime || data.runtime || null,
      genres: Array.isArray(data.genres) ? data.genres : [],
      language: data.language || null,
      director: "",
      cast,
      synopsis: stripHtml(data.summary),
      externalIds: {
        tvmazeId: data.id,
        imdbId: data.externals?.imdb || null,
      },
      externalRatings: {
        tmdb: null,
        imdb: ratingVal,
      },
      source: "tvmaze",
    };
  }

  async function fetchFreeMetadata(entry) {
    const targetNorm = normSimple(entry?.title);
    const catalog = Array.isArray(MV.CURATED_CATALOG) ? MV.CURATED_CATALOG : [];
    const curated = catalog.find((c) => normSimple(c.title) === targetNorm) || null;

    let remote = null;
    const wantTv = (entry?.type || curated?.type) === "tv";

    if (wantTv) {
      try {
        remote = await fetchTvMazeShow(entry.title);
      } catch {
        remote = null;
      }
      if (!remote) {
        try {
          remote = await fetchItunesMovie(entry.title, {
            releaseYear: entry.releaseYear || curated?.releaseYear,
            language: entry.language || curated?.language,
          });
        } catch {
          remote = null;
        }
      }
    } else {
      try {
        remote = await fetchItunesMovie(entry.title, {
          releaseYear: entry.releaseYear || curated?.releaseYear,
          language: entry.language || curated?.language,
        });
      } catch {
        remote = null;
      }
      if (!remote) {
        try {
          remote = await fetchTvMazeShow(entry.title);
        } catch {
          remote = null;
        }
      }
    }

    if (!curated && !remote) return null;

    return {
      title: remote?.title || curated?.title || entry.title,
      type: remote?.type || curated?.type || entry.type || "movie",
      posterUrl: remote?.posterUrl || null,
      backdropUrl: remote?.backdropUrl || null,
      releaseYear: curated?.releaseYear || remote?.releaseYear || null,
      runtimeMinutes: curated?.runtimeMinutes || remote?.runtimeMinutes || null,
      seasons: curated?.seasons || null,
      episodes: curated?.episodes || null,
      director: curated?.director || remote?.director || "",
      genres: curated?.genres?.length ? curated.genres : remote?.genres || [],
      cast: curated?.cast?.length ? curated.cast : remote?.cast || [],
      synopsis: curated?.synopsis || remote?.synopsis || "",
      budget: curated?.budget || null,
      revenue: curated?.revenue || null,
      language: curated?.language || remote?.language || null,
      externalIds: remote?.externalIds || null,
      externalRatings: {
        tmdb: curated?.externalRatings?.tmdb ?? null,
        imdb: curated?.externalRatings?.imdb ?? remote?.externalRatings?.imdb ?? null,
      },
      source: remote ? remote.source : "catalog",
    };
  }

  MV.api = {
    LANG_CODE_MAP,
    mapLanguageCode,
    mapGenreIds,
    buildTmdbRequest,
    hasTmdbKey,
    testTmdbKey,
    searchTmdb,
    searchTmdbAll,
    fetchTmdbDetails,
    fetchTmdbRecommendations,
    discoverTmdbByLanguage,
    fetchPersonFilmography,
    fetchItunesMovie,
    fetchTvMazeShow,
    fetchFreeMetadata,
  };
})(window);
