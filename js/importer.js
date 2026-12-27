/* ==========================================================================
   Movie & TV Vault — Zero-Dependency .xlsx & .csv/.tsv Spreadsheet Importer
   Reads raw Excel cell fill colors AND black borders directly from xl/styles.xml,
   auto-maps columns, preserves every extra column, and bulk-enriches via TMDB.
   ========================================================================== */

(function (global) {
  const MV = (global.MovieVault = global.MovieVault || {});

  // Standard Excel indexed color palette fallback (first 64)
  const EXCEL_INDEXED_COLORS = [
    "#000000", "#FFFFFF", "#FF0000", "#00FF00", "#0000FF", "#FFFF00", "#FF00FF", "#00FFFF",
    "#000000", "#FFFFFF", "#FF0000", "#00FF00", "#0000FF", "#FFFF00", "#FF00FF", "#00FFFF",
    "#800000", "#008000", "#000080", "#808000", "#800080", "#008080", "#C0C0C0", "#808080",
    "#9999FF", "#993366", "#FFFFCC", "#CCFFFF", "#660066", "#FF8080", "#0066CC", "#CCCCFF",
    "#000080", "#FF00FF", "#FFFF00", "#00FFFF", "#800080", "#800000", "#008080", "#0000FF",
    "#00CCFF", "#CCFFFF", "#CCFFCC", "#FFFF99", "#99CCFF", "#FF99CC", "#CC99FF", "#FFCC99",
    "#3366FF", "#33CCCC", "#99CC00", "#FFCC00", "#FF9900", "#FF6600", "#666699", "#969696",
    "#003366", "#339966", "#003300", "#333300", "#993300", "#993366", "#333399", "#333333",
  ];

  // Standard Office theme palette fallback (used when xl/theme/theme1.xml is absent)
  const DEFAULT_THEME_COLORS = [
    "#FFFFFF", "#000000", "#EEECE1", "#1F497D", "#4F81BD",
    "#C0504D", "#9BBB59", "#8064A2", "#4BACC6", "#F79646",
  ];

  function decodeXmlEntities(str) {
    return String(str || "")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
      .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
      .replace(/&amp;/g, "&");
  }

  function colIndexToLetter(idx) {
    let n = idx + 1;
    let out = "";
    while (n > 0) {
      const rem = (n - 1) % 26;
      out = String.fromCharCode(65 + rem) + out;
      n = Math.floor((n - 1) / 26);
    }
    return out;
  }

  function cellRefToCoords(ref) {
    const m = String(ref || "").match(/^([A-Za-z]+)(\d+)$/);
    if (!m) return null;
    const letters = m[1].toUpperCase();
    let col = 0;
    for (let i = 0; i < letters.length; i++) {
      col = col * 26 + (letters.charCodeAt(i) - 64);
    }
    return { row: Number(m[2]) - 1, col: col - 1 };
  }

  function applyTint(hex, tint) {
    const clean = String(hex || "").replace("#", "");
    if (clean.length !== 6 || !tint) return "#" + clean.toUpperCase();
    const t = Number(tint);
    if (!t || Number.isNaN(t)) return "#" + clean.toUpperCase();
    const adjust = (c) => {
      if (t < 0) return Math.round(c * (1 + t));
      return Math.round(c + (255 - c) * t);
    };
    const r = Math.min(255, Math.max(0, adjust(parseInt(clean.slice(0, 2), 16))));
    const g = Math.min(255, Math.max(0, adjust(parseInt(clean.slice(2, 4), 16))));
    const b = Math.min(255, Math.max(0, adjust(parseInt(clean.slice(4, 6), 16))));
    return (
      "#" +
      [r, g, b]
        .map((v) => v.toString(16).padStart(2, "0"))
        .join("")
        .toUpperCase()
    );
  }

  function normalizeHex(raw) {
    if (!raw) return null;
    let h = String(raw).replace("#", "").trim().toUpperCase();
    if (h.length === 8) h = h.slice(2); // strip ARGB alpha prefix
    if (!/^[0-9A-F]{6}$/.test(h)) return null;
    if (h === "FFFFFF") return null; // ignore plain white background
    return "#" + h;
  }

  /* ------------------------------------------------------------------------
     Zero-Dependency ZIP Reader (handles stored & deflate-raw .xlsx entries)
     ------------------------------------------------------------------------ */
  async function inflateRaw(bytes) {
    if (typeof global.DecompressionStream !== "function") {
      throw new Error(
        "This browser cannot decompress .xlsx directly. Please export as CSV from Excel/Google Sheets or use Chrome/Edge/Safari."
      );
    }
    const ds = new global.DecompressionStream("deflate-raw");
    const writer = ds.writable.getWriter();
    writer.write(bytes);
    writer.close();
    const reader = ds.readable.getReader();
    const chunks = [];
    let total = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      chunks.push(value);
      total += value.byteLength;
    }
    const out = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      out.set(c, offset);
      offset += c.byteLength;
    }
    return out;
  }

  async function unzipXlsx(arrayBuffer) {
    const view = new DataView(arrayBuffer);
    const bytes = new Uint8Array(arrayBuffer);
    const decoder = new TextDecoder("utf-8");

    // Locate End of Central Directory record (0x06054b50)
    let eocdOffset = -1;
    const minOffset = Math.max(0, bytes.length - 65557);
    for (let i = bytes.length - 22; i >= minOffset; i--) {
      if (view.getUint32(i, true) === 0x06054b50) {
        eocdOffset = i;
        break;
      }
    }
    if (eocdOffset === -1) {
      throw new Error("Invalid .xlsx file (ZIP directory not found).");
    }

    const totalEntries = view.getUint16(eocdOffset + 10, true);
    let cdOffset = view.getUint32(eocdOffset + 16, true);
    const files = new Map();

    for (let e = 0; e < totalEntries; e++) {
      if (view.getUint32(cdOffset, true) !== 0x02014b50) break;
      const method = view.getUint16(cdOffset + 10, true);
      const compSize = view.getUint32(cdOffset + 20, true);
      const nameLen = view.getUint16(cdOffset + 28, true);
      const extraLen = view.getUint16(cdOffset + 30, true);
      const commentLen = view.getUint16(cdOffset + 32, true);
      const localOffset = view.getUint32(cdOffset + 42, true);
      const name = decoder.decode(bytes.subarray(cdOffset + 46, cdOffset + 46 + nameLen));
      cdOffset += 46 + nameLen + extraLen + commentLen;

      if (!name.endsWith(".xml") && !name.endsWith(".rels")) continue;

      const localNameLen = view.getUint16(localOffset + 26, true);
      const localExtraLen = view.getUint16(localOffset + 28, true);
      const dataStart = localOffset + 30 + localNameLen + localExtraLen;
      const compBytes = bytes.subarray(dataStart, dataStart + compSize);

      let rawBytes;
      if (method === 0) {
        rawBytes = compBytes;
      } else if (method === 8) {
        rawBytes = await inflateRaw(compBytes);
      } else {
        continue;
      }
      files.set(name.replace(/^\/+/, ""), decoder.decode(rawBytes));
    }
    return files;
  }

  /* ------------------------------------------------------------------------
     XML Parsers (pure string/regex for universal compatibility incl. tests)
     ------------------------------------------------------------------------ */
  function getAttr(tagStr, attrName) {
    const re = new RegExp(`\\b${attrName}\\s*=\\s*"([^"]*)"`);
    const m = String(tagStr || "").match(re);
    return m ? decodeXmlEntities(m[1]) : null;
  }

  function parseThemeColors(themeXml) {
    if (!themeXml) return DEFAULT_THEME_COLORS.slice();
    const out = DEFAULT_THEME_COLORS.slice();
    const schemeMatch = themeXml.match(/<a:clrScheme[\s\S]*?<\/a:clrScheme>/);
    if (!schemeMatch) return out;
    const keys = ["lt1", "dk1", "lt2", "dk2", "accent1", "accent2", "accent3", "accent4", "accent5", "accent6"];
    keys.forEach((k, idx) => {
      const m = schemeMatch[0].match(new RegExp(`<a:${k}[^>]*>([\\s\\S]*?)<\\/a:${k}>`));
      if (!m) return;
      const srgb = m[1].match(/srgbClr[^>]*val="([0-9A-Fa-f]{6})"/);
      const sys = m[1].match(/lastClr="([0-9A-Fa-f]{6})"/);
      const hex = srgb ? srgb[1] : sys ? sys[1] : null;
      if (hex) out[idx] = "#" + hex.toUpperCase();
    });
    return out;
  }

  function parseSharedStrings(xml) {
    if (!xml) return [];
    const list = [];
    const siRe = /<si(?:\s[^>]*)?>([\s\S]*?)<\/si>/g;
    let siMatch;
    while ((siMatch = siRe.exec(xml)) !== null) {
      let text = "";
      const tRe = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g;
      let tMatch;
      while ((tMatch = tRe.exec(siMatch[1])) !== null) {
        text += decodeXmlEntities(tMatch[1]);
      }
      list.push(text);
    }
    return list;
  }

  function parseStylesXml(xml, themeColors) {
    if (!xml) return [];
    const palette = themeColors || DEFAULT_THEME_COLORS;

    // 1. Parse <fills>
    const fills = [];
    const fillsBlock = xml.match(/<fills(?:\s[^>]*)?>([\s\S]*?)<\/fills>/);
    if (fillsBlock) {
      const fillRe = /<fill(?:\s[^>]*)?>([\s\S]*?)<\/fill>/g;
      let fm;
      while ((fm = fillRe.exec(fillsBlock[1])) !== null) {
        const inner = fm[1];
        const patMatch = inner.match(/<patternFill([^>]*)>/);
        const patType = patMatch ? getAttr(patMatch[1], "patternType") : null;
        if (patType === "none" || patType === "gray125") {
          fills.push(null);
          continue;
        }
        const fgMatch = inner.match(/<fgColor([^>]*)\/?>/);
        if (!fgMatch) {
          fills.push(null);
          continue;
        }
        const attrs = fgMatch[1];
        const rgb = getAttr(attrs, "rgb");
        const indexed = getAttr(attrs, "indexed");
        const theme = getAttr(attrs, "theme");
        const tint = getAttr(attrs, "tint");

        let hex = null;
        if (rgb) {
          hex = normalizeHex(rgb);
        } else if (theme !== null) {
          const base = palette[Number(theme)];
          if (base) hex = normalizeHex(applyTint(base, tint));
        } else if (indexed !== null) {
          const idxNum = Number(indexed);
          if (idxNum >= 0 && idxNum < EXCEL_INDEXED_COLORS.length) {
            hex = normalizeHex(EXCEL_INDEXED_COLORS[idxNum]);
          }
        }
        fills.push(hex);
      }
    }

    // 2. Parse <borders> (detect black/dark box borders for "In Between" tier!)
    const borders = [];
    const bordersBlock = xml.match(/<borders(?:\s[^>]*)?>([\s\S]*?)<\/borders>/);
    if (bordersBlock) {
      const borderRe = /<border(?:\s[^>]*)?>([\s\S]*?)<\/border>/g;
      let bm;
      while ((bm = borderRe.exec(bordersBlock[1])) !== null) {
        const bInner = bm[1];
        let sideCount = 0;
        ["left", "right", "top", "bottom"].forEach((side) => {
          const sm = bInner.match(new RegExp(`<${side}([^>]*)>`));
          if (sm) {
            const st = getAttr(sm[1], "style");
            if (st && st !== "none") sideCount++;
          }
        });
        borders.push(sideCount >= 2);
      }
    }

    // 3. Parse <cellXfs> -> style index -> { fillHex, hasDarkBorder }
    const xfs = [];
    const xfsBlock = xml.match(/<cellXfs(?:\s[^>]*)?>([\s\S]*?)<\/cellXfs>/);
    if (xfsBlock) {
      const xfRe = /<xf([^>]*?)(?:\/>|>([\s\S]*?)<\/xf>)/g;
      let xm;
      while ((xm = xfRe.exec(xfsBlock[1])) !== null) {
        const attrs = xm[1];
        const fillId = Number(getAttr(attrs, "fillId") || 0);
        const borderId = Number(getAttr(attrs, "borderId") || 0);
        xfs.push({
          fillHex: fills[fillId] || null,
          hasDarkBorder: Boolean(borders[borderId]),
        });
      }
    }
    return xfs;
  }

  function parseWorksheetXml(xml, sharedStrings, cellXfs) {
    const rawGrid = [];
    let maxCol = 0;
    const rowRe = /<row(?:\s[^>]*)?>([\s\S]*?)<\/row>/g;
    let rm;

    while ((rm = rowRe.exec(xml)) !== null) {
      const rowXml = rm[1];
      const cellRe = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
      let cm;
      while ((cm = cellRe.exec(rowXml)) !== null) {
        const attrs = cm[1];
        const inner = cm[2] || "";
        const ref = getAttr(attrs, "r");
        const coords = cellRefToCoords(ref);
        if (!coords) continue;

        const t = getAttr(attrs, "t") || "";
        const styleIdx = Number(getAttr(attrs, "s") || -1);
        const styleInfo =
          styleIdx >= 0 && styleIdx < cellXfs.length
            ? cellXfs[styleIdx]
            : { fillHex: null, hasDarkBorder: false };

        let value = "";
        if (t === "inlineStr") {
          const tMatches = inner.match(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g) || [];
          value = tMatches
            .map((tm) => decodeXmlEntities(tm.replace(/<\/?t[^>]*>/g, "")))
            .join("");
        } else {
          const vMatch = inner.match(/<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/);
          if (vMatch) {
            const rawV = decodeXmlEntities(vMatch[1]);
            if (t === "s") {
              value = sharedStrings[Number(rawV)] ?? "";
            } else if (t === "b") {
              value = rawV === "1" ? "TRUE" : "FALSE";
            } else {
              value = rawV;
            }
          }
        }

        if (!rawGrid[coords.row]) rawGrid[coords.row] = [];
        rawGrid[coords.row][coords.col] = {
          value: String(value || "").trim(),
          fillHex: styleInfo.fillHex,
          hasDarkBorder: styleInfo.hasDarkBorder,
        };
        if (coords.col > maxCol) maxCol = coords.col;
      }
    }

    const colCount = maxCol + 1;
    const normalizedRows = rawGrid
      .filter((r) => Array.isArray(r))
      .map((r) => {
        const out = [];
        for (let c = 0; c < colCount; c++) {
          out.push(r[c] || { value: "", fillHex: null, hasDarkBorder: false });
        }
        return out;
      })
      .filter((r) => r.some((cell) => cell.value !== "" || cell.fillHex));

    if (!normalizedRows.length) {
      return { headers: [], rows: [] };
    }

    // Pick first row with >= 2 non-empty text cells as header; else row 0
    let headerIdx = normalizedRows.findIndex(
      (r) => r.filter((c) => c.value !== "").length >= 2
    );
    if (headerIdx === -1) headerIdx = 0;

    const headerRow = normalizedRows[headerIdx];
    const headers = headerRow.map((cell, idx) =>
      cell.value ? cell.value : `Column ${colIndexToLetter(idx)}`
    );
    const dataRows = normalizedRows.slice(headerIdx + 1);

    return { headers, rows: dataRows };
  }

  function parseXlsxXmlBundle(xmlMap) {
    const themeColors = parseThemeColors(xmlMap.get("xl/theme/theme1.xml"));
    const sharedStrings = parseSharedStrings(xmlMap.get("xl/sharedStrings.xml"));
    const cellXfs = parseStylesXml(xmlMap.get("xl/styles.xml"), themeColors);

    const wbXml = xmlMap.get("xl/workbook.xml") || "";
    const relsXml = xmlMap.get("xl/_rels/workbook.xml.rels") || "";

    const relMap = new Map();
    const relRe = /<Relationship\b([^>]*?)\/>/g;
    let relm;
    while ((relm = relRe.exec(relsXml)) !== null) {
      const id = getAttr(relm[1], "Id");
      const target = getAttr(relm[1], "Target");
      if (id && target) {
        const clean = target.startsWith("/")
          ? target.slice(1)
          : target.startsWith("xl/")
          ? target
          : "xl/" + target.replace(/^\.\//, "");
        relMap.set(id, clean);
      }
    }

    const sheets = [];
    const sheetRe = /<sheet\b([^>]*?)\/?>/g;
    let sm;
    while ((sm = sheetRe.exec(wbXml)) !== null) {
      const name = getAttr(sm[1], "name") || `Sheet ${sheets.length + 1}`;
      const rid = getAttr(sm[1], "r:id");
      const path = (rid && relMap.get(rid)) || `xl/worksheets/sheet${sheets.length + 1}.xml`;
      const sheetXml = xmlMap.get(path);
      if (sheetXml) {
        const parsed = parseWorksheetXml(sheetXml, sharedStrings, cellXfs);
        if (parsed.headers.length > 0) {
          sheets.push({ name, ...parsed });
        }
      }
    }

    if (!sheets.length) {
      // Fallback if workbook.xml omitted: read first worksheet found
      for (const [k, v] of xmlMap.entries()) {
        if (/^xl\/worksheets\/sheet\d+\.xml$/i.test(k)) {
          const parsed = parseWorksheetXml(v, sharedStrings, cellXfs);
          if (parsed.headers.length > 0) {
            sheets.push({ name: k.split("/").pop().replace(/\.xml$/i, ""), ...parsed });
          }
        }
      }
    }

    return { sheets };
  }

  async function parseXlsxBuffer(arrayBuffer) {
    const xmlMap = await unzipXlsx(arrayBuffer);
    return parseXlsxXmlBundle(xmlMap);
  }

  /* ------------------------------------------------------------------------
     RFC-4180 CSV / TSV Parser
     ------------------------------------------------------------------------ */
  function parseCsvText(rawText) {
    const text = String(rawText || "").replace(/^\uFEFF/, "");
    const firstLine = text.split(/\r?\n/, 1)[0] || "";
    const delimiter =
      (firstLine.match(/\t/g) || []).length > (firstLine.match(/,/g) || []).length
        ? "\t"
        : ",";

    const rows = [];
    let row = [];
    let field = "";
    let inQuotes = false;

    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      const next = text[i + 1];

      if (inQuotes) {
        if (ch === '"' && next === '"') {
          field += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          field += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === delimiter) {
          row.push({ value: field.trim(), fillHex: null, hasDarkBorder: false });
          field = "";
        } else if (ch === "\r" && next === "\n") {
          row.push({ value: field.trim(), fillHex: null, hasDarkBorder: false });
          rows.push(row);
          row = [];
          field = "";
          i++;
        } else if (ch === "\n" || ch === "\r") {
          row.push({ value: field.trim(), fillHex: null, hasDarkBorder: false });
          rows.push(row);
          row = [];
          field = "";
        } else {
          field += ch;
        }
      }
    }
    if (field.length > 0 || row.length > 0) {
      row.push({ value: field.trim(), fillHex: null, hasDarkBorder: false });
      rows.push(row);
    }

    const nonEmpty = rows.filter((r) => r.some((c) => c.value !== ""));
    if (!nonEmpty.length) {
      return { sheets: [] };
    }

    const maxCols = Math.max(...nonEmpty.map((r) => r.length));
    const pad = (r) => {
      while (r.length < maxCols) r.push({ value: "", fillHex: null, hasDarkBorder: false });
      return r;
    };

    const headers = pad(nonEmpty[0]).map((c, idx) =>
      c.value ? c.value : `Column ${colIndexToLetter(idx)}`
    );
    const dataRows = nonEmpty.slice(1).map(pad);

    return { sheets: [{ name: delimiter === "\t" ? "TSV Sheet" : "CSV Sheet", headers, rows: dataRows }] };
  }

  /* ------------------------------------------------------------------------
     Color Rating Matcher (Cell Fill + Black Border Tie-Breaker + Text Fallback)
     ------------------------------------------------------------------------ */
  function rgbDistance(hexA, hexB) {
    const a = String(hexA || "").replace("#", "");
    const b = String(hexB || "").replace("#", "");
    if (a.length !== 6 || b.length !== 6) return 999;
    const dr = parseInt(a.slice(0, 2), 16) - parseInt(b.slice(0, 2), 16);
    const dg = parseInt(a.slice(2, 4), 16) - parseInt(b.slice(2, 4), 16);
    const db = parseInt(a.slice(4, 6), 16) - parseInt(b.slice(4, 6), 16);
    return Math.sqrt(dr * dr + dg * dg + db * db);
  }

  function matchColorRating(cell, colorScale) {
    if (!cell || !Array.isArray(colorScale) || !colorScale.length) return null;

    // 1. Primary: match cell background fill color + border tie-breaker
    if (cell.fillHex) {
      const scored = colorScale
        .map((tier) => ({
          tier,
          dist: rgbDistance(cell.fillHex, tier.hex),
        }))
        .filter((x) => x.dist <= 95);

      if (scored.length > 0) {
        scored.sort((a, b) => {
          // If two tiers share virtually the same RGB (e.g., #F5C242 bordered vs unbordered),
          // prefer the tier whose `bordered` flag matches cell.hasDarkBorder.
          if (Math.abs(a.dist - b.dist) <= 15) {
            const aMatch = Boolean(a.tier.bordered) === Boolean(cell.hasDarkBorder);
            const bMatch = Boolean(b.tier.bordered) === Boolean(cell.hasDarkBorder);
            if (aMatch !== bMatch) return aMatch ? -1 : 1;
          }
          return a.dist - b.dist;
        });
        return scored[0].tier.id;
      }
    }

    // 2. Secondary: match text value against tier IDs, labels, and common synonyms
    const txt = String(cell.value || "").trim().toLowerCase();
    if (!txt) return null;

    const synonyms = [
      { test: /\bin\s*between\b|\bbordered\b/, id: "between" },
      { test: /\blight\s*green\b|\blime\b|\bgood\s*time\b|\bpast\s*time\b/, id: "lime" },
      { test: /\bbest\b|\bpurple\b|\bviolet\b/, id: "purple" },
      { test: /\bsky\b|\bcyan\b|\bblue\b|\bmust\s*watch\b/, id: "blue" },
      { test: /\bgreen\b|\bamazing\b/, id: "green" },
      { test: /\basser\b|\blast\s*option\b|\borange\b|\bamber\b/, id: "orange" },
      { test: /\byellow\b|\bass\b/, id: "yellow" },
      { test: /\bred\b|\bwould\s*not\b|\bdo\s*not\b/, id: "red" },
      { test: /\bgray\b|\bgrey\b|\bwatchlist\b|\bwatching\b/, id: "gray" },
    ];

    for (const tier of colorScale) {
      if (
        txt === tier.id.toLowerCase() ||
        txt === tier.shortLabel.toLowerCase() ||
        txt === tier.label.toLowerCase()
      ) {
        return tier.id;
      }
    }
    for (const syn of synonyms) {
      if (syn.test.test(txt)) {
        if (colorScale.some((t) => t.id === syn.id)) return syn.id;
      }
    }
    return null;
  }

  /* ------------------------------------------------------------------------
     Smart Auto Column Mapping (detects headers AND color-filled columns!)
     ------------------------------------------------------------------------ */
  function autoDetectMapping(sheet) {
    const headers = sheet.headers || [];
    const rows = sheet.rows || [];
    const mapping = {};

    const matchHeader = (patterns, exclude = new Set()) => {
      for (let i = 0; i < headers.length; i++) {
        if (exclude.has(i)) continue;
        const h = String(headers[i] || "").toLowerCase().trim();
        if (patterns.some((p) => p.test(h))) return i;
      }
      return -1;
    };

    const used = new Set();
    const assign = (key, patterns) => {
      const idx = matchHeader(patterns, used);
      mapping[key] = idx;
      if (idx >= 0) used.add(idx);
    };

    assign("title", [/^title$/, /movie\s*name/, /^movie$/, /^name$/, /show\s*name/, /film/]);
    if (mapping.title === -1 && headers.length > 0) {
      mapping.title = 0;
      used.add(0);
    }

    assign("type", [/^type$/, /movie\/tv/, /format/, /kind/, /media/]);
    assign("releaseYear", [/^year$/, /release/, /yr/]);
    assign("director", [/^director/, /creator/, /filmmaker/]);
    assign("cast", [/^cast$/, /^top\s*cast$/, /^actors?$/, /starring/, /lead\s*actors?/]);
    assign("genres", [/^genres?$/, /category/]);
    assign("language", [/language/, /^lang$/]);
    assign("status", [/^status$/, /watched\??/, /state/]);
    assign("runtimeMinutes", [/runtime/, /duration/, /length/, /mins?/]);
    assign("seasons", [/season/]);
    assign("revenue", [/box\s*office/, /revenue/, /gross/, /collection/]);
    assign("budget", [/budget/]);
    assign("meStars", [/my\s*star/, /star\s*rating/, /^stars$/]);
    assign("partnerStars", [/partner\s*star/, /her\s*star/, /gf\s*star/]);
    assign("meDateWatched", [/date\s*watched/, /^date$/, /watched\s*on/]);
    assign("meNotes", [/my\s*note/, /my\s*review/, /^notes?$/, /review/, /comment/, /thought/]);
    assign("partnerNotes", [/partner\s*note/, /her\s*note/, /her\s*review/, /gf\s*review/]);
    assign("partnerColor", [/partner\s*color/, /her\s*color/, /partner\s*rat/, /her\s*rat/, /gf\s*rat/]);
    assign("meColor", [/my\s*color/, /color\s*rat/, /^color$/, /^colour$/, /^rating$/, /^tier$/]);

    // Smart fill-color detection: if no text color column matched, scan ALL columns
    // (including the Title column itself!) for the column with the most cell fill colors.
    if (mapping.meColor === -1 && rows.length > 0) {
      let bestCol = -1;
      let bestCount = 0;
      for (let c = 0; c < headers.length; c++) {
        let count = 0;
        for (let r = 0; r < rows.length; r++) {
          if (rows[r][c]?.fillHex) count++;
        }
        if (count > bestCount) {
          bestCount = count;
          bestCol = c;
        }
      }
      if (bestCol >= 0 && bestCount >= Math.max(1, Math.floor(rows.length * 0.15))) {
        mapping.meColor = bestCol;
      }
    }

    return mapping;
  }

  function parseMoney(raw) {
    if (!raw) return null;
    const s = String(raw).replace(/[$,\s]/g, "").toUpperCase();
    if (!s) return null;
    const m = s.match(/^([\d.]+)([KMB]?)$/);
    if (!m) return null;
    let num = Number(m[1]);
    if (Number.isNaN(num)) return null;
    if (m[2] === "B") num *= 1e9;
    else if (m[2] === "M") num *= 1e6;
    else if (m[2] === "K") num *= 1e3;
    return Math.round(num);
  }

  function parseList(raw) {
    if (!raw) return [];
    return String(raw)
      .split(/[;,/|]/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  function parseStars(raw) {
    if (!raw) return null;
    const n = Number(String(raw).replace(/[^0-9.]/g, ""));
    if (Number.isNaN(n) || n <= 0) return null;
    if (n > 5) return null;
    return Math.round(n * 2) / 2;
  }

  function buildEntriesFromSheet(sheet, mapping, colorScale) {
    const headers = sheet.headers || [];
    const rows = sheet.rows || [];

    const mappedCols = new Set(
      Object.values(mapping).filter((v) => typeof v === "number" && v >= 0)
    );

    const entries = [];
    const now = Date.now();

    rows.forEach((row, rIdx) => {
      const titleCell = mapping.title >= 0 ? row[mapping.title] : null;
      const title = titleCell ? titleCell.value.trim() : "";
      if (!title) return;

      const getVal = (key) =>
        mapping[key] >= 0 && row[mapping[key]] ? row[mapping[key]].value.trim() : "";
      const getCell = (key) =>
        mapping[key] >= 0 ? row[mapping[key]] || null : null;

      const rawType = getVal("type").toLowerCase();
      const type = /tv|series|show|season|anime/.test(rawType) ? "tv" : "movie";

      const rawYear = getVal("releaseYear");
      const yearMatch = rawYear.match(/\b(19|20)\d{2}\b/);
      const releaseYear = yearMatch ? Number(yearMatch[0]) : null;

      const meColorId = matchColorRating(getCell("meColor"), colorScale);
      const partnerColorId = matchColorRating(getCell("partnerColor"), colorScale);
      const meStars = parseStars(getVal("meStars"));
      const partnerStars = parseStars(getVal("partnerStars"));
      const meDateWatched = getVal("meDateWatched");

      const rawStatus = getVal("status").toLowerCase();
      let status = "watched";
      if (/watchlist|plan|to watch/.test(rawStatus)) status = "watchlist";
      else if (/watching|progress/.test(rawStatus)) status = "watching";
      else if (/watched|done|completed/.test(rawStatus)) status = "watched";
      else if (meColorId === "gray" && !partnerColorId) status = "watchlist";

      const runtimeNum = Number(getVal("runtimeMinutes").replace(/[^0-9]/g, "")) || null;
      const seasonsNum = type === "tv" ? Number(getVal("seasons").replace(/[^0-9]/g, "")) || 1 : null;

      // Preserve unmapped spreadsheet columns with custom cleanup rules
      const extraColumns = {};
      const castList = parseList(getVal("cast"));
      headers.forEach((headerName, cIdx) => {
        if (mappedCols.has(cIdx)) return;
        const val = row[cIdx]?.value?.trim();
        if (!val) return;
        const normHeader = String(headerName || "").trim().toLowerCase();
        if (normHeader === "column p" || normHeader === "column v") return;
        if (normHeader === "column w") {
          if (!extraColumns["Main Actor"]) extraColumns["Main Actor"] = val;
          val
            .split(/[,;]+/)
            .map((s) => s.trim())
            .filter(Boolean)
            .reverse()
            .forEach((actor) => {
              if (!castList.some((c) => String(c).toLowerCase() === actor.toLowerCase())) {
                castList.unshift(actor);
              }
            });
          return;
        }
        if (normHeader === "column m") {
          if (!extraColumns["Color Rating (Words)"]) {
            extraColumns["Color Rating (Words)"] = val;
          }
          return;
        }
        extraColumns[headerName] = val;
      });

      const palettes = [
        ["#1e3346", "#0b1118", "#4fadea"],
        ["#3e223d", "#140a14", "#f472b6"],
        ["#243b29", "#0b140d", "#9fce62"],
        ["#4a2c16", "#160d07", "#e5b84b"],
      ];
      const motifs = ["rings", "horizon", "diagonal", "grid", "triangle"];
      const palette = palettes[rIdx % palettes.length];
      const motif = motifs[rIdx % motifs.length];

      entries.push({
        id: `imp-${now}-${rIdx}`,
        title,
        type,
        language: getVal("language") || extraColumns.Language || "English",
        status,
        releaseYear,
        runtimeMinutes: runtimeNum,
        seasons: seasonsNum,
        episodes: null,
        genres: parseList(getVal("genres")),
        director: getVal("director"),
        cast: castList,
        synopsis: "",
        budget: parseMoney(getVal("budget")),
        revenue: parseMoney(getVal("revenue")),
        externalIds: null,
        externalRatings: { tmdb: null, imdb: null },
        reviews: {
          me: {
            colorId: meColorId,
            stars: meStars,
            dateWatched: meDateWatched,
            watchDates: meDateWatched ? [meDateWatched] : [],
            notes: getVal("meNotes"),
          },
          partner: {
            colorId: partnerColorId,
            stars: partnerStars,
            dateWatched: "",
            watchDates: [],
            notes: getVal("partnerNotes"),
          },
        },
        seasonsData:
          type === "tv"
            ? Array.from({ length: seasonsNum || 1 }, (_, i) => ({
                seasonNumber: i + 1,
                label: `Season ${i + 1}`,
                episodes: null,
                year: null,
                reviews: {
                  me: { colorId: null, stars: null, dateWatched: "", watchDates: [], notes: "" },
                  partner: { colorId: null, stars: null, dateWatched: "", watchDates: [], notes: "" },
                },
              }))
            : undefined,
        extraColumns,
        memories: [],
        memoriesLoaded: true,
        memoryCount: 0,
        createdAt: now - (rows.length - rIdx) * 10,
        updatedAt: now,
        palette,
        motif,
        posterUrl: MV.createPosterSvg
          ? MV.createPosterSvg({ title, year: releaseYear, director: getVal("director"), type, palette, motif })
          : "",
        backdropUrl: MV.createBackdropSvg ? MV.createBackdropSvg(palette) : "",
      });
    });

    return entries;
  }

  /* ------------------------------------------------------------------------
     Rate-Limited Bulk TMDB Enrichment (Never overwrites user ratings/notes!)
     ------------------------------------------------------------------------ */
  function needsEnrichment(entry) {
    const missingPoster = !entry.posterUrl || entry.posterUrl.startsWith("data:image/svg+xml");
    const missingMeta = !entry.synopsis || !(entry.cast && entry.cast.length);
    return missingPoster || missingMeta;
  }

  function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  function applyNonDestructivePatch(entry, det, { force = false } = {}) {
    if (!det) return null;
    const patch = {};
    let changed = false;

    const missingPoster = !entry.posterUrl || entry.posterUrl.startsWith("data:image/svg+xml");
    if (det.posterUrl && (missingPoster || (force && det.posterUrl !== entry.posterUrl))) {
      patch.posterUrl = det.posterUrl;
      changed = true;
    }
    const missingBackdrop = !entry.backdropUrl || entry.backdropUrl.startsWith("data:image/svg+xml");
    if (det.backdropUrl && (missingBackdrop || (force && det.backdropUrl !== entry.backdropUrl))) {
      patch.backdropUrl = det.backdropUrl;
      changed = true;
    }
    if (!entry.releaseYear && det.releaseYear) {
      patch.releaseYear = det.releaseYear;
      changed = true;
    }
    if (!entry.runtimeMinutes && det.runtimeMinutes) {
      patch.runtimeMinutes = det.runtimeMinutes;
      changed = true;
    }
    if (!entry.director && det.director) {
      patch.director = det.director;
      changed = true;
    }
    if (!(entry.genres && entry.genres.length) && det.genres?.length) {
      patch.genres = det.genres;
      changed = true;
    }
    if (
      det.cast?.length &&
      (!(entry.cast && entry.cast.length) || (force && det.cast.length > entry.cast.length))
    ) {
      patch.cast = det.cast;
      changed = true;
    }
    if (!entry.synopsis && det.synopsis) {
      patch.synopsis = det.synopsis;
      changed = true;
    }
    if (!entry.budget && det.budget) {
      patch.budget = det.budget;
      changed = true;
    }
    if (!entry.revenue && det.revenue) {
      patch.revenue = det.revenue;
      changed = true;
    }
    if ((!entry.language || entry.language === "English") && det.language) {
      patch.language = det.language;
      changed = true;
    }
    if (entry.type === "tv" || det.type === "tv") {
      if (!entry.seasons && det.seasons) {
        patch.seasons = det.seasons;
        changed = true;
      }
      if (!entry.episodes && det.episodes) {
        patch.episodes = det.episodes;
        changed = true;
      }
    }
    if (det.externalIds) {
      patch.externalIds = { ...(entry.externalIds || {}), ...det.externalIds };
      changed = true;
    }
    const nextTmdb = entry.externalRatings?.tmdb ?? det.externalRatings?.tmdb ?? null;
    const nextImdb = entry.externalRatings?.imdb ?? det.externalRatings?.imdb ?? null;
    if (
      nextTmdb !== (entry.externalRatings?.tmdb ?? null) ||
      nextImdb !== (entry.externalRatings?.imdb ?? null)
    ) {
      patch.externalRatings = { tmdb: nextTmdb, imdb: nextImdb };
      changed = true;
    }

    if (!changed) return null;
    return patch;
  }

  async function enrichSingleEntry(entry, apiKeys, { force = false } = {}) {
    const hasTmdb = MV.api && MV.api.hasTmdbKey(apiKeys);
    let det = null;
    let source = hasTmdb ? "tmdb" : "free";

    if (hasTmdb) {
      try {
        let tmdbId = entry.externalIds?.tmdbId;
        let resolvedType = entry.type || "movie";

        if (!tmdbId) {
          const hits = await MV.api.searchTmdb(entry.title, apiKeys);
          if (hits.length) {
            const exactYear = hits.find(
              (h) =>
                h.type === entry.type &&
                entry.releaseYear &&
                Number(h.releaseYear) === Number(entry.releaseYear)
            );
            const sameType = hits.find((h) => h.type === entry.type);
            const chosen = exactYear || sameType || hits[0];
            tmdbId = chosen.tmdbId;
            resolvedType = chosen.type;
          }
        }
        if (tmdbId) {
          det = await MV.api.fetchTmdbDetails(tmdbId, resolvedType, apiKeys);
        }
      } catch {
        det = null;
      }
    }

    // Zero-key fallback (iTunes Movies + TVMaze TV + Curated Catalog)
    if (!det && MV.api && typeof MV.api.fetchFreeMetadata === "function") {
      try {
        det = await MV.api.fetchFreeMetadata(entry);
        if (det) source = det.source || "free";
      } catch {
        det = null;
      }
    }

    if (!det) return { updated: false, skipped: true, posterUrl: null, source };

    const patch = applyNonDestructivePatch(entry, det, { force });
    if (!patch) return { updated: false, skipped: true, posterUrl: entry.posterUrl || null, source };

    await MV.store.updateEntry(entry.id, patch);
    return {
      updated: true,
      skipped: false,
      posterUrl: patch.posterUrl || entry.posterUrl || null,
      source,
    };
  }

  async function enrichAllEntries(entries, apiKeys, { onProgress, delayMs = 260, isCancelled, forceAll = false } = {}) {
    const mode = MV.api && MV.api.hasTmdbKey(apiKeys) ? "tmdb" : "free";
    const targets = forceAll ? [...(entries || [])] : (entries || []).filter(needsEnrichment);
    let updated = 0;
    let skipped = 0;
    let failed = 0;
    let lastPosterUrl = null;
    let lastSource = mode;

    for (let i = 0; i < targets.length; i++) {
      if (typeof isCancelled === "function" && isCancelled()) break;
      const entry = targets[i];

      if (typeof onProgress === "function") {
        onProgress({
          current: i + 1,
          total: targets.length,
          title: entry.title,
          updated,
          skipped,
          failed,
          lastPosterUrl,
          lastSource,
          mode,
        });
      }

      try {
        const res = await enrichSingleEntry(entry, apiKeys, { force: forceAll });
        if (res.updated) {
          updated++;
          if (res.posterUrl) lastPosterUrl = res.posterUrl;
          lastSource = res.source;
        } else {
          skipped++;
        }
      } catch {
        failed++;
      }

      if (typeof onProgress === "function") {
        onProgress({
          current: i + 1,
          total: targets.length,
          title: entry.title,
          updated,
          skipped,
          failed,
          lastPosterUrl,
          lastSource,
          mode,
        });
      }

      if (delayMs > 0 && i < targets.length - 1) {
        await sleep(delayMs);
      }
    }

    return { total: targets.length, updated, skipped, failed, mode };
  }

  MV.importer = {
    unzipXlsx,
    parseXlsxBuffer,
    parseXlsxXmlBundle,
    parseCsvText,
    matchColorRating,
    autoDetectMapping,
    buildEntriesFromSheet,
    needsEnrichment,
    enrichSingleEntry,
    enrichAllEntries,
    enrichEntriesFromTmdb: enrichAllEntries,
  };
})(window);
