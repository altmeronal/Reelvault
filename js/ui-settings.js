/* ==========================================================================
   Movie & TV Vault — Settings (Names, Colors, JSON Backup) & Add/Edit Modal
   ========================================================================== */

(function (global) {
  const MV = (global.MovieVault = global.MovieVault || {});

  function esc(str) {
    return MV.uiLibrary.esc(str);
  }

  function triggerJsonDownload(obj, filename) {
    const json = JSON.stringify(obj, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /* ------------------------------------------------------------------------
     SETTINGS MODAL (Display Names, Custom 9-Tier Colors, JSON Backup & Import)
     ------------------------------------------------------------------------ */
  function openSettingsModal() {
    const backdrop = document.getElementById("settings-modal");
    const panel = document.getElementById("settings-modal-content");
    const { reviewers, colorScale, storageMode } = MV.store.state;

    const colorRows = colorScale
      .map(
        (c, idx) => `
        <div class="settings-color-row" data-color-idx="${idx}">
          <input type="color" class="color-input-native" data-field="hex" value="${esc(c.hex)}" aria-label="Color hex for ${esc(c.shortLabel)}" />
          <div style="display:flex;flex-direction:column;gap:4px">
            <input type="text" class="text-input" data-field="label" value="${esc(c.label)}" style="min-height:32px;padding:0.25rem 0.5rem;font-size:var(--text-xs)" placeholder="Full legend description" />
            <input type="text" class="text-input" data-field="shortLabel" value="${esc(c.shortLabel)}" style="min-height:28px;padding:0.2rem 0.5rem;font-size:0.72rem;color:var(--text-muted)" placeholder="Short card label" />
          </div>
          <label style="display:inline-flex;align-items:center;gap:5px;font-size:var(--text-xs);color:var(--text-muted);white-space:nowrap">
            <input type="checkbox" data-field="bordered"${c.bordered ? " checked" : ""} />
            Bordered
          </label>
          <span style="font-size:0.72rem;color:var(--text-muted);font-variant-numeric:tabular-nums">Rank ${c.rank}</span>
        </div>
      `
      )
      .join("");

    panel.innerHTML = `
      <div class="modal-header">
        <h2 id="settings-modal-title" style="font-size:var(--text-lg)">Vault Settings</h2>
        <button type="button" class="btn btn-sm btn-ghost" id="settings-close">&times; Close</button>
      </div>
      <div class="modal-body" style="display:flex;flex-direction:column;gap:var(--space-6)">
        <!-- Display Names -->
        <section>
          <h3 class="section-title" style="margin-bottom:var(--space-3)">Reviewer Display Names</h3>
          <div class="form-grid">
            <div class="form-field">
              <label for="set-name-me"><span class="rev-dot rev-dot--me"></span> Reviewer 1 Name</label>
              <input type="text" id="set-name-me" class="text-input" maxlength="20" value="${esc(reviewers.me.name)}" />
            </div>
            <div class="form-field">
              <label for="set-name-partner"><span class="rev-dot rev-dot--partner"></span> Reviewer 2 Name</label>
              <input type="text" id="set-name-partner" class="text-input" maxlength="20" value="${esc(reviewers.partner.name)}" />
            </div>
          </div>
        </section>

        <!-- Custom 9-Tier Color Scale -->
        <section>
          <div class="section-header" style="margin-bottom:var(--space-3)">
            <h3 class="section-title">Color Rating Legend (9 Tiers)</h3>
            <button type="button" class="btn btn-sm btn-ghost" id="btn-reset-colors">Reset Defaults</button>
          </div>
          <div style="display:flex;flex-direction:column;gap:var(--space-2)" id="settings-color-list">
            ${colorRows}
          </div>
        </section>

        <!-- Import Excel / Google Sheets (.xlsx / .csv) & Fetch All Posters -->
        <section>
          <div class="section-header" style="margin-bottom:var(--space-3)">
            <h3 class="section-title">Import Spreadsheet &amp; Fetch Posters</h3>
            <span class="tag-chip">.xlsx fill colors</span>
          </div>
          <div class="backup-box">
            <p style="font-size:var(--text-sm);color:var(--text-secondary)">
              Import your existing movie sheet (<code>.xlsx</code>, <code>.csv</code>, or <code>.tsv</code>). For <strong>.xlsx</strong> exports, ReelVault reads every cell&rsquo;s <strong>background fill color &amp; black borders</strong> automatically and preserves every extra column.
            </p>
            <p style="font-size:var(--text-xs);color:var(--text-muted)">
              Poster fetch source: <strong style="color:var(--accent)">${
                MV.api && MV.api.hasTmdbKey(MV.store.state.apiKeys)
                  ? "TMDB API (Posters, Backdrops, Full Cast &amp; Box Office)"
                  : "Free Auto-Fetch via iTunes Movies + TVMaze TV — no API key needed"
              }</strong>. Ratings, stars, notes, memories, and spreadsheet columns are <strong>never</strong> overwritten.
            </p>
            <div class="backup-actions" style="flex-wrap:wrap">
              <button type="button" class="btn btn-sm btn-primary" id="btn-open-sheet-importer">Import Excel / CSV Spreadsheet...</button>
              ${(() => {
                const totalCount = MV.store.state.entries.length;
                const needCount = MV.importer
                  ? MV.store.state.entries.filter((e) => MV.importer.needsEnrichment(e)).length
                  : 0;
                const missingBtn =
                  needCount > 0
                    ? `<button type="button" class="btn btn-sm" id="btn-bulk-enrich-tmdb">Fetch Missing Posters &amp; Info (${needCount})</button>`
                    : "";
                const fetchAllBtn = `<button type="button" class="btn btn-sm${
                  needCount > 0 ? " btn-primary" : ""
                }" id="btn-bulk-enrich-all"${
                  totalCount === 0 ? " disabled" : ""
                }>Fetch All Posters &amp; Info (${totalCount})</button>`;
                return missingBtn + fetchAllBtn;
              })()}
            </div>
            <div id="settings-enrich-status" hidden></div>
          </div>
        </section>

        <!-- Cloud Sync (Supabase — Mac, Phone & Partner) -->
        <section id="settings-cloud-section">
          <div class="section-header" style="margin-bottom:var(--space-3)">
            <h3 class="section-title">Cloud Sync (Mac, Phone &amp; Partner)</h3>
            <span class="tag-chip">${(() => {
              const cs = MV.cloudSync?.state;
              if (!cs || cs.status === "signed-out") return "Not Connected";
              if (cs.status === "syncing") return "Syncing...";
              if (cs.status === "error") return "Sync Error";
              return "Connected";
            })()}</span>
          </div>
          <div class="backup-box">
            ${(() => {
              const cs = MV.cloudSync?.state;
              if (!cs) {
                return `<p style="font-size:var(--text-sm);color:var(--text-muted)">Cloud sync module unavailable.</p>`;
              }
              if (cs.status !== "signed-out") {
                const syncedText = cs.lastSyncedAt
                  ? `Last synced ${new Date(cs.lastSyncedAt).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}`
                  : "Ready to sync";
                return `
                  <p style="font-size:var(--text-sm);color:var(--text-secondary)">
                    Signed in as <strong>${esc(cs.email)}</strong> &middot; <span style="color:var(--text-muted)">${esc(syncedText)}</span>
                  </p>
                  <p style="font-size:var(--text-xs);color:var(--text-muted)">
                    Movies, ratings, reviews, favorites, settings, and memory photos sync automatically across every device signed into this account.
                  </p>
                  ${cs.lastError ? `<div class="tmdb-status tmdb-status--error">${esc(cs.lastError)}</div>` : ""}
                  <div class="backup-actions">
                    <button type="button" class="btn btn-sm btn-primary" id="btn-cloud-sync-now"${cs.status === "syncing" ? " disabled" : ""}>${cs.status === "syncing" ? "Syncing..." : "Sync Now"}</button>
                    <button type="button" class="btn btn-sm btn-ghost" id="btn-cloud-signout">Sign Out</button>
                  </div>
                `;
              }
              return `
                <p style="font-size:var(--text-xs);color:var(--text-muted)">
                  Use the <strong>same email &amp; password</strong> on your laptop, your phone, and your partner&rsquo;s phone to keep all 3 devices in sync (including photos &amp; reviews). Your local vault stays safe offline.
                </p>
                <div class="form-grid">
                  <div class="form-field">
                    <label for="cloud-email">Shared Vault Email</label>
                    <input type="email" id="cloud-email" class="text-input" placeholder="you@example.com" autocomplete="email" />
                  </div>
                  <div class="form-field">
                    <label for="cloud-password">Password (min 6 chars)</label>
                    <input type="password" id="cloud-password" class="text-input" placeholder="Create or enter password" autocomplete="current-password" />
                  </div>
                </div>
                <div class="backup-row">
                  <span id="cloud-auth-status" class="tmdb-status" style="margin-top:0"></span>
                  <div class="backup-actions">
                    <button type="button" class="btn btn-sm" id="btn-cloud-signup">Create Account</button>
                    <button type="button" class="btn btn-sm btn-primary" id="btn-cloud-signin">Sign In</button>
                  </div>
                </div>
              `;
            })()}
          </div>
        </section>

        <!-- Survive Browser Wipes — Disk File Auto-Sync & JSON Backups -->
        <section id="settings-backup-section">
          <div class="section-header" style="margin-bottom:var(--space-3)">
            <h3 class="section-title">Save Permanently (Disk File Sync &amp; Backups)</h3>
            <span class="tag-chip">${storageMode === "indexeddb" ? "IndexedDB Active" : "Memory Fallback"}</span>
          </div>
          <div class="backup-box">
            ${(() => {
              const vs = MV.vaultSync?.state;
              const supported = Boolean(vs && vs.supported);
              if (supported) {
                const statusLabel =
                  vs.status === "connected"
                    ? `Auto-saving to <strong>${esc(vs.fileName)}</strong>${
                        vs.lastSavedAt
                          ? ` &middot; last saved ${new Date(vs.lastSavedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
                          : ""
                      }`
                    : vs.status === "needs-permission"
                    ? `Linked to <strong>${esc(vs.fileName)}</strong> — click <strong>Reconnect</strong> to resume auto-saving.`
                    : vs.status === "saving"
                    ? `Saving to <strong>${esc(vs.fileName)}</strong>...`
                    : vs.status === "error"
                    ? `Sync error: ${esc(vs.lastError || "could not write file")}`
                    : `No disk file linked yet. Link a <code>.json</code> file inside <strong>iCloud Drive, Google Drive, or Dropbox</strong> so clearing browser data can never wipe your movies, reviews, or photos.`;

                return `
                  <div style="display:flex;flex-direction:column;gap:var(--space-2);padding-bottom:var(--space-3);border-bottom:1px solid var(--border-subtle)">
                    <p style="font-size:var(--text-sm);color:var(--text-secondary)">${statusLabel}</p>
                    <div class="backup-actions">
                      ${
                        vs.status === "needs-permission"
                          ? `<button type="button" class="btn btn-sm btn-primary" id="btn-reconnect-vault-file">Reconnect ${esc(vs.fileName)}</button>`
                          : ""
                      }
                      <button type="button" class="btn btn-sm ${vs.status === "connected" ? "" : "btn-primary"}" id="btn-link-vault-file">${
                        vs.status === "connected" ? "Change Sync File..." : "Link New Disk File (Auto-Save)"
                      }</button>
                      <button type="button" class="btn btn-sm" id="btn-open-vault-file">Open Existing Vault File</button>
                      ${
                        vs.fileName
                          ? `<button type="button" class="btn btn-sm btn-ghost" id="btn-unlink-vault-file">Unlink</button>`
                          : ""
                      }
                    </div>
                  </div>
                `;
              }

              return `
                <div class="roadmap-callout" style="margin-bottom:var(--space-2)">
                  <strong>Important about clearing browser data:</strong> Browser storage (<code>IndexedDB</code>) is wiped if you clear site data. Live <strong>auto-save to a disk file</strong> activates automatically when hosted on <strong>GitHub Pages / Netlify</strong> or <code>http://localhost</code> in Chrome/Edge. Right now, use <strong>Export JSON Backup</strong> below to keep a permanent copy in iCloud/Google Drive!
                </div>
              `;
            })()}
            <div class="backup-row">
              <label class="backup-check">
                <input type="checkbox" id="export-include-memories" checked />
                <span>Include memory photos &amp; ticket stubs</span>
              </label>
              <div class="backup-actions">
                <button type="button" class="btn btn-sm btn-primary" id="btn-export-json">Export JSON Backup</button>
                <input type="file" id="import-json-input" accept=".json,application/json" hidden />
                <button type="button" class="btn btn-sm" id="btn-choose-import-json">Import JSON Backup...</button>
              </div>
            </div>
            <div id="import-preview" hidden></div>
            ${(() => {
              const totalCount = MV.store.state.entries.length;
              const demoCount = MV.store.getRemainingDemoCount ? MV.store.getRemainingDemoCount() : 0;
              if (totalCount === 0 && demoCount === 0) return "";
              return `
                <div style="display:flex;flex-direction:column;gap:var(--space-2);padding-top:var(--space-3);margin-top:var(--space-2);border-top:1px solid var(--border-subtle)">
                  <div class="backup-row">
                    <span style="font-size:var(--text-xs);color:var(--text-muted)">Manage Vault Data (${totalCount} title${totalCount !== 1 ? "s" : ""})</span>
                    <div class="backup-actions" style="flex-wrap:wrap">
                      ${
                        demoCount > 0
                          ? `<button type="button" class="btn btn-sm" id="btn-remove-demo-entries">Remove Sample Demo Titles (${demoCount})</button>`
                          : ""
                      }
                      ${
                        totalCount > 0
                          ? `<button type="button" class="btn btn-sm btn-ghost" id="btn-clear-vault" style="color:var(--danger, #f87171)">Clear Entire Vault</button>`
                          : ""
                      }
                    </div>
                  </div>
                  <div id="clear-vault-confirm" class="roadmap-callout" style="display:flex;align-items:center;justify-content:space-between;gap:var(--space-2);flex-wrap:wrap" hidden>
                    <span style="font-size:var(--text-xs)">Permanently delete all <strong>${totalCount}</strong> titles and memory photos from this browser?</span>
                    <div class="backup-actions">
                      <button type="button" class="btn btn-sm" id="btn-cancel-clear-vault">Cancel</button>
                      <button type="button" class="btn btn-sm btn-primary" id="btn-confirm-clear-vault" style="background:#dc2626;border-color:#dc2626;color:#fff">Yes, Delete All ${totalCount} Titles</button>
                    </div>
                  </div>
                </div>
              `;
            })()}
          </div>
        </section>

        <!-- Online APIs (Live TMDB + Optional OMDb) -->
        <section>
          <div class="section-header" style="margin-bottom:var(--space-3)">
            <h3 class="section-title">Online Auto-Fill (TMDB &amp; OMDb)</h3>
            <span class="tag-chip">${MV.api && MV.api.hasTmdbKey(MV.store.state.apiKeys) ? "TMDB Key Set" : "Offline Mode"}</span>
          </div>
          <div class="backup-box">
            <p style="font-size:var(--text-sm);color:var(--text-secondary)">
              Add a free <strong>TMDB API key</strong> (v3 key or v4 Read Access Token) to auto-fill posters, cast, directors, years, runtime, and box office when adding or editing titles. Keys stay locally in IndexedDB and are <strong>never</strong> included in JSON backups.
            </p>
            <div class="form-grid">
              <div class="form-field">
                <label for="api-tmdb">TMDB API Key / Bearer Token</label>
                <input type="password" id="api-tmdb" class="text-input" placeholder="Paste v3 key or v4 token" value="${esc(MV.store.state.apiKeys?.tmdb || "")}" autocomplete="off" />
              </div>
              <div class="form-field">
                <label for="api-omdb">OMDb API Key (Optional — IMDb ratings)</label>
                <input type="password" id="api-omdb" class="text-input" placeholder="Optional free omdbapi.com key" value="${esc(MV.store.state.apiKeys?.omdb || "")}" autocomplete="off" />
              </div>
            </div>
            <div class="backup-row">
              <span id="tmdb-key-status" class="tmdb-status" style="margin-top:0"></span>
              <button type="button" class="btn btn-sm" id="btn-test-tmdb">Test TMDB Key</button>
            </div>
          </div>
        </section>

        <div style="display:flex;justify-content:flex-end;gap:var(--space-2)">
          <button type="button" class="btn" id="settings-cancel">Cancel</button>
          <button type="button" class="btn btn-primary" id="settings-save">Save Settings</button>
        </div>
      </div>
    `;

    backdrop.hidden = false;

    const close = () => {
      backdrop.hidden = true;
    };

    panel.querySelector("#settings-close").addEventListener("click", close);
    panel.querySelector("#settings-cancel").addEventListener("click", close);

    panel.querySelector("#btn-reset-colors").addEventListener("click", () => {
      MV.store.resetColorScale();
      MV.toast("Color legend reset to spreadsheet defaults.");
      openSettingsModal();
    });

    // Spreadsheet Importer & Bulk TMDB Enrichment
    panel.querySelector("#btn-open-sheet-importer")?.addEventListener("click", () => {
      close();
      MV.uiImporter.openSheetImportModal();
    });

    const runSettingsEnrich = async (forceAll) => {
      const missingBtn = panel.querySelector("#btn-bulk-enrich-tmdb");
      const allBtn = panel.querySelector("#btn-bulk-enrich-all");
      const statusEl = panel.querySelector("#settings-enrich-status");
      if (!statusEl) return;
      let cancelFlag = false;
      if (missingBtn) missingBtn.disabled = true;
      if (allBtn) allBtn.disabled = true;
      statusEl.hidden = false;

      const renderProg = (p) => {
        const pct = p.total ? Math.round((p.current / p.total) * 100) : 0;
        const thumbHtml = p.lastPosterUrl
          ? `<img class="enrich-live-thumb" src="${esc(p.lastPosterUrl)}" alt="" />`
          : `<div class="enrich-live-thumb enrich-live-thumb--empty">...</div>`;
        statusEl.innerHTML = `
          <div class="enrich-live-card">
            ${thumbHtml}
            <div style="flex:1;min-width:0">
              <strong style="font-size:var(--text-xs);display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(p.title)}</strong>
              <span style="font-size:var(--text-xs);color:var(--text-muted)">
                ${p.current} / ${p.total} &middot; ${p.updated} updated &middot; ${p.skipped} skipped${p.failed ? ` &middot; ${p.failed} failed` : ""}
              </span>
            </div>
            <button type="button" class="link-btn" id="btn-settings-stop-enrich">Stop</button>
          </div>
          <div class="enrich-progress-bar"><div class="enrich-progress-fill" style="width:${pct}%"></div></div>
        `;
        statusEl.querySelector("#btn-settings-stop-enrich")?.addEventListener("click", () => {
          cancelFlag = true;
        });
      };

      try {
        const res = await MV.importer.enrichAllEntries(
          MV.store.state.entries,
          MV.store.state.apiKeys,
          { forceAll, isCancelled: () => cancelFlag, onProgress: renderProg }
        );
        const sourceLabel = res.mode === "tmdb" ? "TMDB" : "free iTunes / TVMaze";
        statusEl.innerHTML = `<span class="tmdb-status tmdb-status--ok">Updated <strong>${res.updated}</strong> title${res.updated !== 1 ? "s" : ""} with posters &amp; details via ${sourceLabel} (${res.skipped} unmatched, ${res.failed} failed).</span>`;
        MV.toast(`Updated ${res.updated} title${res.updated !== 1 ? "s" : ""} with posters & details!`);
      } catch (err) {
        statusEl.innerHTML = `<span class="tmdb-status tmdb-status--error">${esc(err?.message || "Enrichment failed.")}</span>`;
      } finally {
        if (missingBtn) missingBtn.disabled = false;
        if (allBtn) allBtn.disabled = MV.store.state.entries.length === 0;
      }
    };

    panel.querySelector("#btn-bulk-enrich-tmdb")?.addEventListener("click", () => runSettingsEnrich(false));
    panel.querySelector("#btn-bulk-enrich-all")?.addEventListener("click", () => runSettingsEnrich(true));

    // Manage Vault Data (Remove remaining demo entries / Clear Entire Vault)
    panel.querySelector("#btn-remove-demo-entries")?.addEventListener("click", async () => {
      const res = await MV.store.removeAllDemoEntries();
      MV.toast(`Removed ${res.removed} sample demo title${res.removed !== 1 ? "s" : ""}.`);
      openSettingsModal();
    });

    panel.querySelector("#btn-clear-vault")?.addEventListener("click", () => {
      const confirmBar = panel.querySelector("#clear-vault-confirm");
      if (confirmBar) confirmBar.hidden = false;
    });

    panel.querySelector("#btn-cancel-clear-vault")?.addEventListener("click", () => {
      const confirmBar = panel.querySelector("#clear-vault-confirm");
      if (confirmBar) confirmBar.hidden = true;
    });

    panel.querySelector("#btn-confirm-clear-vault")?.addEventListener("click", async () => {
      const res = await MV.store.clearAllEntries();
      MV.toast(`Cleared ${res.removed} title${res.removed !== 1 ? "s" : ""} from your vault.`);
      openSettingsModal();
    });

    // Cloud Sync (Supabase) controls
    panel.querySelector("#btn-cloud-signup")?.addEventListener("click", async () => {
      const email = panel.querySelector("#cloud-email")?.value || "";
      const pw = panel.querySelector("#cloud-password")?.value || "";
      const statusEl = panel.querySelector("#cloud-auth-status");
      const btn = panel.querySelector("#btn-cloud-signup");
      if (btn) btn.disabled = true;
      if (statusEl) {
        statusEl.className = "tmdb-status";
        statusEl.textContent = "Creating account...";
      }
      try {
        const res = await MV.cloudSync.signUp(email, pw);
        if (res.needsConfirmation) {
          if (statusEl) {
            statusEl.className = "tmdb-status tmdb-status--ok";
            statusEl.textContent = res.message;
          }
          MV.toast("Check your email to confirm your account.");
        } else {
          MV.toast("Cloud sync enabled & synced!");
          openSettingsModal();
        }
      } catch (err) {
        if (statusEl) {
          statusEl.className = "tmdb-status tmdb-status--error";
          statusEl.textContent = err?.message || "Could not create account.";
        }
      } finally {
        if (btn) btn.disabled = false;
      }
    });

    panel.querySelector("#btn-cloud-signin")?.addEventListener("click", async () => {
      const email = panel.querySelector("#cloud-email")?.value || "";
      const pw = panel.querySelector("#cloud-password")?.value || "";
      const statusEl = panel.querySelector("#cloud-auth-status");
      const btn = panel.querySelector("#btn-cloud-signin");
      if (btn) btn.disabled = true;
      if (statusEl) {
        statusEl.className = "tmdb-status";
        statusEl.textContent = "Signing in & syncing...";
      }
      try {
        await MV.cloudSync.signIn(email, pw);
        MV.toast("Signed in — vault synced with cloud!");
        openSettingsModal();
      } catch (err) {
        if (statusEl) {
          statusEl.className = "tmdb-status tmdb-status--error";
          statusEl.textContent = err?.message || "Sign in failed.";
        }
      } finally {
        if (btn) btn.disabled = false;
      }
    });

    panel.querySelector("#btn-cloud-sync-now")?.addEventListener("click", async () => {
      const btn = panel.querySelector("#btn-cloud-sync-now");
      if (btn) {
        btn.disabled = true;
        btn.textContent = "Syncing...";
      }
      try {
        const res = await MV.cloudSync.syncNow();
        MV.toast(`Synced ${res.entries} title${res.entries !== 1 ? "s" : ""} & ${res.memories} photo${res.memories !== 1 ? "s" : ""}!`);
      } catch (err) {
        MV.toast(err?.message || "Sync failed.");
      } finally {
        openSettingsModal();
      }
    });

    panel.querySelector("#btn-cloud-signout")?.addEventListener("click", async () => {
      await MV.cloudSync.signOut();
      MV.toast("Signed out of Cloud Sync (local vault kept safely on this device).");
      openSettingsModal();
    });

    // Disk File Auto-Sync controls
    panel.querySelector("#btn-link-vault-file")?.addEventListener("click", async () => {
      try {
        const res = await MV.vaultSync.linkNewVaultFile();
        MV.toast(`Auto-saving to "${res.fileName}".`);
        openSettingsModal();
      } catch (err) {
        if (err?.name !== "AbortError") {
          MV.toast(err?.message || "Could not link disk file.");
        }
      }
    });

    panel.querySelector("#btn-open-vault-file")?.addEventListener("click", async () => {
      try {
        const res = await MV.vaultSync.openExistingVaultFile();
        if (res) {
          MV.toast(`Loaded & linked "${res.fileName}" (${res.entryCount} titles).`);
          openSettingsModal();
        }
      } catch (err) {
        if (err?.name !== "AbortError") {
          MV.toast(err?.message || "Could not open vault file.");
        }
      }
    });

    panel.querySelector("#btn-reconnect-vault-file")?.addEventListener("click", async () => {
      try {
        const ok = await MV.vaultSync.reconnectSavedHandle();
        if (ok) {
          MV.toast("Reconnected disk auto-save.");
          openSettingsModal();
        }
      } catch (err) {
        MV.toast(err?.message || "Could not reconnect file.");
      }
    });

    panel.querySelector("#btn-unlink-vault-file")?.addEventListener("click", async () => {
      await MV.vaultSync.unlinkVaultFile();
      MV.toast("Unlinked disk sync file.");
      openSettingsModal();
    });

    // Export JSON Backup
    panel.querySelector("#btn-export-json").addEventListener("click", async () => {
      const btn = panel.querySelector("#btn-export-json");
      const includeMemories = panel.querySelector("#export-include-memories").checked;
      btn.disabled = true;
      btn.textContent = "Exporting...";
      try {
        const data = await MV.store.exportVaultJson({ includeMemories });
        const dateStr = new Date().toISOString().slice(0, 10);
        triggerJsonDownload(data, `reelvault-backup-${dateStr}.json`);
        if (MV.vaultSync) MV.vaultSync.markManualBackupSaved();
        MV.toast(
          `Exported ${data.entries.length} title${data.entries.length !== 1 ? "s" : ""}${
            includeMemories
              ? ` & ${data.memories.length} memor${data.memories.length !== 1 ? "ies" : "y"}`
              : ""
          }.`
        );
      } catch (err) {
        console.error(err);
        MV.toast("Export failed. Check console for details.");
      } finally {
        btn.disabled = false;
        btn.textContent = "Export JSON Backup";
      }
    });

    // Import JSON Backup
    const importInput = panel.querySelector("#import-json-input");
    const importPreview = panel.querySelector("#import-preview");

    panel.querySelector("#btn-choose-import-json").addEventListener("click", () => {
      importInput.click();
    });

    importInput.addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      importInput.value = "";
      if (!file) return;

      const reader = new FileReader();
      reader.onerror = () => {
        importPreview.hidden = false;
        importPreview.className = "import-preview import-preview--error";
        importPreview.innerHTML = `<span>Could not read the selected file.</span>`;
      };
      reader.onload = () => {
        try {
          const parsed = MV.store.parseImportJson(String(reader.result || ""));
          const exportedLabel = parsed.exportedAt
            ? ` (exported ${parsed.exportedAt.slice(0, 10)})`
            : "";
          importPreview.hidden = false;
          importPreview.className = "import-preview";
          importPreview.innerHTML = `
            <div>
              Found <strong>${parsed.entryCount}</strong> title${parsed.entryCount !== 1 ? "s" : ""} and
              <strong>${parsed.memoryCount}</strong> memor${parsed.memoryCount !== 1 ? "ies" : "y"}${esc(
                exportedLabel
              )}.
              ${parsed.hasSettings ? "Includes saved names &amp; color scale." : ""}
            </div>
            <div class="import-preview-actions">
              <button type="button" class="btn btn-sm btn-primary" id="btn-import-merge">Merge Into Vault</button>
              <button type="button" class="btn btn-sm btn-danger" id="btn-import-replace">Replace Entire Vault</button>
              <button type="button" class="btn btn-sm btn-ghost" id="btn-import-cancel">Cancel</button>
            </div>
          `;

          const clearPreview = () => {
            importPreview.hidden = true;
            importPreview.innerHTML = "";
          };

          importPreview.querySelector("#btn-import-cancel").addEventListener("click", clearPreview);

          importPreview.querySelector("#btn-import-merge").addEventListener("click", async () => {
            try {
              const res = await MV.store.importVaultJson(parsed.payload, "merge");
              MV.toast(`Merged ${res.entries} title${res.entries !== 1 ? "s" : ""} into your vault.`);
              close();
            } catch (err) {
              console.error(err);
              MV.toast("Merge failed: " + (err.message || "unknown error"));
            }
          });

          importPreview.querySelector("#btn-import-replace").addEventListener("click", async () => {
            try {
              const res = await MV.store.importVaultJson(parsed.payload, "replace");
              MV.toast(
                `Restored ${res.entries} title${res.entries !== 1 ? "s" : ""} & ${res.memories} memor${
                  res.memories !== 1 ? "ies" : "y"
                }.`
              );
              close();
            } catch (err) {
              console.error(err);
              MV.toast("Restore failed: " + (err.message || "unknown error"));
            }
          });
        } catch (err) {
          importPreview.hidden = false;
          importPreview.className = "import-preview import-preview--error";
          importPreview.innerHTML = `<span>${esc(err.message || "Invalid JSON backup file.")}</span>`;
        }
      };
      reader.readAsText(file);
    });

    panel.querySelector("#btn-test-tmdb")?.addEventListener("click", async () => {
      const btn = panel.querySelector("#btn-test-tmdb");
      const statusEl = panel.querySelector("#tmdb-key-status");
      const keyVal = panel.querySelector("#api-tmdb").value.trim();
      btn.disabled = true;
      statusEl.className = "tmdb-status";
      statusEl.textContent = "Testing connection to TMDB...";
      try {
        await MV.api.testTmdbKey(keyVal);
        statusEl.className = "tmdb-status tmdb-status--ok";
        statusEl.textContent = "Connected! TMDB key is valid. Remember to click Save Settings.";
      } catch (err) {
        statusEl.className = "tmdb-status tmdb-status--error";
        statusEl.textContent = err.message || "Could not reach TMDB (check key or internet connection).";
      } finally {
        btn.disabled = false;
      }
    });

    panel.querySelector("#settings-save").addEventListener("click", () => {
      const meName = panel.querySelector("#set-name-me").value;
      const partnerName = panel.querySelector("#set-name-partner").value;
      MV.store.updateReviewerNames(meName, partnerName);

      const tmdbKey = panel.querySelector("#api-tmdb")?.value || "";
      const omdbKey = panel.querySelector("#api-omdb")?.value || "";
      MV.store.updateApiKeys(tmdbKey, omdbKey);

      const updatedScale = MV.store.state.colorScale.map((c, idx) => {
        const row = panel.querySelector(`[data-color-idx="${idx}"]`);
        return {
          ...c,
          hex: row.querySelector('[data-field="hex"]').value,
          label: row.querySelector('[data-field="label"]').value.trim() || c.label,
          shortLabel: row.querySelector('[data-field="shortLabel"]').value.trim() || c.shortLabel,
          bordered: row.querySelector('[data-field="bordered"]').checked,
        };
      });
      MV.store.updateColorScale(updatedScale);
      MV.toast("Settings saved.");
      close();
    });
  }

  /* ------------------------------------------------------------------------
     ADD / EDIT TITLE MODAL (Inline Title Autofill Typeahead + Language)
     ------------------------------------------------------------------------ */
  function openEntryModal(entryId = null, prefill = null) {
    const backdrop = document.getElementById("add-modal");
    const panel = document.getElementById("add-modal-content");
    const { colorScale, reviewers } = MV.store.state;
    const existing = entryId ? MV.store.getEntryById(entryId) : null;
    const isEdit = Boolean(existing);
    const seed = existing || prefill || null;
    const seedLang = existing
      ? MV.store.getEntryLanguage(existing)
      : prefill?.language || "English";

    const renderAddColorBox = (revKey, revName) => {
      const swatches = colorScale
        .map((c) => {
          const isBordered = c.bordered ? " swatch-option--bordered" : "";
          return `
            <button
              type="button"
              class="swatch-option${isBordered}"
              style="background:${esc(c.hex)}"
              data-add-color-rev="${revKey}"
              data-add-color-id="${esc(c.id)}"
              title="${esc(c.shortLabel)} — ${esc(c.label)}"
              aria-label="${esc(c.label)}"
            ></button>
          `;
        })
        .join("");

      const starPath =
        "M12 2.4l2.92 5.92 6.53.95-4.72 4.6 1.11 6.5L12 17.3l-5.84 3.07 1.11-6.5-4.72-4.6 6.53-.95L12 2.4z";
      const starSlots = [1, 2, 3, 4, 5]
        .map((i) => {
          const clipId = `add-half-${revKey}-${i}`;
          return `
            <span class="star-slot" data-add-star-slot="${revKey}-${i}">
              <button type="button" class="star-half-hit star-half-hit--left" data-add-star-rev="${revKey}" data-add-star-val="${i - 0.5}" title="${i - 0.5} stars" aria-label="Rate ${i - 0.5} stars"></button>
              <button type="button" class="star-half-hit star-half-hit--right" data-add-star-rev="${revKey}" data-add-star-val="${i}" title="${i} stars" aria-label="Rate ${i} stars"></button>
              <svg class="star-svg" viewBox="0 0 24 24">
                <defs><clipPath id="${clipId}"><rect x="0" y="0" width="12" height="24"/></clipPath></defs>
                <path class="star-outline" d="${starPath}" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="1.4"/>
                <path class="star-fill-full" d="${starPath}" fill="#e5b84b" stroke="#e5b84b" stroke-width="1.2" hidden/>
                <path class="star-fill-half" d="${starPath}" fill="#e5b84b" clip-path="url(#${clipId})" hidden/>
              </svg>
            </span>
          `;
        })
        .join("");

      return `
        <div class="add-rating-box">
          <div class="add-rating-head">
            <span class="rev-dot rev-dot--${revKey}"></span>
            <span>${esc(revName)}</span>
          </div>
          <div>
            <span class="field-label">Color Rating</span>
            <div class="color-picker-grid">
              ${swatches}
              <button
                type="button"
                class="swatch-clear-btn"
                data-add-color-rev="${revKey}"
                data-add-color-id=""
                hidden
              >Clear</button>
            </div>
            <div class="add-rating-caption" id="add-color-caption-${revKey}">
              <span style="color:var(--text-muted)">Unrated — pick a color</span>
            </div>
          </div>
          <div>
            <span class="field-label">Stars (Optional)</span>
            <div class="star-picker" id="add-star-picker-${revKey}">
              <div class="star-row" data-add-star-row="${revKey}">${starSlots}</div>
              <span class="star-value-label" id="add-star-label-${revKey}">None</span>
              <button type="button" class="swatch-clear-btn" data-add-star-clear="${revKey}" hidden>Clear</button>
            </div>
          </div>
          <div class="form-field">
            <label for="add-${revKey}-notes">Written Review / Notes (Optional)</label>
            <textarea id="add-${revKey}-notes" class="textarea-control" style="min-height:68px" placeholder="Quick thoughts, favorite scenes..."></textarea>
          </div>
        </div>
      `;
    };

    const hasTmdb = MV.api && MV.api.hasTmdbKey(MV.store.state.apiKeys);

    panel.innerHTML = `
      <div class="modal-header">
        <h2 id="add-modal-title" style="font-size:var(--text-lg)">${
          isEdit ? "Edit Title Details" : "Add Movie or TV Show"
        }</h2>
        <button type="button" class="btn btn-sm btn-ghost" id="add-close">&times; Close</button>
      </div>
      <div class="modal-body">
        <form id="add-entry-form" class="form-grid">
          <div class="form-field form-full typeahead-wrap">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:var(--space-2);flex-wrap:wrap">
              <label for="add-title">Title * <span class="tag-chip" style="margin-left:6px;padding:0.08rem 0.45rem;font-size:0.65rem">${
                hasTmdb ? "Live TMDB + Offline" : "Offline Autofill"
              }</span></label>
              <div style="display:flex;align-items:center;gap:var(--space-2)">
                ${
                  isEdit && existing?.title
                    ? `<button type="button" class="btn btn-sm btn-ghost" id="btn-tmdb-search-current" style="min-height:24px;padding:0 6px">Lookup "${esc(existing.title)}"</button>`
                    : ""
                }
                ${
                  !hasTmdb
                    ? `<button type="button" class="link-btn" id="btn-open-tmdb-settings" style="font-size:0.72rem">Add TMDB key for any title worldwide</button>`
                    : ""
                }
              </div>
            </div>
            <input
              type="text"
              id="add-title"
              class="text-input"
              required
              autocomplete="off"
              aria-autocomplete="list"
              aria-controls="title-typeahead-dropdown"
              placeholder="${
                hasTmdb
                  ? "Start typing any English, Hindi, or world title..."
                  : "Start typing: 3 Idiots, Andhadhun, ZNMD, Arrival, Dark..."
              }"
              value="${esc(seed?.title || "")}"
            />
            <div id="title-typeahead-dropdown" class="typeahead-dropdown" role="listbox" hidden></div>
            <div id="tmdb-status" class="tmdb-status" hidden></div>
          </div>

          <div class="form-field">
            <label for="add-type">Type</label>
            <select id="add-type" class="select-control">
              <option value="movie"${!seed || seed.type === "movie" ? " selected" : ""}>Movie</option>
              <option value="tv"${seed?.type === "tv" ? " selected" : ""}>TV Show</option>
            </select>
          </div>

          <div class="form-field">
            <label for="add-status">Status</label>
            <select id="add-status" class="select-control">
              <option value="watched"${!existing || existing.status === "watched" ? " selected" : ""}>Watched</option>
              <option value="watching"${existing?.status === "watching" ? " selected" : ""}>Watching</option>
              <option value="watchlist"${existing?.status === "watchlist" ? " selected" : ""}>Watchlist</option>
            </select>
          </div>

          <div class="form-field">
            <label for="add-language">Language</label>
            <input type="text" id="add-language" class="text-input" list="language-options" placeholder="English, Hindi, Korean..." value="${esc(
              seedLang
            )}" />
            <datalist id="language-options">
              <option value="English"></option>
              <option value="Hindi"></option>
              <option value="Korean"></option>
              <option value="Japanese"></option>
              <option value="Tamil"></option>
              <option value="Telugu"></option>
              <option value="Malayalam"></option>
              <option value="Marathi"></option>
              <option value="Punjabi"></option>
              <option value="Bengali"></option>
              <option value="Spanish"></option>
              <option value="French"></option>
              <option value="German"></option>
            </datalist>
          </div>

          <div class="form-field">
            <label for="add-year">Release Year</label>
            <input type="number" id="add-year" class="text-input" min="1900" max="2035" placeholder="2024" value="${esc(
              seed?.releaseYear ?? ""
            )}" />
          </div>

          <div class="form-field" id="add-runtime-field">
            <label for="add-runtime">Runtime (minutes${seed?.type === "tv" ? " / ep" : ""})</label>
            <input type="number" id="add-runtime" class="text-input" min="1" max="999" placeholder="120" value="${esc(
              seed?.runtimeMinutes ?? ""
            )}" />
          </div>

          <div class="form-field" id="add-seasons-field"${seed?.type === "tv" ? "" : " hidden"}>
            <label for="add-seasons">Number of Seasons</label>
            <input type="number" id="add-seasons" class="text-input" min="1" max="50" value="${esc(
              seed?.seasons ?? 1
            )}" />
          </div>

          <div class="form-field" id="add-episodes-field"${seed?.type === "tv" ? "" : " hidden"}>
            <label for="add-episodes">Total Episodes</label>
            <input type="number" id="add-episodes" class="text-input" min="1" max="2000" placeholder="10" value="${esc(
              seed?.episodes ?? ""
            )}" />
          </div>

          <div class="form-field">
            <label for="add-director">Director / Creator</label>
            <input type="text" id="add-director" class="text-input" placeholder="e.g., Rajkumar Hirani" value="${esc(
              seed?.director || ""
            )}" />
          </div>

          <div class="form-field">
            <label for="add-genres">Genres (comma-separated)</label>
            <input type="text" id="add-genres" class="text-input" placeholder="Sci-Fi, Drama, Thriller" value="${esc(
              (seed?.genres || []).join(", ")
            )}" />
          </div>

          <div class="form-field form-full">
            <label for="add-cast">Top Cast (comma-separated)</label>
            <input type="text" id="add-cast" class="text-input" placeholder="Actor 1, Actor 2, Actor 3" value="${esc(
              (seed?.cast || []).join(", ")
            )}" />
          </div>

          ${
            isEdit
              ? `
            <div class="form-field">
              <label for="add-budget">Budget (USD)</label>
              <input type="number" id="add-budget" class="text-input" min="0" placeholder="100000000" value="${esc(
                existing?.budget ?? ""
              )}" />
            </div>
            <div class="form-field">
              <label for="add-revenue">Box Office Revenue (USD)</label>
              <input type="number" id="add-revenue" class="text-input" min="0" placeholder="500000000" value="${esc(
                existing?.revenue ?? ""
              )}" />
            </div>
            <div class="form-field">
              <label for="add-imdb">IMDb Rating (0–10)</label>
              <input type="number" id="add-imdb" class="text-input" min="0" max="10" step="0.1" placeholder="8.2" value="${esc(
                existing?.externalRatings?.imdb ?? ""
              )}" />
            </div>
            <div class="form-field">
              <label for="add-tmdb-rating">TMDB Rating (0–10)</label>
              <input type="number" id="add-tmdb-rating" class="text-input" min="0" max="10" step="0.1" placeholder="8.0" value="${esc(
                existing?.externalRatings?.tmdb ?? ""
              )}" />
            </div>
          `
              : `
            <div class="form-full add-reviewers-grid">
              ${renderAddColorBox("me", reviewers.me.name)}
              ${renderAddColorBox("partner", reviewers.partner.name)}
            </div>
          `
          }

          <div class="form-field form-full">
            <label for="add-synopsis">Synopsis (Optional)</label>
            <textarea id="add-synopsis" class="textarea-control" style="min-height:74px" placeholder="Short summary...">${esc(
              existing?.synopsis || ""
            )}</textarea>
          </div>

          <div class="form-full" style="display:flex;justify-content:flex-end;gap:var(--space-2);margin-top:var(--space-2)">
            <button type="button" class="btn" id="add-cancel">Cancel</button>
            <button type="submit" class="btn btn-primary">${
              isEdit ? "Save Changes" : "Add to Vault"
            }</button>
          </div>
        </form>
      </div>
    `;

    backdrop.hidden = false;

    const close = () => {
      backdrop.hidden = true;
    };

    panel.querySelector("#add-close").addEventListener("click", close);
    panel.querySelector("#add-cancel").addEventListener("click", close);

    const selectedColors = { me: null, partner: null };

    const syncAddColorUI = (revKey) => {
      const pickedId = selectedColors[revKey];
      const colorObj = MV.store.getColorById(pickedId);
      panel.querySelectorAll(`[data-add-color-rev="${revKey}"]`).forEach((btn) => {
        const cid = btn.dataset.addColorId;
        if (cid === "") {
          btn.hidden = !colorObj;
        } else {
          btn.classList.toggle("is-selected", cid === pickedId);
        }
      });
      const captionEl = panel.querySelector(`#add-color-caption-${revKey}`);
      if (captionEl) {
        if (colorObj) {
          captionEl.innerHTML = `${MV.uiLibrary.renderColorPill(colorObj, true)}<span>${esc(colorObj.label)}</span>`;
        } else {
          captionEl.innerHTML = `<span style="color:var(--text-muted)">Unrated — pick a color</span>`;
        }
      }
    };

    panel.querySelectorAll("[data-add-color-rev]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const revKey = btn.dataset.addColorRev;
        const cid = btn.dataset.addColorId || null;
        selectedColors[revKey] = selectedColors[revKey] === cid ? null : cid;
        syncAddColorUI(revKey);
      });
    });

    const selectedStars = { me: null, partner: null };

    const syncAddStarsUI = (revKey, previewVal = null) => {
      const displayVal = previewVal !== null ? previewVal : selectedStars[revKey] || 0;
      for (let i = 1; i <= 5; i++) {
        const slot = panel.querySelector(`[data-add-star-slot="${revKey}-${i}"]`);
        if (!slot) continue;
        const fullPath = slot.querySelector(".star-fill-full");
        const halfPath = slot.querySelector(".star-fill-half");
        if (displayVal >= i) {
          fullPath.removeAttribute("hidden");
          halfPath.setAttribute("hidden", "");
        } else if (displayVal >= i - 0.5) {
          fullPath.setAttribute("hidden", "");
          halfPath.removeAttribute("hidden");
        } else {
          fullPath.setAttribute("hidden", "");
          halfPath.setAttribute("hidden", "");
        }
      }
      const labelEl = panel.querySelector(`#add-star-label-${revKey}`);
      if (labelEl) {
        labelEl.textContent = displayVal > 0 ? `${displayVal.toFixed(1)} / 5` : "None";
      }
      const clearBtn = panel.querySelector(`[data-add-star-clear="${revKey}"]`);
      if (clearBtn) {
        clearBtn.hidden = !selectedStars[revKey];
      }
    };

    panel.querySelectorAll("[data-add-star-val]").forEach((btn) => {
      const revKey = btn.dataset.addStarRev;
      const val = Number(btn.dataset.addStarVal);
      btn.addEventListener("mouseenter", () => syncAddStarsUI(revKey, val));
      btn.addEventListener("click", () => {
        selectedStars[revKey] = selectedStars[revKey] === val ? null : val;
        syncAddStarsUI(revKey);
      });
    });

    panel.querySelectorAll("[data-add-star-row]").forEach((row) => {
      const revKey = row.dataset.addStarRow;
      row.addEventListener("mouseleave", () => syncAddStarsUI(revKey));
    });

    panel.querySelectorAll("[data-add-star-clear]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const revKey = btn.dataset.addStarClear;
        selectedStars[revKey] = null;
        syncAddStarsUI(revKey);
      });
    });

    const typeSel = panel.querySelector("#add-type");
    const seasonsWrap = panel.querySelector("#add-seasons-field");
    const episodesWrap = panel.querySelector("#add-episodes-field");
    const syncTypeFields = () => {
      const isTv = typeSel.value === "tv";
      seasonsWrap.hidden = !isTv;
      episodesWrap.hidden = !isTv;
    };
    typeSel.addEventListener("change", syncTypeFields);

    let chosenTemplate = prefill || null;
    let searchTimer = null;
    let dropdownItems = [];
    let activeIndex = -1;

    const titleInput = panel.querySelector("#add-title");
    const dropdownEl = panel.querySelector("#title-typeahead-dropdown");

    const setStatus = (text, kind = "") => {
      const statusEl = panel.querySelector("#tmdb-status");
      if (!statusEl) return;
      if (!text) {
        statusEl.hidden = true;
        statusEl.textContent = "";
        return;
      }
      statusEl.hidden = false;
      statusEl.className = "tmdb-status" + (kind ? " tmdb-status--" + kind : "");
      statusEl.textContent = text;
    };

    const hideDropdown = () => {
      if (dropdownEl) {
        dropdownEl.hidden = true;
        dropdownEl.innerHTML = "";
      }
      dropdownItems = [];
      activeIndex = -1;
    };

    const applyAutoFill = (item) => {
      chosenTemplate = item;
      panel.querySelector("#add-title").value = item.title || "";
      panel.querySelector("#add-type").value = item.type || "movie";
      syncTypeFields();
      panel.querySelector("#add-language").value = item.language || "English";
      panel.querySelector("#add-year").value = item.releaseYear || "";
      panel.querySelector("#add-runtime").value = item.runtimeMinutes || "";
      if (item.seasons) panel.querySelector("#add-seasons").value = item.seasons;
      if (item.episodes) panel.querySelector("#add-episodes").value = item.episodes;
      panel.querySelector("#add-director").value = item.director || "";
      panel.querySelector("#add-genres").value = (item.genres || []).join(", ");
      panel.querySelector("#add-cast").value = (item.cast || []).join(", ");
      panel.querySelector("#add-synopsis").value = item.synopsis || "";
      if (isEdit) {
        if (item.budget != null) panel.querySelector("#add-budget").value = item.budget;
        if (item.revenue != null) panel.querySelector("#add-revenue").value = item.revenue;
        if (item.externalRatings?.imdb != null) {
          panel.querySelector("#add-imdb").value = item.externalRatings.imdb;
        }
        if (item.externalRatings?.tmdb != null) {
          panel.querySelector("#add-tmdb-rating").value = item.externalRatings.tmdb;
        }
      }
    };

    const selectDropdownItem = async (item) => {
      if (!item) return;
      hideDropdown();
      if (item._source === "live") {
        setStatus(`Fetching full details for "${item.title}"...`);
        try {
          const details = await MV.api.fetchTmdbDetails(
            item.tmdbId,
            item.type,
            MV.store.state.apiKeys
          );
          applyAutoFill(details);
          setStatus(
            `Auto-filled "${details.title}" (${details.language || "English"}) from TMDB${
              details.externalRatings?.imdb ? " + IMDb " + details.externalRatings.imdb : ""
            }.`,
            "ok"
          );
        } catch (err) {
          setStatus(err.message || "Could not load full details from TMDB.", "error");
        }
      } else {
        applyAutoFill(item);
        setStatus(
          `Auto-filled "${item.title}" (${item.language || "English"}).`,
          "ok"
        );
      }
    };

    const renderDropdown = (items) => {
      if (!dropdownEl) return;
      dropdownItems = items;
      activeIndex = -1;
      if (!items.length) {
        hideDropdown();
        return;
      }

      dropdownEl.innerHTML = items
        .map((item, idx) => {
          const lang = item.language || "English";
          const rating =
            item.voteAverage ||
            item.externalRatings?.imdb ||
            item.externalRatings?.tmdb ||
            null;
          const thumbHtml = item.posterThumbUrl
            ? `<img class="tmdb-thumb" src="${esc(item.posterThumbUrl)}" alt="" />`
            : `<span class="tmdb-thumb-empty">${item.type === "tv" ? "TV" : "FILM"}</span>`;
          return `
            <button type="button" class="typeahead-option" role="option" data-ta-idx="${idx}">
              ${thumbHtml}
              <span class="tmdb-result-info">
                <span class="tmdb-result-title">${esc(item.title)} ${
                  item.releaseYear
                    ? `<span style="color:var(--text-muted);font-weight:400">(${esc(item.releaseYear)})</span>`
                    : ""
                }</span>
                <span class="tmdb-result-sub">${item.type === "tv" ? "TV Series" : "Movie"}${
                  item.director ? " \u00B7 " + esc(item.director) : ""
                }${rating ? " \u00B7 " + Number(rating).toFixed(1) : ""}</span>
              </span>
              <span class="typeahead-lang-badge">${esc(lang)}</span>
            </button>
          `;
        })
        .join("");

      dropdownEl.hidden = false;

      dropdownEl.querySelectorAll("[data-ta-idx]").forEach((btn) => {
        // Use mousedown + preventDefault so input blur doesn't swallow the click
        btn.addEventListener("mousedown", (e) => {
          e.preventDefault();
          const chosen = dropdownItems[Number(btn.dataset.taIdx)];
          selectDropdownItem(chosen);
        });
      });
    };

    const updateActiveOption = () => {
      if (!dropdownEl) return;
      dropdownEl.querySelectorAll("[data-ta-idx]").forEach((btn, idx) => {
        btn.classList.toggle("is-active", idx === activeIndex);
        if (idx === activeIndex && typeof btn.scrollIntoView === "function") {
          btn.scrollIntoView({ block: "nearest" });
        }
      });
    };

    const runTypeaheadSearch = async (query) => {
      const q = String(query || "").trim();
      if (q.length < 2) {
        hideDropdown();
        setStatus("");
        return;
      }

      const offlineMatches = MV.store
        .searchOfflineCatalog(q)
        .map((m) => ({ ...m, _source: "offline" }));

      if (!hasTmdb) {
        if (offlineMatches.length) {
          renderDropdown(offlineMatches);
          setStatus(`Showing ${offlineMatches.length} offline suggestion${offlineMatches.length > 1 ? "s" : ""}. Use \u2191/\u2193 + Enter or click to autofill.`);
        } else {
          hideDropdown();
          setStatus("No offline catalog match — fill manually or add a free TMDB key in Settings.");
        }
        return;
      }

      // Show instant offline matches while querying TMDB
      if (offlineMatches.length) {
        renderDropdown(offlineMatches);
      }
      setStatus("Searching TMDB...");

      try {
        const liveResults = await MV.api.searchTmdb(q, MV.store.state.apiKeys);
        if (titleInput.value.trim() !== q) return; // stale response guard
        const liveMapped = liveResults.map((r) => ({ ...r, _source: "live" }));
        const liveTitles = new Set(liveMapped.map((r) => r.title.toLowerCase()));
        const extras = offlineMatches
          .filter((o) => !liveTitles.has(o.title.toLowerCase()))
          .slice(0, 2);
        const combined = [...liveMapped, ...extras].slice(0, 8);
        if (combined.length) {
          renderDropdown(combined);
          setStatus(`Found ${liveMapped.length} TMDB match${liveMapped.length !== 1 ? "es" : ""}. Click or press Enter to auto-fill.`);
        } else {
          hideDropdown();
          setStatus("No TMDB matches — enter details manually below.");
        }
      } catch (err) {
        if (offlineMatches.length) {
          renderDropdown(offlineMatches);
          setStatus(`${err.message || "Offline"} — showing curated offline suggestions.`, "warn");
        } else {
          hideDropdown();
          setStatus(`${err.message || "Offline"} — you can still enter details manually.`, "warn");
        }
      }
    };

    panel.querySelector("#btn-open-tmdb-settings")?.addEventListener("click", () => {
      close();
      openSettingsModal();
    });

    if (titleInput) {
      titleInput.addEventListener("input", () => {
        const q = titleInput.value.trim();
        if (searchTimer) clearTimeout(searchTimer);
        if (q.length < 2) {
          hideDropdown();
          setStatus("");
          return;
        }
        if (hasTmdb) {
          searchTimer = setTimeout(() => runTypeaheadSearch(q), 260);
        } else {
          runTypeaheadSearch(q);
        }
      });

      titleInput.addEventListener("keydown", (e) => {
        if (!dropdownEl || dropdownEl.hidden || !dropdownItems.length) return;
        if (e.key === "ArrowDown") {
          e.preventDefault();
          activeIndex = (activeIndex + 1) % dropdownItems.length;
          updateActiveOption();
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          activeIndex = (activeIndex - 1 + dropdownItems.length) % dropdownItems.length;
          updateActiveOption();
        } else if (e.key === "Enter" && activeIndex >= 0) {
          e.preventDefault();
          selectDropdownItem(dropdownItems[activeIndex]);
        } else if (e.key === "Escape") {
          e.stopPropagation();
          hideDropdown();
        }
      });

      titleInput.addEventListener("blur", () => {
        setTimeout(hideDropdown, 120);
      });
    }

    panel.querySelector("#btn-tmdb-search-current")?.addEventListener("click", () => {
      if (existing?.title && titleInput) {
        titleInput.value = existing.title;
        titleInput.focus();
        runTypeaheadSearch(existing.title);
      }
    });

    // Submit form
    panel.querySelector("#add-entry-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const title = panel.querySelector("#add-title").value.trim();
      if (!title) return;

      const splitCsv = (str) =>
        str
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);

      if (isEdit) {
        const patch = {
          title,
          type: panel.querySelector("#add-type").value,
          language: panel.querySelector("#add-language").value.trim() || "English",
          status: panel.querySelector("#add-status").value,
          releaseYear: panel.querySelector("#add-year").value,
          runtimeMinutes: panel.querySelector("#add-runtime").value,
          seasons: panel.querySelector("#add-seasons").value,
          episodes: panel.querySelector("#add-episodes").value,
          director: panel.querySelector("#add-director").value.trim(),
          genres: splitCsv(panel.querySelector("#add-genres").value),
          cast: splitCsv(panel.querySelector("#add-cast").value),
          budget: panel.querySelector("#add-budget").value,
          revenue: panel.querySelector("#add-revenue").value,
          externalRatings: {
            imdb: panel.querySelector("#add-imdb").value,
            tmdb: panel.querySelector("#add-tmdb-rating").value,
          },
          synopsis: panel.querySelector("#add-synopsis").value.trim(),
        };
        if (chosenTemplate?.posterUrl) patch.posterUrl = chosenTemplate.posterUrl;
        if (chosenTemplate?.backdropUrl) patch.backdropUrl = chosenTemplate.backdropUrl;
        if (chosenTemplate?.externalIds) patch.externalIds = chosenTemplate.externalIds;
        await MV.store.updateEntry(existing.id, patch);
        close();
        MV.toast(`Saved changes to "${title}".`);
        return;
      }

      const created = MV.store.addEntry({
        title,
        type: panel.querySelector("#add-type").value,
        language: panel.querySelector("#add-language").value.trim() || "English",
        status: panel.querySelector("#add-status").value,
        releaseYear: panel.querySelector("#add-year").value,
        runtimeMinutes: panel.querySelector("#add-runtime").value,
        seasons: panel.querySelector("#add-seasons").value,
        episodes: panel.querySelector("#add-episodes").value || chosenTemplate?.episodes || null,
        director: panel.querySelector("#add-director").value.trim(),
        genres: splitCsv(panel.querySelector("#add-genres").value),
        cast: splitCsv(panel.querySelector("#add-cast").value),
        synopsis: panel.querySelector("#add-synopsis").value.trim(),
        budget: chosenTemplate?.budget || null,
        revenue: chosenTemplate?.revenue || null,
        posterUrl: chosenTemplate?.posterUrl || null,
        backdropUrl: chosenTemplate?.backdropUrl || null,
        externalIds: chosenTemplate?.externalIds || null,
        externalRatings: chosenTemplate?.externalRatings || { tmdb: null, imdb: null },
        palette: chosenTemplate?.palette,
        motif: chosenTemplate?.motif,
        meColorId: selectedColors.me || null,
        meStars: selectedStars.me || null,
        meNotes: panel.querySelector("#add-me-notes")?.value.trim() || "",
        partnerColorId: selectedColors.partner || null,
        partnerStars: selectedStars.partner || null,
        partnerNotes: panel.querySelector("#add-partner-notes")?.value.trim() || "",
        meDateWatched:
          panel.querySelector("#add-status").value === "watched"
            ? new Date().toISOString().slice(0, 10)
            : "",
        partnerDateWatched: selectedColors.partner
          ? new Date().toISOString().slice(0, 10)
          : "",
      });

      close();
      MV.toast(`Added "${created.title}" to your vault.`);
      MV.store.openDetail(created.id);
    });
  }

  MV.uiSettings = {
    openSettingsModal,
    openEntryModal,
    openAddModal: (prefill = null) => openEntryModal(null, prefill),
    openEditModal: (id) => openEntryModal(id, null),
  };
})(window);
