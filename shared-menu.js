(function () {
  'use strict';

  const currentScript = document.currentScript;
  const baseAttr = (currentScript && currentScript.dataset.base) || '..';
  const BASE = baseAttr.replace(/\/+$/, '') || '.';
  const SKIP_THEME = Boolean(currentScript && currentScript.dataset.skipTheme === 'true');

  const SVG_ICONS = {
    home: '<path d="M3 10.5 12 3l9 7.5"></path><path d="M5 9.5V20a1 1 0 0 0 1 1h4.5v-6h3v6H18a1 1 0 0 0 1-1V9.5"></path>',
    download: '<path d="M12 3v12"></path><polyline points="7 10 12 15 17 10"></polyline><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"></path>',
    history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"></path><path d="M3 3v5h5"></path><path d="M12 7v5l3 2"></path>',
    link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path>',
    'external-link': '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line>',
    info: '<circle cx="12" cy="12" r="9"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line>',
    code: '<polyline points="16 18 22 12 16 6"></polyline><polyline points="8 6 2 12 8 18"></polyline>',
    book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline>',
    github: '<path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22"></path>',
    wrench: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"></path>',
    cube: '<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path><polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline><line x1="12" y1="22.08" x2="12" y2="12"></line>',
    star: '<polygon points="12 2.5 15.09 8.76 22 9.77 17 14.64 18.18 21.52 12 18.27 5.82 21.52 7 14.64 2 9.77 8.91 8.76 12 2.5"></polygon>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"></rect><rect x="14" y="3" width="7" height="7" rx="1.5"></rect><rect x="14" y="14" width="7" height="7" rx="1.5"></rect><rect x="3" y="14" width="7" height="7" rx="1.5"></rect>',
    chevron: '<polyline points="6 9 12 15 18 9"></polyline>',
    close: '<line x1="6" y1="6" x2="18" y2="18"></line><line x1="18" y1="6" x2="6" y2="18"></line>',
  };

  function svgMarkup(name) {
    const key = String(name || '').toLowerCase();
    const inner = SVG_ICONS[key] || SVG_ICONS.grid;
    return `<svg viewBox="0 0 24 24" aria-hidden="true">${inner}</svg>`;
  }

  function isVisibleStatus(item) {
    const status = String(item && item.status !== undefined ? item.status : 'active').toLowerCase();
    return status !== 'inactive' && status !== 'hidden' && status !== 'archived';
  }

  function sanitizeUrl(url) {
    const raw = String(url || '').trim();
    if (!raw || /^(javascript|data|vbscript):/i.test(raw)) return '#';
    return raw;
  }

  function resolveFromBase(relPath) {
    const raw = sanitizeUrl(relPath);
    if (raw === '#' || /^https?:\/\//i.test(raw) || raw.startsWith('/')) return raw;
    if (raw.startsWith('./')) return `${BASE}/${raw.slice(2)}`;
    if (raw.startsWith('../')) return raw;
    return `${BASE}/${raw}`;
  }

  function isImagePath(icon) {
    if (typeof icon !== 'string') return false;
    const trimmed = icon.trim();
    if (!trimmed) return false;
    return (
      trimmed.startsWith('./') ||
      trimmed.startsWith('../') ||
      trimmed.startsWith('/') ||
      /^https?:\/\//i.test(trimmed) ||
      /\.(ico|png|jpe?g|svg|webp|gif|avif)(\?.*)?$/i.test(trimmed)
    );
  }

  function isExternalUrl(url) {
    return /^https?:\/\//i.test(String(url || '').trim());
  }

  function normalizeDirPath(urlStr) {
    try {
      const resolved = new URL(urlStr, window.location.href);
      if (resolved.origin !== window.location.origin) return null;
      return resolved.pathname.replace(/index\.html?$/i, '').replace(/\/+$/, '') || '/';
    } catch (e) {
      return null;
    }
  }

  function formatLocalDate(rawDate) {
    const raw = String(rawDate || '').trim();
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
    if (!match) return raw;
    const localDate = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    if (Number.isNaN(localDate.getTime())) return raw;
    try {
      return new Intl.DateTimeFormat(undefined, {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(localDate);
    } catch (e) {
      return raw;
    }
  }

  function fetchJson(path) {
    return fetch(path, { cache: 'no-store' }).then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    });
  }

  function createMenuItem(opts) {
    const el = document.createElement(opts.onClick ? 'button' : 'a');
    if (opts.onClick) {
      el.type = 'button';
      el.addEventListener('click', opts.onClick);
    } else {
      el.href = opts.href;
      if (opts.current) el.setAttribute('aria-current', 'page');
      if (opts.external) {
        el.target = '_blank';
        el.rel = 'noopener noreferrer';
      }
    }
    el.className = 'fva-sidebar-item' + (opts.current ? ' is-current' : '');

    const iconBox = document.createElement('span');
    iconBox.className = 'fva-sidebar-icon';
    if (opts.iconUrl) {
      const img = document.createElement('img');
      if (opts.iconSrcset) {
        img.sizes = opts.iconSizes || '28px';
        img.srcset = opts.iconSrcset;
      }
      img.src = opts.iconUrl;
      img.alt = '';
      img.loading = 'lazy';
      img.decoding = 'async';
      img.addEventListener('error', function () {
        iconBox.innerHTML = svgMarkup('grid');
      });
      iconBox.appendChild(img);
    } else {
      iconBox.innerHTML = svgMarkup(opts.iconName || 'grid');
    }

    const label = document.createElement('span');
    label.className = 'fva-sidebar-label';
    label.textContent = opts.label;

    if (opts.tooltip) {
      el.title = String(opts.tooltip);
    }

    el.append(iconBox, label);
    if (opts.version) {
      const badge = document.createElement('span');
      badge.className = 'fva-sidebar-version';
      badge.textContent = String(opts.version);
      el.appendChild(badge);
    }
    return el;
  }

  function createModalShell(opts) {
    const modal = document.createElement('div');
    modal.className = 'fva-modal' + (opts.wide ? ' fva-modal-wide' : '');
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', opts.titleId);
    modal.hidden = true;

    const header = document.createElement('div');
    header.className = 'fva-modal-header';

    const heading = document.createElement('div');
    heading.className = 'fva-modal-heading';

    const badge = document.createElement('span');
    badge.className = 'fva-modal-badge';
    badge.setAttribute('aria-hidden', 'true');
    badge.innerHTML = svgMarkup(opts.icon);

    const textWrap = document.createElement('div');
    const h2 = document.createElement('h2');
    h2.id = opts.titleId;
    h2.textContent = opts.title;
    const sub = document.createElement('p');
    sub.className = 'fva-modal-subtitle';
    sub.textContent = opts.subtitle;
    textWrap.append(h2, sub);
    heading.append(badge, textWrap);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'fva-menu-btn fva-menu-btn-sm';
    closeBtn.setAttribute('aria-label', `Close ${opts.title.toLowerCase()} modal`);
    closeBtn.setAttribute('data-fva-close-modal', '');
    closeBtn.innerHTML = svgMarkup('close');

    header.append(heading, closeBtn);

    const body = document.createElement('div');
    body.className = 'fva-modal-body';

    const footer = document.createElement('div');
    footer.className = 'fva-modal-footer';
    const doneBtn = document.createElement('button');
    doneBtn.type = 'button';
    doneBtn.className = 'fva-btn-primary';
    doneBtn.setAttribute('data-fva-close-modal', '');
    doneBtn.textContent = 'Done';
    footer.appendChild(doneBtn);

    modal.append(header, body, footer);
    return { modal, body };
  }

  function mount() {
    const toggleBtn = document.getElementById('appMenuToggle');
    if (!toggleBtn) return;

    // Sidebar Drawer
    const backdrop = document.createElement('div');
    backdrop.className = 'fva-sidebar-backdrop';
    backdrop.hidden = true;

    const sidebar = document.createElement('aside');
    sidebar.id = 'fvaSidebar';
    sidebar.className = 'fva-sidebar';
    sidebar.setAttribute('aria-label', 'Navigation menu');
    sidebar.setAttribute('aria-hidden', 'true');

    const header = document.createElement('div');
    header.className = 'fva-sidebar-header';

    const title = document.createElement('span');
    title.className = 'fva-sidebar-title';
    title.textContent = 'MENU';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'fva-menu-btn fva-menu-btn-sm';
    closeBtn.setAttribute('aria-label', 'Close navigation menu');
    closeBtn.title = 'Close menu';
    closeBtn.innerHTML = svgMarkup('close');

    header.append(title, closeBtn);

    const nav = document.createElement('nav');
    nav.className = 'fva-sidebar-nav';
    nav.setAttribute('aria-label', 'Site navigation');

    sidebar.append(header, nav);

    // Modals (Downloads & Changelog)
    const modalBackdrop = document.createElement('div');
    modalBackdrop.className = 'fva-modal-backdrop';
    modalBackdrop.hidden = true;

    const dl = createModalShell({
      titleId: 'fvaDownloadsTitle',
      title: 'Downloads',
      subtitle: 'Available packages and standalone files.',
      icon: 'download',
      wide: false,
    });

    const cl = createModalShell({
      titleId: 'fvaChangelogTitle',
      title: 'Changelog',
      subtitle: 'Recent updates and improvements.',
      icon: 'history',
      wide: true,
    });

    modalBackdrop.append(dl.modal, cl.modal);
    document.body.append(backdrop, sidebar, modalBackdrop);

    toggleBtn.setAttribute('aria-controls', sidebar.id);
    toggleBtn.setAttribute('aria-expanded', 'false');

    let lastFocused = null;
    let activeModal = null;
    const isOpen = () => sidebar.classList.contains('open');

    function openMenu() {
      lastFocused = document.activeElement;
      backdrop.hidden = false;
      sidebar.setAttribute('aria-hidden', 'false');
      toggleBtn.setAttribute('aria-expanded', 'true');
      document.body.classList.add('fva-menu-open');
      requestAnimationFrame(() => {
        backdrop.classList.add('open');
        sidebar.classList.add('open');
        closeBtn.focus();
      });
    }

    function closeMenu() {
      if (!isOpen()) return;
      sidebar.classList.remove('open');
      backdrop.classList.remove('open');
      sidebar.setAttribute('aria-hidden', 'true');
      toggleBtn.setAttribute('aria-expanded', 'false');
      if (!activeModal) document.body.classList.remove('fva-menu-open');
      setTimeout(() => {
        if (!isOpen()) backdrop.hidden = true;
      }, 220);
      if (!activeModal && lastFocused instanceof HTMLElement) lastFocused.focus();
    }

    function loadAndRenderDownloads() {
      dl.body.innerHTML = '<div class="fva-modal-state">Loading downloads&hellip;</div>';
      fetchJson(`${BASE}/downloads.json`)
        .then((items) => {
          dl.body.innerHTML = '';
          if (!Array.isArray(items) || items.length === 0) {
            dl.body.innerHTML = '<div class="fva-modal-state">No downloads available right now.</div>';
            return;
          }
          for (const item of items) {
            const card = document.createElement('div');
            card.className = 'fva-download-card';

            const iconWrap = document.createElement('div');
            iconWrap.className = 'fva-download-icon';
            const dlIconEntries = [];
            if (item.icons && typeof item.icons === 'object') {
              for (const [k, raw] of Object.entries(item.icons)) {
                const sz = parseInt(k, 10);
                if (!Number.isFinite(sz) || sz <= 0 || !isImagePath(raw)) continue;
                if (/\.ico(\?.*)?$/i.test(String(raw).trim())) continue;
                dlIconEntries.push({ size: sz, url: resolveFromBase(raw) });
              }
              dlIconEntries.sort((a, b) => a.size - b.size);
            }
            const dlPreferred = dlIconEntries.length > 0
              ? (dlIconEntries.find((e) => e.size >= 88) || dlIconEntries[dlIconEntries.length - 1]).url
              : null;
            const dlIconUrl = dlPreferred || (isImagePath(item.icon) ? resolveFromBase(item.icon) : null);

            if (dlIconUrl) {
              const img = document.createElement('img');
              if (dlIconEntries.length > 0) {
                img.sizes = '44px';
                img.srcset = dlIconEntries.map((e) => `${e.url} ${e.size}w`).join(', ');
              }
              img.src = dlIconUrl;
              img.alt = `${item.title || 'Download'} icon`;
              img.loading = 'lazy';
              img.decoding = 'async';
              img.addEventListener('error', () => {
                iconWrap.innerHTML = svgMarkup('download');
              });
              iconWrap.appendChild(img);
            } else {
              iconWrap.innerHTML = svgMarkup(item.icon || 'download');
            }

            const info = document.createElement('div');
            info.className = 'fva-download-info';

            const titleRow = document.createElement('div');
            titleRow.className = 'fva-download-title-row';
            const t = document.createElement('h3');
            t.className = 'fva-download-title';
            t.textContent = item.title || item.id || 'Untitled Download';
            titleRow.appendChild(t);
            if (item.version) {
              const ver = document.createElement('span');
              ver.className = 'fva-download-version';
              ver.textContent = String(item.version);
              titleRow.appendChild(ver);
            }
            info.appendChild(titleRow);

            if (item.description) {
              const desc = document.createElement('p');
              desc.className = 'fva-download-desc';
              desc.textContent = String(item.description);
              info.appendChild(desc);
            }
            if (item.size) {
              const size = document.createElement('div');
              size.className = 'fva-download-size';
              size.textContent = String(item.size);
              info.appendChild(size);
            }

            const href = resolveFromBase(item.href || item.url);
            const action = document.createElement('a');
            action.className = 'fva-btn-primary';
            action.href = href;
            action.innerHTML = `${svgMarkup('download')}<span>Download</span>`;
            if (isExternalUrl(href)) {
              action.target = '_blank';
              action.rel = 'noopener noreferrer';
            } else if (item.filename) {
              action.setAttribute('download', String(item.filename));
            } else {
              action.setAttribute('download', '');
            }

            card.append(iconWrap, info, action);
            dl.body.appendChild(card);
          }
        })
        .catch(() => {
          dl.body.innerHTML = '<div class="fva-modal-state">Could not load <code>downloads.json</code>.</div>';
        });
    }

    function loadAndRenderChangelog() {
      cl.body.innerHTML = '<div class="fva-modal-state">Loading changelog&hellip;</div>';
      fetchJson(`${BASE}/changelog.json`)
        .then((entries) => {
          cl.body.innerHTML = '';
          if (!Array.isArray(entries) || entries.length === 0) {
            cl.body.innerHTML = '<div class="fva-modal-state">No changelog entries yet.</div>';
            return;
          }
          for (const entry of entries) {
            const card = document.createElement('article');
            card.className = 'fva-changelog-card';

            const makeDateEl = () => {
              if (!entry.date) return null;
              const time = document.createElement('time');
              time.className = 'fva-changelog-date';
              time.dateTime = String(entry.date);
              time.title = String(entry.date);
              time.textContent = formatLocalDate(entry.date);
              return time;
            };

            const sections = Array.isArray(entry.sections)
              ? entry.sections.filter((s) => s && typeof s === 'object')
              : [];

            if (sections.length > 0) {
              if (entry.title) {
                const topHead = document.createElement('div');
                topHead.className = 'fva-changelog-head';
                const topTitle = document.createElement('h3');
                topTitle.className = 'fva-changelog-title';
                topTitle.textContent = entry.title;
                topHead.appendChild(topTitle);
                const topDate = makeDateEl();
                if (topDate) topHead.appendChild(topDate);
                card.appendChild(topHead);
              }

              sections.forEach((sec, idx) => {
                const secWrap = document.createElement('div');
                secWrap.className = 'fva-changelog-section';

                const head = document.createElement('div');
                head.className = 'fva-changelog-head';

                const heading = document.createElement(entry.title ? 'h4' : 'h3');
                heading.className = 'fva-changelog-title';
                heading.textContent = sec.title || 'Updates';
                head.appendChild(heading);

                if (!entry.title && idx === 0) {
                  const dateEl = makeDateEl();
                  if (dateEl) head.appendChild(dateEl);
                }

                secWrap.appendChild(head);

                const items = Array.isArray(sec.items)
                  ? sec.items.filter(Boolean)
                  : Array.isArray(sec.changes)
                    ? sec.changes.filter(Boolean)
                    : [];
                if (items.length > 0) {
                  const list = document.createElement('ul');
                  list.className = 'fva-changelog-list';
                  for (const ch of items) {
                    const li = document.createElement('li');
                    li.textContent = String(ch);
                    list.appendChild(li);
                  }
                  secWrap.appendChild(list);
                }

                card.appendChild(secWrap);
              });
            } else {
              const head = document.createElement('div');
              head.className = 'fva-changelog-head';

              const h3 = document.createElement('h3');
              h3.className = 'fva-changelog-title';
              h3.textContent = entry.title || entry.id || 'Update';
              head.appendChild(h3);

              const dateEl = makeDateEl();
              if (dateEl) head.appendChild(dateEl);

              card.appendChild(head);

              const changes = Array.isArray(entry.changes) ? entry.changes.filter(Boolean) : [];
              if (changes.length > 0) {
                const list = document.createElement('ul');
                list.className = 'fva-changelog-list';
                for (const ch of changes) {
                  const li = document.createElement('li');
                  li.textContent = String(ch);
                  list.appendChild(li);
                }
                card.appendChild(list);
              }
            }

            cl.body.appendChild(card);
          }
        })
        .catch(() => {
          cl.body.innerHTML = '<div class="fva-modal-state">Could not load <code>changelog.json</code>.</div>';
        });
    }

    function openModal(name) {
      closeMenu();
      activeModal = name;
      lastFocused = document.activeElement;
      dl.modal.hidden = name !== 'downloads';
      cl.modal.hidden = name !== 'changelog';
      modalBackdrop.hidden = false;
      document.body.classList.add('fva-menu-open');

      if (name === 'downloads') loadAndRenderDownloads();
      if (name === 'changelog') loadAndRenderChangelog();

      const target = name === 'downloads' ? dl.modal : cl.modal;
      const firstClose = target.querySelector('[data-fva-close-modal]');
      if (firstClose instanceof HTMLElement) firstClose.focus();
    }

    function closeModal() {
      if (!activeModal) return;
      activeModal = null;
      modalBackdrop.hidden = true;
      dl.modal.hidden = true;
      cl.modal.hidden = true;
      if (!isOpen()) document.body.classList.remove('fva-menu-open');
      if (lastFocused instanceof HTMLElement) lastFocused.focus();
    }

    toggleBtn.addEventListener('click', () => (isOpen() ? closeMenu() : openMenu()));
    closeBtn.addEventListener('click', closeMenu);
    backdrop.addEventListener('click', closeMenu);
    modalBackdrop.addEventListener('click', (e) => {
      if (e.target === modalBackdrop) closeModal();
    });
    modalBackdrop.querySelectorAll('[data-fva-close-modal]').forEach((btn) => {
      btn.addEventListener('click', closeModal);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (activeModal) closeModal();
        else if (isOpen()) closeMenu();
      }
    });

    const currentDir = normalizeDirPath(window.location.href);
    const homeDir = normalizeDirPath(`${BASE}/`);
    const isHome = Boolean(currentDir && homeDir && currentDir === homeDir);

    nav.appendChild(
      createMenuItem({
        label: 'Home',
        href: `${BASE}/`,
        iconName: 'home',
        current: isHome,
      })
    );

    Promise.allSettled([
      fetchJson(`${BASE}/apps.json`),
      fetchJson(`${BASE}/menu.json`),
    ]).then(([appsRes, menuRes]) => {
      const appsById = new Map();
      const appsByDir = new Map();

      if (appsRes.status === 'fulfilled' && Array.isArray(appsRes.value)) {
        for (const app of appsRes.value) {
          if (!app || typeof app !== 'object') continue;
          if (app.id) appsById.set(String(app.id), app);
          if (app.href) {
            const href = resolveFromBase(app.href);
            if (!isExternalUrl(href)) {
              const dir = normalizeDirPath(href);
              if (dir) appsByDir.set(dir, app);
            }
          }
        }

        // Keep any in-app version badges synced to apps.json (single master source)
        document.querySelectorAll('[data-fva-version]').forEach((node) => {
          const appId = String(node.getAttribute('data-fva-version') || '').trim();
          const matched = appsById.get(appId);
          if (matched && matched.version) {
            node.textContent = String(matched.version);
          }
        });

        const activeApps = appsRes.value.filter(isVisibleStatus);
        if (activeApps.length > 0) {
          const divider = document.createElement('div');
          divider.className = 'fva-sidebar-divider';
          const section = document.createElement('div');
          section.className = 'fva-sidebar-section';
          section.textContent = 'Apps';
          nav.append(divider, section);

          for (const app of activeApps) {
            const href = resolveFromBase(app.href);
            const external = isExternalUrl(href);
            const targetDir = external ? null : normalizeDirPath(href);
            const isCurrent = Boolean(targetDir && currentDir && targetDir === currentDir);
            const iconEntries = [];
            if (app.icons && typeof app.icons === 'object') {
              for (const [k, raw] of Object.entries(app.icons)) {
                const sz = parseInt(k, 10);
                if (!Number.isFinite(sz) || sz <= 0 || !isImagePath(raw)) continue;
                if (/\.ico(\?.*)?$/i.test(String(raw).trim())) continue;
                iconEntries.push({ size: sz, url: resolveFromBase(raw) });
              }
              iconEntries.sort((a, b) => a.size - b.size);
            }
            const preferredIcon = iconEntries.length > 0
              ? (iconEntries.find((e) => e.size >= 56) || iconEntries[iconEntries.length - 1]).url
              : null;
            const iconUrl = preferredIcon || (isImagePath(app.icon) ? resolveFromBase(app.icon) : null);
            const iconSrcset = iconEntries.length > 0
              ? iconEntries.map((e) => `${e.url} ${e.size}w`).join(', ')
              : '';

            const item = createMenuItem({
              label: app.title || app.id || 'Untitled App',
              href,
              iconUrl,
              iconSrcset,
              iconSizes: '28px',
              version: app.version,
              tooltip: app.tooltip || app.description,
              external,
              current: isCurrent,
            });
            item.addEventListener('click', () => closeMenu());
            nav.appendChild(item);
          }
        }
      } else {
        const note = document.createElement('p');
        note.className = 'fva-sidebar-empty';
        note.textContent = 'Could not load apps.json.';
        nav.appendChild(note);
      }

      if (menuRes.status === 'fulfilled' && Array.isArray(menuRes.value)) {
        const activeMenu = menuRes.value.filter(isVisibleStatus);
        if (activeMenu.length > 0) {
          const resolveIconProps = (entry) => {
            const iconEntries = [];
            if (entry.icons && typeof entry.icons === 'object') {
              for (const [k, raw] of Object.entries(entry.icons)) {
                const sz = parseInt(k, 10);
                if (!Number.isFinite(sz) || sz <= 0 || !isImagePath(raw)) continue;
                if (/\.ico(\?.*)?$/i.test(String(raw).trim())) continue;
                iconEntries.push({ size: sz, url: resolveFromBase(raw) });
              }
              iconEntries.sort((a, b) => a.size - b.size);
            }
            const preferredIcon = iconEntries.length > 0
              ? (iconEntries.find((e) => e.size >= 56) || iconEntries[iconEntries.length - 1]).url
              : null;
            const iconUrl = preferredIcon || (isImagePath(entry.icon) ? resolveFromBase(entry.icon) : null);
            const iconSrcset = iconEntries.length > 0
              ? iconEntries.map((e) => `${e.url} ${e.size}w`).join(', ')
              : '';
            return { iconUrl, iconSrcset };
          };

          const SECTION_STATE_KEY = 'fva-sidebar-sections';
          const loadSectionState = () => {
            try {
              const raw = localStorage.getItem(SECTION_STATE_KEY);
              const parsed = raw ? JSON.parse(raw) : {};
              return parsed && typeof parsed === 'object' ? parsed : {};
            } catch (e) {
              return {};
            }
          };
          const saveSectionState = (map) => {
            try {
              localStorage.setItem(SECTION_STATE_KEY, JSON.stringify(map));
            } catch (e) {}
          };
          const sectionState = loadSectionState();

          // Group consecutive items sharing the same section
          const groups = [];
          for (const item of activeMenu) {
            const itemSection = typeof item.section === 'string' && item.section.trim()
              ? item.section.trim()
              : '';
            const last = groups[groups.length - 1];
            if (last && last.section === itemSection) {
              last.items.push(item);
              if (item.collapsible) last.collapsible = true;
              if (item.defaultCollapsed) last.defaultCollapsed = true;
            } else {
              groups.push({
                section: itemSection,
                collapsible: Boolean(item.collapsible),
                defaultCollapsed: Boolean(item.defaultCollapsed),
                items: [item],
              });
            }
          }

          let groupIdx = 0;
          for (const group of groups) {
            const divider = document.createElement('div');
            divider.className = 'fva-sidebar-divider';
            nav.appendChild(divider);

            const builtItems = [];
            let containsCurrent = false;
            for (const item of group.items) {
              const action = String(item.action || '').toLowerCase();
              if (action === 'downloads' || action === 'changelog') {
                builtItems.push(
                  createMenuItem({
                    label: item.label || item.id || action,
                    iconName: item.icon || action,
                    version: item.version,
                    tooltip: item.tooltip || item.description,
                    onClick: () => openModal(action),
                  })
                );
              } else if (item.href) {
                const href = resolveFromBase(item.href);
                const external = item.external === true || isExternalUrl(href);
                const targetDir = external ? null : normalizeDirPath(href);
                const isCurrent = Boolean(targetDir && currentDir && targetDir === currentDir);
                if (isCurrent) containsCurrent = true;
                const matchedApp = appsById.get(String(item.appId || item.id || '')) || (targetDir ? appsByDir.get(targetDir) : null);
                const iconSource = (item.icons || item.icon) ? item : (matchedApp || item);
                const { iconUrl, iconSrcset } = resolveIconProps(iconSource);
                const resolvedVersion = (matchedApp && matchedApp.version) ? matchedApp.version : item.version;
                const link = createMenuItem({
                  label: item.label || item.id || (matchedApp && matchedApp.title) || 'Link',
                  href,
                  iconName: iconUrl ? undefined : (item.icon || (external ? 'external-link' : 'link')),
                  iconUrl,
                  iconSrcset,
                  iconSizes: '28px',
                  version: resolvedVersion,
                  tooltip: item.tooltip || item.description || (matchedApp && matchedApp.description),
                  external,
                  current: isCurrent,
                });
                link.addEventListener('click', () => closeMenu());
                builtItems.push(link);
              }
            }

            if (group.section && group.collapsible) {
              groupIdx += 1;
              const panelId = `fvaSidebarGroup${groupIdx}`;
              const hasSaved = Object.prototype.hasOwnProperty.call(sectionState, group.section);
              let collapsed = containsCurrent
                ? false
                : hasSaved
                  ? Boolean(sectionState[group.section])
                  : group.defaultCollapsed;

              const toggleHeader = document.createElement('button');
              toggleHeader.type = 'button';
              toggleHeader.className = 'fva-sidebar-section-toggle' + (collapsed ? ' is-collapsed' : '');
              toggleHeader.setAttribute('aria-expanded', String(!collapsed));
              toggleHeader.setAttribute('aria-controls', panelId);

              const labelSpan = document.createElement('span');
              labelSpan.textContent = group.section;
              const chev = document.createElement('span');
              chev.className = 'fva-sidebar-chevron';
              chev.innerHTML = svgMarkup('chevron');
              toggleHeader.append(labelSpan, chev);

              const groupWrap = document.createElement('div');
              groupWrap.id = panelId;
              groupWrap.className = 'fva-sidebar-group';
              groupWrap.hidden = collapsed;
              for (const node of builtItems) groupWrap.appendChild(node);

              toggleHeader.addEventListener('click', () => {
                collapsed = !collapsed;
                groupWrap.hidden = collapsed;
                toggleHeader.classList.toggle('is-collapsed', collapsed);
                toggleHeader.setAttribute('aria-expanded', String(!collapsed));
                sectionState[group.section] = collapsed;
                saveSectionState(sectionState);
              });

              nav.append(toggleHeader, groupWrap);
            } else {
              if (group.section) {
                const sectionEl = document.createElement('div');
                sectionEl.className = 'fva-sidebar-section';
                sectionEl.textContent = group.section;
                nav.appendChild(sectionEl);
              }
              for (const node of builtItems) nav.appendChild(node);
            }
          }
        }
      }
    });
  }

  /* ------------------------------------------------------------------------
     Shared Theme Controller (built-in browser/OS auto + 2-state toggle)
     Uses localStorage["fva-theme"] across home page & all apps
     ------------------------------------------------------------------------ */
  const THEME_KEY = 'fva-theme';
  const LEGACY_THEME_KEY = 'ford_cid_theme_v1';

  function getSavedThemeOverride() {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved === 'light' || saved === 'dark') return saved;
      const legacy = localStorage.getItem(LEGACY_THEME_KEY);
      if (legacy === 'light' || legacy === 'dark') {
        localStorage.setItem(THEME_KEY, legacy);
        return legacy;
      }
    } catch (e) {}
    return null;
  }

  function getSystemTheme() {
    try {
      return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    } catch (e) {
      return 'dark';
    }
  }

  function applyTheme(resolved, persist) {
    const theme = resolved === 'light' ? 'light' : 'dark';
    const root = document.documentElement;
    root.setAttribute('data-theme', theme);
    root.removeAttribute('data-theme-mode');
    root.classList.toggle('dark', theme === 'dark');

    if (persist) {
      try {
        localStorage.setItem(THEME_KEY, theme);
      } catch (e) {}
    }

    const btn = document.getElementById('themeToggle');
    if (btn) {
      const label = theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
      btn.setAttribute('aria-label', label);
      btn.setAttribute('title', label);
    }
  }

  function initThemeToggle() {
    const initial = getSavedThemeOverride() || getSystemTheme();
    applyTheme(initial, false);

    const btn = document.getElementById('themeToggle');
    if (btn && !btn.dataset.fvaThemeBound) {
      btn.dataset.fvaThemeBound = '1';
      btn.addEventListener('click', () => {
        const current = document.documentElement.getAttribute('data-theme') || getSystemTheme();
        applyTheme(current === 'dark' ? 'light' : 'dark', true);
      });
    }

    try {
      const mq = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)');
      if (mq) {
        const onSchemeChange = () => {
          if (!getSavedThemeOverride()) applyTheme(getSystemTheme(), false);
        };
        if (typeof mq.addEventListener === 'function') {
          mq.addEventListener('change', onSchemeChange);
        } else if (typeof mq.addListener === 'function') {
          mq.addListener(onSchemeChange);
        }
      }
    } catch (e) {}

    window.addEventListener('storage', (e) => {
      if (e.key === THEME_KEY) {
        applyTheme(getSavedThemeOverride() || getSystemTheme(), false);
      }
    });
  }

  function initAll() {
    if (!SKIP_THEME) initThemeToggle();
    mount();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAll);
  } else {
    initAll();
  }
})();
