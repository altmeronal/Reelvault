/* ==========================================================================
   Movie & TV Vault — Taste DNA & Recommendation Engine
   Works 100% offline via MV.CURATED_CATALOG (Hindi + English + World Cinema)
   and optionally boosts with live TMDB recommendations & Hindi discover.
   ========================================================================== */

(function (global) {
  const MV = (global.MovieVault = global.MovieVault || {});

  const COLOR_WEIGHTS = {
    purple: 3.2,
    blue: 2.3,
    green: 1.5,
    lime: 0.5,
    between: -0.3,
    yellow: -1.2,
    orange: -1.8,
    red: -2.5,
    gray: 0,
  };

  function normTitle(title) {
    return String(title || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "");
  }

  function scoreSingleReview(review) {
    if (!review) return null;
    const hasColor = Boolean(review.colorId && review.colorId !== "gray");
    const hasStars = typeof review.stars === "number" && review.stars > 0;
    if (!hasColor && !hasStars) return null;

    if (hasColor && hasStars) {
      const c = COLOR_WEIGHTS[review.colorId] ?? 0;
      const s = (review.stars - 3.0) * 0.8;
      return c * 0.72 + s * 0.28;
    }
    if (hasColor) return COLOR_WEIGHTS[review.colorId] ?? 0;
    return (review.stars - 3.0) * 1.1;
  }

  function getEntryPreferenceScore(entry, lens = "both") {
    const meScore = scoreSingleReview(entry?.reviews?.me);
    const pScore = scoreSingleReview(entry?.reviews?.partner);

    if (lens === "me") return meScore;
    if (lens === "partner") return pScore;

    if (meScore !== null && pScore !== null) {
      let avg = (meScore + pScore) / 2;
      if (meScore >= 1.5 && pScore >= 1.5) avg += 0.6; // shared favorite harmony bonus
      return avg;
    }
    return meScore !== null ? meScore : pScore;
  }

  function addMapScore(map, key, delta) {
    if (!key) return;
    map.set(key, (map.get(key) || 0) + delta);
  }

  function buildTasteProfile(entries, lens = "both") {
    const genreScores = new Map();
    const directorScores = new Map();
    const actorScores = new Map();
    const languageScores = new Map();
    const genreExamples = new Map();
    const topFavorites = [];

    // Boost pinned Hall of Fame Favorites so they directly shape recommendations
    if (MV.store && typeof MV.store.getFavorites === "function") {
      const favReviewers = lens === "me" ? ["me"] : lens === "partner" ? ["partner"] : ["me", "partner"];
      favReviewers.forEach((rk) => {
        const fav = MV.store.getFavorites(rk);
        if (!fav) return;
        (fav.actors || []).forEach((p) => addMapScore(actorScores, p.name, 2.2));
        (fav.directors || []).forEach((p) => addMapScore(directorScores, p.name, 2.6));
        (fav.genres || []).forEach((g) => addMapScore(genreScores, g, 2.0));
        [...(fav.movies || []), ...(fav.shows || [])].forEach((id) => {
          const fe = MV.store.getEntryById(id);
          if (!fe) return;
          if (!topFavorites.some((x) => x.entry.id === fe.id)) {
            topFavorites.push({ entry: fe, score: 4.0 });
          }
          (fe.genres || []).forEach((g) => addMapScore(genreScores, g, 0.8));
          if (fe.director) {
            String(fe.director)
              .split(",")
              .map((d) => d.trim())
              .filter(Boolean)
              .forEach((d) => addMapScore(directorScores, d, 1.0));
          }
        });
      });
    }

    (entries || []).forEach((entry) => {
      const pref = getEntryPreferenceScore(entry, lens);
      if (pref === null) return;

      const lang = MV.store ? MV.store.getEntryLanguage(entry) : entry.language || "English";
      addMapScore(languageScores, lang, pref);

      (entry.genres || []).forEach((g) => {
        addMapScore(genreScores, g, pref);
        if (pref >= 1.5) {
          if (!genreExamples.has(g)) genreExamples.set(g, []);
          genreExamples.get(g).push({ title: entry.title, pref });
        }
      });

      if (entry.director) {
        String(entry.director)
          .split(",")
          .map((d) => d.trim())
          .filter(Boolean)
          .forEach((d) => addMapScore(directorScores, d, pref));
      }

      (entry.cast || []).slice(0, 5).forEach((actor) => {
        addMapScore(actorScores, actor, pref);
      });

      if (pref >= 1.5) {
        topFavorites.push({ entry, score: pref });
      }
    });

    topFavorites.sort((a, b) => b.score - a.score);

    const sortEntries = (map, filterFn) =>
      Array.from(map.entries())
        .filter(filterFn)
        .sort((a, b) => b[1] - a[1])
        .map(([name, score]) => ({ name, score: Number(score.toFixed(2)) }));

    const topGenres = sortEntries(genreScores, ([, s]) => s > 0).slice(0, 5);
    const dislikedGenres = Array.from(genreScores.entries())
      .filter(([, s]) => s < 0)
      .sort((a, b) => a[1] - b[1])
      .map(([name, score]) => ({ name, score: Number(score.toFixed(2)) }));
    const topDirectors = sortEntries(directorScores, ([, s]) => s >= 1.2).slice(0, 5);
    const topActors = sortEntries(actorScores, ([, s]) => s >= 1.2).slice(0, 6);
    const topLanguages = sortEntries(languageScores, ([, s]) => s > 0).slice(0, 4);

    return {
      topGenres,
      dislikedGenres,
      topDirectors,
      topActors,
      topLanguages,
      topFavorites: topFavorites.slice(0, 6).map((x) => x.entry),
      genreScores,
      directorScores,
      actorScores,
      languageScores,
      genreExamples,
    };
  }

  function scoreCandidate(candidate, profile) {
    const genres = candidate.genres || [];
    let genreTotal = 0;
    const matchedGenres = [];
    const exampleTitles = new Set();

    genres.forEach((g) => {
      const s = profile.genreScores.get(g) || 0;
      genreTotal += s;
      if (s > 0.8) {
        matchedGenres.push({ g, s });
        const exList = profile.genreExamples.get(g) || [];
        exList.sort((a, b) => b.pref - a.pref);
        if (exList[0]) exampleTitles.add(exList[0].title);
      }
    });

    const normGenreScore = genres.length ? genreTotal / Math.sqrt(genres.length) : 0;

    let directorBonus = 0;
    let matchedDirector = null;
    if (candidate.director) {
      String(candidate.director)
        .split(",")
        .map((d) => d.trim())
        .forEach((d) => {
          const ds = profile.directorScores.get(d) || 0;
          if (ds > 1.0 && ds > directorBonus) {
            directorBonus = 3.0;
            matchedDirector = d;
          }
        });
    }

    let actorBonus = 0;
    const matchedActors = [];
    (candidate.cast || []).forEach((a) => {
      const as = profile.actorScores.get(a) || 0;
      if (as > 1.0) {
        actorBonus = Math.min(3.2, actorBonus + 1.6);
        matchedActors.push(a);
      }
    });

    const lang = candidate.language || "English";
    const langScore = profile.languageScores.get(lang) || 0;
    const langBonus = langScore > 0 ? Math.min(1.4, langScore * 0.25) : 0;

    const quality =
      candidate.externalRatings?.imdb || candidate.externalRatings?.tmdb || 7.2;
    const qualityBonus = (quality - 6.5) * 0.5;

    const rawScore = normGenreScore + directorBonus + actorBonus + langBonus + qualityBonus;

    // Map raw score to intuitive 65–98% match badge
    const matchPct = Math.max(65, Math.min(98, Math.round(68 + rawScore * 2.8)));

    const reasons = [];
    if (matchedDirector) {
      reasons.push(`From director ${matchedDirector}, a favorite in your vault`);
    }
    if (matchedActors.length > 0) {
      reasons.push(`Stars ${matchedActors.slice(0, 2).join(" & ")}`);
    }
    if (matchedGenres.length > 0) {
      const topG = matchedGenres
        .sort((a, b) => b.s - a.s)
        .slice(0, 2)
        .map((x) => x.g)
        .join(" & ");
      const examples = Array.from(exampleTitles).slice(0, 2);
      if (examples.length > 0) {
        reasons.push(`Matches your ${topG} favorites like ${examples.join(" & ")}`);
      } else {
        reasons.push(`Aligns with your taste for ${topG}`);
      }
    }
    if (lang === "Hindi" && reasons.length < 2) {
      reasons.push("Acclaimed Hindi cinema pick tailored to your vibe");
    }
    if (reasons.length === 0) {
      reasons.push(`Critically acclaimed ${lang} ${candidate.type === "tv" ? "series" : "film"} (${quality.toFixed(1)} rating)`);
    }

    return { rawScore, matchPct, reasons };
  }

  const MOOD_MAP = {
    "date night": ["romance", "comedy", "drama", "love", "warm", "charming"],
    "feel-good": ["comedy", "family", "adventure", "music", "heart", "friendship", "inspiring"],
    "feel good": ["comedy", "family", "adventure", "music", "heart", "friendship", "inspiring"],
    "mind-bending": ["sci-fi", "mystery", "thriller", "twist", "memory", "dream", "time", "reality"],
    "mind bending": ["sci-fi", "mystery", "thriller", "twist", "memory", "dream", "time", "reality"],
    "edge of seat": ["thriller", "crime", "mystery", "action", "suspense", "heist", "killer"],
    cozy: ["comedy", "animation", "family", "romance", "slice", "comfort", "friendship"],
    dark: ["thriller", "crime", "horror", "mystery", "noir", "murder", "revenge"],
    epic: ["adventure", "sci-fi", "fantasy", "war", "history", "action", "saga"],
    laugh: ["comedy", "humor", "funny", "parody", "hilarious"],
  };

  function expandMoodKeywords(rawKeyword) {
    const q = String(rawKeyword || "").trim().toLowerCase();
    if (!q) return [];
    const tokens = new Set([q]);
    Object.keys(MOOD_MAP).forEach((mood) => {
      if (q.includes(mood) || mood.includes(q)) {
        MOOD_MAP[mood].forEach((t) => tokens.add(t));
      }
    });
    return Array.from(tokens);
  }

  function matchesLanguageFilter(itemLang, filterLang) {
    if (!filterLang || filterLang === "all") return true;
    const l = String(itemLang || "English");
    if (filterLang === "Other") {
      return l !== "English" && l !== "Hindi";
    }
    return l.toLowerCase() === filterLang.toLowerCase();
  }

  function matchesGenreFilter(itemGenres, filterGenre) {
    if (!filterGenre || filterGenre === "all") return true;
    const target = String(filterGenre).toLowerCase();
    const list = (Array.isArray(itemGenres) ? itemGenres : []).map((g) => String(g || "").toLowerCase());
    if (!list.length) return false;
    return list.some((g) => {
      if (g === target || g.includes(target) || target.includes(g)) return true;
      if (target === "sci-fi" && (g.includes("science fiction") || g.includes("sci-fi"))) return true;
      if (target === "action" && g.includes("action & adventure")) return true;
      if (target === "comedy" && g.includes("comed")) return true;
      return false;
    });
  }

  function matchesEraFilter(releaseYear, era) {
    if (!era || era === "all") return true;
    const y = Number(releaseYear) || 0;
    if (!y) return false;
    if (era === "2020s") return y >= 2020 && y <= 2029;
    if (era === "2010s") return y >= 2010 && y <= 2019;
    if (era === "2000s") return y >= 2000 && y <= 2009;
    if (era === "1990s") return y >= 1990 && y <= 1999;
    if (era === "classic") return y <= 1989;
    return true;
  }

  function matchesMaxRuntime(item, maxRuntime, strict = false) {
    if (!maxRuntime || maxRuntime === "all") return true;
    const limit = Number(maxRuntime);
    if (!Number.isFinite(limit) || limit <= 0) return true;
    if (item?.runtimeMinutes == null || item.runtimeMinutes === "") {
      return !strict;
    }
    return Number(item.runtimeMinutes) <= limit;
  }

  function computeKeywordBonus(item, rawKeyword) {
    const q = String(rawKeyword || "").trim().toLowerCase();
    if (!q) return { bonus: 0, matched: true, reason: "" };
    const tokens = expandMoodKeywords(q);
    const titleStr = String(item.title || "").toLowerCase();
    const peopleStr = [item.director, ...(item.cast || [])].filter(Boolean).join(" ").toLowerCase();
    const genreStr = (item.genres || []).join(" ").toLowerCase();
    const synStr = String(item.synopsis || "").toLowerCase();
    const haystack = `${titleStr} ${peopleStr} ${genreStr} ${synStr}`;

    let bonus = 0;
    let directHit = false;
    if (titleStr.includes(q)) {
      bonus += 3.5;
      directHit = true;
    }
    if (peopleStr.includes(q)) {
      bonus += 4.5;
      directHit = true;
    }
    if (genreStr.includes(q)) {
      bonus += 2.6;
      directHit = true;
    }
    let moodHits = 0;
    tokens.forEach((tok) => {
      if (tok !== q && haystack.includes(tok)) moodHits++;
    });
    if (moodHits > 0) {
      bonus += Math.min(3.5, moodHits * 1.1);
    } else if (synStr.includes(q)) {
      bonus += 2.0;
      directHit = true;
    }
    return {
      bonus,
      matched: directHit || moodHits > 0,
      reason: directHit
        ? `Matches "${rawKeyword.trim()}"`
        : moodHits > 0
        ? `Fits the "${rawKeyword.trim()}" vibe`
        : "",
    };
  }

  async function getTonightRecommendations(
    entries,
    apiKeys,
    {
      lens = "both",
      type = "all",
      genre = "all",
      language = "all",
      era = "all",
      maxRuntime = "all",
      keyword = "",
      includeLive = true,
      limit = 24,
    } = {}
  ) {
    const profile = buildTasteProfile(entries, lens);
    const watchedTitles = new Set();
    const watchlistMap = new Map();

    (entries || []).forEach((e) => {
      const key = normTitle(e.title);
      if (!key) return;
      if (e.status === "watched" || e.status === "watching") {
        watchedTitles.add(key);
      } else {
        watchlistMap.set(key, e);
      }
    });

    const pool = [];
    const seen = new Set();
    const pushItem = (item, sourceTag, seedReason = "") => {
      const key = normTitle(item?.title);
      if (!key || watchedTitles.has(key)) return;
      const dedupeKey = `${item.type || "movie"}:${key}`;
      if (seen.has(dedupeKey)) return;
      seen.add(dedupeKey);
      pool.push({
        ...item,
        source: item.source || sourceTag,
        seedReason: seedReason || "",
        inWatchlistId: watchlistMap.get(key)?.id || null,
      });
    };

    // Stage A: Built-in curated catalog (instant)
    const catalog = Array.isArray(MV.CURATED_CATALOG) ? MV.CURATED_CATALOG : [];
    catalog.forEach((item) => pushItem(item, "curated"));

    // Stage B: Whole-database live discovery (TMDB or zero-key iTunes + TVMaze)
    let sourceLabel = "Curated Catalog + Your Taste DNA";
    const hasTmdb = Boolean(MV.api && MV.api.hasTmdbKey(apiKeys));

    if (includeLive && MV.api) {
      if (hasTmdb) {
        const liveTasks = [
          MV.api.discoverTmdbAdvanced({ type, genre, language, era, maxRuntime, keyword }, apiKeys),
        ];
        // Pick up to 3 top-rated watched seeds matching selected genre/language first
        const matchingSeeds = profile.topFavorites
          .filter((fe) => {
            if (genre !== "all" && !matchesGenreFilter(fe.genres, genre)) return false;
            if (language !== "all") {
              const feLang = MV.store ? MV.store.getEntryLanguage(fe) : fe.language || "English";
              if (!matchesLanguageFilter(feLang, language)) return false;
            }
            return true;
          })
          .slice(0, 3);
        const seeds = matchingSeeds.length ? matchingSeeds : profile.topFavorites.slice(0, 3);

        for (const seed of seeds) {
          liveTasks.push(
            (async () => {
              let tmdbId = seed.externalIds?.tmdbId;
              if (!tmdbId) {
                const hits = await MV.api.searchTmdb(seed.title, apiKeys);
                const match = hits.find((h) => h.type === seed.type) || hits[0];
                if (match) tmdbId = match.tmdbId;
              }
              if (!tmdbId) return [];
              const recs = await MV.api.fetchTmdbRecommendations(tmdbId, seed.type, apiKeys);
              return recs.map((r) => ({ ...r, _seedTitle: seed.title }));
            })()
          );
        }

        const settled = await Promise.allSettled(liveTasks);
        let liveCount = 0;
        settled.forEach((s) => {
          if (s.status !== "fulfilled" || !Array.isArray(s.value)) return;
          s.value.forEach((r) => {
            liveCount++;
            pushItem(
              r,
              "tmdb",
              r._seedTitle ? `Because you loved ${r._seedTitle}` : ""
            );
          });
        });
        if (liveCount > 0) sourceLabel = "Live TMDB + Your Taste DNA";
      } else if (typeof MV.api.discoverFreeDatabase === "function") {
        try {
          const freeItems = await MV.api.discoverFreeDatabase({
            type,
            genre,
            language,
            era,
            maxRuntime,
            keyword,
            tasteProfile: profile,
          });
          if (freeItems.length > 0) {
            freeItems.forEach((r) => pushItem(r, r.source || "database"));
            sourceLabel = "Live Database + Your Taste DNA";
          }
        } catch {
          // Graceful fallback to curated catalog
        }
      }
    }

    const filtered = pool.filter((item) => {
      if (type !== "all" && item.type !== type) return false;
      if (!matchesGenreFilter(item.genres, genre)) return false;
      if (!matchesLanguageFilter(item.language, language)) return false;
      if (!matchesEraFilter(item.releaseYear, era)) return false;
      if (!matchesMaxRuntime(item, maxRuntime, false)) return false;
      return true;
    });

    const scored = filtered
      .map((item) => {
        const s = scoreCandidate(item, profile);
        const kwInfo = computeKeywordBonus(item, keyword);
        const rawScore = s.rawScore + kwInfo.bonus;
        const matchPct = Math.max(65, Math.min(99, Math.round(68 + rawScore * 2.8)));
        const reasons = [];
        if (kwInfo.reason) reasons.push(kwInfo.reason);
        if (item.seedReason) reasons.push(item.seedReason);
        s.reasons.forEach((r) => {
          if (!reasons.includes(r)) reasons.push(r);
        });
        return {
          ...item,
          rawScore,
          matchPct,
          keywordMatched: kwInfo.matched,
          reasons,
        };
      })
      .filter((item) => (!String(keyword || "").trim() ? true : item.keywordMatched || item.source === "tmdb"))
      .sort((a, b) => b.rawScore - a.rawScore);

    // If keyword filter emptied results completely, fall back gracefully to top genre/lang matches
    const finalItems =
      scored.length > 0
        ? scored.slice(0, limit)
        : filtered
            .map((item) => {
              const s = scoreCandidate(item, profile);
              return { ...item, ...s };
            })
            .sort((a, b) => b.rawScore - a.rawScore)
            .slice(0, limit);

    return { profile, sourceLabel, items: finalItems };
  }

  function getOfflineRecommendations(
    entries,
    { lens = "both", language = "all", type = "all", limit = 12 } = {}
  ) {
    const profile = buildTasteProfile(entries, lens);
    const existingSet = new Set((entries || []).map((e) => normTitle(e.title)));
    const catalog = Array.isArray(MV.CURATED_CATALOG) ? MV.CURATED_CATALOG : [];

    const scored = catalog
      .filter((item) => {
        if (existingSet.has(normTitle(item.title))) return false;
        if (type !== "all" && item.type !== type) return false;
        if (!matchesLanguageFilter(item.language, language)) return false;
        return true;
      })
      .map((item) => {
        const s = scoreCandidate(item, profile);
        return {
          ...item,
          source: "curated",
          rawScore: s.rawScore,
          matchPct: s.matchPct,
          reasons: s.reasons,
        };
      })
      .sort((a, b) => b.rawScore - a.rawScore);

    // Ensure rich Hindi representation naturally inside "All Languages" view
    if (language === "all" && scored.length > limit) {
      const hindiPool = scored.filter((x) => x.language === "Hindi");
      const nonHindiPool = scored.filter((x) => x.language !== "Hindi");
      const minHindi = Math.min(4, hindiPool.length, Math.floor(limit / 3));

      const topSlice = scored.slice(0, limit);
      const currentHindiCount = topSlice.filter((x) => x.language === "Hindi").length;

      if (currentHindiCount < minHindi) {
        const pickedIds = new Set(topSlice.map((x) => normTitle(x.title)));
        const extraHindi = hindiPool
          .filter((x) => !pickedIds.has(normTitle(x.title)))
          .slice(0, minHindi - currentHindiCount);

        const kept = topSlice.slice(0, limit - extraHindi.length);
        const blended = [...kept, ...extraHindi].sort((a, b) => b.rawScore - a.rawScore);
        return { profile, recommendations: blended };
      }
      // Keep nonHindiPool variable referenced cleanly if needed
      void nonHindiPool;
    }

    return { profile, recommendations: scored.slice(0, limit) };
  }

  async function getLiveTmdbRecommendations(
    entries,
    apiKeys,
    { lens = "both", language = "all", type = "all", limit = 12 } = {}
  ) {
    const profile = buildTasteProfile(entries, lens);
    const existingSet = new Set((entries || []).map((e) => normTitle(e.title)));
    const seen = new Set();
    const collected = [];

    const addCandidate = (item, seedReason) => {
      const key = item.tmdbId ? `${item.type}:${item.tmdbId}` : normTitle(item.title);
      if (seen.has(key) || existingSet.has(normTitle(item.title))) return;
      if (type !== "all" && item.type !== type) return;
      if (!matchesLanguageFilter(item.language, language)) return;
      seen.add(key);

      const s = scoreCandidate(item, profile);
      collected.push({
        ...item,
        source: "tmdb",
        rawScore: s.rawScore,
        matchPct: s.matchPct,
        reasons: seedReason ? [seedReason, ...s.reasons.slice(0, 1)] : s.reasons,
      });
    };

    const seeds = profile.topFavorites.slice(0, 3);
    for (const seed of seeds) {
      let tmdbId = seed.externalIds?.tmdbId;
      if (!tmdbId) {
        try {
          const hits = await MV.api.searchTmdb(seed.title, apiKeys);
          const match = hits.find((h) => h.type === seed.type) || hits[0];
          if (match) tmdbId = match.tmdbId;
        } catch {
          // Ignore single seed resolution error
        }
      }
      if (!tmdbId) continue;
      try {
        const recs = await MV.api.fetchTmdbRecommendations(tmdbId, seed.type, apiKeys);
        recs.forEach((r) => addCandidate(r, `Because you loved ${seed.title}`));
      } catch {
        // Ignore single seed rec failure
      }
    }

    if (language === "Hindi" || language === "all") {
      try {
        const discoverType = type === "tv" ? "tv" : "movie";
        const hindiDiscover = await MV.api.discoverTmdbByLanguage("hi", discoverType, apiKeys);
        hindiDiscover.forEach((r) =>
          addCandidate(r, "Top-rated Hindi pick matching your vault taste")
        );
      } catch {
        // Ignore discover failure
      }
    }

    collected.sort((a, b) => b.rawScore - a.rawScore);
    return { profile, recommendations: collected.slice(0, limit) };
  }

  MV.recommender = {
    COLOR_WEIGHTS,
    normTitle,
    expandMoodKeywords,
    buildTasteProfile,
    scoreCandidate,
    matchesLanguageFilter,
    matchesGenreFilter,
    matchesEraFilter,
    matchesMaxRuntime,
    getOfflineRecommendations,
    getLiveTmdbRecommendations,
    getTonightRecommendations,
  };
})(window);
