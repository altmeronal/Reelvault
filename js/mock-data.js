/* ==========================================================================
   Movie & TV Vault — Mock Catalog, Color Legend & Offline SVG Art Generator
   ========================================================================== */

(function (global) {
  const MV = (global.MovieVault = global.MovieVault || {});

  /**
   * Exact 9-tier color scale from user's spreadsheet legend, ranked best -> worst,
   * plus Watchlist/Watching (gray). Fully editable in Settings.
   */
  MV.DEFAULT_COLOR_SCALE = [
    {
      id: "purple",
      label: "Best movie ive ever seen",
      shortLabel: "Best Ever",
      hex: "#68349A",
      rank: 8,
      bordered: false,
    },
    {
      id: "blue",
      label: "Amazing movie/show should watch",
      shortLabel: "Must Watch",
      hex: "#4FADEA",
      rank: 7,
      bordered: false,
    },
    {
      id: "green",
      label: "Watch since it is an amazing movie",
      shortLabel: "Amazing",
      hex: "#4FAD5B",
      rank: 6,
      bordered: false,
    },
    {
      id: "lime",
      label: "Watch for a good time (Usually as past time)",
      shortLabel: "Good Time",
      hex: "#9FCE62",
      rank: 5,
      bordered: false,
    },
    {
      id: "between",
      label: "In Between ASS and okay",
      shortLabel: "In Between",
      hex: "#F5C242",
      rank: 4,
      bordered: true,
    },
    {
      id: "yellow",
      label: "May recommend but is ASS",
      shortLabel: "ASS (Maybe)",
      hex: "#FFFF54",
      rank: 3,
      bordered: false,
    },
    {
      id: "orange",
      label: "Watch only as last option (ASSER)",
      shortLabel: "Last Option",
      hex: "#F5C242",
      rank: 2,
      bordered: false,
    },
    {
      id: "red",
      label: "Would Not recommend at all",
      shortLabel: "Do Not Watch",
      hex: "#EA3323",
      rank: 1,
      bordered: false,
    },
    {
      id: "gray",
      label: "On my watchlist / Watching right now",
      shortLabel: "Watchlist / Active",
      hex: "#7B7B7B",
      rank: 0,
      bordered: false,
    },
  ];

  MV.DEFAULT_REVIEWERS = {
    me: { name: "Me", color: "#38bdf8" },
    partner: { name: "Partner", color: "#f472b6" },
  };

  function escapeXml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  }

  /**
   * Generates a crisp offline 2:3 cinema poster SVG data URI.
   * Serves both as v1 mock art and Step 2 offline fallback when no poster URL exists.
   */
  MV.createPosterSvg = function createPosterSvg({
    title,
    year,
    director,
    type,
    palette = ["#1b2538", "#0d121d", "#e5b84b"],
    motif = "rings",
  }) {
    const [c1, c2, c3] = palette;
    const words = String(title || "Untitled").split(" ");
    const lines = [];
    let current = "";
    words.forEach((w) => {
      if ((current + " " + w).trim().length > 15 && current) {
        lines.push(current);
        current = w;
      } else {
        current = (current + " " + w).trim();
      }
    });
    if (current) lines.push(current);
    const titleLines = lines.slice(0, 3);

    let motifMarkup = "";
    if (motif === "rings") {
      motifMarkup = `
        <circle cx="200" cy="235" r="118" fill="none" stroke="${c3}" stroke-opacity="0.28" stroke-width="2"/>
        <circle cx="200" cy="235" r="82" fill="${c3}" fill-opacity="0.14"/>
        <circle cx="200" cy="235" r="46" fill="${c3}" fill-opacity="0.28"/>
      `;
    } else if (motif === "horizon") {
      motifMarkup = `
        <rect x="0" y="250" width="400" height="350" fill="${c2}" fill-opacity="0.55"/>
        <circle cx="200" cy="245" r="74" fill="${c3}" fill-opacity="0.82"/>
        <line x1="36" y1="252" x2="364" y2="252" stroke="${c3}" stroke-opacity="0.55" stroke-width="2"/>
      `;
    } else if (motif === "diagonal") {
      motifMarkup = `
        <polygon points="0,330 400,150 400,600 0,600" fill="${c2}" fill-opacity="0.65"/>
        <line x1="0" y1="330" x2="400" y2="150" stroke="${c3}" stroke-width="3" stroke-opacity="0.72"/>
        <circle cx="290" cy="145" r="44" fill="${c3}" fill-opacity="0.22"/>
      `;
    } else if (motif === "grid") {
      motifMarkup = `
        <g stroke="${c3}" stroke-opacity="0.18" stroke-width="1">
          <line x1="80" y1="70" x2="80" y2="360"/><line x1="160" y1="70" x2="160" y2="360"/>
          <line x1="240" y1="70" x2="240" y2="360"/><line x1="320" y1="70" x2="320" y2="360"/>
          <line x1="40" y1="140" x2="360" y2="140"/><line x1="40" y1="220" x2="360" y2="220"/>
          <line x1="40" y1="300" x2="360" y2="300"/>
        </g>
        <rect x="148" y="148" width="104" height="144" rx="8" fill="${c3}" fill-opacity="0.22" stroke="${c3}" stroke-opacity="0.65"/>
      `;
    } else {
      motifMarkup = `
        <polygon points="200,105 315,310 85,310" fill="${c3}" fill-opacity="0.2" stroke="${c3}" stroke-opacity="0.55" stroke-width="2"/>
        <circle cx="200" cy="240" r="34" fill="${c3}" fill-opacity="0.45"/>
      `;
    }

    const baseY = 448 - (titleLines.length - 1) * 34;
    const titleSvg = titleLines
      .map(
        (line, idx) =>
          `<text x="28" y="${baseY + idx * 36}" fill="#F8FAFC" font-family="Georgia, serif" font-weight="700" font-size="31" letter-spacing="-0.5">${escapeXml(
            line
          )}</text>`
      )
      .join("");

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${c1}"/>
          <stop offset="100%" stop-color="${c2}"/>
        </linearGradient>
        <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="45%" stop-color="${c2}" stop-opacity="0"/>
          <stop offset="100%" stop-color="#090c12" stop-opacity="0.96"/>
        </linearGradient>
      </defs>
      <rect width="400" height="600" fill="url(#bg)"/>
      ${motifMarkup}
      <rect width="400" height="600" fill="url(#fade)"/>
      <rect x="18" y="18" width="364" height="564" rx="10" fill="none" stroke="#ffffff" stroke-opacity="0.1"/>
      <text x="28" y="52" fill="${c3}" font-family="-apple-system, sans-serif" font-size="13" font-weight="700" letter-spacing="2.2">${escapeXml(
        (type === "tv" ? "SERIES" : "FILM") + (year ? "  \u00B7  " + year : "")
      )}</text>
      ${titleSvg}
      <text x="28" y="556" fill="#CBD5E1" fill-opacity="0.78" font-family="-apple-system, sans-serif" font-size="14" letter-spacing="0.4">${escapeXml(
        director || ""
      )}</text>
    </svg>`;

    return "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(svg);
  };

  MV.createBackdropSvg = function createBackdropSvg(palette = ["#1b2538", "#0d121d", "#e5b84b"]) {
    const [c1, c2, c3] = palette;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 420">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${c1}"/>
          <stop offset="65%" stop-color="${c2}"/>
          <stop offset="100%" stop-color="#0b0e14"/>
        </linearGradient>
      </defs>
      <rect width="1200" height="420" fill="url(#g)"/>
      <circle cx="930" cy="150" r="240" fill="${c3}" fill-opacity="0.12"/>
      <circle cx="930" cy="150" r="140" fill="${c3}" fill-opacity="0.14"/>
      <line x1="0" y1="340" x2="1200" y2="180" stroke="${c3}" stroke-opacity="0.18" stroke-width="2"/>
    </svg>`;
    return "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(svg);
  };

  MV.createMemoryStubSvg = function createMemoryStubSvg({
    venue,
    title,
    date,
    seat,
    accent = "#e5b84b",
    kind = "TICKET STUB",
  }) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 420">
      <rect width="640" height="420" fill="#131823"/>
      <rect x="34" y="42" width="572" height="336" rx="18" fill="#f7f2e7"/>
      <rect x="34" y="42" width="572" height="62" rx="18" fill="${accent}"/>
      <rect x="34" y="80" width="572" height="24" fill="${accent}"/>
      <circle cx="34" cy="210" r="18" fill="#131823"/>
      <circle cx="606" cy="210" r="18" fill="#131823"/>
      <line x1="64" y1="210" x2="576" y2="210" stroke="#c8bfa8" stroke-dasharray="8 8" stroke-width="2"/>
      <text x="64" y="82" fill="#0b0e14" font-family="-apple-system, sans-serif" font-weight="800" font-size="20" letter-spacing="2">${escapeXml(
        venue
      )}</text>
      <text x="576" y="82" text-anchor="end" fill="#0b0e14" font-family="monospace" font-weight="700" font-size="14">${escapeXml(
        kind
      )}</text>
      <text x="64" y="156" fill="#111827" font-family="Georgia, serif" font-weight="700" font-size="30">${escapeXml(
        title
      )}</text>
      <text x="64" y="188" fill="#4b5563" font-family="monospace" font-size="15">ADMIT TWO  \u00B7  ${escapeXml(
        date
      )}</text>
      <text x="64" y="262" fill="#6b7280" font-family="-apple-system, sans-serif" font-size="13" font-weight="700" letter-spacing="1.2">SEATS / NOTE</text>
      <text x="64" y="294" fill="#111827" font-family="monospace" font-weight="700" font-size="22">${escapeXml(
        seat
      )}</text>
      <g fill="#1f2937">
        <rect x="446" y="242" width="4" height="92"/><rect x="454" y="242" width="2" height="92"/>
        <rect x="461" y="242" width="6" height="92"/><rect x="472" y="242" width="3" height="92"/>
        <rect x="480" y="242" width="8" height="92"/><rect x="493" y="242" width="2" height="92"/>
        <rect x="500" y="242" width="5" height="92"/><rect x="510" y="242" width="3" height="92"/>
        <rect x="518" y="242" width="7" height="92"/><rect x="530" y="242" width="2" height="92"/>
        <rect x="537" y="242" width="6" height="92"/><rect x="548" y="242" width="4" height="92"/>
        <rect x="557" y="242" width="7" height="92"/>
      </g>
    </svg>`;
    return "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(svg);
  };

  function makeEntry(raw) {
    return {
      ...raw,
      posterUrl: MV.createPosterSvg({
        title: raw.title,
        year: raw.releaseYear,
        director: raw.director,
        type: raw.type,
        palette: raw.palette,
        motif: raw.motif,
      }),
      backdropUrl: MV.createBackdropSvg(raw.palette),
    };
  }

  MV.MOCK_ENTRIES = [
    makeEntry({
      id: "m-dune-2",
      title: "Dune: Part Two",
      type: "movie",
      status: "watched",
      releaseYear: 2024,
      runtimeMinutes: 166,
      seasons: null,
      episodes: null,
      genres: ["Sci-Fi", "Adventure", "Drama"],
      director: "Denis Villeneuve",
      cast: ["Timothée Chalamet", "Zendaya", "Rebecca Ferguson", "Javier Bardem"],
      synopsis:
        "Paul Atreides unites with Chani and the Fremen while seeking revenge against the conspirators who destroyed his family, facing a choice between love and the fate of the universe.",
      budget: 190000000,
      revenue: 714444358,
      externalRatings: { tmdb: 8.2, imdb: 8.5 },
      reviews: {
        me: {
          colorId: "purple",
          stars: 5.0,
          dateWatched: "2024-03-04",
          notes: "IMAX 70mm sound shook the whole theater. Sandworm ride is an all-time cinema moment.",
        },
        partner: {
          colorId: "blue",
          stars: 4.5,
          dateWatched: "2024-03-04",
          notes: "Gorgeous visuals and score. Almost a purple for me, loved Rebecca Ferguson.",
        },
      },
      extraColumns: {
        "Sheet Row": "#142",
        "Format / Venue": "AMC IMAX 70mm",
        "Rewatches": "2",
        "Language": "English",
      },
      palette: ["#5a3819", "#1a1109", "#e6a23c"],
      motif: "horizon",
      memories: [
        {
          id: "mem-dune-1",
          caption: "Opening weekend IMAX 70mm tickets",
          date: "2024-03-04",
          src: MV.createMemoryStubSvg({
            venue: "AMC LINCOLN IMAX",
            title: "DUNE: PART TWO",
            date: "MAR 04, 2024 \u00B7 7:30 PM",
            seat: "ROW H \u00B7 SEATS 12 & 13",
            accent: "#e6a23c",
          }),
        },
        {
          id: "mem-dune-2",
          caption: "Late-night ramen receipt after the movie",
          date: "2024-03-04",
          src: MV.createMemoryStubSvg({
            venue: "MIDNIGHT RAMEN BAR",
            title: "POST-MOVIE DINNER",
            date: "MAR 04, 2024 \u00B7 11:10 PM",
            seat: "2x SPICY MISO \u00B7 $44.80",
            accent: "#9fce62",
            kind: "RECEIPT",
          }),
        },
      ],
    }),
    makeEntry({
      id: "m-interstellar",
      title: "Interstellar",
      type: "movie",
      status: "watched",
      releaseYear: 2014,
      runtimeMinutes: 169,
      seasons: null,
      episodes: null,
      genres: ["Sci-Fi", "Drama", "Adventure"],
      director: "Christopher Nolan",
      cast: ["Matthew McConaughey", "Anne Hathaway", "Jessica Chastain", "Timothée Chalamet"],
      synopsis:
        "When Earth becomes uninhabitable in the future, a former NASA pilot leads a team of researchers through a wormhole to find a new home for humanity.",
      budget: 165000000,
      revenue: 731000000,
      externalRatings: { tmdb: 8.4, imdb: 8.7 },
      reviews: {
        me: {
          colorId: "purple",
          stars: 5.0,
          dateWatched: "2024-12-08",
          notes: "10th Anniversary re-release confirmed it: still the greatest movie experience ever.",
        },
        partner: {
          colorId: "purple",
          stars: 5.0,
          dateWatched: "2024-12-08",
          notes: "Cried at the video messages scene all over again. Hans Zimmer never misses.",
        },
      },
      extraColumns: {
        "Sheet Row": "#003",
        "Format / Venue": "10th Anniv IMAX",
        "Rewatches": "4",
        "Language": "English",
      },
      palette: ["#192642", "#080c16", "#f4b959"],
      motif: "rings",
      memories: [
        {
          id: "mem-int-1",
          caption: "10th Anniversary IMAX re-release stub",
          date: "2024-12-08",
          src: MV.createMemoryStubSvg({
            venue: "IMAX 70MM SPECIAL",
            title: "INTERSTELLAR",
            date: "DEC 08, 2024 \u00B7 6:00 PM",
            seat: "ROW G \u00B7 SEATS 9 & 10",
            accent: "#4fadea",
          }),
        },
      ],
    }),
    makeEntry({
      id: "tv-severance",
      title: "Severance",
      type: "tv",
      status: "watched",
      releaseYear: 2022,
      runtimeMinutes: 50,
      seasons: 2,
      episodes: 19,
      genres: ["Sci-Fi", "Thriller", "Mystery"],
      director: "Ben Stiller",
      cast: ["Adam Scott", "Britt Lower", "Zach Cherry", "John Turturro"],
      synopsis:
        "Mark leads a team of office workers whose memories have been surgically divided between their work and personal lives.",
      budget: null,
      revenue: null,
      externalRatings: { tmdb: 8.4, imdb: 8.7 },
      reviews: {
        me: {
          colorId: "purple",
          stars: 5.0,
          dateWatched: "2025-03-22",
          notes: "Peak television. Every hallway shot feels unsettling and intentional.",
        },
        partner: {
          colorId: "blue",
          stars: 4.5,
          dateWatched: "2025-03-22",
          notes: "Obsessed with the theories. That Season 1 finale left us yelling at the TV.",
        },
      },
      seasonsData: [
        {
          seasonNumber: 1,
          label: "Season 1",
          episodes: 9,
          year: 2022,
          reviews: {
            me: {
              colorId: "purple",
              stars: 5.0,
              dateWatched: "2024-11-12",
              notes: "Flawless 9-episode build. Best season finale cliffhanger in years.",
            },
            partner: {
              colorId: "purple",
              stars: 5.0,
              dateWatched: "2024-11-12",
              notes: "Zero wasted scenes. Waffle Party will haunt me forever.",
            },
          },
        },
        {
          seasonNumber: 2,
          label: "Season 2",
          episodes: 10,
          year: 2025,
          reviews: {
            me: {
              colorId: "blue",
              stars: 4.5,
              dateWatched: "2025-03-22",
              notes: "Ambitious and visually stunning; pacing dipped briefly mid-season then stuck the landing.",
            },
            partner: {
              colorId: "green",
              stars: 4.0,
              dateWatched: "2025-03-22",
              notes: "Really strong finale, though I slightly preferred S1's tighter office mystery.",
            },
          },
        },
      ],
      extraColumns: {
        "Sheet Row": "#155",
        "Platform": "Apple TV+",
        "Binge Duration": "2 weeks",
      },
      palette: ["#16383d", "#09181b", "#4fadea"],
      motif: "grid",
      memories: [],
    }),
    makeEntry({
      id: "m-parasite",
      title: "Parasite",
      type: "movie",
      status: "watched",
      releaseYear: 2019,
      runtimeMinutes: 132,
      seasons: null,
      episodes: null,
      genres: ["Thriller", "Drama", "Comedy"],
      director: "Bong Joon-ho",
      cast: ["Song Kang-ho", "Lee Sun-kyun", "Cho Yeo-jeong", "Choi Woo-shik"],
      synopsis:
        "Greed and class discrimination threaten the newly formed symbiotic relationship between the wealthy Park family and the destitute Kim clan.",
      budget: 11400000,
      revenue: 262676096,
      externalRatings: { tmdb: 8.5, imdb: 8.5 },
      reviews: {
        me: {
          colorId: "purple",
          stars: 5.0,
          dateWatched: "2023-10-14",
          notes: "Genre-bending masterpiece. The tonal shift halfway through is unreal.",
        },
        partner: {
          colorId: "blue",
          stars: 4.5,
          dateWatched: "2023-10-14",
          notes: "So stressful in the best way. Made jjapaguri right after watching.",
        },
      },
      extraColumns: {
        "Sheet Row": "#028",
        "Format / Venue": "Home Movie Night",
        "Language": "Korean",
      },
      palette: ["#1e3528", "#0b1410", "#86c86e"],
      motif: "diagonal",
      memories: [],
    }),
    makeEntry({
      id: "m-spiderverse",
      title: "Spider-Man: Across the Spider-Verse",
      type: "movie",
      status: "watched",
      releaseYear: 2023,
      runtimeMinutes: 140,
      seasons: null,
      episodes: null,
      genres: ["Animation", "Action", "Adventure"],
      director: "Joaquim Dos Santos",
      cast: ["Shameik Moore", "Hailee Steinfeld", "Oscar Isaac", "Jake Johnson"],
      synopsis:
        "Miles Morales catapults across the Multiverse, encountering a team of Spider-People charged with protecting its very existence.",
      budget: 100000000,
      revenue: 690897910,
      externalRatings: { tmdb: 8.3, imdb: 8.5 },
      reviews: {
        me: {
          colorId: "blue",
          stars: 4.5,
          dateWatched: "2023-06-05",
          notes: "Every frame looks like an art book. Need Part 3 immediately.",
        },
        partner: {
          colorId: "purple",
          stars: 5.0,
          dateWatched: "2023-06-05",
          notes: "Gwen's watercolor world alone makes this a Purple for me.",
        },
      },
      extraColumns: {
        "Sheet Row": "#118",
        "Format / Venue": "Dolby Cinema",
        "Rewatches": "2",
      },
      palette: ["#4a153a", "#14091b", "#f472b6"],
      motif: "triangle",
      memories: [
        {
          id: "mem-spidey-1",
          caption: "Dolby Cinema double feature tickets",
          date: "2023-06-05",
          src: MV.createMemoryStubSvg({
            venue: "DOLBY CINEMA",
            title: "ACROSS THE SPIDER-VERSE",
            date: "JUN 05, 2023 \u00B7 8:15 PM",
            seat: "ROW F \u00B7 SEATS 7 & 8",
            accent: "#f472b6",
          }),
        },
      ],
    }),
    makeEntry({
      id: "tv-bear",
      title: "The Bear",
      type: "tv",
      status: "watched",
      releaseYear: 2022,
      runtimeMinutes: 34,
      seasons: 3,
      episodes: 28,
      genres: ["Drama", "Comedy"],
      director: "Christopher Storer",
      cast: ["Jeremy Allen White", "Ayo Edebiri", "Ebon Moss-Bachrach", "Abby Elliott"],
      synopsis:
        "A young chef from the fine dining world returns to Chicago to run his family's sandwich shop after a heartbreaking death.",
      budget: null,
      revenue: null,
      externalRatings: { tmdb: 8.3, imdb: 8.5 },
      reviews: {
        me: {
          colorId: "green",
          stars: 4.0,
          dateWatched: "2024-07-18",
          notes: "Seasons 1 & 2 are electric. Season 3 spun its wheels a bit.",
        },
        partner: {
          colorId: "green",
          stars: 4.5,
          dateWatched: "2024-07-18",
          notes: "'Forks' might be my favorite single episode of TV.",
        },
      },
      seasonsData: [
        {
          seasonNumber: 1,
          label: "Season 1",
          episodes: 8,
          year: 2022,
          reviews: {
            me: { colorId: "blue", stars: 4.5, dateWatched: "2023-07-02", notes: "Chaotic kitchen anxiety done right." },
            partner: { colorId: "green", stars: 4.0, dateWatched: "2023-07-02", notes: "Stressed me out so much I had to pause twice." },
          },
        },
        {
          seasonNumber: 2,
          label: "Season 2",
          episodes: 10,
          year: 2023,
          reviews: {
            me: { colorId: "purple", stars: 5.0, dateWatched: "2023-07-14", notes: "Fishes + Forks back-to-back is legendary." },
            partner: { colorId: "purple", stars: 5.0, dateWatched: "2023-07-14", notes: "Richie's character arc won me over completely." },
          },
        },
        {
          seasonNumber: 3,
          label: "Season 3",
          episodes: 10,
          year: 2024,
          reviews: {
            me: { colorId: "between", stars: 3.0, dateWatched: "2024-07-18", notes: "Felt like half a season of montages." },
            partner: { colorId: "lime", stars: 3.5, dateWatched: "2024-07-18", notes: "Tina's episode saved the season, but too many Fak jokes." },
          },
        },
      ],
      extraColumns: {
        "Sheet Row": "#131",
        "Platform": "Hulu / FX",
      },
      palette: ["#1e2b3c", "#0c1118", "#38bdf8"],
      motif: "diagonal",
      memories: [],
    }),
    makeEntry({
      id: "m-knives-out",
      title: "Knives Out",
      type: "movie",
      status: "watched",
      releaseYear: 2019,
      runtimeMinutes: 130,
      seasons: null,
      episodes: null,
      genres: ["Mystery", "Comedy", "Crime"],
      director: "Rian Johnson",
      cast: ["Daniel Craig", "Ana de Armas", "Chris Evans", "Jamie Lee Curtis"],
      synopsis:
        "A detective investigates the death of the patriarch of an eccentric, combative family.",
      budget: 40000000,
      revenue: 312897920,
      externalRatings: { tmdb: 7.8, imdb: 7.9 },
      reviews: {
        me: {
          colorId: "green",
          stars: 4.5,
          dateWatched: "2024-01-19",
          notes: "Infinitely rewatchable cozy whodunnit. Benoit Blanc steals every scene.",
        },
        partner: {
          colorId: "blue",
          stars: 4.5,
          dateWatched: "2024-01-19",
          notes: "Perfect rainy Sunday movie. Ana de Armas is so charming.",
        },
      },
      extraColumns: {
        "Sheet Row": "#044",
        "Format / Venue": "Cozy Rainy Sunday",
        "Rewatches": "2",
      },
      palette: ["#3f2419", "#160d09", "#d49b54"],
      motif: "rings",
      memories: [],
    }),
    makeEntry({
      id: "m-oppenheimer",
      title: "Oppenheimer",
      type: "movie",
      status: "watched",
      releaseYear: 2023,
      runtimeMinutes: 180,
      seasons: null,
      episodes: null,
      genres: ["Drama", "History"],
      director: "Christopher Nolan",
      cast: ["Cillian Murphy", "Emily Blunt", "Matt Damon", "Robert Downey Jr."],
      synopsis:
        "The story of J. Robert Oppenheimer's role in the development of the atomic bomb during World War II.",
      budget: 100000000,
      revenue: 976148204,
      externalRatings: { tmdb: 8.1, imdb: 8.3 },
      reviews: {
        me: {
          colorId: "blue",
          stars: 4.5,
          dateWatched: "2023-07-22",
          notes: "3 hours flew by like a thriller. Ludwig Göransson's score is incredible.",
        },
        partner: {
          colorId: "lime",
          stars: 3.5,
          dateWatched: "2023-07-22",
          notes: "Great performances, though the final hour of hearings dragged a little for me.",
        },
      },
      extraColumns: {
        "Sheet Row": "#120",
        "Format / Venue": "Barbenheimer Day",
      },
      palette: ["#4f1d10", "#160805", "#f97316"],
      motif: "horizon",
      memories: [
        {
          id: "mem-opp-1",
          caption: "Barbenheimer double-feature stub",
          date: "2023-07-22",
          src: MV.createMemoryStubSvg({
            venue: "REGAL RPX",
            title: "OPPENHEIMER",
            date: "JUL 22, 2023 \u00B7 4:15 PM",
            seat: "ROW J \u00B7 SEATS 5 & 6",
            accent: "#f97316",
          }),
        },
      ],
    }),
    makeEntry({
      id: "m-bullet-train",
      title: "Bullet Train",
      type: "movie",
      status: "watched",
      releaseYear: 2022,
      runtimeMinutes: 127,
      seasons: null,
      episodes: null,
      genres: ["Action", "Comedy", "Thriller"],
      director: "David Leitch",
      cast: ["Brad Pitt", "Joey King", "Aaron Taylor-Johnson", "Brian Tyree Henry"],
      synopsis:
        "Unlucky assassin Ladybug is determined to do his job peacefully after one too many gigs gone off the rails aboard a Japanese bullet train.",
      budget: 90000000,
      revenue: 239268602,
      externalRatings: { tmdb: 7.5, imdb: 7.3 },
      reviews: {
        me: {
          colorId: "lime",
          stars: 3.5,
          dateWatched: "2024-05-11",
          notes: "Zero-brain fun. Lemon and Tangerine carried the comedy.",
        },
        partner: {
          colorId: "lime",
          stars: 3.5,
          dateWatched: "2024-05-11",
          notes: "Super entertaining popcorn watch on a Friday night.",
        },
      },
      extraColumns: {
        "Sheet Row": "#097",
        "Format / Venue": "Netflix",
      },
      palette: ["#1e2249", "#0b0d1f", "#ec4899"],
      motif: "diagonal",
      memories: [],
    }),
    makeEntry({
      id: "tv-arcane",
      title: "Arcane",
      type: "tv",
      status: "watched",
      releaseYear: 2021,
      runtimeMinutes: 42,
      seasons: 2,
      episodes: 18,
      genres: ["Animation", "Action", "Sci-Fi", "Drama"],
      director: "Christian Linke",
      cast: ["Hailee Steinfeld", "Ella Purnell", "Kevin Alejandro", "Katie Leung"],
      synopsis:
        "Amid the stark discord of twin cities Piltover and Zaun, two sisters fight on rival sides of a war between magic technologies and clashing convictions.",
      budget: null,
      revenue: null,
      externalRatings: { tmdb: 8.8, imdb: 9.0 },
      reviews: {
        me: {
          colorId: "blue",
          stars: 4.5,
          dateWatched: "2024-11-26",
          notes: "Animation benchmark for the decade. S1 is tighter, S2 is pure spectacle.",
        },
        partner: {
          colorId: "green",
          stars: 4.0,
          dateWatched: "2024-11-26",
          notes: "Stunning painterly style and soundtrack—didn't even need to know League lore.",
        },
      },
      seasonsData: [
        {
          seasonNumber: 1,
          label: "Season 1",
          episodes: 9,
          year: 2021,
          reviews: {
            me: { colorId: "purple", stars: 5.0, dateWatched: "2024-10-30", notes: "Act 1 episode 3 shattered me." },
            partner: { colorId: "blue", stars: 4.5, dateWatched: "2024-10-30", notes: "Incredible pacing and character depth." },
          },
        },
        {
          seasonNumber: 2,
          label: "Season 2",
          episodes: 9,
          year: 2024,
          reviews: {
            me: { colorId: "green", stars: 4.0, dateWatched: "2024-11-26", notes: "Slightly rushed ending but still jaw-dropping." },
            partner: { colorId: "lime", stars: 3.5, dateWatched: "2024-11-26", notes: "Episode 7 was gorgeous; final act got a bit dizzying." },
          },
        },
      ],
      extraColumns: {
        "Sheet Row": "#151",
        "Platform": "Netflix",
      },
      palette: ["#251b4d", "#0c0a1c", "#38bdf8"],
      motif: "triangle",
      memories: [],
    }),
    makeEntry({
      id: "m-tenet",
      title: "Tenet",
      type: "movie",
      status: "watched",
      releaseYear: 2020,
      runtimeMinutes: 150,
      seasons: null,
      episodes: null,
      genres: ["Action", "Sci-Fi", "Thriller"],
      director: "Christopher Nolan",
      cast: ["John David Washington", "Robert Pattinson", "Elizabeth Debicki", "Kenneth Branagh"],
      synopsis:
        "Armed with only one word—Tenet—and fighting for the survival of the entire world, a Protagonist journeys through a twilight world of international espionage.",
      budget: 205000000,
      revenue: 365304105,
      externalRatings: { tmdb: 7.2, imdb: 7.3 },
      reviews: {
        me: {
          colorId: "between",
          stars: 3.0,
          dateWatched: "2024-02-10",
          notes: "Cool inverted action set-pieces, zero clue what half the dialogue said.",
        },
        partner: {
          colorId: "yellow",
          stars: 2.0,
          dateWatched: "2024-02-10",
          notes: "Robert Pattinson tried his best, still needed a flowchart to follow.",
        },
      },
      extraColumns: {
        "Sheet Row": "#074",
        "Format / Venue": "Home 4K",
      },
      palette: ["#1e2b36", "#0b1015", "#f5c242"],
      motif: "grid",
      memories: [],
    }),
    makeEntry({
      id: "m-red-notice",
      title: "Red Notice",
      type: "movie",
      status: "watched",
      releaseYear: 2021,
      runtimeMinutes: 118,
      seasons: null,
      episodes: null,
      genres: ["Action", "Comedy", "Crime"],
      director: "Rawson Marshall Thurber",
      cast: ["Dwayne Johnson", "Ryan Reynolds", "Gal Gadot"],
      synopsis:
        "An Interpol agent tracks the world's most wanted art thief with the reluctant help of a rival con man.",
      budget: 200000000,
      revenue: 2000000,
      externalRatings: { tmdb: 6.8, imdb: 6.3 },
      reviews: {
        me: {
          colorId: "yellow",
          stars: 2.0,
          dateWatched: "2023-09-02",
          notes: "Pure algorithm movie. Funny enough if you're half-asleep on a flight.",
        },
        partner: {
          colorId: "orange",
          stars: 1.5,
          dateWatched: "2023-09-02",
          notes: "Ryan Reynolds playing Ryan Reynolds again. Strictly last option.",
        },
      },
      extraColumns: {
        "Sheet Row": "#088",
        "Format / Venue": "Flight Screen",
      },
      palette: ["#4a151b", "#170709", "#ea3323"],
      motif: "diagonal",
      memories: [],
    }),
    makeEntry({
      id: "m-madame-web",
      title: "Madame Web",
      type: "movie",
      status: "watched",
      releaseYear: 2024,
      runtimeMinutes: 116,
      seasons: null,
      episodes: null,
      genres: ["Action", "Sci-Fi", "Thriller"],
      director: "S.J. Clarkson",
      cast: ["Dakota Johnson", "Sydney Sweeney", "Isabela Merced", "Tahar Rahim"],
      synopsis:
        "Forced to confront revelations about her past, paramedic Cassandra Webb forges a relationship with three young women destined for powerful futures.",
      budget: 80000000,
      revenue: 100498764,
      externalRatings: { tmdb: 5.4, imdb: 4.0 },
      reviews: {
        me: {
          colorId: "red",
          stars: 1.0,
          dateWatched: "2024-04-06",
          notes: "The ADR dubbing on the villain is genuinely baffling. Never again.",
        },
        partner: {
          colorId: "red",
          stars: 1.0,
          dateWatched: "2024-04-06",
          notes: "Only stayed awake to laugh at the Pepsi product placement.",
        },
      },
      extraColumns: {
        "Sheet Row": "#146",
        "Format / Venue": "Hate-Watch Night",
      },
      palette: ["#3b1111", "#120606", "#ef4444"],
      motif: "rings",
      memories: [],
    }),
    makeEntry({
      id: "tv-shogun",
      title: "Shōgun",
      type: "tv",
      status: "watching",
      releaseYear: 2024,
      runtimeMinutes: 60,
      seasons: 1,
      episodes: 10,
      genres: ["Drama", "History", "Adventure"],
      director: "Rachel Kondo",
      cast: ["Hiroyuki Sanada", "Cosmo Jarvis", "Anna Sawai", "Tadanobu Asano"],
      synopsis:
        "In 1600 Japan, Lord Yoshii Toranaga fights for his life as his enemies on the Council of Regents unite against him, when a mysterious European ship maroons nearby.",
      budget: null,
      revenue: null,
      externalRatings: { tmdb: 8.5, imdb: 8.6 },
      reviews: {
        me: {
          colorId: "gray",
          stars: null,
          dateWatched: "",
          notes: "On Episode 5 right now — shaping up to be at least a Blue.",
        },
        partner: {
          colorId: "gray",
          stars: null,
          dateWatched: "",
          notes: "Watching together on weekends. Costumes and cinematography are unreal.",
        },
      },
      seasonsData: [
        {
          seasonNumber: 1,
          label: "Season 1",
          episodes: 10,
          year: 2024,
          reviews: {
            me: { colorId: "gray", stars: null, dateWatched: "", notes: "5/10 episodes in." },
            partner: { colorId: "gray", stars: null, dateWatched: "", notes: "5/10 episodes in." },
          },
        },
      ],
      extraColumns: {
        "Sheet Row": "#162",
        "Platform": "Hulu / FX",
        "Current Episode": "S1E5",
      },
      palette: ["#3d1c1e", "#12090a", "#e5b84b"],
      motif: "horizon",
      memories: [],
    }),
    makeEntry({
      id: "m-past-lives",
      title: "Past Lives",
      type: "movie",
      status: "watchlist",
      releaseYear: 2023,
      runtimeMinutes: 106,
      seasons: null,
      episodes: null,
      genres: ["Drama", "Romance"],
      director: "Celine Song",
      cast: ["Greta Lee", "Teo Yoo", "John Magaro"],
      synopsis:
        "Nora and Hae Sung, two deeply connected childhood friends, are wrest apart after Nora's family emigrates from South Korea. Twenty years later, they reunite for one fateful week.",
      budget: 12000000,
      revenue: 42400000,
      externalRatings: { tmdb: 7.8, imdb: 7.8 },
      reviews: {
        me: {
          colorId: "gray",
          stars: null,
          dateWatched: "",
          notes: "Saved for a quiet weekend night.",
        },
        partner: {
          colorId: "blue",
          stars: 4.5,
          dateWatched: "2024-02-14",
          notes: "Watched this with friends first — dying to rewatch it with you!",
        },
      },
      extraColumns: {
        "Sheet Row": "#166",
        "Recommended By": "Partner",
      },
      palette: ["#2b2140", "#0e0c18", "#c084fc"],
      motif: "rings",
      memories: [],
    }),
    makeEntry({
      id: "m-3-idiots",
      title: "3 Idiots",
      type: "movie",
      language: "Hindi",
      status: "watched",
      releaseYear: 2009,
      runtimeMinutes: 170,
      seasons: null,
      episodes: null,
      genres: ["Comedy", "Drama"],
      director: "Rajkumar Hirani",
      cast: ["Aamir Khan", "R. Madhavan", "Sharman Joshi", "Kareena Kapoor"],
      synopsis:
        "Two friends search for their long-lost college companion who inspired them to think differently, even as the rest of the world called them idiots.",
      budget: 7500000,
      revenue: 90000000,
      externalRatings: { tmdb: 8.0, imdb: 8.4 },
      reviews: {
        me: {
          colorId: "purple",
          stars: 5.0,
          dateWatched: "2024-06-15",
          notes: "All is well! Still the funniest and warmest comfort rewatch ever.",
        },
        partner: {
          colorId: "purple",
          stars: 5.0,
          dateWatched: "2024-06-15",
          notes: "Laughing and crying at the exact same time every single rewatch.",
        },
      },
      extraColumns: {
        "Sheet Row": "#019",
        "Language": "Hindi",
        "Rewatches": "5",
      },
      palette: ["#1e3b4d", "#0a151c", "#f5c242"],
      motif: "rings",
      memories: [],
    }),
    makeEntry({
      id: "m-andhadhun",
      title: "Andhadhun",
      type: "movie",
      language: "Hindi",
      status: "watched",
      releaseYear: 2018,
      runtimeMinutes: 139,
      seasons: null,
      episodes: null,
      genres: ["Thriller", "Mystery", "Crime", "Comedy"],
      director: "Sriram Raghavan",
      cast: ["Ayushmann Khurrana", "Tabu", "Radhika Apte"],
      synopsis:
        "A series of mysterious events transforms the life of a pianist pretending to be blind after he unwittingly witnesses a murder.",
      budget: 4500000,
      revenue: 66000000,
      externalRatings: { tmdb: 7.7, imdb: 8.2 },
      reviews: {
        me: {
          colorId: "blue",
          stars: 4.5,
          dateWatched: "2024-09-20",
          notes: "Unpredictable twists every 15 minutes. That ending still sparks debates.",
        },
        partner: {
          colorId: "green",
          stars: 4.0,
          dateWatched: "2024-09-20",
          notes: "Tabu was phenomenal! Such a clever dark thriller.",
        },
      },
      extraColumns: {
        "Sheet Row": "#104",
        "Language": "Hindi",
      },
      palette: ["#2a1b2e", "#0b070d", "#ea3323"],
      motif: "diagonal",
      memories: [],
    }),
    makeEntry({
      id: "m-znmd",
      title: "Zindagi Na Milegi Dobara",
      type: "movie",
      language: "Hindi",
      status: "watched",
      releaseYear: 2011,
      runtimeMinutes: 155,
      seasons: null,
      episodes: null,
      genres: ["Adventure", "Comedy", "Drama", "Romance"],
      director: "Zoya Akhtar",
      cast: ["Hrithik Roshan", "Farhan Akhtar", "Abhay Deol", "Katrina Kaif"],
      synopsis:
        "Three childhood friends reunite for a road trip across Spain before one gets married, confronting their fears and rediscovering life.",
      budget: 11000000,
      revenue: 32000000,
      externalRatings: { tmdb: 7.7, imdb: 8.2 },
      reviews: {
        me: {
          colorId: "blue",
          stars: 4.5,
          dateWatched: "2024-08-03",
          notes: "Makes you want to drop everything and book flights to Spain.",
        },
        partner: {
          colorId: "purple",
          stars: 5.0,
          dateWatched: "2024-08-03",
          notes: "Pure soul food. The scuba diving silence scene is magic.",
        },
      },
      extraColumns: {
        "Sheet Row": "#051",
        "Language": "Hindi",
      },
      palette: ["#1c4254", "#08141c", "#f59e0b"],
      motif: "horizon",
      memories: [],
    }),
  ];

  /**
   * Simulated TMDB quick-autocomplete records for v1 "+ Add Title" preview
   * (Step 2 replaces this with live TMDB + OMDb API calls).
   */
  MV.MOCK_TMDB_SUGGESTIONS = [
    {
      title: "Arrival",
      type: "movie",
      releaseYear: 2016,
      runtimeMinutes: 116,
      genres: ["Sci-Fi", "Drama", "Mystery"],
      director: "Denis Villeneuve",
      cast: ["Amy Adams", "Jeremy Renner", "Forest Whitaker"],
      synopsis: "A linguist works with the military to communicate with alien lifeforms after twelve mysterious spacecraft appear around the world.",
      budget: 47000000,
      revenue: 203388186,
      externalRatings: { tmdb: 7.6, imdb: 7.9 },
      palette: ["#253340", "#0d1218", "#94a3b8"],
      motif: "rings",
    },
    {
      title: "Everything Everywhere All at Once",
      type: "movie",
      releaseYear: 2022,
      runtimeMinutes: 139,
      genres: ["Sci-Fi", "Adventure", "Comedy", "Drama"],
      director: "Daniel Kwan & Daniel Scheinert",
      cast: ["Michelle Yeoh", "Ke Huy Quan", "Stephanie Hsu", "Jamie Lee Curtis"],
      synopsis: "A middle-aged Chinese immigrant is swept up into an insane adventure in which she alone can save existence by exploring other universes.",
      budget: 25000000,
      revenue: 143400000,
      externalRatings: { tmdb: 7.8, imdb: 7.8 },
      palette: ["#451a3e", "#120816", "#f5c242"],
      motif: "triangle",
    },
    {
      title: "Breaking Bad",
      type: "tv",
      releaseYear: 2008,
      runtimeMinutes: 47,
      seasons: 5,
      episodes: 62,
      genres: ["Crime", "Drama", "Thriller"],
      director: "Vince Gilligan",
      cast: ["Bryan Cranston", "Aaron Paul", "Anna Gunn", "Bob Odenkirk"],
      synopsis: "A chemistry teacher diagnosed with inoperable lung cancer turns to manufacturing and selling methamphetamine to secure his family's future.",
      budget: null,
      revenue: null,
      externalRatings: { tmdb: 8.9, imdb: 9.5 },
      palette: ["#1e3b24", "#0a140c", "#9fce62"],
      motif: "grid",
    },
    {
      title: "The Dark Knight",
      type: "movie",
      releaseYear: 2008,
      runtimeMinutes: 152,
      genres: ["Action", "Crime", "Drama"],
      director: "Christopher Nolan",
      cast: ["Christian Bale", "Heath Ledger", "Aaron Eckhart", "Gary Oldman"],
      synopsis: "Batman raises the stakes in his war on crime as the Joker unleashes chaos on the people of Gotham.",
      budget: 185000000,
      revenue: 1006234167,
      externalRatings: { tmdb: 8.5, imdb: 9.0 },
      palette: ["#162235", "#070a10", "#4fadea"],
      motif: "diagonal",
    },
    {
      title: "Succession",
      type: "tv",
      releaseYear: 2018,
      runtimeMinutes: 60,
      seasons: 4,
      episodes: 39,
      genres: ["Drama", "Comedy"],
      director: "Jesse Armstrong",
      cast: ["Brian Cox", "Jeremy Strong", "Sarah Snook", "Kieran Culkin"],
      synopsis: "The Roy family controls the biggest media and entertainment company in the world, but their aging patriarch's health sparks a brutal power struggle.",
      budget: null,
      revenue: null,
      externalRatings: { tmdb: 8.3, imdb: 8.8 },
      palette: ["#2e2923", "#0e0c0a", "#e5b84b"],
      motif: "horizon",
    },
  ];
})(window);
