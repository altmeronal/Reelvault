/* ==========================================================================
   Movie & TV Vault — Visual Templates Showcase & Live Switcher
   ========================================================================== */

(function (global) {
  const MV = (global.MovieVault = global.MovieVault || {});

  const TEMPLATES = [
    {
      id: "obsidian",
      name: "Obsidian Cinema",
      badge: "Default Dark",
      description:
        "Deep charcoal Letterboxd/Plex aesthetic with warm gold accents and balanced poster cards.",
      swatches: ["#0b0e14", "#121722", "#e5b84b"],
    },
    {
      id: "editorial",
      name: "Criterion Editorial",
      badge: "Light Gallery",
      description:
        "Warm cream paper, gallery-matted white poster frames, crisp serif titles below the art, and terracotta accents.",
      swatches: ["#f5f1e8", "#ffffff", "#b4432c"],
    },
    {
      id: "oled",
      name: "Midnight OLED",
      badge: "Pure Black",
      description:
        "Borderless full-bleed rounded poster cards on true black with electric cyan hover glow.",
      swatches: ["#050507", "#0b0c10", "#5ce1e6"],
    },
    {
      id: "ledger",
      name: "Archival Index Cards",
      badge: "Horizontal Layout",
      description:
        "Two-column horizontal index cards featuring poster, title, dual color ratings, AND a 2-line review quote right on the grid.",
      swatches: ["#12100e", "#1a1714", "#d8a648"],
    },
  ];

  function esc(str) {
    return MV.uiLibrary.esc(str);
  }

  const LOGOS = [
    {
      id: "tier-trio",
      name: "Tier Trio",
      badge: "Flagship",
      description:
        "Letterboxd-style overlapping circles in your Purple, Sky Blue & Green tiers with a crisp negative-space play cutout.",
    },
    {
      id: "minimal-projector",
      name: "Projector",
      badge: "Minimal 2D",
      description:
        "Twin hollow reels, slim horizontal body, and a flat muted-gold beam wedge.",
    },
    {
      id: "rv-beam",
      name: "RV Beam",
      badge: "Swiss Mono",
      description:
        "Crisp flat geometric R meeting a flat gold beam-wedge V.",
    },
    {
      id: "criterion-rv",
      name: "Editorial RV",
      badge: "Serif Mark",
      description:
        "Clean serif RV monogram framed by thin muted-gold corner brackets.",
    },
  ];

  function getLogoInnerMarkup(logoId) {
    const base =
      '<rect x="1" y="1" width="62" height="62" rx="14" fill="#0d1118" stroke="rgba(255,255,255,0.1)" stroke-width="1.5" />';

    if (logoId === "minimal-projector") {
      return `
        ${base}
        <circle cx="19.5" cy="23.5" r="5.5" fill="none" stroke="#f1f5f9" stroke-width="2.5" />
        <circle cx="31.5" cy="23.5" r="4.5" fill="none" stroke="#f1f5f9" stroke-width="2.5" />
        <rect x="13" y="31.5" width="24" height="14.5" rx="3.2" fill="#f1f5f9" />
        <rect x="37" y="35.2" width="3" height="7" rx="0.8" fill="#f1f5f9" />
        <polygon points="40,35.2 53,28.5 53,48.8 40,42.2" fill="#e5b84b" />
      `;
    }

    if (logoId === "rv-beam") {
      return `
        ${base}
        <path d="M13 46V18h11.5c5.8 0 9.5 3.3 9.5 8.6 0 4.2-2.4 7.1-6.3 8.1L34.5 46h-6.6l-6.1-10.3h-3.1V46H13zm5.7-15.4h5.3c2.8 0 4.3-1.4 4.3-3.9 0-2.5-1.5-3.8-4.3-3.8h-5.3v7.7z" fill="#f1f5f9" />
        <polygon points="34.5,46 43.8,18 52.2,18 39.2,46" fill="#e5b84b" />
      `;
    }

    if (logoId === "criterion-rv") {
      return `
        ${base}
        <path d="M12 20v-6h6M46 14h6v6M52 44v6h-6M18 50h-6v-6" fill="none" stroke="#e5b84b" stroke-width="2" stroke-linecap="square" />
        <text x="32" y="40" text-anchor="middle" fill="#f1f5f9" font-family="Georgia, Cambria, Times New Roman, serif" font-size="25" font-weight="400" letter-spacing="-1">RV</text>
      `;
    }

    // Default flagship: tier-trio (Letterboxd vibe)
    return `
      ${base}
      <circle cx="19.5" cy="32" r="10.2" fill="#68349A" />
      <circle cx="44.5" cy="32" r="10.2" fill="#4FAD5B" />
      <circle cx="32" cy="32" r="10.8" fill="#4FADEA" />
      <polygon points="29.4,27 37.4,32 29.4,37" fill="#0d1118" />
    `;
  }

  function renderLogoSvg(logoId = "tier-trio", { size = 38 } = {}) {
    const valid = LOGOS.some((l) => l.id === logoId) ? logoId : "tier-trio";
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="${size}" height="${size}" role="img" aria-label="ReelVault logo">${getLogoInnerMarkup(
      valid
    )}</svg>`;
  }

  function buildLockupSvg(logoId = "tier-trio") {
    const valid = LOGOS.some((l) => l.id === logoId) ? logoId : "tier-trio";
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 64" width="280" height="64" role="img" aria-label="ReelVault — Movie &amp; TV Vault">
  <g transform="translate(6,6)">
    <svg width="52" height="52" viewBox="0 0 64 64">${getLogoInnerMarkup(valid)}</svg>
  </g>
  <text x="72" y="34" font-family="-apple-system, BlinkMacSystemFont, Inter, Segoe UI, Roboto, sans-serif" font-size="27" font-weight="800" letter-spacing="-0.6">
    <tspan fill="#f1f5f9">Reel</tspan><tspan fill="#cbd5e1">Vault</tspan>
  </text>
  <text x="73" y="49" font-family="-apple-system, BlinkMacSystemFont, Inter, Segoe UI, Roboto, sans-serif" font-size="9.5" font-weight="600" letter-spacing="1.6" fill="#8b98ae">MOVIE &amp; TV VAULT</text>
</svg>`;
  }

  let lastAppliedLogo = null;

  function renderLogoPngDataUrl(logoId, size = 64) {
    if (!global.document || typeof global.document.createElement !== "function") return "";
    const canvas = global.document.createElement("canvas");
    if (!canvas || typeof canvas.getContext !== "function") return "";
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return "";

    const s = size / 64;
    ctx.scale(s, s);

    const drawRoundRect = (x, y, w, h, r) => {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    };

    drawRoundRect(1, 1, 62, 62, 14);
    ctx.fillStyle = "#0d1118";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    if (logoId === "minimal-projector") {
      ctx.strokeStyle = "#f1f5f9";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(19.5, 23.5, 5.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(31.5, 23.5, 4.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "#f1f5f9";
      drawRoundRect(13, 31.5, 24, 14.5, 3.2);
      ctx.fill();
      drawRoundRect(37, 35.2, 3, 7, 0.8);
      ctx.fill();
      ctx.fillStyle = "#e5b84b";
      ctx.beginPath();
      ctx.moveTo(40, 35.2);
      ctx.lineTo(53, 28.5);
      ctx.lineTo(53, 48.8);
      ctx.lineTo(40, 42.2);
      ctx.closePath();
      ctx.fill();
    } else if (logoId === "rv-beam") {
      ctx.fillStyle = "#f1f5f9";
      ctx.font = "800 32px -apple-system, BlinkMacSystemFont, sans-serif";
      ctx.textBaseline = "middle";
      ctx.fillText("R", 12, 33.5);
      ctx.fillStyle = "#e5b84b";
      ctx.beginPath();
      ctx.moveTo(34.5, 46);
      ctx.lineTo(43.8, 18);
      ctx.lineTo(52.2, 18);
      ctx.lineTo(39.2, 46);
      ctx.closePath();
      ctx.fill();
    } else if (logoId === "criterion-rv") {
      ctx.strokeStyle = "#e5b84b";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(12, 20); ctx.lineTo(12, 14); ctx.lineTo(18, 14);
      ctx.moveTo(46, 14); ctx.lineTo(52, 14); ctx.lineTo(52, 20);
      ctx.moveTo(52, 44); ctx.lineTo(52, 50); ctx.lineTo(46, 50);
      ctx.moveTo(18, 50); ctx.lineTo(12, 50); ctx.lineTo(12, 44);
      ctx.stroke();
      ctx.fillStyle = "#f1f5f9";
      ctx.font = "400 25px Georgia, serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("RV", 32, 33);
    } else {
      ctx.fillStyle = "#68349A";
      ctx.beginPath();
      ctx.arc(19.5, 32, 10.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#4FAD5B";
      ctx.beginPath();
      ctx.arc(44.5, 32, 10.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#4FADEA";
      ctx.beginPath();
      ctx.arc(32, 32, 10.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#0d1118";
      ctx.beginPath();
      ctx.moveTo(29.4, 27);
      ctx.lineTo(37.4, 32);
      ctx.lineTo(29.4, 37);
      ctx.closePath();
      ctx.fill();
    }

    try {
      return canvas.toDataURL("image/png");
    } catch {
      return "";
    }
  }

  function replaceLinkHref(id, href) {
    const el = global.document?.getElementById(id);
    if (!el || !href) return;
    if (el.getAttribute && el.getAttribute("href") === href) return;
    if (el.parentNode && typeof el.cloneNode === "function") {
      const next = el.cloneNode(false);
      next.href = href;
      el.parentNode.replaceChild(next, el);
    } else {
      el.href = href;
    }
  }

  function applyLogo(logoId) {
    const valid = LOGOS.some((l) => l.id === logoId) ? logoId : "tier-trio";
    const markEl = global.document?.getElementById("brand-logo-mark");
    if (markEl) {
      markEl.innerHTML = renderLogoSvg(valid, { size: 38 });
    }

    if (lastAppliedLogo !== valid) {
      lastAppliedLogo = valid;
      const svgUrl =
        "data:image/svg+xml;charset=UTF-8," +
        encodeURIComponent(renderLogoSvg(valid, { size: 64 }));
      replaceLinkHref("app-favicon", svgUrl);

      // Safari & iOS require raster PNG favicons (SVG favicons are ignored)
      if (valid === "tier-trio") {
        replaceLinkHref("app-favicon-32", "assets/favicon-32.png?v=3");
        replaceLinkHref("app-favicon-png", "assets/favicon-64.png?v=3");
        replaceLinkHref("app-apple-icon", "assets/apple-touch-icon.png?v=3");
      } else {
        const png64 = renderLogoPngDataUrl(valid, 64);
        if (png64) {
          replaceLinkHref("app-favicon-32", png64);
          replaceLinkHref("app-favicon-png", png64);
          replaceLinkHref("app-apple-icon", renderLogoPngDataUrl(valid, 180) || png64);
        }
      }
    }
    return valid;
  }

  function triggerSvgDownload(svgMarkup, filename) {
    const blob = new Blob([svgMarkup], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function applyTemplate(templateId) {
    const valid = TEMPLATES.some((t) => t.id === templateId) ? templateId : "obsidian";
    if (global.document?.documentElement) {
      global.document.documentElement.dataset.template = valid;
    }
    return valid;
  }

  function renderMockupPreview(id) {
    if (id === "obsidian") {
      return `
        <div class="template-mockup" style="background:#0b0e14">
          <div class="mock-topbar" style="background:#121722">
            <div class="mock-dots"><span class="mock-dot" style="background:#e5b84b"></span><span class="mock-dot" style="background:#334155"></span></div>
            <span class="mock-pill" style="background:#e5b84b"></span>
          </div>
          <div class="mock-grid-3">
            <div class="mock-poster" style="background:linear-gradient(160deg,#5a3819,#121722)">
              <span class="mock-line" style="background:#f1f5f9;width:82%"></span>
              <div class="mock-swatches"><span style="background:#68349A"></span><span style="background:#4FADEA"></span></div>
            </div>
            <div class="mock-poster" style="background:linear-gradient(160deg,#16383d,#121722)">
              <span class="mock-line" style="background:#f1f5f9;width:74%"></span>
              <div class="mock-swatches"><span style="background:#4FAD5B"></span><span style="background:#4FAD5B"></span></div>
            </div>
            <div class="mock-poster" style="background:linear-gradient(160deg,#4a153a,#121722)">
              <span class="mock-line" style="background:#f1f5f9;width:88%"></span>
              <div class="mock-swatches"><span style="background:#4FADEA"></span><span style="background:#68349A"></span></div>
            </div>
          </div>
        </div>
      `;
    }

    if (id === "editorial") {
      return `
        <div class="template-mockup" style="background:#f5f1e8">
          <div class="mock-topbar" style="background:#ffffff;border:1px solid rgba(23,21,19,0.12)">
            <div class="mock-dots"><span class="mock-dot" style="background:#b4432c"></span><span class="mock-dot" style="background:#c4b8a6"></span></div>
            <span class="mock-pill" style="background:#b4432c"></span>
          </div>
          <div class="mock-grid-3">
            <div style="background:#fff;border:1px solid rgba(23,21,19,0.12);border-radius:4px;padding:4px;display:flex;flex-direction:column;gap:4px">
              <div style="flex:1;border-radius:2px;background:linear-gradient(160deg,#3d2616,#19120e)"></div>
              <span class="mock-line" style="background:#171513;width:82%"></span>
              <div class="mock-swatches"><span style="background:#68349A"></span><span style="background:#4FADEA"></span></div>
            </div>
            <div style="background:#fff;border:1px solid rgba(23,21,19,0.12);border-radius:4px;padding:4px;display:flex;flex-direction:column;gap:4px">
              <div style="flex:1;border-radius:2px;background:linear-gradient(160deg,#1e3b4d,#0b1922)"></div>
              <span class="mock-line" style="background:#171513;width:70%"></span>
              <div class="mock-swatches"><span style="background:#4FAD5B"></span><span style="background:#68349A"></span></div>
            </div>
            <div style="background:#fff;border:1px solid rgba(23,21,19,0.12);border-radius:4px;padding:4px;display:flex;flex-direction:column;gap:4px">
              <div style="flex:1;border-radius:2px;background:linear-gradient(160deg,#4a1e2e,#1c0a12)"></div>
              <span class="mock-line" style="background:#171513;width:86%"></span>
              <div class="mock-swatches"><span style="background:#4FADEA"></span><span style="background:#9FCE62"></span></div>
            </div>
          </div>
        </div>
      `;
    }

    if (id === "oled") {
      return `
        <div class="template-mockup" style="background:#050507">
          <div class="mock-topbar" style="background:#0b0c10">
            <div class="mock-dots"><span class="mock-dot" style="background:#5ce1e6"></span><span class="mock-dot" style="background:#1e293b"></span></div>
            <span class="mock-pill" style="background:#5ce1e6"></span>
          </div>
          <div class="mock-grid-3">
            <div class="mock-poster" style="border-radius:10px;background:linear-gradient(160deg,#192642,#07080b);box-shadow:0 0 0 1px rgba(92,225,230,0.4)">
              <span class="mock-line" style="background:#f8fafc;width:80%"></span>
              <div class="mock-swatches"><span style="background:#68349A"></span><span style="background:#5ce1e6"></span></div>
            </div>
            <div class="mock-poster" style="border-radius:10px;background:linear-gradient(160deg,#4f1d10,#07080b)">
              <span class="mock-line" style="background:#f8fafc;width:72%"></span>
              <div class="mock-swatches"><span style="background:#4FADEA"></span><span style="background:#9FCE62"></span></div>
            </div>
            <div class="mock-poster" style="border-radius:10px;background:linear-gradient(160deg,#251b4d,#07080b)">
              <span class="mock-line" style="background:#f8fafc;width:86%"></span>
              <div class="mock-swatches"><span style="background:#4FAD5B"></span><span style="background:#4FADEA"></span></div>
            </div>
          </div>
        </div>
      `;
    }

    return `
      <div class="template-mockup" style="background:#12100e">
        <div class="mock-topbar" style="background:#1a1714">
          <div class="mock-dots"><span class="mock-dot" style="background:#d8a648"></span><span class="mock-dot" style="background:#3d352e"></span></div>
          <span class="mock-pill" style="background:#d8a648"></span>
        </div>
        <div class="mock-ledger-list">
          <div class="mock-ledger-row" style="background:#1a1714;border:1px solid rgba(255,255,255,0.08)">
            <div class="mock-ledger-thumb" style="background:linear-gradient(160deg,#5a3819,#1a1109)"></div>
            <div class="mock-ledger-body">
              <span class="mock-line" style="background:#f1f5f9;width:68%"></span>
              <span class="mock-line" style="background:#6c645a;width:92%"></span>
              <div class="mock-swatches"><span style="background:#68349A"></span><span style="background:#4FADEA"></span></div>
            </div>
          </div>
          <div class="mock-ledger-row" style="background:#1a1714;border:1px solid rgba(255,255,255,0.08)">
            <div class="mock-ledger-thumb" style="background:linear-gradient(160deg,#1e3b4d,#0a151c)"></div>
            <div class="mock-ledger-body">
              <span class="mock-line" style="background:#f1f5f9;width:60%"></span>
              <span class="mock-line" style="background:#6c645a;width:85%"></span>
              <div class="mock-swatches"><span style="background:#68349A"></span><span style="background:#68349A"></span></div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderTemplatesModal() {
    const panel = document.getElementById("templates-modal-content");
    if (!panel) return;
    const activeId = MV.store.state.template || "obsidian";
    const activeLogoId = MV.store.state.logo || "tier-trio";

    const logosHtml = LOGOS.map((l) => {
      const isActive = l.id === activeLogoId;
      return `
        <article class="logo-card${isActive ? " is-active" : ""}">
          <div class="logo-preview-stage">
            ${renderLogoSvg(l.id, { size: 56, uid: `prev-${l.id}` })}
          </div>
          <div class="logo-card-meta">
            <div class="template-card-head">
              <strong style="font-size:var(--text-sm)">${esc(l.name)}</strong>
              <span class="tag-chip">${esc(l.badge)}</span>
            </div>
            <p class="template-card-desc">${esc(l.description)}</p>
            <button
              type="button"
              class="btn btn-sm ${isActive ? "btn-primary" : ""}"
              style="margin-top:auto"
              data-apply-logo="${esc(l.id)}"
            >${isActive ? "Active" : "Use Logo"}</button>
          </div>
        </article>
      `;
    }).join("");

    const cardsHtml = TEMPLATES.map((t) => {
      const isActive = t.id === activeId;
      const swatchDots = t.swatches
        .map(
          (hx) =>
            `<span style="width:12px;height:12px;border-radius:50%;background:${hx};border:1px solid rgba(128,128,128,0.4);display:inline-block"></span>`
        )
        .join("");

      return `
        <article class="template-card${isActive ? " is-active" : ""}">
          ${renderMockupPreview(t.id)}
          <div class="template-card-meta">
            <div class="template-card-head">
              <h3 style="font-size:var(--text-base)">${esc(t.name)}</h3>
              <span class="tag-chip">${esc(t.badge)}</span>
            </div>
            <p class="template-card-desc">${esc(t.description)}</p>
            <div style="display:flex;align-items:center;justify-content:space-between;margin-top:auto;padding-top:var(--space-2)">
              <div style="display:flex;gap:5px">${swatchDots}</div>
              <button
                type="button"
                class="btn btn-sm ${isActive ? "btn-primary" : ""}"
                data-apply-template="${esc(t.id)}"
              >${isActive ? "Active" : "Use This Template"}</button>
            </div>
          </div>
        </article>
      `;
    }).join("");

    panel.innerHTML = `
      <div class="modal-header">
        <div>
          <h2 id="templates-modal-title" style="font-size:var(--text-lg)">Templates &amp; Logo</h2>
          <span style="font-size:var(--text-xs);color:var(--text-muted)">Customize your ReelVault brand mark and visual theme</span>
        </div>
        <button type="button" class="btn btn-sm btn-ghost" id="templates-close">&times; Close</button>
      </div>
      <div class="modal-body">
        <div class="section-header" style="margin-bottom:var(--space-3)">
          <h3 class="section-title">Brand Logo (SVG)</h3>
          <button type="button" class="btn btn-sm" id="btn-download-logo-svg">Download SVG Lockup</button>
        </div>
        <div class="logo-gallery">${logosHtml}</div>

        <div class="section-header" style="margin-bottom:var(--space-3)">
          <h3 class="section-title">Visual Templates</h3>
          <span class="tag-chip">Live preview</span>
        </div>
        <div class="template-gallery">${cardsHtml}</div>
      </div>
    `;

    panel.querySelector("#templates-close")?.addEventListener("click", () => {
      document.getElementById("templates-modal").hidden = true;
    });

    panel.querySelector("#btn-download-logo-svg")?.addEventListener("click", () => {
      const svg = buildLockupSvg(activeLogoId);
      triggerSvgDownload(svg, `reelvault-logo-${activeLogoId}.svg`);
      MV.toast(`Downloaded reelvault-logo-${activeLogoId}.svg`);
    });

    panel.querySelectorAll("[data-apply-logo]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const next = btn.dataset.applyLogo;
        MV.store.setLogo(next);
        applyLogo(next);
        const logoObj = LOGOS.find((x) => x.id === next);
        MV.toast(`Switched logo to "${logoObj?.name || next}".`);
        renderTemplatesModal();
      });
    });

    panel.querySelectorAll("[data-apply-template]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const next = btn.dataset.applyTemplate;
        MV.store.setTemplate(next);
        applyTemplate(next);
        const tpl = TEMPLATES.find((x) => x.id === next);
        MV.toast(`Switched to "${tpl?.name || next}" template.`);
        renderTemplatesModal();
      });
    });
  }

  function openTemplatesModal() {
    const backdrop = document.getElementById("templates-modal");
    if (!backdrop) return;
    backdrop.hidden = false;
    renderTemplatesModal();
  }

  MV.uiTemplates = {
    TEMPLATES,
    LOGOS,
    renderLogoSvg,
    buildLockupSvg,
    applyLogo,
    applyTemplate,
    openTemplatesModal,
  };
})(window);
