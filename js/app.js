/* ==========================================================================
   Movie & TV Vault — Main App Controller & Event Wiring
   ========================================================================== */

(function (global) {
  const MV = (global.MovieVault = global.MovieVault || {});

  MV.toast = function toast(message) {
    const shelf = document.getElementById("toast-shelf");
    if (!shelf) return;
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = message;
    shelf.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, 2800);
  };

  function syncBanner() {
    const banner = document.getElementById("profile-banner");
    if (!banner) return;
    banner.hidden = MV.store.state.bannerDismissed;
    const meInp = document.getElementById("quick-name-me");
    const pInp = document.getElementById("quick-name-partner");
    if (meInp && document.activeElement !== meInp) {
      meInp.value = MV.store.state.reviewers.me.name;
    }
    if (pInp && document.activeElement !== pInp) {
      pInp.value = MV.store.state.reviewers.partner.name;
    }
  }

  function syncVaultStatusPill(sync) {
    const pill = document.getElementById("btn-vault-status");
    const textEl = document.getElementById("vault-status-text");
    if (!pill || !textEl) return;

    const cloud = MV.cloudSync?.state;
    pill.className = "btn btn-sm vault-status-pill";
    if (cloud && cloud.status !== "signed-out") {
      if (cloud.status === "syncing") {
        pill.classList.add("vault-status-pill--connected");
        textEl.textContent = "Syncing...";
        pill.title = "Syncing with Supabase cloud";
      } else if (cloud.status === "error") {
        pill.classList.add("vault-status-pill--error");
        textEl.textContent = "Cloud Error";
        pill.title = cloud.lastError || "Cloud sync error — click to open Settings";
      } else if (cloud.pendingPush) {
        pill.classList.add("vault-status-pill--warn");
        textEl.textContent = "Cloud Saving...";
        pill.title = "Uploading recent edits to Supabase";
      } else {
        pill.classList.add("vault-status-pill--connected");
        textEl.textContent = "Cloud Synced";
        pill.title = cloud.email
          ? `Synced across devices as ${cloud.email}`
          : "Synced across devices with Supabase";
      }
      return;
    }

    if (!sync) return;
    if (sync.status === "connected") {
      pill.classList.add("vault-status-pill--connected");
      textEl.textContent = `Synced: ${sync.fileName || "vault.json"}`;
      pill.title = "Auto-saving every change to your disk file";
    } else if (sync.status === "saving") {
      pill.classList.add("vault-status-pill--connected");
      textEl.textContent = "Saving...";
    } else if (sync.status === "needs-permission") {
      pill.classList.add("vault-status-pill--needs-permission");
      textEl.textContent = `Reconnect ${sync.fileName || "File"}`;
      pill.title = "Click to restore auto-save permission";
    } else if (sync.status === "error") {
      pill.classList.add("vault-status-pill--error");
      textEl.textContent = "Sync Error";
    } else if (sync.unsavedCount > 0) {
      pill.classList.add("vault-status-pill--warn");
      textEl.textContent = `Backup (${sync.unsavedCount})`;
      pill.title = "Changes made since last disk backup — click to open Backup settings";
    } else {
      textEl.textContent = sync.supported ? "Link Disk File" : "Backup Safe";
      pill.title = "Manage disk auto-save & JSON backups";
    }
  }

  function renderAll(state, reason) {
    if (MV.uiTemplates) {
      MV.uiTemplates.applyTemplate(state.template);
      if (MV.uiTemplates.applyLogo) {
        MV.uiTemplates.applyLogo(state.logo);
      }
    }
    // View visibility
    const libView = document.getElementById("view-library");
    const favoritesView = document.getElementById("view-favorites");
    const discoverView = document.getElementById("view-discover");
    const statsView = document.getElementById("view-stats");
    libView.hidden = state.view !== "library";
    if (favoritesView) favoritesView.hidden = state.view !== "favorites";
    if (discoverView) discoverView.hidden = state.view !== "discover";
    statsView.hidden = state.view !== "stats";

    document.querySelectorAll(".nav-tab, .mobile-tabbar-btn[data-view]").forEach((tab) => {
      tab.classList.toggle("is-active", tab.dataset.view === state.view);
    });

    // Keep mobile search bar open whenever a search query is active
    const topbarEl = document.querySelector(".topbar");
    const mobileSearchBtn = document.getElementById("btn-mobile-search-toggle");
    if (topbarEl && state.search && state.search.trim()) {
      topbarEl.classList.add("is-search-open");
      if (mobileSearchBtn) mobileSearchBtn.setAttribute("aria-expanded", "true");
    }

    // Search clear button visibility & sort dropdown sync
    const clearBtn = document.getElementById("search-clear");
    if (clearBtn) clearBtn.hidden = !state.search;

    const sortEl = document.getElementById("sort-by");
    if (sortEl && sortEl.value !== state.sortBy) {
      sortEl.value = state.sortBy;
    }

    syncBanner();

    if (state.view === "library") {
      MV.uiLibrary.render();
    } else if (state.view === "favorites") {
      if (MV.uiFavorites) MV.uiFavorites.render();
    } else if (state.view === "discover") {
      if (MV.uiDiscover) MV.uiDiscover.render();
    } else {
      MV.uiStats.render();
    }

    if (reason === "memories") {
      MV.uiDetail.renderMemoriesOnly?.();
    } else if (
      reason === "detail" ||
      reason === "entry" ||
      reason === "reviewers" ||
      reason === "colorScale" ||
      reason === "favorites"
    ) {
      MV.uiDetail.render();
    }
    if (reason === "lightbox" || reason === "entry") {
      MV.uiDetail.renderLightbox();
    }
  }

  async function init() {
    MV.store.subscribe(renderAll);

    // Nav view tabs (desktop topbar + mobile bottom tab bar)
    document.querySelectorAll(".nav-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        MV.store.setView(tab.dataset.view);
      });
    });

    document.querySelectorAll(".mobile-tabbar-btn[data-view]").forEach((tab) => {
      tab.addEventListener("click", () => {
        MV.store.setView(tab.dataset.view);
        if (typeof window.scrollTo === "function") {
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
      });
    });

    document.getElementById("btn-mobile-add")?.addEventListener("click", () => {
      MV.uiSettings.openAddModal();
    });

    // Mobile expandable search toggle
    const mobileSearchBtn = document.getElementById("btn-mobile-search-toggle");
    mobileSearchBtn?.addEventListener("click", () => {
      const topbarEl = document.querySelector(".topbar");
      if (!topbarEl) return;
      const isOpen = topbarEl.classList.toggle("is-search-open");
      mobileSearchBtn.setAttribute("aria-expanded", String(isOpen));
      if (isOpen) {
        const sInp = document.getElementById("global-search");
        if (sInp) sInp.focus();
      }
    });

    // Mobile collapsible filters drawer
    const mobileFiltersBtn = document.getElementById("btn-mobile-filters");
    mobileFiltersBtn?.addEventListener("click", () => {
      const toolbarEl = document.querySelector("#view-library .toolbar");
      if (!toolbarEl) return;
      const isOpen = toolbarEl.classList.toggle("is-filters-open");
      mobileFiltersBtn.setAttribute("aria-expanded", String(isOpen));
    });

    document.getElementById("btn-mobile-tonight")?.addEventListener("click", () => {
      MV.uiPicker.openPickerModal();
    });

    document.getElementById("btn-mobile-theme-logo")?.addEventListener("click", () => {
      MV.uiTemplates.openTemplatesModal();
    });

    // Lock background body scroll while any modal or lightbox is open
    const syncModalBodyLock = () => {
      const overlays = document.querySelectorAll(".modal-backdrop, .lightbox-backdrop");
      let anyOpen = false;
      overlays.forEach((el) => {
        if (!el.hidden) anyOpen = true;
      });
      document.body.classList.toggle("is-modal-open", anyOpen);
    };
    syncModalBodyLock();
    if (typeof MutationObserver !== "undefined") {
      const modalObserver = new MutationObserver(syncModalBodyLock);
      document.querySelectorAll(".modal-backdrop, .lightbox-backdrop").forEach((el) => {
        modalObserver.observe(el, { attributes: true, attributeFilter: ["hidden"] });
      });
    }

    document.getElementById("brand-home")?.addEventListener("click", (e) => {
      e.preventDefault();
      MV.store.setView("library");
    });

    // Global Search
    const searchInput = document.getElementById("global-search");
    searchInput?.addEventListener("input", (e) => {
      if (MV.store.state.view !== "library") MV.store.setView("library");
      MV.store.setSearch(e.target.value);
    });

    document.getElementById("search-clear")?.addEventListener("click", () => {
      searchInput.value = "";
      MV.store.setSearch("");
      searchInput.focus();
    });

    // Quick Display Name Bar
    document.getElementById("profile-inline-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const me = document.getElementById("quick-name-me").value;
      const partner = document.getElementById("quick-name-partner").value;
      MV.store.updateReviewerNames(me, partner);
      MV.toast(
        `Display names set: ${MV.store.state.reviewers.me.name} & ${MV.store.state.reviewers.partner.name}`
      );
    });

    document.getElementById("btn-dismiss-banner")?.addEventListener("click", () => {
      MV.store.dismissBanner();
    });

    // Topbar actions
    document.getElementById("btn-vault-status")?.addEventListener("click", async () => {
      const sync = MV.vaultSync?.state;
      if (sync?.status === "needs-permission") {
        const ok = await MV.vaultSync.reconnectSavedHandle();
        if (ok) {
          MV.toast(`Reconnected "${sync.fileName}".`);
          return;
        }
      }
      MV.uiSettings.openSettingsModal();
      setTimeout(() => {
        document.getElementById("settings-cloud-section")?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 60);
    });
    document.getElementById("btn-open-templates")?.addEventListener("click", () => {
      MV.uiTemplates.openTemplatesModal();
    });
    document.getElementById("btn-open-picker")?.addEventListener("click", () => {
      MV.uiPicker.openPickerModal();
    });
    document.getElementById("btn-fetch-all-posters")?.addEventListener("click", () => {
      MV.uiImporter.openEnrichModal();
    });
    document.getElementById("btn-open-add")?.addEventListener("click", () => {
      MV.uiSettings.openAddModal();
    });
    document.getElementById("btn-open-settings")?.addEventListener("click", () => {
      MV.uiSettings.openSettingsModal();
    });

    // Reviewer Lens Toggle (Side-by-Side / Me / Partner)
    document.getElementById("lens-toggle")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-lens]");
      if (!btn) return;
      MV.store.setLens(btn.dataset.lens);
    });

    // Layout Toggle (Posters / Table)
    document.getElementById("layout-toggle")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-layout]");
      if (!btn) return;
      MV.store.setLayout(btn.dataset.layout);
    });

    // Dropdown filters & Sort
    document.getElementById("filter-type")?.addEventListener("change", (e) => {
      MV.store.setFilter("type", e.target.value);
    });
    document.getElementById("filter-status")?.addEventListener("change", (e) => {
      MV.store.setFilter("status", e.target.value);
    });
    document.getElementById("filter-genre")?.addEventListener("change", (e) => {
      MV.store.setFilter("genre", e.target.value);
    });
    document.getElementById("filter-language")?.addEventListener("change", (e) => {
      MV.store.setFilter("language", e.target.value);
    });
    document.getElementById("filter-memories")?.addEventListener("click", () => {
      MV.store.setFilter("memoriesOnly", !MV.store.state.filters.memoriesOnly);
    });
    document.getElementById("sort-by")?.addEventListener("change", (e) => {
      MV.store.setSortBy(e.target.value);
    });

    const resetAllFilters = () => {
      searchInput.value = "";
      document.getElementById("filter-type").value = "all";
      document.getElementById("filter-status").value = "all";
      document.getElementById("filter-genre").value = "all";
      const langEl = document.getElementById("filter-language");
      if (langEl) langEl.value = "all";
      MV.store.resetFilters();
    };
    document.getElementById("btn-reset-filters")?.addEventListener("click", resetAllFilters);
    document.getElementById("library-empty")?.addEventListener("click", (e) => {
      if (e.target.closest("#btn-empty-reset")) {
        resetAllFilters();
      } else if (e.target.closest("#btn-empty-import-sheet")) {
        MV.uiImporter.openSheetImportModal();
      } else if (e.target.closest("#btn-empty-add-title")) {
        MV.uiSettings.openAddModal();
      }
    });

    // Interactive Color Legend Filter Bar
    document.getElementById("color-legend-bar")?.addEventListener("click", (e) => {
      const chip = e.target.closest("[data-color-filter]");
      if (!chip) return;
      const targetColor = chip.dataset.colorFilter;
      const next =
        MV.store.state.filters.colorId === targetColor && targetColor !== "all"
          ? "all"
          : targetColor;
      MV.store.setFilter("colorId", next);
    });

    // Open Detail Modal on Poster Card or Table Row click / Enter
    const openFromTarget = (target) => {
      const el = target.closest("[data-entry-id]");
      if (!el) return;
      MV.store.openDetail(el.dataset.entryId);
    };

    document.getElementById("poster-grid")?.addEventListener("click", (e) => openFromTarget(e.target));
    document.getElementById("table-container")?.addEventListener("click", (e) => openFromTarget(e.target));

    [document.getElementById("poster-grid"), document.getElementById("table-container")].forEach(
      (container) => {
        container?.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            const el = e.target.closest("[data-entry-id]");
            if (el) {
              e.preventDefault();
              MV.store.openDetail(el.dataset.entryId);
            }
          }
        });
      }
    );

    // Backdrop clicks close modals
    document.getElementById("detail-modal")?.addEventListener("click", (e) => {
      if (e.target.id === "detail-modal") MV.store.closeDetail();
    });
    document.getElementById("add-modal")?.addEventListener("click", (e) => {
      if (e.target.id === "add-modal") e.target.hidden = true;
    });
    document.getElementById("settings-modal")?.addEventListener("click", (e) => {
      if (e.target.id === "settings-modal") e.target.hidden = true;
    });
    document.getElementById("picker-modal")?.addEventListener("click", (e) => {
      if (e.target.id === "picker-modal") e.target.hidden = true;
    });
    document.getElementById("templates-modal")?.addEventListener("click", (e) => {
      if (e.target.id === "templates-modal") e.target.hidden = true;
    });
    document.getElementById("preview-modal")?.addEventListener("click", (e) => {
      if (e.target.id === "preview-modal") e.target.hidden = true;
    });
    document.getElementById("import-sheet-modal")?.addEventListener("click", (e) => {
      if (e.target.id === "import-sheet-modal") e.target.hidden = true;
    });
    document.getElementById("enrich-modal")?.addEventListener("click", (e) => {
      if (e.target.id === "enrich-modal") e.target.hidden = true;
    });

    // Lightbox Controls
    document.getElementById("lightbox-close")?.addEventListener("click", () => {
      MV.store.closeLightbox();
    });
    document.getElementById("lightbox")?.addEventListener("click", (e) => {
      if (e.target.id === "lightbox") MV.store.closeLightbox();
    });
    document.getElementById("lightbox-prev")?.addEventListener("click", () => {
      const { entryId, index } = MV.store.state.lightbox;
      if (entryId) MV.store.openLightbox(entryId, index - 1);
    });
    document.getElementById("lightbox-next")?.addEventListener("click", () => {
      const { entryId, index } = MV.store.state.lightbox;
      if (entryId) MV.store.openLightbox(entryId, index + 1);
    });

    // Keyboard shortcuts
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (!document.getElementById("lightbox").hidden) {
          MV.store.closeLightbox();
        } else if (!document.getElementById("enrich-modal").hidden) {
          document.getElementById("enrich-modal").hidden = true;
        } else if (!document.getElementById("import-sheet-modal").hidden) {
          document.getElementById("import-sheet-modal").hidden = true;
        } else if (!document.getElementById("preview-modal").hidden) {
          document.getElementById("preview-modal").hidden = true;
        } else if (!document.getElementById("templates-modal").hidden) {
          document.getElementById("templates-modal").hidden = true;
        } else if (!document.getElementById("picker-modal").hidden) {
          document.getElementById("picker-modal").hidden = true;
        } else if (!document.getElementById("settings-modal").hidden) {
          document.getElementById("settings-modal").hidden = true;
        } else if (!document.getElementById("add-modal").hidden) {
          document.getElementById("add-modal").hidden = true;
        } else if (MV.store.state.activeDetailId) {
          MV.store.closeDetail();
        }
      } else if (!document.getElementById("lightbox").hidden) {
        const { entryId, index } = MV.store.state.lightbox;
        if (e.key === "ArrowLeft" && entryId) MV.store.openLightbox(entryId, index - 1);
        if (e.key === "ArrowRight" && entryId) MV.store.openLightbox(entryId, index + 1);
      }
    });

    // Initialize IndexedDB persistence (empty vault on fresh run; cleans untouched demo titles once)
    await MV.store.init();
    window.addEventListener("pagehide", () => MV.store.flushPendingSaves?.());
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") MV.store.flushPendingSaves?.();
    });
    if (MV.store.state.demoRemovedCount > 0) {
      const n = MV.store.state.demoRemovedCount;
      MV.toast(
        `Removed ${n} sample demo title${n === 1 ? "" : "s"} — only your own list remains.`
      );
    }
    if (MV.vaultSync) {
      MV.vaultSync.subscribe(syncVaultStatusPill);
      await MV.vaultSync.init();
      syncVaultStatusPill(MV.vaultSync.state);
    }
    if (MV.cloudSync) {
      MV.cloudSync.subscribe(() => syncVaultStatusPill(MV.vaultSync?.state));
      await MV.cloudSync.init();
      syncVaultStatusPill(MV.vaultSync?.state);
      if (MV.store.state.columnsMigratedCount > 0) {
        MV.cloudSync.schedulePush(1000);
      }
    }
    if (MV.store.state.storageMode === "memory") {
      MV.toast("IndexedDB unavailable — running in temporary memory mode.");
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})(window);
