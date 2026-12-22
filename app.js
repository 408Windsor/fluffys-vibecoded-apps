(function () {
  "use strict";

  const state = {
    apps: [],
    selectedCategory: "All",
    featuredOnly: false,
    searchQuery: "",
    loadedApps: false,
  };

  /* ------------------------------------------------------------------------
     Inline SVG Icon Library (used for categories and icon fallbacks)
     ------------------------------------------------------------------------ */
  const SVG_ICONS = {
    wrench: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"></path>',
    cube: '<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path><polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline><line x1="12" y1="22.08" x2="12" y2="12"></line>',
    gear: '<circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path>',
    flask: '<path d="M9 3h6"></path><path d="M10 3v6.2L4.6 18.4A2 2 0 0 0 6.3 21h11.4a2 2 0 0 0 1.7-2.6L14 9.2V3"></path><line x1="6.8" y1="15" x2="17.2" y2="15"></line>',
    star: '<polygon points="12 2.5 15.09 8.76 22 9.77 17 14.64 18.18 21.52 12 18.27 5.82 21.52 7 14.64 2 9.77 8.91 8.76 12 2.5"></polygon>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"></rect><rect x="14" y="3" width="7" height="7" rx="1.5"></rect><rect x="14" y="14" width="7" height="7" rx="1.5"></rect><rect x="3" y="14" width="7" height="7" rx="1.5"></rect>',
    engine: '<path d="M4 10h2v6H4z"></path><path d="M18 11h2v5h-2z"></path><path d="M6 11h2l2-3h5l2 3h1v6H6z"></path><line x1="9" y1="5" x2="15" y2="5"></line><line x1="12" y1="5" x2="12" y2="8"></line>',
    parametric: '<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path><polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline><line x1="12" y1="22.08" x2="12" y2="12"></line>',
    dyno: '<path d="M3 17l4-5 4 3 5-7 5 3"></path><path d="M3 20h18"></path>',
    converter: '<rect x="3" y="7" width="18" height="10" rx="2"></rect><line x1="7" y1="7" x2="7" y2="11"></line><line x1="12" y1="7" x2="12" y2="12"></line><line x1="17" y1="7" x2="17" y2="11"></line>',
    mesh: '<polygon points="12 2 21 8.5 18 20 6 20 3 8.5 12 2"></polygon><line x1="12" y1="2" x2="12" y2="20"></line><line x1="3" y1="8.5" x2="21" y2="8.5"></line>',
    cam: '<circle cx="12" cy="14" r="3"></circle><path d="M12 3c2.5 0 7 6.5 7 11a7 7 0 1 1-14 0c0-4.5 4.5-11 7-11z"></path>',
  };

  function svgMarkup(name) {
    const key = String(name || "").toLowerCase();
    const inner = SVG_ICONS[key] || SVG_ICONS.grid;
    return `<svg viewBox="0 0 24 24" aria-hidden="true">${inner}</svg>`;
  }

  function categoryIconName(category) {
    const key = String(category || "").toLowerCase();
    if (key.includes("engineer")) return "wrench";
    if (key.includes("3d") || key.includes("part") || key.includes("cad")) return "cube";
    if (key.includes("calc")) return "gear";
    if (key.includes("experiment") || key.includes("lab")) return "flask";
    return "grid";
  }

  function isImagePath(icon) {
    if (typeof icon !== "string") return false;
    const trimmed = icon.trim();
    if (!trimmed) return false;
    return (
      trimmed.startsWith("./") ||
      trimmed.startsWith("../") ||
      trimmed.startsWith("/") ||
      /^https?:\/\//i.test(trimmed) ||
      /\.(ico|png|jpe?g|svg|webp|gif|avif)(\?.*)?$/i.test(trimmed)
    );
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function sanitizeUrl(url) {
    const raw = String(url ?? "").trim();
    if (!raw || /^(javascript|data|vbscript):/i.test(raw)) return "#";
    return raw;
  }

  function isExternalUrl(url) {
    return /^https?:\/\//i.test(String(url ?? "").trim());
  }

  function buildResponsiveIconAttrs(icon, iconsMap, targetSizePx) {
    const entries = [];
    if (iconsMap && typeof iconsMap === "object") {
      for (const [key, rawPath] of Object.entries(iconsMap)) {
        const size = parseInt(key, 10);
        if (!Number.isFinite(size) || size <= 0 || !isImagePath(rawPath)) continue;
        if (/\.ico(\?.*)?$/i.test(String(rawPath).trim())) continue;
        entries.push({ size, url: sanitizeUrl(rawPath) });
      }
      entries.sort((a, b) => a.size - b.size);
    }

    if (entries.length > 0) {
      const preferred =
        entries.find((e) => e.size >= targetSizePx * 2) ||
        entries[entries.length - 1];
      return {
        src: preferred.url,
        srcset: entries.map((e) => `${e.url} ${e.size}w`).join(", "),
        sizes: `${targetSizePx}px`,
      };
    }

    if (isImagePath(icon)) {
      return { src: sanitizeUrl(icon), srcset: "", sizes: "" };
    }
    return null;
  }

  function createIconElement(icon, altText, iconsMap, targetSizePx) {
    const attrs = buildResponsiveIconAttrs(icon, iconsMap, targetSizePx || 78);
    if (attrs) {
      const img = document.createElement("img");
      if (attrs.srcset) {
        img.sizes = attrs.sizes;
        img.srcset = attrs.srcset;
      }
      img.src = attrs.src;
      img.alt = altText || "";
      img.loading = "lazy";
      img.decoding = "async";
      img.addEventListener("error", function () {
        const fallback = document.createElement("span");
        fallback.innerHTML = svgMarkup("grid");
        img.replaceWith(fallback.firstChild);
      });
      return img;
    }
    const wrapper = document.createElement("span");
    wrapper.innerHTML = svgMarkup(icon);
    return wrapper.firstChild;
  }

  async function fetchJson(path) {
    const response = await fetch(path, { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} loading ${path}`);
    }
    return response.json();
  }

  /* ------------------------------------------------------------------------
     DOM References
     ------------------------------------------------------------------------ */
  const el = {
    searchInput: document.getElementById("searchInput"),
    filterBar: document.getElementById("filterBar"),
    appsGrid: document.getElementById("appsGrid"),
  };

  /* ------------------------------------------------------------------------
     Rendering: Filters & App Cards
     ------------------------------------------------------------------------ */
  function isVisibleStatus(item) {
    const status = String(item.status ?? "active").toLowerCase();
    return status !== "inactive" && status !== "hidden" && status !== "archived";
  }

  function visibleApps() {
    return state.apps.filter(isVisibleStatus);
  }

  function getCategories() {
    const seen = new Set(["All"]);
    const list = ["All"];
    for (const app of visibleApps()) {
      const cat = String(app.category || "").trim();
      if (cat && !seen.has(cat)) {
        seen.add(cat);
        list.push(cat);
      }
    }
    return list;
  }

  function renderFilters() {
    const categories = getCategories();
    if (!categories.includes(state.selectedCategory)) {
      state.selectedCategory = "All";
    }

    el.filterBar.innerHTML = "";

    for (const category of categories) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "filter-pill" + (state.selectedCategory === category ? " active" : "");
      btn.textContent = category;
      btn.setAttribute("aria-pressed", String(state.selectedCategory === category));
      btn.addEventListener("click", () => {
        state.selectedCategory = category;
        renderFilters();
        renderApps();
      });
      el.filterBar.appendChild(btn);
    }

    const featuredBtn = document.createElement("button");
    featuredBtn.type = "button";
    featuredBtn.className = "filter-featured" + (state.featuredOnly ? " active" : "");
    featuredBtn.setAttribute("aria-pressed", String(state.featuredOnly));
    featuredBtn.innerHTML = `${svgMarkup("star")}<span>Featured</span>`;
    featuredBtn.addEventListener("click", () => {
      state.featuredOnly = !state.featuredOnly;
      renderFilters();
      renderApps();
    });
    el.filterBar.appendChild(featuredBtn);
  }

  function matchesQuery(app, query) {
    if (!query) return true;
    const normalized = query.toLowerCase().trim();
    const tagTerm = normalized.startsWith("#") ? normalized.slice(1) : normalized;
    const haystack = [
      app.title,
      app.description,
      app.category,
      ...(Array.isArray(app.tags) ? app.tags : []),
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(normalized) || haystack.includes(tagTerm);
  }

  function renderApps() {
    const all = visibleApps();
    const filtered = all.filter((app) => {
      if (state.selectedCategory !== "All" && app.category !== state.selectedCategory) {
        return false;
      }
      if (state.featuredOnly && !app.featured) {
        return false;
      }
      return matchesQuery(app, state.searchQuery);
    });

    el.appsGrid.innerHTML = "";

    if (!state.loadedApps) {
      el.appsGrid.innerHTML = `
        <div class="state-panel">
          <p>Could not load <code>apps.json</code>.</p>
          <p>Make sure this site is served over HTTP (such as GitHub Pages or a local web server).</p>
        </div>
      `;
      return;
    }

    if (filtered.length === 0) {
      const panel = document.createElement("div");
      panel.className = "state-panel";
      const msg = document.createElement("p");
      msg.textContent = all.length === 0
        ? "No apps configured in apps.json yet."
        : "No apps match your current search or filter.";
      panel.appendChild(msg);

      if (all.length > 0) {
        const resetBtn = document.createElement("button");
        resetBtn.type = "button";
        resetBtn.className = "btn-secondary";
        resetBtn.textContent = "Clear filters";
        resetBtn.addEventListener("click", () => {
          state.selectedCategory = "All";
          state.featuredOnly = false;
          state.searchQuery = "";
          el.searchInput.value = "";
          renderFilters();
          renderApps();
        });
        panel.appendChild(resetBtn);
      }

      el.appsGrid.appendChild(panel);
      return;
    }

    for (const app of filtered) {
      const href = sanitizeUrl(app.href);
      const card = document.createElement("a");
      card.className = "app-card";
      card.href = href;
      if (isExternalUrl(href)) {
        card.target = "_blank";
        card.rel = "noopener noreferrer";
      }

      const main = document.createElement("div");
      main.className = "card-main";

      const meta = document.createElement("div");
      meta.className = "card-meta";
      const catLabel = String(app.category || "App");
      const versionStr = app.version ? String(app.version).trim() : "";
      meta.innerHTML = `
        ${svgMarkup(categoryIconName(catLabel))}
        <span>${escapeHtml(catLabel)}</span>
        ${app.featured ? '<span class="meta-dot" aria-hidden="true">&middot;</span><span class="meta-featured">Featured</span>' : ""}
        ${versionStr ? `<span class="meta-version">${escapeHtml(versionStr)}</span>` : ""}
      `;

      const body = document.createElement("div");
      body.className = "card-body";

      const iconWrap = document.createElement("div");
      iconWrap.className = "app-icon";
      iconWrap.appendChild(createIconElement(app.icon, `${app.title || "App"} icon`, app.icons, 78));

      const info = document.createElement("div");
      info.className = "app-info";

      const title = document.createElement("h2");
      title.className = "app-title";
      title.textContent = app.title || app.id || "Untitled App";

      const desc = document.createElement("p");
      desc.className = "app-description";
      desc.textContent = app.description || "";

      info.append(title, desc);
      body.append(iconWrap, info);
      main.append(meta, body);
      card.appendChild(main);

      const tags = Array.isArray(app.tags) ? app.tags.filter(Boolean) : [];
      if (tags.length > 0) {
        const footer = document.createElement("div");
        footer.className = "card-tags";
        for (const tag of tags) {
          const span = document.createElement("span");
          span.textContent = String(tag).startsWith("#") ? String(tag) : `#${tag}`;
          footer.appendChild(span);
        }
        card.appendChild(footer);
      }

      el.appsGrid.appendChild(card);
    }
  }

  /* ------------------------------------------------------------------------
     Event Wiring & Boot
     ------------------------------------------------------------------------ */
  function wireEvents() {
    el.searchInput.addEventListener("input", (event) => {
      state.searchQuery = event.target.value || "";
      renderApps();
    });
  }

  async function init() {
    wireEvents();

    try {
      const apps = await fetchJson("./apps.json");
      if (Array.isArray(apps)) {
        state.apps = apps;
        state.loadedApps = true;
      }
    } catch (e) {
      state.loadedApps = false;
    }

    renderFilters();
    renderApps();
  }

  init();
})();
