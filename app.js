(function () {
  "use strict";

  const THEME_STORAGE_KEY = "fva-theme";

  const state = {
    apps: [],
    menu: [],
    downloads: [],
    changelog: [],
    selectedCategory: "All",
    featuredOnly: false,
    searchQuery: "",
    activeModal: null,
    lastFocused: null,
    loaded: {
      apps: false,
      menu: false,
      downloads: false,
      changelog: false,
    },
  };

  /* ------------------------------------------------------------------------
     Inline SVG Icon Library (used for menu items, categories, and fallbacks)
     ------------------------------------------------------------------------ */
  const SVG_ICONS = {
    wrench: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"></path>',
    cube: '<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path><polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline><line x1="12" y1="22.08" x2="12" y2="12"></line>',
    gear: '<circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path>',
    flask: '<path d="M9 3h6"></path><path d="M10 3v6.2L4.6 18.4A2 2 0 0 0 6.3 21h11.4a2 2 0 0 0 1.7-2.6L14 9.2V3"></path><line x1="6.8" y1="15" x2="17.2" y2="15"></line>',
    download: '<path d="M12 3v12"></path><polyline points="7 10 12 15 17 10"></polyline><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"></path>',
    history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"></path><path d="M3 3v5h5"></path><path d="M12 7v5l3 2"></path>',
    star: '<polygon points="12 2.5 15.09 8.76 22 9.77 17 14.64 18.18 21.52 12 18.27 5.82 21.52 7 14.64 2 9.77 8.91 8.76 12 2.5"></polygon>',
    home: '<path d="M3 10.5 12 3l9 7.5"></path><path d="M5 9.5V20a1 1 0 0 0 1 1h4.5v-6h3v6H18a1 1 0 0 0 1-1V9.5"></path>',
    link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path>',
    "external-link": '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line>',
    info: '<circle cx="12" cy="12" r="9"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line>',
    code: '<polyline points="16 18 22 12 16 6"></polyline><polyline points="8 6 2 12 8 18"></polyline>',
    book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline>',
    github: '<path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22"></path>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"></rect><rect x="14" y="3" width="7" height="7" rx="1.5"></rect><rect x="14" y="14" width="7" height="7" rx="1.5"></rect><rect x="3" y="14" width="7" height="7" rx="1.5"></rect>',
    gauge: '<path d="M12 14l4-4"></path><path d="M3.34 19a10 10 0 1 1 17.32 0"></path>',
    ruler: '<rect x="3" y="8" width="18" height="8" rx="1.5"></rect><line x1="7" y1="8" x2="7" y2="12"></line><line x1="11" y1="8" x2="11" y2="11"></line><line x1="15" y1="8" x2="15" y2="12"></line>',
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
    if (!raw) return "#";
    if (/^(javascript|data|vbscript):/i.test(raw)) return "#";
    return raw;
  }

  function isExternalUrl(url) {
    return /^https?:\/\//i.test(String(url ?? "").trim());
  }

  function createIconElement(icon, altText) {
    if (isImagePath(icon)) {
      const img = document.createElement("img");
      img.src = sanitizeUrl(icon);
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
    themeToggle: document.getElementById("themeToggle"),
    menuToggle: document.getElementById("menuToggle"),
    sidebar: document.getElementById("sidebar"),
    sidebarClose: document.getElementById("sidebarClose"),
    sidebarBackdrop: document.getElementById("sidebarBackdrop"),
    sidebarNav: document.getElementById("sidebarNav"),
    searchInput: document.getElementById("searchInput"),
    filterBar: document.getElementById("filterBar"),
    appsGrid: document.getElementById("appsGrid"),
    modalBackdrop: document.getElementById("modalBackdrop"),
    downloadsModal: document.getElementById("downloadsModal"),
    downloadsBody: document.getElementById("downloadsBody"),
    changelogModal: document.getElementById("changelogModal"),
    changelogBody: document.getElementById("changelogBody"),
  };

  /* ------------------------------------------------------------------------
     Theme Toggle
     ------------------------------------------------------------------------ */
  function applyTheme(theme) {
    const next = theme === "light" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    const label = next === "dark" ? "Switch to light mode" : "Switch to dark mode";
    el.themeToggle.setAttribute("aria-label", label);
    el.themeToggle.setAttribute("title", label);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch (e) {
      /* ignore storage errors */
    }
  }

  function toggleTheme() {
    const current = document.documentElement.getAttribute("data-theme") || "dark";
    applyTheme(current === "dark" ? "light" : "dark");
  }

  /* ------------------------------------------------------------------------
     Sidebar Drawer
     ------------------------------------------------------------------------ */
  function isSidebarOpen() {
    return el.sidebar.classList.contains("open");
  }

  function openSidebar() {
    state.lastFocused = document.activeElement;
    el.sidebarBackdrop.hidden = false;
    el.sidebar.setAttribute("aria-hidden", "false");
    el.menuToggle.setAttribute("aria-expanded", "true");
    document.body.classList.add("overlay-open");
    requestAnimationFrame(() => {
      el.sidebarBackdrop.classList.add("open");
      el.sidebar.classList.add("open");
      el.sidebarClose.focus();
    });
  }

  function closeSidebar() {
    if (!isSidebarOpen()) return;
    el.sidebar.classList.remove("open");
    el.sidebarBackdrop.classList.remove("open");
    el.sidebar.setAttribute("aria-hidden", "true");
    el.menuToggle.setAttribute("aria-expanded", "false");
    if (!state.activeModal) {
      document.body.classList.remove("overlay-open");
    }
    setTimeout(() => {
      if (!isSidebarOpen()) {
        el.sidebarBackdrop.hidden = true;
      }
    }, 220);
    if (!state.activeModal && state.lastFocused instanceof HTMLElement) {
      state.lastFocused.focus();
    }
  }

  /* ------------------------------------------------------------------------
     Modals (Downloads & Changelog)
     ------------------------------------------------------------------------ */
  function openModal(name) {
    closeSidebar();
    state.activeModal = name;
    state.lastFocused = document.activeElement;

    el.downloadsModal.hidden = name !== "downloads";
    el.changelogModal.hidden = name !== "changelog";
    el.modalBackdrop.hidden = false;
    document.body.classList.add("overlay-open");

    const target = name === "downloads" ? el.downloadsModal : el.changelogModal;
    const closeBtn = target.querySelector("[data-close-modal]");
    if (closeBtn instanceof HTMLElement) {
      closeBtn.focus();
    }
  }

  function closeModal() {
    if (!state.activeModal) return;
    state.activeModal = null;
    el.modalBackdrop.hidden = true;
    el.downloadsModal.hidden = true;
    el.changelogModal.hidden = true;
    if (!isSidebarOpen()) {
      document.body.classList.remove("overlay-open");
    }
    if (state.lastFocused instanceof HTMLElement) {
      state.lastFocused.focus();
    }
  }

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

    if (!state.loaded.apps) {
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
      meta.innerHTML = `
        ${svgMarkup(categoryIconName(catLabel))}
        <span>${escapeHtml(catLabel)}</span>
        ${app.featured ? '<span class="meta-dot" aria-hidden="true">&middot;</span><span class="meta-featured">Featured</span>' : ""}
      `;

      const body = document.createElement("div");
      body.className = "card-body";

      const iconWrap = document.createElement("div");
      iconWrap.className = "app-icon";
      iconWrap.appendChild(createIconElement(app.icon, `${app.title || "App"} icon`));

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
     Rendering: Sidebar Menu
     ------------------------------------------------------------------------ */
  function renderMenu() {
    el.sidebarNav.innerHTML = "";

    const items = state.menu.filter(isVisibleStatus);

    if (!state.loaded.menu || items.length === 0) {
      const msg = document.createElement("p");
      msg.className = "subtitle";
      msg.style.padding = "8px 12px";
      msg.style.fontSize = "0.86rem";
      msg.textContent = !state.loaded.menu
        ? "Could not load menu.json."
        : state.menu.length === 0
          ? "No menu items in menu.json."
          : "No active menu items.";
      el.sidebarNav.appendChild(msg);
      return;
    }

    for (const item of items) {
      const action = String(item.action || "").toLowerCase();
      const hasAction = action === "downloads" || action === "changelog";

      if (hasAction) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "sidebar-item";
        btn.innerHTML = `${svgMarkup(item.icon || action)}<span>${escapeHtml(item.label || item.id)}</span>`;
        btn.addEventListener("click", () => openModal(action));
        el.sidebarNav.appendChild(btn);
      } else if (item.href) {
        const href = sanitizeUrl(item.href);
        const link = document.createElement("a");
        link.className = "sidebar-item";
        link.href = href;
        const external = item.external === true || isExternalUrl(href);
        if (external) {
          link.target = "_blank";
          link.rel = "noopener noreferrer";
        }
        link.innerHTML = `${svgMarkup(item.icon || (external ? "external-link" : "link"))}<span>${escapeHtml(item.label || item.id)}</span>`;
        link.addEventListener("click", () => closeSidebar());
        el.sidebarNav.appendChild(link);
      }
    }
  }

  /* ------------------------------------------------------------------------
     Rendering: Downloads Modal
     ------------------------------------------------------------------------ */
  function renderDownloads() {
    el.downloadsBody.innerHTML = "";

    if (!state.loaded.downloads) {
      el.downloadsBody.innerHTML = `<div class="state-panel"><p>Could not load <code>downloads.json</code>.</p></div>`;
      return;
    }

    if (state.downloads.length === 0) {
      el.downloadsBody.innerHTML = `<div class="state-panel"><p>No downloads available right now.</p></div>`;
      return;
    }

    for (const item of state.downloads) {
      const card = document.createElement("div");
      card.className = "download-card";

      const iconWrap = document.createElement("div");
      iconWrap.className = "download-icon";
      iconWrap.appendChild(createIconElement(item.icon || "download", `${item.title || "Download"} icon`));

      const info = document.createElement("div");
      info.className = "download-info";

      const titleRow = document.createElement("div");
      titleRow.className = "download-title-row";

      const title = document.createElement("h3");
      title.className = "download-title";
      title.textContent = item.title || item.id || "Untitled Download";
      titleRow.appendChild(title);

      if (item.version) {
        const ver = document.createElement("span");
        ver.className = "download-version";
        ver.textContent = String(item.version);
        titleRow.appendChild(ver);
      }

      info.appendChild(titleRow);

      if (item.description) {
        const desc = document.createElement("p");
        desc.className = "download-desc";
        desc.textContent = String(item.description);
        info.appendChild(desc);
      }

      if (item.size) {
        const size = document.createElement("div");
        size.className = "download-size";
        size.textContent = String(item.size);
        info.appendChild(size);
      }

      const href = sanitizeUrl(item.href || item.url);
      const action = document.createElement("a");
      action.className = "btn-primary";
      action.href = href;
      action.innerHTML = `${svgMarkup("download")}<span>Download</span>`;
      if (isExternalUrl(href)) {
        action.target = "_blank";
        action.rel = "noopener noreferrer";
      } else if (item.filename) {
        action.setAttribute("download", String(item.filename));
      } else {
        action.setAttribute("download", "");
      }

      card.append(iconWrap, info, action);
      el.downloadsBody.appendChild(card);
    }
  }

  /* ------------------------------------------------------------------------
     Rendering: Changelog Modal
     ------------------------------------------------------------------------ */
  function renderChangelog() {
    el.changelogBody.innerHTML = "";

    if (!state.loaded.changelog) {
      el.changelogBody.innerHTML = `<div class="state-panel"><p>Could not load <code>changelog.json</code>.</p></div>`;
      return;
    }

    if (state.changelog.length === 0) {
      el.changelogBody.innerHTML = `<div class="state-panel"><p>No changelog entries yet.</p></div>`;
      return;
    }

    for (const entry of state.changelog) {
      const card = document.createElement("article");
      card.className = "changelog-card";

      const head = document.createElement("div");
      head.className = "changelog-head";

      const title = document.createElement("h3");
      title.className = "changelog-title";
      title.textContent = entry.title || entry.id || "Update";

      head.appendChild(title);

      if (entry.date) {
        const date = document.createElement("time");
        date.className = "changelog-date";
        date.dateTime = String(entry.date);
        date.textContent = String(entry.date);
        head.appendChild(date);
      }

      card.appendChild(head);

      const changes = Array.isArray(entry.changes) ? entry.changes.filter(Boolean) : [];
      if (changes.length > 0) {
        const list = document.createElement("ul");
        list.className = "changelog-list";
        for (const change of changes) {
          const li = document.createElement("li");
          li.textContent = String(change);
          list.appendChild(li);
        }
        card.appendChild(list);
      }

      el.changelogBody.appendChild(card);
    }
  }

  /* ------------------------------------------------------------------------
     Event Wiring
     ------------------------------------------------------------------------ */
  function wireEvents() {
    el.themeToggle.addEventListener("click", toggleTheme);

    el.menuToggle.addEventListener("click", () => {
      if (isSidebarOpen()) closeSidebar();
      else openSidebar();
    });

    el.sidebarClose.addEventListener("click", closeSidebar);
    el.sidebarBackdrop.addEventListener("click", closeSidebar);

    el.modalBackdrop.addEventListener("click", (event) => {
      if (event.target === el.modalBackdrop) {
        closeModal();
      }
    });

    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
      btn.addEventListener("click", closeModal);
    });

    el.searchInput.addEventListener("input", (event) => {
      state.searchQuery = event.target.value || "";
      renderApps();
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        if (state.activeModal) closeModal();
        else if (isSidebarOpen()) closeSidebar();
      }
    });
  }

  /* ------------------------------------------------------------------------
     Boot
     ------------------------------------------------------------------------ */
  async function init() {
    applyTheme(document.documentElement.getAttribute("data-theme") || "dark");
    wireEvents();

    const results = await Promise.allSettled([
      fetchJson("./apps.json"),
      fetchJson("./menu.json"),
      fetchJson("./downloads.json"),
      fetchJson("./changelog.json"),
    ]);

    if (results[0].status === "fulfilled" && Array.isArray(results[0].value)) {
      state.apps = results[0].value;
      state.loaded.apps = true;
    }
    if (results[1].status === "fulfilled" && Array.isArray(results[1].value)) {
      state.menu = results[1].value;
      state.loaded.menu = true;
    }
    if (results[2].status === "fulfilled" && Array.isArray(results[2].value)) {
      state.downloads = results[2].value;
      state.loaded.downloads = true;
    }
    if (results[3].status === "fulfilled" && Array.isArray(results[3].value)) {
      state.changelog = results[3].value;
      state.loaded.changelog = true;
    }

    renderFilters();
    renderApps();
    renderMenu();
    renderDownloads();
    renderChangelog();
  }

  init();
})();
