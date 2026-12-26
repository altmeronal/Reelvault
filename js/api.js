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

  const LANG_NAME_TO_CODE = {
    English: "en",
    Hindi: "hi",
    Korean: "ko",
    Japanese: "ja",
    Tamil: "ta",
    Telugu: "te",
    Malayalam: "ml",
    Marathi: "mr",
    Punjabi: "pa",
    Bengali: "bn",
    French: "fr",
    Spanish: "es",
    German: "de",
    Italian: "it",
    Chinese: "zh",
    Portuguese: "pt",
    Russian: "ru",
  };

  const GENRE_TO_TMDB_MOVIE_ID = {
    Action: 28,
    Adventure: 12,
    Animation: 16,
    Comedy: 35,
    Crime: 80,
    Documentary: 99,
    Drama: 18,
    Family: 10751,
    Fantasy: 14,
    History: 36,
    Horror: 27,
    Music: 10402,
    Mystery: 9648,
    Romance: 10749,
    "Sci-Fi": 878,
    Thriller: 53,
    War: 10752,
    Western: 37,
  };

  const GENRE_TO_TMDB_TV_ID = {
    Action: 10759,
    Adventure: 10759,
    Animation: 16,
    Comedy: 35,
    Crime: 80,
    Documentary: 99,
    Drama: 18,
    Family: 10751,
    Fantasy: 10765,
    History: 36,
    Horror: 9648,
    Mystery: 9648,
    Romance: 10749,
    "Sci-Fi": 10765,
    Thriller: 80,
    War: 10768,
    Western: 37,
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

  function getEraDateBounds(era) {
    switch (era) {
      case "2020s":
        return { gte: "2020-01-01", lte: "2029-12-31" };
      case "2010s":
        return { gte: "2010-01-01", lte: "2019-12-31" };
      case "2000s":
        return { gte: "2000-01-01", lte: "2009-12-31" };
      case "1990s":
        return { gte: "1990-01-01", lte: "1999-12-31" };
      case "classic":
        return { gte: null, lte: "1989-12-31" };
      default:
        return { gte: null, lte: null };
    }
  }

  async function discoverTmdbAdvanced(
    {
      type = "all",
      genre = "all",
      language = "all",
      era = "all",
      maxRuntime = "all",
      keyword = "",
      page = 1,
    } = {},
    apiKeys
  ) {
    if (!hasTmdbKey(apiKeys)) return [];
    const types = type === "movie" ? ["movie"] : type === "tv" ? ["tv"] : ["movie", "tv"];
    const langCode =
      language && language !== "all" && language !== "Other"
        ? LANG_NAME_TO_CODE[language] || null
        : null;
    const bounds = getEraDateBounds(era);
    const tasks = [];

    types.forEach((t) => {
      const params = {
        sort_by: "vote_average.desc",
        include_adult: "false",
        language: "en-US",
        page: page || 1,
        "vote_count.gte": t === "tv" || (langCode && langCode !== "en") ? 40 : 180,
      };
      if (langCode) params.with_original_language = langCode;
      const genreId =
        genre && genre !== "all"
          ? t === "tv"
            ? GENRE_TO_TMDB_TV_ID[genre]
            : GENRE_TO_TMDB_MOVIE_ID[genre]
          : null;
      if (genreId) params.with_genres = String(genreId);
      if (t === "movie") {
        if (bounds.gte) params["primary_release_date.gte"] = bounds.gte;
        if (bounds.lte) params["primary_release_date.lte"] = bounds.lte;
        if (maxRuntime && maxRuntime !== "all") params["with_runtime.lte"] = Number(maxRuntime);
      } else {
        if (bounds.gte) params["first_air_date.gte"] = bounds.gte;
        if (bounds.lte) params["first_air_date.lte"] = bounds.lte;
      }

      const { url, headers } = buildTmdbRequest(`/discover/${t}`, params, apiKeys.tmdb);
      tasks.push(
        fetchJson(url, headers).then((data) =>
          (Array.isArray(data.results) ? data.results : [])
            .slice(0, 20)
            .map((item) => normalizeTmdbListItem(item, t))
        )
      );
    });

    const kw = String(keyword || "").trim();
    if (kw) {
      tasks.push(
        searchTmdbAll(kw, apiKeys).then(async (res) => {
          const out = [...(res.titles || [])];
          if (res.people && res.people[0]?.personId) {
            try {
              const credits = await fetchPersonFilmography(res.people[0].personId, apiKeys);
              out.push(...credits.slice(0, 16));
            } catch {
              // ignore person credit failure
            }
          }
          return out;
        })
      );
    }

    const settled = await Promise.allSettled(tasks);
    const seen = new Set();
    const results = [];
    settled.forEach((s) => {
      if (s.status !== "fulfilled" || !Array.isArray(s.value)) return;
      s.value.forEach((item) => {
        const key = item.tmdbId ? `${item.type}:${item.tmdbId}` : normSimple(item.title);
        if (!key || seen.has(key)) return;
        seen.add(key);
        results.push(item);
      });
    });
    return results;
  }

  function mapItunesGenre(rawGenre) {
    const g = String(rawGenre || "").trim();
    if (!g) return [];
    const low = g.toLowerCase();
    if (low.includes("sci-fi") || low.includes("science fiction")) return ["Sci-Fi"];
    if (low.includes("action") && low.includes("adventure")) return ["Action", "Adventure"];
    if (low.includes("rom")) return ["Romance"];
    if (low.includes("kids") || low.includes("family")) return ["Family"];
    if (low.includes("mus")) return ["Music"];
    if (low.includes("horr")) return ["Horror"];
    if (low.includes("thrill")) return ["Thriller"];
    if (low.includes("myst")) return ["Mystery"];
    if (low.includes("com")) return ["Comedy"];
    if (low.includes("doc")) return ["Documentary"];
    if (low.includes("anim")) return ["Animation"];
    if (low.includes("fant")) return ["Fantasy"];
    if (low.includes("crime")) return ["Crime"];
    if (low.includes("hist")) return ["History"];
    if (low.includes("west")) return ["Western"];
    if (low.includes("war")) return ["War"];
    if (low.includes("drama")) return ["Drama"];
    if (low.includes("bollywood")) return ["Drama"];
    return [g];
  }

  async function discoverFreeDatabase({
    type = "all",
    genre = "all",
    language = "all",
    era = "all",
    maxRuntime = "all",
    keyword = "",
    tasteProfile = null,
  } = {}) {
    const INDIAN_LANGS = new Set(["Hindi", "Tamil", "Telugu", "Malayalam", "Punjabi", "Bengali", "Marathi"]);
    const wantMovies = type === "all" || type === "movie";
    const wantTv = type === "all" || type === "tv";
    const kw = String(keyword || "").trim();
    const g = genre && genre !== "all" ? genre : "";
    const lang = language && language !== "all" && language !== "Other" ? language : "";
    const country = INDIAN_LANGS.has(lang) ? "IN" : "US";
    const inferredLang = lang || null;
    const tasks = [];

    if (wantMovies) {
      const queries = [];
      if (kw) {
        queries.push(kw);
        if (g) queries.push(`${kw} ${g}`);
      } else {
        if (lang === "Hindi") {
          queries.push(g ? `Hindi ${g}` : "Hindi film");
          queries.push(g ? `Bollywood ${g}` : "Bollywood");
        } else if (lang && g) {
          queries.push(`${lang} ${g}`);
        } else if (g) {
          queries.push(`${g} movie`);
          if (tasteProfile?.topDirectors?.[0]?.name) {
            queries.push(`${tasteProfile.topDirectors[0].name} ${g}`);
          } else if (tasteProfile?.topActors?.[0]?.name) {
            queries.push(`${tasteProfile.topActors[0].name}`);
          }
        } else if (lang) {
          queries.push(`${lang} movie`);
        } else if (tasteProfile?.topDirectors?.[0]?.name || tasteProfile?.topActors?.[0]?.name) {
          if (tasteProfile.topDirectors?.[0]?.name) queries.push(tasteProfile.topDirectors[0].name);
          if (tasteProfile.topActors?.[0]?.name) queries.push(tasteProfile.topActors[0].name);
        } else {
          queries.push("best drama movie");
        }
      }

      const uniqueQueries = Array.from(new Set(queries.filter(Boolean))).slice(0, 3);
      uniqueQueries.forEach((term) => {
        const url =
          "https://itunes.apple.com/search?term=" +
          encodeURIComponent(term) +
          "&media=movie&entity=movie&limit=25&country=" +
          country;
        tasks.push(
          jsonpRequest(url).then((data) => {
            const list = Array.isArray(data?.results) ? data.results : [];
            return list.map((r) => {
              const rawArt = r.artworkUrl100 || r.artworkUrl60 || "";
              const posterUrl = rawArt ? rawArt.replace(/\d+x\d+bb\./, "600x900bb.") : null;
              const year = r.releaseDate ? Number(String(r.releaseDate).slice(0, 4)) || null : null;
              const runtimeMinutes = r.trackTimeMillis
                ? Math.round(Number(r.trackTimeMillis) / 60000) || null
                : null;
              const genres = mapItunesGenre(r.primaryGenreName);
              if (g && !genres.some((x) => x.toLowerCase() === g.toLowerCase())) {
                const rawLow = `${r.primaryGenreName || ""} ${r.longDescription || ""} ${r.shortDescription || ""}`.toLowerCase();
                if (rawLow.includes(g.toLowerCase())) genres.push(g);
              }
              return {
                title: r.trackName || "Untitled",
                type: "movie",
                posterUrl,
                backdropUrl: null,
                releaseYear: year,
                runtimeMinutes,
                director: r.artistName || "",
                genres,
                cast: [],
                synopsis: r.longDescription || r.shortDescription || "",
                language: inferredLang || (String(r.primaryGenreName || "").toLowerCase().includes("bollywood") ? "Hindi" : "English"),
                externalIds: null,
                externalRatings: { tmdb: null, imdb: null },
                source: "itunes",
              };
            });
          })
        );
      });
    }

    if (wantTv) {
      const tvQuery = kw || [lang, g].filter(Boolean).join(" ").trim();
      if (tvQuery) {
        const url = "https://api.tvmaze.com/search/shows?q=" + encodeURIComponent(tvQuery);
        tasks.push(
          global.fetch(url).then(async (res) => {
            if (!res.ok) return [];
            const rows = await res.json();
            return (Array.isArray(rows) ? rows : []).slice(0, 18).map((row) => {
              const show = row.show || row;
              return {
                title: show.name || "Untitled",
                type: "tv",
                posterUrl: show.image?.original || show.image?.medium || null,
                backdropUrl: null,
                releaseYear: show.premiered ? Number(String(show.premiered).slice(0, 4)) || null : null,
                runtimeMinutes: show.averageRuntime || show.runtime || null,
                genres: Array.isArray(show.genres) ? show.genres : [],
                language: show.language || inferredLang || "English",
                director: "",
                cast: [],
                synopsis: stripHtml(show.summary),
                externalIds: {
                  tvmazeId: show.id,
                  imdbId: show.externals?.imdb || null,
                },
                externalRatings: {
                  tmdb: null,
                  imdb:
                    show.rating && typeof show.rating.average === "number"
                      ? Number(show.rating.average.toFixed(1))
                      : null,
                },
                source: "tvmaze",
              };
            });
          })
        );
      } else {
        tasks.push(
          global.fetch("https://api.tvmaze.com/shows?page=0").then(async (res) => {
            if (!res.ok) return [];
            const rows = await res.json();
            return (Array.isArray(rows) ? rows : [])
              .filter((s) => (s.rating?.average || 0) >= 7.8)
              .slice(0, 20)
              .map((show) => ({
                title: show.name || "Untitled",
                type: "tv",
                posterUrl: show.image?.original || show.image?.medium || null,
                backdropUrl: null,
                releaseYear: show.premiered ? Number(String(show.premiered).slice(0, 4)) || null : null,
                runtimeMinutes: show.averageRuntime || show.runtime || null,
                genres: Array.isArray(show.genres) ? show.genres : [],
                language: show.language || "English",
                director: "",
                cast: [],
                synopsis: stripHtml(show.summary),
                externalIds: { tvmazeId: show.id, imdbId: show.externals?.imdb || null },
                externalRatings: {
                  tmdb: null,
                  imdb:
                    show.rating && typeof show.rating.average === "number"
                      ? Number(show.rating.average.toFixed(1))
                      : null,
                },
                source: "tvmaze",
              }));
          })
        );
      }
    }

    const settled = await Promise.allSettled(tasks);
    const seen = new Set();
    const out = [];
    settled.forEach((s) => {
      if (s.status !== "fulfilled" || !Array.isArray(s.value)) return;
      s.value.forEach((item) => {
        const key = `${item.type}:${normSimple(item.title)}`;
        if (!item.title || seen.has(key)) return;
        seen.add(key);
        out.push(item);
      });
    });
    return out;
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
    LANG_NAME_TO_CODE,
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
    discoverTmdbAdvanced,
    discoverFreeDatabase,
    fetchPersonFilmography,
    fetchItunesMovie,
    fetchTvMazeShow,
    fetchFreeMetadata,
  };
})(window);
