/* ==========================================================================
   Movie & TV Vault — Interactive Spreadsheet Import Wizard (.xlsx / .csv)
   Shows detected cell fill colors + borders live before importing!
   ========================================================================== */

(function (global) {
  const MV = (global.MovieVault = global.MovieVault || {});

  const FIELD_DEFS = [
    { key: "title", label: "Title *" },
    { key: "meColor", label: "My Color Rating (reads fill color!)" },
    { key: "partnerColor", label: "Partner Color Rating" },
    { key: "type", label: "Type (Movie / TV)" },
    { key: "releaseYear", label: "Release Year" },
    { key: "director", label: "Director / Creator" },
    { key: "cast", label: "Actors / Cast" },
    { key: "genres", label: "Genres" },
    { key: "language", label: "Language" },
    { key: "status", label: "Status" },
    { key: "meStars", label: "My Stars (0.5–5)" },
    { key: "partnerStars", label: "Partner Stars" },
    { key: "meDateWatched", label: "Date Watched" },
    { key: "meNotes", label: "My Review / Notes" },
    { key: "partnerNotes", label: "Partner Review / Notes" },
    { key: "runtimeMinutes", label: "Runtime (mins)" },
    { key: "seasons", label: "Seasons (TV)" },
    { key: "revenue", label: "Box Office Revenue" },
    { key: "budget", label: "Budget" },
  ];

  const wizardState = {
    step: "upload", // "upload" | "map" | "done"
    fileName: "",
    workbook: null,
    sheetIndex: 0,
    mapping: {},
    mode: "merge",
    error: "",
    importResult: null,
    enrichRunning: false,
    enrichCancel: false,
    enrichProgress: null,
    enrichResult: null,
  };

  function esc(str) {
    return MV.uiLibrary.esc(str);
  }

  function resetWizard() {
    wizardState.step = "upload";
    wizardState.fileName = "";
    wizardState.workbook = null;
    wizardState.sheetIndex = 0;
    wizardState.mapping = {};
    wizardState.mode = MV.store.state.entries.length === 0 ? "replace" : "merge";
    wizardState.error = "";
    wizardState.importResult = null;
    wizardState.enrichRunning = false;
    wizardState.enrichCancel = false;
    wizardState.enrichProgress = null;
    wizardState.enrichResult = null;
  }

  function getActiveSheet() {
    if (!wizardState.workbook || !wizardState.workbook.sheets.length) return null;
    return wizardState.workbook.sheets[wizardState.sheetIndex] || wizardState.workbook.sheets[0];
  }

  async function handleFileSelected(file) {
    if (!file) return;
    wizardState.error = "";
    wizardState.fileName = file.name;
    try {
      const lower = file.name.toLowerCase();
      let wb;
      if (lower.endsWith(".xlsx")) {
        const buf = await file.arrayBuffer();
        wb = await MV.importer.parseXlsxBuffer(buf);
      } else {
        const text = await file.text();
        wb = MV.importer.parseCsvText(text);
      }

      if (!wb || !wb.sheets || !wb.sheets.length) {
        throw new Error("No non-empty sheets or rows were found in this file.");
      }

      wizardState.workbook = wb;
      wizardState.sheetIndex = 0;
      wizardState.mapping = MV.importer.autoDetectMapping(wb.sheets[0]);
      wizardState.step = "map";
    } catch (err) {
      wizardState.error = err?.message || "Could not parse spreadsheet file.";
    }
    renderWizard();
  }

  function renderUploadStep() {
    return `
      <div class="import-dropzone" id="sheet-dropzone">
        <p style="font-size:var(--text-base);font-weight:700;margin-bottom:6px">
          Drop your Excel (<code>.xlsx</code>) or CSV file here
        </p>
        <p style="font-size:var(--text-xs);color:var(--text-muted);max-width:52ch;margin:0 auto var(--space-4)">
          <strong>Tip:</strong> Export from Google Sheets as <strong>.xlsx</strong> (not CSV) so ReelVault automatically reads every cell&rsquo;s <strong>background fill color &amp; black borders</strong> — including your bordered yellow &ldquo;In Between ASS and okay&rdquo; tier!
        </p>
        <input type="file" id="sheet-file-input" accept=".xlsx,.csv,.tsv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" hidden />
        <button type="button" class="btn btn-primary" id="btn-choose-sheet-file">Choose .xlsx / .csv File</button>
      </div>
      ${
        wizardState.error
          ? `<div class="import-preview import-preview--error" style="margin-top:var(--space-4)">${esc(wizardState.error)}</div>`
          : ""
      }
    `;
  }

  function renderMapStep() {
    const sheet = getActiveSheet();
    if (!sheet) return renderUploadStep();

    const headers = sheet.headers || [];
    const { colorScale } = MV.store.state;

    const colOptions = (selectedIdx) =>
      `<option value="-1"${selectedIdx < 0 ? " selected" : ""}>— Not mapped —</option>` +
      headers
        .map((h, i) => {
          const fillCount = sheet.rows.filter((r) => r[i]?.fillHex).length;
          const tag = fillCount > 0 ? ` (${fillCount} colored)` : "";
          return `<option value="${i}"${selectedIdx === i ? " selected" : ""}>${esc(h)}${tag}</option>`;
        })
        .join("");

    const mappingInputs = FIELD_DEFS.map(
      (f) => `
      <div class="form-field">
        <label for="map-${f.key}">${esc(f.label)}</label>
        <select id="map-${f.key}" class="select-control" data-map-field="${f.key}" style="min-height:34px;font-size:var(--text-xs)">
          ${colOptions(wizardState.mapping[f.key] ?? -1)}
        </select>
      </div>
    `
    ).join("");

    const mappedSet = new Set(
      Object.values(wizardState.mapping).filter((v) => typeof v === "number" && v >= 0)
    );
    const extraCount = headers.filter((_, i) => !mappedSet.has(i)).length;

    const previewEntries = MV.importer.buildEntriesFromSheet(
      sheet,
      wizardState.mapping,
      colorScale
    );
    const previewSlice = previewEntries.slice(0, 8);

    const sheetSwitcher =
      wizardState.workbook.sheets.length > 1
        ? `<div style="display:flex;align-items:center;gap:8px">
            <label for="import-sheet-select" style="font-size:var(--text-xs);font-weight:700;color:var(--text-muted)">Sheet Tab:</label>
            <select id="import-sheet-select" class="select-control" style="min-height:32px;font-size:var(--text-xs)">
              ${wizardState.workbook.sheets
                .map(
                  (s, i) =>
                    `<option value="${i}"${i === wizardState.sheetIndex ? " selected" : ""}>${esc(s.name)} (${s.rows.length} rows)</option>`
                )
                .join("")}
            </select>
          </div>`
        : `<span class="tag-chip">${esc(sheet.name)} &middot; ${sheet.rows.length} rows</span>`;

    const previewRowsHtml = previewSlice
      .map((e) => {
        const col = MV.store.getColorById(e.reviews?.me?.colorId);
        const extraKeys = Object.keys(e.extraColumns || {});
        return `
          <tr>
            <td style="font-weight:600;color:var(--text-primary)">${esc(e.title)}</td>
            <td>${e.type === "tv" ? "TV" : "Movie"}</td>
            <td class="num">${e.releaseYear || "—"}</td>
            <td>${col ? MV.uiLibrary.renderColorPill(col, true) : `<span class="card-unrated">—</span>`}</td>
            <td style="max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(
              e.director || (e.cast || []).slice(0, 2).join(", ") || "—"
            )}</td>
            <td class="num">${extraKeys.length || "—"}</td>
          </tr>
        `;
      })
      .join("");

    return `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:var(--space-3);flex-wrap:wrap;margin-bottom:var(--space-4)">
        <div style="display:flex;align-items:center;gap:var(--space-2);flex-wrap:wrap">
          <strong style="font-size:var(--text-sm)">${esc(wizardState.fileName)}</strong>
          ${sheetSwitcher}
        </div>
        <button type="button" class="btn btn-sm btn-ghost" id="btn-import-choose-other">Choose Another File</button>
      </div>

      <div style="margin-bottom:var(--space-5)">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:var(--space-2);margin-bottom:var(--space-3);flex-wrap:wrap">
          <h3 class="section-title">Column Mapping</h3>
          <span style="font-size:var(--text-xs);color:var(--ok-text)">
            ${
              extraCount > 0
                ? `${extraCount} unmapped column${extraCount > 1 ? "s" : ""} will be preserved verbatim in Details &amp; Table View`
                : "All columns mapped"
            }
          </span>
        </div>
        <div class="mapping-grid">${mappingInputs}</div>
      </div>

      <div style="margin-bottom:var(--space-5)">
        <h3 class="section-title" style="margin-bottom:var(--space-2)">Live Preview (${previewEntries.length} titles detected)</h3>
        <div class="table-container" style="max-height:250px;overflow-y:auto">
          <table class="data-table import-preview-table">
            <thead>
              <tr>
                <th>Title</th>
                <th>Type</th>
                <th class="num">Year</th>
                <th>Detected Color</th>
                <th>Director / Cast</th>
                <th class="num">Extra Cols</th>
              </tr>
            </thead>
            <tbody>${previewRowsHtml || `<tr><td colspan="6" style="text-align:center;color:var(--text-muted)">Map the Title column above to preview rows.</td></tr>`}</tbody>
          </table>
        </div>
      </div>

      <div class="backup-row" style="padding-top:var(--space-3);border-top:1px solid var(--border-subtle)">
        <div style="display:flex;align-items:center;gap:var(--space-3);flex-wrap:wrap">
          <label for="import-mode-select" style="font-size:var(--text-xs);font-weight:700;color:var(--text-muted)">Import Mode:</label>
          <select id="import-mode-select" class="select-control" style="min-height:34px;font-size:var(--text-xs)">
            <option value="merge"${wizardState.mode === "merge" ? " selected" : ""}>Merge into Vault (keep existing memories &amp; reviews)</option>
            <option value="replace"${wizardState.mode === "replace" ? " selected" : ""}>Replace Entire Vault</option>
          </select>
        </div>
        <div class="backup-actions">
          <button type="button" class="btn" id="btn-import-cancel-step">Cancel</button>
          <button type="button" class="btn btn-primary" id="btn-import-commit"${previewEntries.length ? "" : " disabled"}>
            Import ${previewEntries.length} Title${previewEntries.length !== 1 ? "s" : ""} into Vault
          </button>
        </div>
      </div>
    `;
  }

  function renderDoneStep() {
    const res = wizardState.importResult || { imported: 0, total: 0 };
    const hasTmdb = MV.api && MV.api.hasTmdbKey(MV.store.state.apiKeys);
    const totalCount = MV.store.state.entries.length;
    const missingCount = MV.store.state.entries.filter((e) => MV.importer.needsEnrichment(e)).length;

    let enrichHtml = "";
    if (wizardState.enrichRunning && wizardState.enrichProgress) {
      const p = wizardState.enrichProgress;
      const pct = p.total ? Math.round((p.current / p.total) * 100) : 0;
      enrichHtml = `
        <div class="backup-box" style="margin-top:var(--space-4)">
          <div style="display:flex;align-items:center;justify-content:space-between;font-size:var(--text-sm)">
            <span>Fetching poster &amp; cast for <strong>${esc(p.title)}</strong> (${p.current} / ${p.total})...</span>
            <button type="button" class="btn btn-sm btn-ghost" id="btn-wizard-cancel-enrich">Stop</button>
          </div>
          <div class="enrich-progress-bar"><div class="enrich-progress-fill" style="width:${pct}%"></div></div>
        </div>
      `;
    } else if (wizardState.enrichResult) {
      const er = wizardState.enrichResult;
      enrichHtml = `
        <div class="roadmap-callout" style="margin-top:var(--space-4)">
          Enrichment complete: updated <strong>${er.updated}</strong> title${er.updated !== 1 ? "s" : ""} with TMDB posters, cast &amp; metadata (${er.skipped} unmatched, ${er.failed} failed).
        </div>
      `;
    } else if (missingCount > 0) {
      enrichHtml = `
        <div class="backup-box" style="margin-top:var(--space-4)">
          <p style="font-size:var(--text-sm);color:var(--text-secondary)">
            <strong>${missingCount}</strong> title${missingCount !== 1 ? "s are" : " is"} missing real posters or cast/synopsis. ${
              hasTmdb
                ? "Auto-fetch them from <strong>TMDB</strong> without touching your color ratings or spreadsheet columns!"
                : "Click below to auto-fetch official posters &amp; info right now using free public APIs (<strong>iTunes Movies + TVMaze TV</strong> — no API key needed!)."
            }
          </p>
          <div class="backup-actions">
            <button type="button" class="btn btn-sm btn-primary" id="btn-wizard-enrich">${
              hasTmdb ? "Auto-Fetch Posters & Cast from TMDB" : "Auto-Fetch Posters & Details Now"
            }</button>
            ${
              !hasTmdb
                ? `<button type="button" class="btn btn-sm btn-ghost" id="btn-wizard-open-settings">Optional: Add TMDB Key</button>`
                : ""
            }
          </div>
        </div>
      `;
    }

    return `
      <div style="text-align:center;padding:var(--space-4) 0">
        <h3 style="font-size:var(--text-xl);margin-bottom:var(--space-2)">
          Imported ${res.imported} Title${res.imported !== 1 ? "s" : ""}!
        </h3>
        <p style="font-size:var(--text-sm);color:var(--text-muted)">
          Your vault now contains <strong>${res.total}</strong> total titles — saved locally to IndexedDB.
        </p>
      </div>
      ${enrichHtml}
      <div style="display:flex;justify-content:flex-end;margin-top:var(--space-5)">
        <button type="button" class="btn btn-primary" id="btn-wizard-finish">View My Library</button>
      </div>
    `;
  }

  function renderWizard() {
    const backdrop = document.getElementById("import-sheet-modal");
    const panel = document.getElementById("import-sheet-modal-content");
    if (!backdrop || !panel) return;

    const bodyHtml =
      wizardState.step === "upload"
        ? renderUploadStep()
        : wizardState.step === "map"
        ? renderMapStep()
        : renderDoneStep();

    panel.innerHTML = `
      <div class="modal-header">
        <div>
          <h2 id="import-sheet-modal-title" style="font-size:var(--text-lg)">Import Excel / Google Sheet</h2>
          <span style="font-size:var(--text-xs);color:var(--text-muted)">Supports .xlsx (with cell fill colors &amp; borders), .csv, and .tsv</span>
        </div>
        <button type="button" class="btn btn-sm btn-ghost" id="btn-sheet-modal-close">&times; Close</button>
      </div>
      <div class="modal-body">${bodyHtml}</div>
    `;

    const close = () => {
      wizardState.enrichCancel = true;
      backdrop.hidden = true;
    };

    panel.querySelector("#btn-sheet-modal-close")?.addEventListener("click", close);

    // Step 1 events
    const dropzone = panel.querySelector("#sheet-dropzone");
    const fileInput = panel.querySelector("#sheet-file-input");
    panel.querySelector("#btn-choose-sheet-file")?.addEventListener("click", () => {
      fileInput?.click();
    });
    fileInput?.addEventListener("change", (e) => {
      const f = e.target.files?.[0];
      if (f) handleFileSelected(f);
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
        const f = e.dataTransfer?.files?.[0];
        if (f) handleFileSelected(f);
      });
    }

    // Step 2 events
    panel.querySelector("#btn-import-choose-other")?.addEventListener("click", () => {
      resetWizard();
      renderWizard();
    });

    panel.querySelector("#import-sheet-select")?.addEventListener("change", (e) => {
      wizardState.sheetIndex = Number(e.target.value);
      const sheet = getActiveSheet();
      if (sheet) wizardState.mapping = MV.importer.autoDetectMapping(sheet);
      renderWizard();
    });

    panel.querySelectorAll("[data-map-field]").forEach((sel) => {
      sel.addEventListener("change", () => {
        wizardState.mapping[sel.dataset.mapField] = Number(sel.value);
        renderWizard();
      });
    });

    panel.querySelector("#import-mode-select")?.addEventListener("change", (e) => {
      wizardState.mode = e.target.value;
    });

    panel.querySelector("#btn-import-cancel-step")?.addEventListener("click", close);

    panel.querySelector("#btn-import-commit")?.addEventListener("click", async () => {
      const sheet = getActiveSheet();
      if (!sheet) return;
      const entries = MV.importer.buildEntriesFromSheet(
        sheet,
        wizardState.mapping,
        MV.store.state.colorScale
      );
      if (!entries.length) return;
      const res = await MV.store.importSpreadsheetEntries(entries, wizardState.mode);
      wizardState.importResult = res;
      wizardState.step = "done";
      MV.toast(`Imported ${res.imported} titles into your vault!`);
      renderWizard();
    });

    // Step 3 events
    panel.querySelector("#btn-wizard-finish")?.addEventListener("click", () => {
      close();
      MV.store.setView("library");
    });

    panel.querySelector("#btn-wizard-open-settings")?.addEventListener("click", () => {
      close();
      MV.uiSettings.openSettingsModal();
    });

    panel.querySelector("#btn-wizard-cancel-enrich")?.addEventListener("click", () => {
      wizardState.enrichCancel = true;
    });

    panel.querySelector("#btn-wizard-enrich")?.addEventListener("click", async () => {
      wizardState.enrichRunning = true;
      wizardState.enrichCancel = false;
      wizardState.enrichResult = null;
      renderWizard();
      try {
        const res = await MV.importer.enrichEntriesFromTmdb(
          MV.store.state.entries,
          MV.store.state.apiKeys,
          {
            isCancelled: () => wizardState.enrichCancel,
            onProgress: (p) => {
              wizardState.enrichProgress = p;
              renderWizard();
            },
          }
        );
        wizardState.enrichResult = res;
        MV.toast(`Updated ${res.updated} titles with posters & details!`);
      } catch (err) {
        MV.toast(err?.message || "Bulk enrichment failed.");
      } finally {
        wizardState.enrichRunning = false;
        renderWizard();
      }
    });
  }

  function openSheetImportModal() {
    const backdrop = document.getElementById("import-sheet-modal");
    if (!backdrop) return;
    resetWizard();
    backdrop.hidden = false;
    renderWizard();
  }

  /* ------------------------------------------------------------------------
     Standalone "Fetch Posters & Info" Bulk Enrichment Modal (Zero-Key or TMDB)
     ------------------------------------------------------------------------ */
  const enrichState = {
    running: false,
    cancel: false,
    progress: null,
    result: null,
  };

  function renderEnrichModal() {
    const backdrop = document.getElementById("enrich-modal");
    const panel = document.getElementById("enrich-modal-content");
    if (!backdrop || !panel) return;

    const hasTmdb = MV.api && MV.api.hasTmdbKey(MV.store.state.apiKeys);
    const totalCount = MV.store.state.entries.length;
    const missingCount = MV.store.state.entries.filter((e) => MV.importer.needsEnrichment(e)).length;

    let bodyHtml = "";
    if (enrichState.running && enrichState.progress) {
      const p = enrichState.progress;
      const pct = p.total ? Math.round((p.current / p.total) * 100) : 0;
      const thumbHtml = p.lastPosterUrl
        ? `<img class="enrich-live-thumb" src="${esc(p.lastPosterUrl)}" alt="" />`
        : `<div class="enrich-live-thumb enrich-live-thumb--empty">...</div>`;
      bodyHtml = `
        <div class="backup-box">
          <div class="enrich-live-card">
            ${thumbHtml}
            <div style="flex:1;min-width:0">
              <strong style="font-size:var(--text-sm);display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(p.title)}</strong>
              <span style="font-size:var(--text-xs);color:var(--text-muted)">
                ${p.current} of ${p.total} &middot; <span style="color:var(--ok-text)">${p.updated} updated</span> &middot; ${p.skipped} skipped${p.failed ? ` &middot; ${p.failed} failed` : ""}
              </span>
            </div>
            <button type="button" class="btn btn-sm btn-ghost" id="btn-enrich-stop">Stop</button>
          </div>
          <div class="enrich-progress-bar"><div class="enrich-progress-fill" style="width:${pct}%"></div></div>
        </div>
      `;
    } else if (enrichState.result) {
      const r = enrichState.result;
      bodyHtml = `
        <div class="roadmap-callout" style="margin-bottom:var(--space-4)">
          Done! Updated <strong>${r.updated}</strong> title${r.updated !== 1 ? "s" : ""} with official posters &amp; metadata (${r.skipped} unmatched, ${r.failed} failed). Your color ratings, reviews, and spreadsheet columns were kept untouched.
        </div>
        <div style="display:flex;justify-content:flex-end;gap:var(--space-2)">
          ${
            missingCount > 0
              ? `<button type="button" class="btn btn-sm" id="btn-enrich-start">Run Again (${missingCount} remaining)</button>`
              : ""
          }
          <button type="button" class="btn btn-primary" id="btn-enrich-done">Done</button>
        </div>
      `;
    } else if (missingCount === 0) {
      bodyHtml = `
        <div class="roadmap-callout" style="margin-bottom:var(--space-4)">
          All titles in your vault already have posters and metadata!
        </div>
        <div style="display:flex;justify-content:flex-end;gap:var(--space-2);flex-wrap:wrap">
          ${
            totalCount > 0
              ? `<button type="button" class="btn" id="btn-enrich-force-all">Re-Fetch All Posters &amp; Info (${totalCount})</button>`
              : ""
          }
          <button type="button" class="btn btn-primary" id="btn-enrich-done">Close</button>
        </div>
      `;
    } else {
      bodyHtml = `
        <div class="backup-box" style="margin-bottom:var(--space-4)">
          <p style="font-size:var(--text-sm);color:var(--text-secondary)">
            Found <strong>${missingCount}</strong> title${missingCount !== 1 ? "s" : ""} missing official posters, cast, director, or synopsis.
          </p>
          <p style="font-size:var(--text-xs);color:var(--text-muted)">
            Active source: <strong style="color:var(--accent)">${
              hasTmdb
                ? "TMDB API (Posters, Backdrops, Full Cast & Box Office)"
                : "Free Auto-Fetch (iTunes Movies + TVMaze TV — works immediately, no API key needed)"
            }</strong>. Your color ratings, stars, notes, memories, and spreadsheet columns are <strong>never</strong> overwritten.
          </p>
          ${
            !hasTmdb
              ? `<button type="button" class="link-btn" id="btn-enrich-open-settings" style="font-size:var(--text-xs);align-self:flex-start">Optional: add a free TMDB key in Settings for backdrops &amp; box office</button>`
              : ""
          }
        </div>
        <div style="display:flex;justify-content:flex-end;gap:var(--space-2)">
          <button type="button" class="btn" id="btn-enrich-cancel">Cancel</button>
          <button type="button" class="btn btn-primary" id="btn-enrich-start">Fetch Posters &amp; Info for All (${missingCount})</button>
        </div>
      `;
    }

    panel.innerHTML = `
      <div class="modal-header">
        <div>
          <h2 id="enrich-modal-title" style="font-size:var(--text-lg)">Fetch Posters &amp; Metadata</h2>
          <span style="font-size:var(--text-xs);color:var(--text-muted)">Non-destructive bulk enrichment for imported titles</span>
        </div>
        <button type="button" class="btn btn-sm btn-ghost" id="btn-enrich-close">&times; Close</button>
      </div>
      <div class="modal-body">${bodyHtml}</div>
    `;

    const close = () => {
      enrichState.cancel = true;
      backdrop.hidden = true;
    };

    panel.querySelector("#btn-enrich-close")?.addEventListener("click", close);
    panel.querySelector("#btn-enrich-cancel")?.addEventListener("click", close);
    panel.querySelector("#btn-enrich-done")?.addEventListener("click", close);
    panel.querySelector("#btn-enrich-stop")?.addEventListener("click", () => {
      enrichState.cancel = true;
    });
    panel.querySelector("#btn-enrich-open-settings")?.addEventListener("click", () => {
      close();
      MV.uiSettings.openSettingsModal();
    });
    const runModalEnrich = async (forceAll) => {
      enrichState.running = true;
      enrichState.cancel = false;
      enrichState.result = null;
      enrichState.progress = null;
      renderEnrichModal();
      try {
        const res = await MV.importer.enrichAllEntries(
          MV.store.state.entries,
          MV.store.state.apiKeys,
          {
            forceAll,
            isCancelled: () => enrichState.cancel,
            onProgress: (p) => {
              enrichState.progress = p;
              renderEnrichModal();
            },
          }
        );
        enrichState.result = res;
        MV.toast(`Updated ${res.updated} titles with posters & details!`);
      } catch (err) {
        MV.toast(err?.message || "Fetch failed.");
      } finally {
        enrichState.running = false;
        renderEnrichModal();
      }
    };
    panel.querySelector("#btn-enrich-start")?.addEventListener("click", () => runModalEnrich(false));
    panel.querySelector("#btn-enrich-force-all")?.addEventListener("click", () => runModalEnrich(true));
  }

  function openEnrichModal() {
    const backdrop = document.getElementById("enrich-modal");
    if (!backdrop) return;
    enrichState.running = false;
    enrichState.cancel = false;
    enrichState.progress = null;
    enrichState.result = null;
    backdrop.hidden = false;
    renderEnrichModal();
  }

  MV.uiImporter = {
    openSheetImportModal,
    openEnrichModal,
  };
})(window);
