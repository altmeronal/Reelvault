/* ==========================================================================
   Movie & TV Vault — Zero-Dependency Fuzzy Matching & "Did you mean?" Engine
   Supports accent folding, Damerau-Levenshtein (transpositions), and phonetic
   folding so typos like "Jake guleenhaal" or "Chirstopher Nolen" still hit.
   ========================================================================== */

(function (global) {
  const MV = (global.MovieVault = global.MovieVault || {});

  const EXTRA_KNOWN_NAMES = [
    "Jake Gyllenhaal",
    "Matthew McConaughey",
    "Timothée Chalamet",
    "Christopher Nolan",
    "Denis Villeneuve",
    "Martin Scorsese",
    "Quentin Tarantino",
    "Leonardo DiCaprio",
    "Scarlett Johansson",
    "Benedict Cumberbatch",
    "Saoirse Ronan",
    "Cillian Murphy",
    "Ayushmann Khurrana",
    "Nawazuddin Siddiqui",
    "Rajkummar Rao",
    "Hrithik Roshan",
    "Shah Rukh Khan",
    "Aamir Khan",
    "Irrfan Khan",
    "Aishwarya Rai",
    "Vicky Kaushal",
    "Deepika Padukone",
    "Ranbir Kapoor",
    "Priyanka Chopra",
    "Bong Joon-ho",
    "Hayao Miyazaki",
    "Joaquin Phoenix",
    "Arnold Schwarzenegger",
    "Meryl Streep",
    "Ryan Gosling",
  ];

  function normalize(str) {
    return String(str || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9\s]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function foldPhonetic(str) {
    return normalize(str)
      .replace(/ph/g, "f")
      .replace(/y/g, "i")
      .replace(/c(?=[eiy])/g, "s")
      .replace(/c/g, "k")
      .replace(/(.)\1+/g, "$1");
  }

  function damerauDistance(a, b) {
    const s = String(a || "");
    const t = String(b || "");
    const m = s.length;
    const n = t.length;
    if (m === 0) return n;
    if (n === 0) return m;

    const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
    for (let i = 0; i <= m; i++) dp[i][0] = i;
    for (let j = 0; j <= n; j++) dp[0][j] = j;

    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        const cost = s[i - 1] === t[j - 1] ? 0 : 1;
        let val = Math.min(
          dp[i - 1][j] + 1, // deletion
          dp[i][j - 1] + 1, // insertion
          dp[i - 1][j - 1] + cost // substitution
        );
        if (i > 1 && j > 1 && s[i - 1] === t[j - 2] && s[i - 2] === t[j - 1]) {
          val = Math.min(val, dp[i - 2][j - 2] + 1); // adjacent transposition
        }
        dp[i][j] = val;
      }
    }
    return dp[m][n];
  }

  function maxEditsForLength(len) {
    if (len <= 2) return 0;
    if (len <= 5) return 1;
    if (len <= 8) return 2;
    return 3;
  }

  function tokenSimilarity(qTok, tTok) {
    if (!qTok || !tTok) return 0;
    if (qTok === tTok) return 1.0;
    if (qTok.length >= 3 && tTok.startsWith(qTok)) return 0.94;

    const maxLen = Math.max(qTok.length, tTok.length);
    const maxEdits = maxEditsForLength(maxLen);
    if (Math.abs(qTok.length - tTok.length) > maxEdits + 1) return 0;

    const rawDist = damerauDistance(qTok, tTok);
    if (rawDist <= maxEdits) {
      return 1 - rawDist / maxLen;
    }

    const pQ = foldPhonetic(qTok);
    const pT = foldPhonetic(tTok);
    const pMaxLen = Math.max(pQ.length, pT.length);
    const pDist = damerauDistance(pQ, pT);
    const pTol = Math.max(1, maxEditsForLength(pMaxLen) - (pMaxLen <= 5 ? 0 : 0));
    if (pDist <= pTol && pMaxLen > 0) {
      return Math.max(0, 0.96 - pDist / pMaxLen);
    }

    return 0;
  }

  function scoreFieldMatch(query, fieldText) {
    const nq = normalize(query);
    const nt = normalize(fieldText);
    if (!nq || !nt) return 0;
    if (nt.includes(nq)) return 1.0;

    const qTokens = nq.split(" ").filter(Boolean);
    const tTokens = nt.split(" ").filter(Boolean);
    if (!qTokens.length || !tTokens.length) return 0;

    let sum = 0;
    for (let i = 0; i < qTokens.length; i++) {
      const qt = qTokens[i];
      let best = 0;
      for (let j = 0; j < tTokens.length; j++) {
        const sim = tokenSimilarity(qt, tTokens[j]);
        if (sim > best) best = sim;
        if (best === 1.0) break;
      }
      if (best < 0.62) return 0;
      sum += best;
    }
    return sum / qTokens.length;
  }

  function matchesAnyField(query, fieldsArray) {
    const nq = normalize(query);
    if (!nq) return 0;
    let best = 0;
    for (let i = 0; i < fieldsArray.length; i++) {
      const field = fieldsArray[i];
      if (!field) continue;
      const sim = scoreFieldMatch(nq, field);
      if (sim > best) best = sim;
      if (best === 1.0) return 1.0;
    }
    return best;
  }

  function buildCandidateSet(entries, curatedCatalog) {
    const map = new Map(); // normalized -> display string
    const add = (raw) => {
      const text = String(raw || "").trim();
      if (!text || text.length < 3) return;
      const norm = normalize(text);
      if (!norm) return;
      if (!map.has(norm)) {
        map.set(norm, text);
      }
    };

    const addPersonList = (raw) => {
      String(raw || "")
        .split(",")
        .forEach((p) => add(p));
    };

    (entries || []).forEach((e) => {
      add(e.title);
      addPersonList(e.director);
      (e.cast || []).forEach(add);
    });

    (curatedCatalog || []).forEach((c) => {
      add(c.title);
      addPersonList(c.director);
      (c.cast || []).forEach(add);
    });

    EXTRA_KNOWN_NAMES.forEach(add);
    return map;
  }

  function getDidYouMean(query, entries, curatedCatalog) {
    const nq = normalize(query);
    if (!nq || nq.length < 4) return null;

    const candidates = buildCandidateSet(entries, curatedCatalog);

    // If the normalized query is already an exact substring of any known title/person, skip suggestion
    for (const normCand of candidates.keys()) {
      if (normCand.includes(nq)) {
        return null;
      }
    }

    let bestLabel = null;
    let bestScore = 0;

    for (const [normCand, label] of candidates.entries()) {
      const maxLen = Math.max(nq.length, normCand.length);
      if (Math.abs(nq.length - normCand.length) > Math.max(4, Math.floor(maxLen * 0.4))) {
        continue;
      }

      const phraseDist = damerauDistance(nq, normCand);
      const phraseSim = 1 - phraseDist / maxLen;

      const pDist = damerauDistance(foldPhonetic(nq), foldPhonetic(normCand));
      const pMaxLen = Math.max(foldPhonetic(nq).length, foldPhonetic(normCand).length) || 1;
      const pSim = 0.96 - pDist / pMaxLen;

      const tokSim = scoreFieldMatch(nq, normCand);
      const score = Math.max(phraseSim, pSim, tokSim * 0.95);

      if (score > bestScore) {
        bestScore = score;
        bestLabel = label;
      }
    }

    if (bestLabel && bestScore >= 0.66 && normalize(bestLabel) !== nq) {
      return bestLabel;
    }
    return null;
  }

  MV.fuzzy = {
    EXTRA_KNOWN_NAMES,
    normalize,
    foldPhonetic,
    damerauDistance,
    scoreFieldMatch,
    matchesAnyField,
    getDidYouMean,
  };
})(window);
