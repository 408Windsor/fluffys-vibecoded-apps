(function () {
  'use strict';

  const U = window.UnitData;
  const C = window.UnitConverter;

  const STORAGE_KEYS = {
    history: 'unit_converter_v1_history',
    precision: 'unit_converter_v1_precision',
    dataMode: 'unit_converter_v1_data_mode',
    fractionDen: 'unit_converter_v1_fraction_den',
    lastCategory: 'unit_converter_v1_last_category',
  };
  const MAX_HISTORY_ITEMS = 25;

  function safeGet(key) {
    try { return window.localStorage.getItem(key); } catch { return null; }
  }

  function safeSet(key, value) {
    try { window.localStorage.setItem(key, value); } catch { /* ignore */ }
  }

  function isValidCategoryId(id) {
    return !!id && U.CATEGORIES.some((c) => c.id === id);
  }

  function loadHistory() {
    try {
      const raw = safeGet(STORAGE_KEYS.history);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((item) =>
        item &&
        typeof item.id === 'string' &&
        typeof item.categoryId === 'string' &&
        typeof item.fromUnitId === 'string' &&
        typeof item.toUnitId === 'string' &&
        typeof item.fromValue === 'string' &&
        typeof item.toValue === 'string'
      );
    } catch {
      return [];
    }
  }

  function loadPrecision() {
    const raw = safeGet(STORAGE_KEYS.precision);
    return ['auto', '2', '4', '6', '8', 'full'].includes(raw) ? raw : 'auto';
  }

  function loadDataMode() {
    return safeGet(STORAGE_KEYS.dataMode) === 'binary' ? 'binary' : 'decimal';
  }

  function loadFractionDen() {
    const raw = Number(safeGet(STORAGE_KEYS.fractionDen));
    return raw === 16 || raw === 32 || raw === 64 ? raw : 16;
  }

  const savedCat = safeGet(STORAGE_KEYS.lastCategory);
  const initialCategoryId = isValidCategoryId(savedCat) ? savedCat : 'length';
  const initialCategory = U.getCategory(initialCategoryId);
  const initialDataMode = loadDataMode();
  const initialPrecision = loadPrecision();

  function computeOther(rawValue, sourceUnit, targetUnit, catId, prec, mode) {
    const parsed = C.parseValueForUnit(rawValue, catId, sourceUnit);
    if (parsed === null) return '';
    const result = C.convertValue(parsed, catId, sourceUnit, targetUnit, mode);
    return Number.isFinite(result) ? C.formatDisplayNumber(result, prec) : '';
  }

  function formatWithCaret(inputEl, raw) {
    const start = inputEl.selectionStart;
    const formatted = C.formatLiveNumericInput(raw);
    if (formatted === raw || start === null) return { value: formatted, caret: null };
    const charsBefore = raw.slice(0, start).replace(/,/g, '').length;
    let pos = 0;
    let seen = 0;
    while (pos < formatted.length && seen < charsBefore) {
      if (formatted[pos] !== ',') seen += 1;
      pos += 1;
    }
    return { value: formatted, caret: pos };
  }

  const state = {
    categoryId: initialCategoryId,
    fromUnitId: initialCategory.defaultFrom,
    toUnitId: initialCategory.defaultTo,
    fromValue: initialCategory.defaultValue,
    toValue: computeOther(
      initialCategory.defaultValue,
      initialCategory.defaultFrom,
      initialCategory.defaultTo,
      initialCategory.id,
      initialPrecision,
      initialDataMode
    ),
    activeSide: 'from',
    precision: initialPrecision,
    dataMode: initialDataMode,
    fractionDen: loadFractionDen(),
    history: loadHistory(),
    historyExpanded: false,
  };

  const categoryMemory = {};
  let lastBlurLogKey = '';
  let swapTimer = null;

  const el = {
    mobileCatIcon: document.getElementById('mobileCatIcon'),
    mobileCatSelect: document.getElementById('mobile-category-select'),
    categoryTabs: document.getElementById('categoryTabs'),
    formulaHint: document.getElementById('formulaHint'),
    dataModeGroup: document.getElementById('dataModeGroup'),
    dataModeBtns: Array.from(document.querySelectorAll('[data-data-mode]')),
    precisionSelect: document.getElementById('precision-select'),
    clearResetBtn: document.getElementById('clearResetBtn'),
    clearResetLabel: document.getElementById('clearResetLabel'),

    fromCard: document.getElementById('fromCard'),
    fromUnit: document.getElementById('from-unit'),
    fromInput: document.getElementById('from-input'),
    fromSymbol: document.getElementById('fromSymbol'),
    fromCopyBtn: document.getElementById('fromCopyBtn'),
    fromCopyIcon: document.getElementById('fromCopyIcon'),
    fromCheckIcon: document.getElementById('fromCheckIcon'),
    fromCopyLabel: document.getElementById('fromCopyLabel'),
    fromWarning: document.getElementById('fromWarning'),

    swapBtn: document.getElementById('swapBtn'),

    toCard: document.getElementById('toCard'),
    toUnit: document.getElementById('to-unit'),
    toInput: document.getElementById('to-input'),
    toSymbol: document.getElementById('toSymbol'),
    toCopyBtn: document.getElementById('toCopyBtn'),
    toCopyIcon: document.getElementById('toCopyIcon'),
    toCheckIcon: document.getElementById('toCheckIcon'),
    toCopyLabel: document.getElementById('toCopyLabel'),
    toWarning: document.getElementById('toWarning'),

    lengthExtras: document.getElementById('lengthExtras'),
    fractionSection: document.getElementById('fractionSection'),
    fractionReadout: document.getElementById('fractionReadout'),
    fractionError: document.getElementById('fractionError'),
    fracBtns: Array.from(document.querySelectorAll('[data-frac-den]')),
    miniRulerSvg: document.getElementById('miniRulerSvg'),
    lengthPrompt: document.getElementById('lengthPrompt'),
    openInchRulerLink: document.getElementById('openInchRulerLink'),

    dataModeNote: document.getElementById('dataModeNote'),
    quickEqSection: document.getElementById('quickEqSection'),
    quickEqGrid: document.getElementById('quickEqGrid'),

    historyToggleBtn: document.getElementById('historyToggleBtn'),
    historyCount: document.getElementById('historyCount'),
    saveHistoryBtn: document.getElementById('saveHistoryBtn'),
    clearHistoryBtn: document.getElementById('clearHistoryBtn'),
    historyBody: document.getElementById('recent-conversions-list'),
  };

  function makeIconSvg(catId) {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${U.CATEGORY_ICON_SVGS[catId] || ''}</svg>`;
  }

  function copyText(text) {
    if (!text) return Promise.resolve(false);
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(() => true).catch(() => fallbackCopy(text));
    }
    return Promise.resolve(fallbackCopy(text));
  }

  function fallbackCopy(text) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }

  function formatRelativeTime(timestamp) {
    const diffSec = Math.max(0, Math.round((Date.now() - timestamp) / 1000));
    if (diffSec < 60) return 'Just now';
    const diffMin = Math.round(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.round(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ago`;
    return new Date(timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }

  function buildCategoriesOnce() {
    el.mobileCatSelect.innerHTML = '';
    el.categoryTabs.innerHTML = '';

    U.CATEGORIES.forEach((cat) => {
      const opt = document.createElement('option');
      opt.value = cat.id;
      opt.textContent = cat.name;
      el.mobileCatSelect.appendChild(opt);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.role = 'tab';
      btn.className = 'cat-tab';
      btn.dataset.catId = cat.id;
      btn.innerHTML = `${makeIconSvg(cat.id)}<span>${cat.name}</span>`;
      btn.addEventListener('click', () => handleSelectCategory(cat.id));
      el.categoryTabs.appendChild(btn);
    });
  }

  function populateUnitSelects() {
    const cat = U.getCategory(state.categoryId);
    const fill = (selectEl, selectedId) => {
      selectEl.innerHTML = '';
      cat.units.forEach((unit) => {
        const opt = document.createElement('option');
        opt.value = unit.id;
        opt.textContent = U.getUnitDisplayLabel(unit, state.dataMode);
        selectEl.appendChild(opt);
      });
      selectEl.value = selectedId;
    };
    fill(el.fromUnit, state.fromUnitId);
    fill(el.toUnit, state.toUnitId);
  }

  function renderMiniRuler(fraction) {
    const lines = ['<line x1="0" y1="19" x2="160" y2="19" stroke="var(--ruler-base)" stroke-width="1"/>'];
    for (let i = 0; i <= 16; i += 1) {
      const x = i * 10;
      const h = (i === 0 || i === 16) ? 14 : (i === 8 ? 11 : (i % 4 === 0 ? 8 : (i % 2 === 0 ? 6 : 4)));
      const sw = (i === 0 || i === 16 || i === 8) ? 1.25 : 0.85;
      lines.push(`<line x1="${x}" y1="${19 - h}" x2="${x}" y2="19" stroke="var(--ruler-tick)" stroke-width="${sw}"/>`);
    }
    if (fraction) {
      const pct = Math.min(100, Math.max(0, fraction.fractionDecimal * 100));
      const mx = pct * 1.6;
      lines.push(`<line x1="${mx}" y1="2" x2="${mx}" y2="19" stroke="var(--ruler-marker)" stroke-width="2"/>`);
      lines.push(`<circle cx="${mx}" cy="2" r="2.4" fill="var(--ruler-marker)"/>`);
    }
    el.miniRulerSvg.innerHTML = lines.join('');
  }

  function renderLengthExtras(numFrom) {
    const isLength = state.categoryId === 'length';
    el.lengthExtras.hidden = !isLength;
    if (!isLength) return;

    const involvesInches = state.fromUnitId === 'in' || state.toUnitId === 'in';
    el.fractionSection.hidden = !involvesInches;
    el.lengthPrompt.hidden = involvesInches;

    if (involvesInches) {
      const inchesVal = numFrom !== null ? C.convertValue(numFrom, 'length', state.fromUnitId, 'in') : null;
      const fraction = inchesVal !== null && Number.isFinite(inchesVal)
        ? C.toFractionalInch(inchesVal, state.fractionDen)
        : null;
      el.fractionReadout.textContent = fraction ? fraction.formatted : '—';
      if (fraction) {
        const err = Math.abs(fraction.errorInches) > 1e-7
          ? `${fraction.errorInches > 0 ? '+' : '−'}${C.formatDisplayNumber(Math.abs(fraction.errorInches), '4')} in`
          : 'exact';
        el.fractionError.textContent = `(${err})`;
        el.fractionError.hidden = false;
      } else {
        el.fractionError.hidden = true;
      }
      el.fracBtns.forEach((btn) => {
        btn.classList.toggle('is-active', Number(btn.dataset.fracDen) === state.fractionDen);
      });
      renderMiniRuler(fraction);
    }

    el.openInchRulerLink.setAttribute(
      'href',
      C.buildInchRulerHref(numFrom, state.fromUnitId, state.toUnitId, '../interactive-inch-ruler-v1/')
    );
  }

  function renderQuickEquivalents(numFrom) {
    const items = C.buildQuickEquivalents(
      numFrom,
      state.categoryId,
      state.fromUnitId,
      state.toUnitId,
      state.precision,
      state.dataMode
    );
    el.quickEqSection.hidden = items.length === 0;
    el.quickEqGrid.innerHTML = '';

    items.forEach((item) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'quick-eq-card';
      if (item.unitId === state.toUnitId) btn.classList.add('is-selected');
      btn.title = `Convert to ${item.label} (${item.symbol})`;

      const valSpan = document.createElement('span');
      valSpan.className = 'quick-eq-val';
      valSpan.textContent = item.formattedValue;

      const meta = document.createElement('span');
      meta.className = 'quick-eq-meta';
      const nameSpan = document.createElement('span');
      nameSpan.className = 'quick-eq-name';
      nameSpan.textContent = item.label;
      meta.appendChild(nameSpan);

      if (item.label.toLowerCase() !== item.symbol.toLowerCase()) {
        const sep = document.createElement('span');
        sep.textContent = '·';
        sep.setAttribute('aria-hidden', 'true');
        const symSpan = document.createElement('span');
        symSpan.className = 'quick-eq-sym';
        symSpan.textContent = item.symbol;
        meta.append(sep, symSpan);
      }

      btn.append(valSpan, meta);
      btn.addEventListener('click', () => handleToUnitChange(item.unitId));
      el.quickEqGrid.appendChild(btn);
    });
  }

  function renderHistory() {
    el.historyCount.textContent = String(state.history.length);
    el.historyToggleBtn.setAttribute('aria-expanded', String(state.historyExpanded));
    el.clearHistoryBtn.hidden = !(state.historyExpanded && state.history.length > 0);
    el.historyBody.hidden = !state.historyExpanded;

    const numFrom = C.parseValueForUnit(state.fromValue, state.categoryId, state.fromUnitId);
    const numTo = C.parseValueForUnit(state.toValue, state.categoryId, state.toUnitId);
    el.saveHistoryBtn.disabled = !(numFrom !== null && numTo !== null);

    if (!state.historyExpanded) return;

    if (state.history.length === 0) {
      el.historyBody.innerHTML =
        '<div class="history-empty"><p>No saved conversions yet.</p>' +
        '<small>Copy a result, finish editing, or press Save to log a conversion here.</small></div>';
      return;
    }

    const ul = document.createElement('ul');
    ul.className = 'history-list';

    state.history.forEach((entry) => {
      const cat = U.getCategory(entry.categoryId);
      const mode = entry.dataMode || 'decimal';
      const fromUnit = U.getUnit(cat, entry.fromUnitId);
      const toUnit = U.getUnit(cat, entry.toUnitId);
      const summary = `${entry.fromValue} ${U.getUnitSymbol(fromUnit, mode)} = ${entry.toValue} ${U.getUnitSymbol(toUnit, mode)}`;

      const li = document.createElement('li');
      li.className = 'history-item';

      const restoreBtn = document.createElement('button');
      restoreBtn.type = 'button';
      restoreBtn.className = 'history-restore-btn';

      const sumSpan = document.createElement('span');
      sumSpan.className = 'history-summary';
      sumSpan.textContent = summary;

      const metaSpan = document.createElement('span');
      metaSpan.className = 'history-meta';
      const parts = [cat.name];
      if (cat.id === 'data') parts.push(mode === 'binary' ? 'IEC' : 'SI');
      parts.push(formatRelativeTime(entry.timestamp));
      metaSpan.textContent = parts.join(' · ');

      restoreBtn.append(sumSpan, metaSpan);
      restoreBtn.addEventListener('click', () => handleRestoreEntry(entry));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'history-del-btn';
      delBtn.setAttribute('aria-label', `Remove ${summary} from history`);
      delBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></svg>';
      delBtn.addEventListener('click', () => handleDeleteEntry(entry.id));

      li.append(restoreBtn, delBtn);
      ul.appendChild(li);
    });

    el.historyBody.innerHTML = '';
    el.historyBody.appendChild(ul);
  }

  function render() {
    const cat = U.getCategory(state.categoryId);
    const fromUnit = U.getUnit(cat, state.fromUnitId);
    const toUnit = U.getUnit(cat, state.toUnitId);

    el.mobileCatSelect.value = state.categoryId;
    el.mobileCatIcon.innerHTML = makeIconSvg(state.categoryId);
    Array.from(el.categoryTabs.children).forEach((btn) => {
      const active = btn.dataset.catId === state.categoryId;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    el.formulaHint.textContent = C.getFormulaHint(cat, state.fromUnitId, state.toUnitId, state.dataMode);

    const isData = state.categoryId === 'data';
    el.dataModeGroup.hidden = !isData;
    el.dataModeNote.hidden = !isData;
    if (isData) {
      el.dataModeBtns.forEach((btn) => {
        btn.classList.toggle('is-active', btn.dataset.dataMode === state.dataMode);
      });
      el.dataModeNote.textContent = state.dataMode === 'decimal'
        ? 'Decimal (SI): 1 KB = 1,000 B · 1 MB = 1,000 KB · Used by storage manufacturers.'
        : 'Binary (IEC): 1 KiB = 1,024 B · 1 MiB = 1,024 KiB · Used by operating systems and memory.';
    }

    el.precisionSelect.value = state.precision;
    el.clearResetLabel.textContent = 'Clear';
    el.clearResetBtn.disabled = !(state.fromValue.trim().length > 0 || state.toValue.trim().length > 0);

    el.fromCard.classList.toggle('is-active', state.activeSide === 'from');
    el.toCard.classList.toggle('is-active', state.activeSide === 'to');

    if (el.fromInput.value !== state.fromValue) el.fromInput.value = state.fromValue;
    if (el.toInput.value !== state.toValue) el.toInput.value = state.toValue;
    el.fromSymbol.textContent = U.getUnitSymbol(fromUnit, state.dataMode);
    el.toSymbol.textContent = U.getUnitSymbol(toUnit, state.dataMode);
    el.fromUnit.value = state.fromUnitId;
    el.toUnit.value = state.toUnitId;
    el.fromCopyBtn.disabled = !state.fromValue.trim();
    el.toCopyBtn.disabled = !state.toValue.trim();

    const fromIsInch = state.categoryId === 'length' && state.fromUnitId === 'in';
    const toIsInch = state.categoryId === 'length' && state.toUnitId === 'in';
    const fromIsFoot = state.categoryId === 'length' && state.fromUnitId === 'ft';
    const toIsFoot = state.categoryId === 'length' && state.toUnitId === 'ft';
    el.fromInput.placeholder = fromIsInch ? '0 or 1 1/4' : (fromIsFoot ? "0 or 5' 6 1/2\"" : '0');
    el.toInput.placeholder = toIsInch ? '0 or 1 1/4' : (toIsFoot ? "0 or 5' 6 1/2\"" : '0');
    el.fromInput.title = fromIsInch
      ? 'Enter decimal or fraction (e.g. 1.25, 1 1/4, 3/8)'
      : fromIsFoot
        ? "Enter decimal feet, fraction, or feet & inches (e.g. 5.5, 5' 6\", 5' 6 1/2\")"
        : '';
    el.toInput.title = toIsInch
      ? 'Enter decimal or fraction (e.g. 1.25, 1 1/4, 3/8)'
      : toIsFoot
        ? "Enter decimal feet, fraction, or feet & inches (e.g. 5.5, 5' 6\", 5' 6 1/2\")"
        : '';

    const numFrom = C.parseValueForUnit(state.fromValue, state.categoryId, state.fromUnitId);
    const numTo = C.parseValueForUnit(state.toValue, state.categoryId, state.toUnitId);

    if (cat.isTemperature && numFrom !== null && C.convertValue(numFrom, 'temperature', state.fromUnitId, 'k') < -1e-9) {
      el.fromWarning.textContent = 'Below absolute zero (0 K / −273.15 °C)';
      el.fromWarning.hidden = false;
    } else {
      el.fromWarning.hidden = true;
    }

    if (cat.isTemperature && numTo !== null && C.convertValue(numTo, 'temperature', state.toUnitId, 'k') < -1e-9) {
      el.toWarning.textContent = 'Below absolute zero (0 K / −273.15 °C)';
      el.toWarning.hidden = false;
    } else {
      el.toWarning.hidden = true;
    }

    renderLengthExtras(numFrom);
    renderQuickEquivalents(numFrom);
    renderHistory();
  }

  function handleSelectCategory(nextId) {
    if (nextId === state.categoryId) return;
    categoryMemory[state.categoryId] = {
      fromUnitId: state.fromUnitId,
      toUnitId: state.toUnitId,
      fromValue: state.fromValue,
    };

    const nextCat = U.getCategory(nextId);
    const mem = categoryMemory[nextId];
    state.categoryId = nextId;
    state.fromUnitId = mem ? mem.fromUnitId : nextCat.defaultFrom;
    state.toUnitId = mem ? mem.toUnitId : nextCat.defaultTo;
    state.fromValue = mem ? mem.fromValue : nextCat.defaultValue;
    state.toValue = computeOther(state.fromValue, state.fromUnitId, state.toUnitId, nextId, state.precision, state.dataMode);
    state.activeSide = 'from';
    safeSet(STORAGE_KEYS.lastCategory, nextId);
    populateUnitSelects();
    render();
  }

  const FRAC_PATTERN = /[\/\u2044\u00bc-\u00be\u2150-\u215e]/;
  const FT_SHORTHAND_PATTERN = /['"\u2018\u2019\u201c\u201d\u2032\u2033\/\u2044\u00bc-\u00be\u2150-\u215e]|ft|feet|foot/i;

  function normalizeIfLeavingShorthand(val, prevUnitId, nextUnitId) {
    if (state.categoryId !== 'length' || prevUnitId === nextUnitId) return val;
    if (prevUnitId === 'in' && nextUnitId !== 'in' && FRAC_PATTERN.test(val)) {
      const parsed = C.parseInchInput(val);
      if (parsed !== null) return C.formatDisplayNumber(parsed, state.precision);
    }
    if (prevUnitId === 'ft' && nextUnitId !== 'ft' && FT_SHORTHAND_PATTERN.test(val)) {
      const parsed = C.parseFeetInput(val);
      if (parsed !== null) return C.formatDisplayNumber(parsed, state.precision);
    }
    return val;
  }

  function handleFromUnitChange(nextUnitId) {
    const prevUnitId = state.fromUnitId;
    state.fromUnitId = nextUnitId;
    if (state.activeSide === 'to') {
      state.fromValue = computeOther(state.toValue, state.toUnitId, nextUnitId, state.categoryId, state.precision, state.dataMode);
    } else {
      state.fromValue = normalizeIfLeavingShorthand(state.fromValue, prevUnitId, nextUnitId);
      state.toValue = computeOther(state.fromValue, nextUnitId, state.toUnitId, state.categoryId, state.precision, state.dataMode);
    }
    render();
  }

  function handleToUnitChange(nextUnitId) {
    const prevUnitId = state.toUnitId;
    state.toUnitId = nextUnitId;
    if (state.activeSide === 'to') {
      state.toValue = normalizeIfLeavingShorthand(state.toValue, prevUnitId, nextUnitId);
      state.fromValue = computeOther(state.toValue, nextUnitId, state.fromUnitId, state.categoryId, state.precision, state.dataMode);
    } else {
      state.toValue = computeOther(state.fromValue, state.fromUnitId, nextUnitId, state.categoryId, state.precision, state.dataMode);
    }
    render();
  }

  function logConversion(source) {
    const numFrom = C.parseValueForUnit(state.fromValue, state.categoryId, state.fromUnitId);
    const numTo = C.parseValueForUnit(state.toValue, state.categoryId, state.toUnitId);
    if (numFrom === null || numTo === null) return;

    const fromRaw = state.fromValue.trim();
    const toRaw = state.toValue.trim();
    const fromKeepText = state.categoryId === 'length' && (
      (state.fromUnitId === 'in' && FRAC_PATTERN.test(fromRaw)) ||
      (state.fromUnitId === 'ft' && FT_SHORTHAND_PATTERN.test(fromRaw))
    );
    const toKeepText = state.categoryId === 'length' && (
      (state.toUnitId === 'in' && FRAC_PATTERN.test(toRaw)) ||
      (state.toUnitId === 'ft' && FT_SHORTHAND_PATTERN.test(toRaw))
    );
    const formattedFrom = fromKeepText ? fromRaw : C.formatDisplayNumber(numFrom, state.precision);
    const formattedTo = toKeepText ? toRaw : C.formatDisplayNumber(numTo, state.precision);
    const key = `${state.categoryId}|${state.fromUnitId}|${state.toUnitId}|${formattedFrom}|${formattedTo}|${state.dataMode}`;
    if (source === 'auto' && lastBlurLogKey === key) return;
    lastBlurLogKey = key;

    const filtered = state.history.filter((entry) => !(
      entry.categoryId === state.categoryId &&
      entry.fromUnitId === state.fromUnitId &&
      entry.toUnitId === state.toUnitId &&
      entry.fromValue === formattedFrom &&
      entry.toValue === formattedTo &&
      (entry.dataMode || 'decimal') === (state.categoryId === 'data' ? state.dataMode : 'decimal')
    ));
    state.history = [{
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: Date.now(),
      categoryId: state.categoryId,
      fromUnitId: state.fromUnitId,
      toUnitId: state.toUnitId,
      fromValue: formattedFrom,
      toValue: formattedTo,
      dataMode: state.categoryId === 'data' ? state.dataMode : undefined,
    }].concat(filtered).slice(0, MAX_HISTORY_ITEMS);
    safeSet(STORAGE_KEYS.history, JSON.stringify(state.history));

    if (source === 'manual') state.historyExpanded = true;
    renderHistory();
  }

  function handleRestoreEntry(entry) {
    const mode = entry.dataMode || state.dataMode;
    state.categoryId = isValidCategoryId(entry.categoryId) ? entry.categoryId : 'length';
    safeSet(STORAGE_KEYS.lastCategory, state.categoryId);
    if (state.categoryId === 'data' && entry.dataMode) {
      state.dataMode = entry.dataMode;
      safeSet(STORAGE_KEYS.dataMode, entry.dataMode);
    }
    state.fromUnitId = entry.fromUnitId;
    state.toUnitId = entry.toUnitId;
    state.fromValue = entry.fromValue;
    state.toValue = computeOther(entry.fromValue, entry.fromUnitId, entry.toUnitId, state.categoryId, state.precision, mode);
    state.activeSide = 'from';
    populateUnitSelects();
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleDeleteEntry(id) {
    state.history = state.history.filter((item) => item.id !== id);
    safeSet(STORAGE_KEYS.history, JSON.stringify(state.history));
    renderHistory();
  }

  function flashCopyButton(btn, copyIcon, checkIcon, labelEl) {
    btn.classList.add('is-copied');
    copyIcon.hidden = true;
    checkIcon.hidden = false;
    labelEl.textContent = 'Copied!';
    clearTimeout(btn._copyTimer);
    btn._copyTimer = setTimeout(() => {
      btn.classList.remove('is-copied');
      copyIcon.hidden = false;
      checkIcon.hidden = true;
      labelEl.textContent = 'Copy';
    }, 1600);
  }

  // Event wiring
  el.mobileCatSelect.addEventListener('change', (e) => handleSelectCategory(e.target.value));
  el.fromUnit.addEventListener('change', (e) => handleFromUnitChange(e.target.value));
  el.toUnit.addEventListener('change', (e) => handleToUnitChange(e.target.value));

  el.fromInput.addEventListener('input', (e) => {
    state.activeSide = 'from';
    const { value, caret } = formatWithCaret(e.target, e.target.value);
    state.fromValue = value;
    state.toValue = computeOther(state.fromValue, state.fromUnitId, state.toUnitId, state.categoryId, state.precision, state.dataMode);
    render();
    if (caret !== null && document.activeElement === el.fromInput) {
      try { el.fromInput.setSelectionRange(caret, caret); } catch { /* ignore */ }
    }
  });
  el.fromInput.addEventListener('focus', () => {
    state.activeSide = 'from';
    el.fromCard.classList.add('is-active');
    el.toCard.classList.remove('is-active');
  });
  el.fromInput.addEventListener('blur', () => logConversion('auto'));

  el.toInput.addEventListener('input', (e) => {
    state.activeSide = 'to';
    const { value, caret } = formatWithCaret(e.target, e.target.value);
    state.toValue = value;
    state.fromValue = computeOther(state.toValue, state.toUnitId, state.fromUnitId, state.categoryId, state.precision, state.dataMode);
    render();
    if (caret !== null && document.activeElement === el.toInput) {
      try { el.toInput.setSelectionRange(caret, caret); } catch { /* ignore */ }
    }
  });
  el.toInput.addEventListener('focus', () => {
    state.activeSide = 'to';
    el.toCard.classList.add('is-active');
    el.fromCard.classList.remove('is-active');
  });
  el.toInput.addEventListener('blur', () => logConversion('auto'));

  el.fromCopyBtn.addEventListener('click', () => {
    copyText(state.fromValue.trim()).then((ok) => {
      if (ok) {
        flashCopyButton(el.fromCopyBtn, el.fromCopyIcon, el.fromCheckIcon, el.fromCopyLabel);
        logConversion('auto');
      }
    });
  });

  el.toCopyBtn.addEventListener('click', () => {
    copyText(state.toValue.trim()).then((ok) => {
      if (ok) {
        flashCopyButton(el.toCopyBtn, el.toCopyIcon, el.toCheckIcon, el.toCopyLabel);
        logConversion('auto');
      }
    });
  });

  el.swapBtn.addEventListener('click', () => {
    el.swapBtn.classList.add('is-swapping');
    if (swapTimer) clearTimeout(swapTimer);
    swapTimer = setTimeout(() => el.swapBtn.classList.remove('is-swapping'), 220);

    const prevFromUnit = state.fromUnitId;
    const prevToUnit = state.toUnitId;
    const prevFromValue = state.fromValue;
    const prevToValue = state.toValue;
    state.fromUnitId = prevToUnit;
    state.toUnitId = prevFromUnit;
    state.fromValue = prevToValue;
    state.toValue = prevFromValue;
    state.activeSide = state.activeSide === 'from' ? 'to' : 'from';
    render();
  });

  el.precisionSelect.addEventListener('change', (e) => {
    state.precision = e.target.value;
    safeSet(STORAGE_KEYS.precision, state.precision);
    if (state.activeSide === 'to') {
      state.fromValue = computeOther(state.toValue, state.toUnitId, state.fromUnitId, state.categoryId, state.precision, state.dataMode);
    } else {
      state.toValue = computeOther(state.fromValue, state.fromUnitId, state.toUnitId, state.categoryId, state.precision, state.dataMode);
    }
    render();
  });

  el.dataModeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.dataMode = btn.dataset.dataMode;
      safeSet(STORAGE_KEYS.dataMode, state.dataMode);
      populateUnitSelects();
      if (state.activeSide === 'to') {
        state.fromValue = computeOther(state.toValue, state.toUnitId, state.fromUnitId, state.categoryId, state.precision, state.dataMode);
      } else {
        state.toValue = computeOther(state.fromValue, state.fromUnitId, state.toUnitId, state.categoryId, state.precision, state.dataMode);
      }
      render();
    });
  });

  el.fracBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.fractionDen = Number(btn.dataset.fracDen);
      safeSet(STORAGE_KEYS.fractionDen, String(state.fractionDen));
      render();
    });
  });

  el.clearResetBtn.addEventListener('click', () => {
    if (!(state.fromValue.trim().length > 0 || state.toValue.trim().length > 0)) return;
    openConfirmModal({
      title: 'Clear Current Conversion?',
      message: 'This will clear the current <strong>From</strong> and <strong>To</strong> input values.',
      confirmLabel: 'Clear Inputs',
      onConfirm: () => {
        state.fromValue = '';
        state.toValue = '';
        state.activeSide = 'from';
        render();
        el.fromInput.focus();
      },
    });
  });

  el.historyToggleBtn.addEventListener('click', () => {
    state.historyExpanded = !state.historyExpanded;
    renderHistory();
  });

  el.saveHistoryBtn.addEventListener('click', () => logConversion('manual'));

  function openConfirmModal(opts) {
    const backdrop = document.createElement('div');
    backdrop.className = 'uc-confirm-backdrop';

    const dialog = document.createElement('div');
    dialog.className = 'uc-confirm-dialog';
    dialog.setAttribute('role', 'alertdialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-labelledby', 'ucConfirmTitle');

    const titleEl = document.createElement('h3');
    titleEl.id = 'ucConfirmTitle';
    titleEl.className = 'uc-confirm-title';
    titleEl.textContent = opts.title;

    const msgEl = document.createElement('p');
    msgEl.className = 'uc-confirm-msg';
    msgEl.innerHTML = opts.message;

    const actions = document.createElement('div');
    actions.className = 'uc-confirm-actions';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'uc-confirm-btn';
    cancelBtn.setAttribute('data-confirm', 'cancel');
    cancelBtn.textContent = 'Cancel';

    const confirmBtn = document.createElement('button');
    confirmBtn.type = 'button';
    confirmBtn.className = 'uc-confirm-btn uc-btn-danger';
    confirmBtn.setAttribute('data-confirm', 'delete');
    confirmBtn.textContent = opts.confirmLabel;

    actions.append(cancelBtn, confirmBtn);
    dialog.append(titleEl, msgEl, actions);
    backdrop.appendChild(dialog);

    const cleanup = () => {
      document.removeEventListener('keydown', onKeyDown);
      backdrop.remove();
    };
    const onKeyDown = (ev) => {
      if (ev.key === 'Escape') cleanup();
    };

    backdrop.addEventListener('click', (ev) => {
      if (ev.target === backdrop || ev.target.closest('button[data-confirm="cancel"]')) {
        cleanup();
        return;
      }
      if (ev.target.closest('button[data-confirm="delete"]')) {
        cleanup();
        opts.onConfirm();
      }
    });

    document.addEventListener('keydown', onKeyDown);
    document.body.appendChild(backdrop);
    cancelBtn.focus();
  }

  el.clearHistoryBtn.addEventListener('click', () => {
    const count = state.history.length;
    if (count === 0) return;
    const countText = `${count} ${count === 1 ? 'conversion' : 'conversions'}`;
    openConfirmModal({
      title: 'Clear Conversion History?',
      message: `This will permanently remove <strong>${countText}</strong> from your saved history. This cannot be undone.`,
      confirmLabel: 'Clear History',
      onConfirm: () => {
        state.history = [];
        safeSet(STORAGE_KEYS.history, JSON.stringify([]));
        lastBlurLogKey = '';
        renderHistory();
      },
    });
  });

  buildCategoriesOnce();
  populateUnitSelects();
  render();
})();
