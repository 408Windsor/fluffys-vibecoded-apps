(function () {
  'use strict';

  const M = window.RulerMath;

  const STORAGE_KEY = 'inch_ruler_v1_state';
  const VALID_PRECISIONS = [2, 4, 8, 16, 32, 64];
  const VALID_SCALES = [1, 2, 3, 4, 5];
  const VALID_LABEL_LEVELS = [1, 2, 4, 8, 16, 32, 64];
  const VALID_METRIC_UNITS = ['mm', 'cm', 'm'];

  const DEFAULTS = {
    precision: 16,
    scale: 2,
    labelLevel: 4,
    valueUnits: 100,
    metricUnit: 'mm',
  };

  function loadSavedState() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULTS };
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return { ...DEFAULTS };

      const precision = VALID_PRECISIONS.includes(parsed.precision) ? parsed.precision : DEFAULTS.precision;
      const scale = VALID_SCALES.includes(parsed.scale) ? parsed.scale : DEFAULTS.scale;
      const rawLabelLevel = VALID_LABEL_LEVELS.includes(parsed.labelLevel) ? parsed.labelLevel : DEFAULTS.labelLevel;
      const labelLevel = Math.min(rawLabelLevel, precision);
      const metricUnit = VALID_METRIC_UNITS.includes(parsed.metricUnit) ? parsed.metricUnit : DEFAULTS.metricUnit;
      const rawUnits = Number.isFinite(parsed.valueUnits) ? parsed.valueUnits : DEFAULTS.valueUnits;
      const valueUnits = M.snapInchesToUnits(rawUnits / M.BASE_UNITS_PER_INCH, scale, precision);

      return { precision, scale, labelLevel, valueUnits, metricUnit };
    } catch {
      return { ...DEFAULTS };
    }
  }

  function saveState() {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          precision: state.precision,
          scale: state.scale,
          labelLevel: state.labelLevel,
          valueUnits: state.valueUnits,
          metricUnit: state.metricUnit,
        })
      );
    } catch {
      // Ignore storage quota or privacy mode errors
    }
  }

  const saved = loadSavedState();

  // Defaults: Sixteenths (1/16 in), 2 in scale, 1 9/16" (100/64 in), mm, Quarters tick labels
  const state = {
    precision: saved.precision,
    scale: saved.scale,
    labelLevel: saved.labelLevel,
    valueUnits: saved.valueUnits,
    metricUnit: saved.metricUnit,
    isDragging: false,
    hoverUnits: null,
    searchQuery: '',
    submittedError: null,
  };

  const el = {
    card: document.getElementById('rulerCard'),
    legend: document.getElementById('rulerLegend'),
    searchForm: document.getElementById('measurementSearchForm'),
    searchInput: document.getElementById('measurement-search'),
    searchClearBtn: document.getElementById('searchClearBtn'),
    searchError: document.getElementById('measurement-search-error'),
    searchPreview: document.getElementById('measurement-search-preview'),

    scrollViewport: document.getElementById('rulerScrollViewport'),
    stage: document.getElementById('rulerStage'),
    body: document.getElementById('rulerBody'),
    floatingBadge: document.getElementById('rulerFloatingBadge'),
    fillBar: document.getElementById('rulerFillBar'),
    indicatorUpper: document.getElementById('rulerIndicatorUpper'),
    indicatorLower: document.getElementById('rulerIndicatorLower'),
    handle: document.getElementById('rulerHandle'),
    hoverGuideUpper: document.getElementById('rulerHoverGuideUpper'),
    hoverGuideLower: document.getElementById('rulerHoverGuideLower'),
    hoverPill: document.getElementById('rulerHoverPill'),
    ticksLayer: document.getElementById('rulerTicksLayer'),
    wholeLabels: document.getElementById('rulerWholeLabels'),

    readoutSimplified: document.getElementById('readoutSimplified'),
    readoutPrecisionLabel: document.getElementById('readoutPrecisionLabel'),
    readoutPrecision: document.getElementById('readoutPrecision'),
    readoutDecimal: document.getElementById('readoutDecimal'),
    readoutMetricRoundedLabel: document.getElementById('readoutMetricRoundedLabel'),
    readoutMetricRounded: document.getElementById('readoutMetricRounded'),
    readoutMetricStepLabel: document.getElementById('readoutMetricStepLabel'),
    readoutMetricStep: document.getElementById('readoutMetricStep'),
    readoutMetricExactLabel: document.getElementById('readoutMetricExactLabel'),
    readoutMetricExact: document.getElementById('readoutMetricExact'),
    metricButtons: Array.from(document.querySelectorAll('[data-metric-unit]')),
    resetDefaultsBtn: document.getElementById('resetDefaultsBtn'),
    resetDefaultsLabel: document.getElementById('resetDefaultsLabel'),

    densityHint: document.getElementById('labelDensityHint'),
  };

  let lastTicksKey = '';

  /* --------------------------------------------------------------------
     Custom Accessible Dropdown
     -------------------------------------------------------------------- */
  function createDropdown(config) {
    const root = document.getElementById(config.containerId);
    const btn = document.getElementById(config.buttonId);
    const menu = document.getElementById(config.menuId);
    const valueSpan = btn.querySelector('.dropdown-value');
    const options = config.options;

    let isOpen = false;
    let highlightedIndex = 0;

    function getCurrentIndex() {
      const idx = options.findIndex((o) => o.value === config.getValue());
      return idx >= 0 ? idx : 0;
    }

    function renderMenu() {
      const cur = config.getValue();
      menu.innerHTML = '';
      options.forEach((opt, idx) => {
        const li = document.createElement('li');
        li.role = 'option';
        li.setAttribute('aria-selected', String(opt.value === cur));
        li.className = 'dropdown-option';
        if (opt.value === cur) li.classList.add('is-selected');
        else if (idx === highlightedIndex) li.classList.add('is-highlighted');
        li.textContent = opt.label;
        li.addEventListener('mouseenter', () => {
          highlightedIndex = idx;
          updateHighlight();
        });
        li.addEventListener('click', () => {
          config.onChange(opt.value);
          close(true);
        });
        menu.appendChild(li);
      });
    }

    function updateHighlight() {
      const cur = config.getValue();
      Array.from(menu.children).forEach((li, idx) => {
        const isSelected = options[idx].value === cur;
        li.classList.toggle('is-selected', isSelected);
        li.classList.toggle('is-highlighted', !isSelected && idx === highlightedIndex);
      });
    }

    function open() {
      highlightedIndex = getCurrentIndex();
      renderMenu();
      const rect = btn.getBoundingClientRect();
      const estimatedMenuHeight = Math.min(options.length * 44 + 12, 320);
      const spaceBelow = window.innerHeight - rect.bottom - 12;
      const spaceAbove = rect.top - 12;
      menu.classList.toggle('is-upward', spaceBelow < estimatedMenuHeight && spaceAbove > spaceBelow);
      menu.hidden = false;
      isOpen = true;
      btn.classList.add('is-open');
      btn.setAttribute('aria-expanded', 'true');
      btn.setAttribute('aria-controls', config.menuId);
    }

    function close(returnFocus) {
      if (!isOpen) return;
      isOpen = false;
      menu.hidden = true;
      btn.classList.remove('is-open');
      btn.setAttribute('aria-expanded', 'false');
      btn.removeAttribute('aria-controls');
      if (returnFocus) btn.focus();
    }

    function syncLabel() {
      const opt = options.find((o) => o.value === config.getValue()) || options[0];
      valueSpan.textContent = opt.label;
      if (isOpen) renderMenu();
    }

    btn.addEventListener('click', () => (isOpen ? close(false) : open()));
    btn.addEventListener('keydown', (event) => {
      if (!isOpen) {
        if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
          event.preventDefault();
          open();
        }
        return;
      }
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        highlightedIndex = (highlightedIndex + 1) % options.length;
        updateHighlight();
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        highlightedIndex = (highlightedIndex - 1 + options.length) % options.length;
        updateHighlight();
      } else if (event.key === 'Home') {
        event.preventDefault();
        highlightedIndex = 0;
        updateHighlight();
      } else if (event.key === 'End') {
        event.preventDefault();
        highlightedIndex = options.length - 1;
        updateHighlight();
      } else if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        if (options[highlightedIndex]) {
          config.onChange(options[highlightedIndex].value);
          close(true);
        }
      } else if (event.key === 'Escape') {
        event.preventDefault();
        close(true);
      } else if (event.key === 'Tab') {
        close(false);
      }
    });

    document.addEventListener('pointerdown', (event) => {
      if (isOpen && !root.contains(event.target)) {
        close(false);
      }
    });

    return { syncLabel };
  }

  const precisionDropdown = createDropdown({
    containerId: 'precisionDropdown',
    buttonId: 'precision-select',
    menuId: 'precision-select-listbox',
    options: M.PRECISION_OPTIONS,
    getValue: () => state.precision,
    onChange: handlePrecisionChange,
  });

  const scaleDropdown = createDropdown({
    containerId: 'scaleDropdown',
    buttonId: 'scale-select',
    menuId: 'scale-select-listbox',
    options: M.SCALE_OPTIONS,
    getValue: () => state.scale,
    onChange: handleScaleChange,
  });

  const tickLabelsDropdown = createDropdown({
    containerId: 'tickLabelsDropdown',
    buttonId: 'tick-labels-select',
    menuId: 'tick-labels-select-listbox',
    options: M.LABEL_LEVEL_OPTIONS,
    getValue: () => state.labelLevel,
    onChange: handleLabelLevelChange,
  });

  /* --------------------------------------------------------------------
     State Actions
     -------------------------------------------------------------------- */
  function scrollActiveIntoView() {
    if (!el.scrollViewport || !el.scrollViewport.classList.contains('is-scrollable')) return;
    const maxUnits = state.scale * M.BASE_UNITS_PER_INCH;
    const ratio = state.valueUnits / maxUnits;
    const targetX = ratio * el.stage.clientWidth;
    const viewW = el.scrollViewport.clientWidth;
    const nextScrollLeft = Math.max(0, Math.min(el.stage.clientWidth - viewW, targetX - viewW / 2));
    el.scrollViewport.scrollLeft = nextScrollLeft;
  }

  function handlePrecisionChange(nextPrecision) {
    state.precision = nextPrecision;
    if (state.labelLevel > nextPrecision) {
      state.labelLevel = nextPrecision;
    }
    state.valueUnits = M.snapInchesToUnits(
      state.valueUnits / M.BASE_UNITS_PER_INCH,
      state.scale,
      nextPrecision
    );
    saveState();
    render();
  }

  function handleScaleChange(nextScale) {
    state.scale = nextScale;
    state.valueUnits = M.snapInchesToUnits(
      state.valueUnits / M.BASE_UNITS_PER_INCH,
      nextScale,
      state.precision
    );
    saveState();
    render();
    scrollActiveIntoView();
  }

  function handleLabelLevelChange(nextLabelLevel) {
    state.labelLevel = nextLabelLevel;
    if (nextLabelLevel > state.precision) {
      state.precision = nextLabelLevel;
      state.valueUnits = M.snapInchesToUnits(
        state.valueUnits / M.BASE_UNITS_PER_INCH,
        state.scale,
        nextLabelLevel
      );
    }
    saveState();
    render();
    scrollActiveIntoView();
  }

  function clientXToUnits(clientX) {
    const rect = el.stage.getBoundingClientRect();
    if (rect.width <= 0) return state.valueUnits;
    const rawRatio = (clientX - rect.left) / rect.width;
    const inches = rawRatio * state.scale;
    return M.snapInchesToUnits(inches, state.scale, state.precision);
  }

  /* --------------------------------------------------------------------
     Rendering
     -------------------------------------------------------------------- */
  let legendNodes = null;

  function buildLegendOnce() {
    if (legendNodes) return legendNodes;
    el.legend.innerHTML = '';
    legendNodes = M.LEGEND_ORDER.map((family) => {
      const style = M.FAMILY_STYLES[family];
      const isClickable = style.minPrecision !== 1;

      const dot = document.createElement('span');
      dot.className = 'legend-dot';
      dot.dataset.family = family;
      dot.setAttribute('aria-hidden', 'true');

      const label = document.createElement('span');
      label.className = 'legend-label';
      label.textContent = style.label;

      let btn = null;
      if (!isClickable) {
        const wrap = document.createElement('div');
        wrap.className = 'legend-static';
        wrap.append(dot, label);
        el.legend.appendChild(wrap);
      } else {
        btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'legend-btn';
        btn.title = `Switch precision to ${style.label.toLowerCase()} (1/${style.minPrecision} in)`;
        btn.append(dot, label);
        btn.addEventListener('click', () => handlePrecisionChange(style.minPrecision));
        el.legend.appendChild(btn);
      }

      return { family, minPrecision: style.minPrecision, dot, label, btn };
    });
    return legendNodes;
  }

  function renderLegend() {
    const activeFamily = M.getTickFamily(state.valueUnits);
    const nodes = buildLegendOnce();

    for (let i = 0; i < nodes.length; i += 1) {
      const node = nodes[i];
      const isEnabled = node.minPrecision <= state.precision;
      const isCurrent = !state.isDragging && activeFamily === node.family;

      node.dot.style.opacity = isEnabled ? '1' : '0.25';
      node.label.classList.toggle('is-disabled', !isEnabled);
      node.label.classList.toggle('is-current', isEnabled && isCurrent);
      if (node.btn) {
        node.btn.setAttribute('aria-pressed', String(state.precision === node.minPrecision));
      }
    }
  }

  function renderSearchFeedback() {
    const hasQuery = state.searchQuery.length > 0;
    el.searchClearBtn.hidden = !hasQuery;

    if (state.submittedError) {
      el.searchInput.classList.add('is-error');
      el.searchInput.setAttribute('aria-invalid', 'true');
      el.searchInput.setAttribute('aria-describedby', 'measurement-search-error');
      el.searchError.textContent = state.submittedError;
      el.searchError.hidden = false;
      el.searchPreview.hidden = true;
      return;
    }

    el.searchInput.classList.remove('is-error');
    el.searchInput.removeAttribute('aria-invalid');
    el.searchError.hidden = true;

    if (!state.searchQuery.trim()) {
      el.searchInput.removeAttribute('aria-describedby');
      el.searchPreview.hidden = true;
      return;
    }

    const preview = M.parseMeasurementQuery(state.searchQuery);
    if (preview && preview.ok) {
      el.searchInput.setAttribute('aria-describedby', 'measurement-search-preview');
      el.searchPreview.innerHTML =
        `<span>Press Enter to jump to <strong>${preview.displayValue}</strong> ` +
        `<span aria-hidden="true">&middot;</span> 1/${preview.precision} in precision ` +
        `<span aria-hidden="true">&middot;</span> ${preview.scale} in scale</span>`;
      el.searchPreview.hidden = false;
    } else {
      el.searchInput.removeAttribute('aria-describedby');
      el.searchPreview.hidden = true;
    }
  }

  const FINE_TO_COARSE = ['sixtyFourth', 'thirtySecond', 'sixteenth', 'eighth', 'quarter', 'half'];
  const MIN_LABEL_GAP = {
    half: 34,
    quarter: 36,
    eighth: 40,
    sixteenth: 44,
    thirtySecond: 48,
    sixtyFourth: 48,
  };
  // Minimum horizontal spacing (px) between consecutive odd ticks of a family before auto-hiding its labels
  const MIN_ODD_SPACING_TO_LABEL = {
    half: 0,
    quarter: 0,
    eighth: 14,
    sixteenth: 16,
    thirtySecond: 18,
    sixtyFourth: 18,
  };

  function computeTickLayout(stageWidth, scale, precision, effectiveLabelLevel) {
    const pxPerInch = stageWidth / scale;
    const isClassic = effectiveLabelLevel <= 4 && stageWidth >= 480;

    if (isClassic) {
      const families = {};
      FINE_TO_COARSE.forEach((fam) => {
        const den = M.FAMILY_DENOMINATORS[fam];
        if (den > precision) return;
        const showLabel = den <= effectiveLabelLevel && (fam !== 'quarter' || scale <= 4 || stageWidth >= 600);
        families[fam] = {
          showLabel,
          tiers: 1,
          tierPitch: 0,
          baseTickHeight: M.TICK_HEIGHTS[fam],
          labelOffset: 9,
          fontClass: scale >= 4 ? 'is-dense' : '',
          useHalo: false,
        };
      });
      return {
        bodyHeight: 136,
        wholeHeight: M.TICK_HEIGHTS.whole,
        families,
        hint: null,
        hasHiddenLabels: false,
        signature: `classic:${stageWidth >= 640 ? 'd' : 'm'}`,
      };
    }

    const families = {};
    const hiddenFamilies = [];
    let cursorY = 14;

    FINE_TO_COARSE.forEach((fam) => {
      const den = M.FAMILY_DENOMINATORS[fam];
      if (den > precision) return;
      const oddSpacing = (2 * pxPerInch) / den;
      const requested = den <= effectiveLabelLevel;
      const tooCrowded = requested && oddSpacing < MIN_ODD_SPACING_TO_LABEL[fam];

      if (tooCrowded) {
        hiddenFamilies.push(fam);
      }

      const showLabel = requested && !tooCrowded;

      if (!showLabel) {
        const tickHeight = cursorY + 12;
        families[fam] = {
          showLabel: false,
          tiers: 1,
          tierPitch: 0,
          baseTickHeight: tickHeight,
          labelOffset: 0,
          fontClass: '',
          useHalo: false,
        };
        cursorY = tickHeight + 4;
        return;
      }

      // Always render upright, horizontal labels with generous breathing room between pills
      const minGap = MIN_LABEL_GAP[fam];
      const tiers = Math.min(3, Math.max(1, Math.ceil(minGap / oddSpacing)));
      const tierPitch = den >= 32 ? 22 : 21;
      const baseTickHeight = cursorY + 8;

      let fontClass = 'is-coarse-band';
      if (den >= 32) {
        fontClass = oddSpacing * tiers >= 52 ? 'is-fine is-fine-roomy' : 'is-fine';
      } else if (den >= 16) {
        fontClass = 'is-halo is-dense';
      } else {
        fontClass = 'is-halo is-coarse-band';
      }

      families[fam] = {
        showLabel: true,
        tiers,
        tierPitch,
        baseTickHeight,
        labelOffset: 5,
        fontClass,
        useHalo: den <= 16,
      };

      cursorY = baseTickHeight + tiers * tierPitch + 6;
    });

    let hint = null;
    if (hiddenFamilies.length > 0) {
      const coarsestHidden = hiddenFamilies[hiddenFamilies.length - 1];
      const finestHidden = hiddenFamilies[0];
      const hiddenDen = M.FAMILY_DENOMINATORS[finestHidden];
      const hiddenNames = hiddenFamilies.map((f) => M.getPrecisionShortName(M.FAMILY_DENOMINATORS[f])).join(' & ');
      const maxReadableScale = Math.floor((2 * stageWidth) / (hiddenDen * MIN_ODD_SPACING_TO_LABEL[finestHidden]));
      if (maxReadableScale >= 1 && maxReadableScale < scale) {
        const rangeText = maxReadableScale === 1 ? '1 in' : `1–${maxReadableScale} in`;
        hint = `${hiddenNames} tick labels are hidden at ${scale} in scale to prevent crowding — switch Ruler scale to ${rangeText} to show them (hover or drag to inspect any tick).`;
      } else {
        const coarserLabel = M.getPrecisionShortName(M.FAMILY_DENOMINATORS[coarsestHidden]);
        hint = `${coarserLabel} tick labels are hidden on this screen width to prevent crowding — widen the window or rotate to landscape to show them.`;
      }
    }

    const wholeHeight = Math.max(122, cursorY + 4);
    const bodyHeight = wholeHeight + 14;
    const sigParts = FINE_TO_COARSE.filter((f) => families[f]).map((f) => {
      const cfg = families[f];
      return `${f[0]}${cfg.showLabel ? 1 : 0}${cfg.tiers}${cfg.baseTickHeight}`;
    });

    return {
      bodyHeight,
      wholeHeight,
      families,
      hint,
      hasHiddenLabels: hiddenFamilies.length > 0,
      signature: `${bodyHeight}:${stageWidth}:${sigParts.join(',')}`,
    };
  }

  function renderTicks() {
    const effectiveLabelLevel = Math.min(state.labelLevel, state.precision);
    const viewportWidth = Math.max(
      240,
      (el.scrollViewport && el.scrollViewport.clientWidth) || (window.innerWidth - 64)
    );
    const targetStageWidth = viewportWidth;
    const isScrollable = false;

    if (el.scrollViewport) {
      el.scrollViewport.classList.remove('is-scrollable');
    }
    el.stage.style.width = '';

    const layout = computeTickLayout(targetStageWidth, state.scale, state.precision, effectiveLabelLevel);
    const ticksKey = `${state.scale}:${state.precision}:${effectiveLabelLevel}:${layout.signature}`;
    const maxUnits = state.scale * M.BASE_UNITS_PER_INCH;
    const isUltraDense = state.precision === 64 || (state.precision === 32 && state.scale >= 4);

    if (el.body) {
      el.body.style.height = `${layout.bodyHeight}px`;
    }
    if (el.densityHint) {
      el.densityHint.textContent = layout.hint || '';
      el.densityHint.hidden = !layout.hint;
    }

    if (ticksKey !== lastTicksKey) {
      lastTicksKey = ticksKey;
      const ticks = M.generateRulerTicks(state.scale, state.precision);
      const ticksFrag = document.createDocumentFragment();
      const wholeFrag = document.createDocumentFragment();

      ticks.forEach((tick) => {
        const left = `${tick.ratio * 100}%`;
        const anchor = document.createElement('div');
        anchor.className = 'tick-anchor';
        anchor.style.left = left;
        anchor.dataset.units = String(tick.units);
        anchor.dataset.family = tick.family;
        anchor.setAttribute('aria-hidden', 'true');

        const line = document.createElement('div');
        line.className = 'tick-line';

        const cfg = layout.families[tick.family];
        let tickHeight = layout.wholeHeight;
        let tierIndex = 0;

        if (tick.family !== 'whole' && cfg) {
          if (cfg.showLabel && cfg.tiers > 1) {
            const step = M.BASE_UNITS_PER_INCH / tick.denominator;
            const oddIdx = Math.round((tick.units / step - 1) / 2);
            tierIndex = ((oddIdx % cfg.tiers) + cfg.tiers) % cfg.tiers;
            tickHeight = cfg.baseTickHeight + tierIndex * cfg.tierPitch;
          } else {
            tickHeight = cfg.baseTickHeight;
          }
        }

        line.style.height = `${tickHeight}px`;

        // Crisp tick stroke widths
        let desktopW = '1.75px';
        let mobileW = '1.5px';
        if (tick.family === 'whole') {
          desktopW = '2.5px';
          mobileW = state.scale >= 4 && !isScrollable ? '1.5px' : '2px';
        } else if (tick.family === 'half') {
          desktopW = '2px';
          mobileW = state.scale >= 4 && !isScrollable ? '1.25px' : '1.75px';
        } else if (tick.family === 'quarter') {
          desktopW = '1.75px';
          mobileW = isUltraDense && !isScrollable ? '1px' : '1.25px';
        } else if (tick.family === 'sixtyFourth') {
          desktopW = effectiveLabelLevel >= 64 ? '1.25px' : '1px';
          mobileW = effectiveLabelLevel >= 64 ? '1px' : '0.75px';
        } else if (tick.family === 'thirtySecond') {
          desktopW = effectiveLabelLevel >= 32 ? '1.25px' : (state.scale >= 4 ? '1px' : '1.25px');
          mobileW = effectiveLabelLevel >= 32 ? '1px' : (state.scale >= 4 ? '0.75px' : '1px');
        } else if (isUltraDense || (state.scale >= 4 && state.precision >= 16)) {
          desktopW = '1.25px';
          mobileW = '1px';
        }
        const useDesktop = window.innerWidth >= 640 || isScrollable;
        line.style.width = useDesktop ? desktopW : mobileW;
        line.dataset.dw = desktopW;
        line.dataset.mw = mobileW;
        anchor.appendChild(line);

        if (tick.family !== 'whole' && cfg && cfg.showLabel && tick.label) {
          const span = document.createElement('span');
          span.className = 'tick-label';
          if (cfg.fontClass) span.className += ` ${cfg.fontClass}`;
          if (cfg.useHalo) span.classList.add('is-halo');
          span.style.top = `${tickHeight + cfg.labelOffset}px`;
          span.textContent = tick.label;
          anchor.appendChild(span);
        }

        ticksFrag.appendChild(anchor);

        if (tick.family === 'whole') {
          const wLabel = document.createElement('span');
          wLabel.className = 'whole-label';
          if (tick.units === 0) wLabel.classList.add('is-first');
          else if (tick.units === maxUnits) wLabel.classList.add('is-last');
          else wLabel.classList.add('is-mid');
          wLabel.style.left = left;
          wLabel.textContent = tick.label;
          wholeFrag.appendChild(wLabel);
        }
      });

      el.ticksLayer.innerHTML = '';
      el.ticksLayer.appendChild(ticksFrag);
      el.wholeLabels.innerHTML = '';
      el.wholeLabels.appendChild(wholeFrag);
    }

    // Update tick active opacity without rebuilding DOM nodes
    const useDesktop = window.innerWidth >= 640 || isScrollable;
    Array.from(el.ticksLayer.children).forEach((anchor) => {
      const units = Number(anchor.dataset.units);
      const family = anchor.dataset.family;
      const line = anchor.firstElementChild;
      if (!line) return;
      line.style.width = useDesktop ? line.dataset.dw : line.dataset.mw;
      if (units === state.valueUnits) line.style.opacity = '1';
      else if (family === 'sixtyFourth') line.style.opacity = effectiveLabelLevel >= 64 ? '0.68' : (state.scale >= 4 ? '0.50' : '0.72');
      else if (family === 'thirtySecond') line.style.opacity = effectiveLabelLevel >= 32 ? '0.78' : (state.scale >= 4 ? '0.68' : '0.84');
      else line.style.opacity = '0.90';
    });
  }

  function renderHoverGuide() {
    const maxUnits = state.scale * M.BASE_UNITS_PER_INCH;
    const show = !state.isDragging && state.hoverUnits !== null && state.hoverUnits !== state.valueUnits;
    el.hoverGuideUpper.hidden = !show;
    el.hoverGuideLower.hidden = !show;
    if (!show) return;
    const pct = `${(state.hoverUnits / maxUnits) * 100}%`;
    el.hoverGuideUpper.style.left = pct;
    el.hoverGuideLower.style.left = pct;
    el.hoverPill.textContent = M.formatSimplified(state.hoverUnits, '"');
  }

  function renderStageIndicators() {
    const maxUnits = state.scale * M.BASE_UNITS_PER_INCH;
    const percent = Math.max(0, Math.min(100, (state.valueUnits / maxUnits) * 100));
    const activeFamily = M.getTickFamily(state.valueUnits);
    const formattedValue = M.formatSimplified(state.valueUnits, '"');

    el.stage.dataset.activeFamily = activeFamily;
    el.stage.classList.toggle('is-dragging', state.isDragging);
    el.stage.setAttribute('aria-valuemax', String(state.scale));
    el.stage.setAttribute('aria-valuenow', String(Number((state.valueUnits / M.BASE_UNITS_PER_INCH).toFixed(6))));
    el.stage.setAttribute('aria-valuetext', M.formatSimplified(state.valueUnits, ' in'));

    el.floatingBadge.textContent = formattedValue;
    el.floatingBadge.style.left = `${percent}%`;
    if (percent < 10) el.floatingBadge.style.transform = 'translateX(0%)';
    else if (percent > 90) el.floatingBadge.style.transform = 'translateX(-100%)';
    else el.floatingBadge.style.transform = 'translateX(-50%)';

    el.fillBar.style.width = `${percent}%`;
    el.fillBar.classList.toggle('is-empty', state.valueUnits <= 0);

    el.indicatorUpper.style.left = `${percent}%`;
    el.indicatorLower.style.left = `${percent}%`;

    el.handle.style.left = `${percent}%`;
    el.handle.style.transform = `translateX(-50%) ${state.isDragging ? 'scale(1.12)' : 'scale(1)'}`;

    renderTicks();
    renderHoverGuide();
  }

  function renderReadouts() {
    el.readoutSimplified.textContent = M.formatSimplified(state.valueUnits, ' in');
    el.readoutPrecisionLabel.textContent = M.getPrecisionShortName(state.precision);
    el.readoutPrecision.textContent = M.formatAtPrecision(state.valueUnits, state.precision);
    el.readoutDecimal.textContent = M.formatDecimal(state.valueUnits);

    el.readoutMetricRoundedLabel.textContent = `Rounded (${state.metricUnit})`;
    el.readoutMetricRounded.textContent = M.formatMetricRounded(state.valueUnits, state.metricUnit);
    el.readoutMetricStepLabel.textContent = `Per 1/${state.precision} in`;
    el.readoutMetricStep.textContent = M.formatMetricStep(state.precision, state.metricUnit);
    el.readoutMetricExactLabel.textContent = `Exact (${state.metricUnit})`;
    el.readoutMetricExact.textContent = M.formatMetricExact(state.valueUnits, state.metricUnit);

    el.metricButtons.forEach((btn) => {
      const selected = btn.dataset.metricUnit === state.metricUnit;
      btn.classList.toggle('is-selected', selected);
      btn.setAttribute('aria-pressed', String(selected));
    });
  }

  function render() {
    renderLegend();
    renderSearchFeedback();
    renderStageIndicators();
    renderReadouts();
    precisionDropdown.syncLabel();
    scaleDropdown.syncLabel();
    tickLabelsDropdown.syncLabel();
  }

  /* --------------------------------------------------------------------
     Event Wiring
     -------------------------------------------------------------------- */
  el.searchForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const result = M.parseMeasurementQuery(state.searchQuery);
    if (!result.ok) {
      state.submittedError = result.error;
      renderSearchFeedback();
      return;
    }
    state.submittedError = null;
    state.precision = result.precision;
    state.scale = result.scale;
    state.valueUnits = result.units;
    if (result.metricUnit) state.metricUnit = result.metricUnit;
    state.searchQuery = '';
    el.searchInput.value = '';
    saveState();
    render();
    scrollActiveIntoView();
  });

  el.searchInput.addEventListener('input', (event) => {
    state.searchQuery = event.target.value;
    if (state.submittedError) state.submittedError = null;
    renderSearchFeedback();
  });

  el.searchClearBtn.addEventListener('click', () => {
    state.searchQuery = '';
    state.submittedError = null;
    el.searchInput.value = '';
    el.searchInput.focus();
    renderSearchFeedback();
  });

  el.stage.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    if (
      el.scrollViewport &&
      el.scrollViewport.classList.contains('is-scrollable') &&
      event.pointerType === 'touch' &&
      el.body &&
      el.body.contains(event.target)
    ) {
      return;
    }
    event.preventDefault();
    el.stage.setPointerCapture(event.pointerId);
    state.isDragging = true;
    state.hoverUnits = null;
    state.valueUnits = clientXToUnits(event.clientX);
    render();
  });

  el.stage.addEventListener('pointermove', (event) => {
    const next = clientXToUnits(event.clientX);
    if (state.isDragging) {
      if (next !== state.valueUnits) {
        state.valueUnits = next;
        render();
      }
    } else if (next !== state.hoverUnits) {
      state.hoverUnits = next;
      renderHoverGuide();
    }
  });

  function endDrag(event) {
    if (el.stage.hasPointerCapture && el.stage.hasPointerCapture(event.pointerId)) {
      el.stage.releasePointerCapture(event.pointerId);
    }
    if (state.isDragging) {
      state.isDragging = false;
      saveState();
      renderLegend();
      renderStageIndicators();
    }
  }

  el.stage.addEventListener('pointerup', endDrag);
  el.stage.addEventListener('pointercancel', endDrag);
  el.stage.addEventListener('pointerleave', () => {
    if (!state.isDragging && state.hoverUnits !== null) {
      state.hoverUnits = null;
      renderHoverGuide();
    }
  });

  el.stage.addEventListener('keydown', (event) => {
    const maxUnits = state.scale * M.BASE_UNITS_PER_INCH;
    const step = M.BASE_UNITS_PER_INCH / state.precision;
    let next = state.valueUnits;
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
      event.preventDefault();
      next = Math.min(maxUnits, state.valueUnits + step);
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
      event.preventDefault();
      next = Math.max(0, state.valueUnits - step);
    } else if (event.key === 'Home') {
      event.preventDefault();
      next = 0;
    } else if (event.key === 'End') {
      event.preventDefault();
      next = maxUnits;
    } else {
      return;
    }
    if (next !== state.valueUnits) {
      state.valueUnits = next;
      saveState();
      render();
      scrollActiveIntoView();
    }
  });

  el.metricButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.metricUnit = btn.dataset.metricUnit;
      saveState();
      renderReadouts();
    });
  });

  let resetTimer = null;
  if (el.resetDefaultsBtn) {
    el.resetDefaultsBtn.addEventListener('click', () => {
      state.precision = DEFAULTS.precision;
      state.scale = DEFAULTS.scale;
      state.labelLevel = DEFAULTS.labelLevel;
      state.valueUnits = DEFAULTS.valueUnits;
      state.metricUnit = DEFAULTS.metricUnit;
      state.searchQuery = '';
      state.submittedError = null;
      el.searchInput.value = '';
      try {
        window.localStorage.removeItem(STORAGE_KEY);
      } catch {
        // Ignore storage errors
      }
      if (el.scrollViewport) el.scrollViewport.scrollLeft = 0;
      render();
      if (el.resetDefaultsLabel) {
        el.resetDefaultsLabel.textContent = 'Reset!';
        if (resetTimer) clearTimeout(resetTimer);
        resetTimer = setTimeout(() => {
          el.resetDefaultsLabel.textContent = 'Reset defaults';
        }, 1200);
      }
    });
  }

  if (typeof ResizeObserver !== 'undefined' && el.scrollViewport) {
    const ro = new ResizeObserver(() => renderTicks());
    ro.observe(el.scrollViewport);
  } else {
    window.addEventListener('resize', () => renderTicks());
  }

  // Support deep-link prefill via ?q= (e.g., ../interactive-inch-ruler-v1/?q=30mm from Unit Converter)
  function applyQueryParamOnBoot() {
    try {
      const q = new URLSearchParams(window.location.search).get('q');
      if (!q || !q.trim()) return;
      const result = M.parseMeasurementQuery(q);
      if (result && result.ok) {
        state.precision = result.precision;
        if (state.labelLevel > result.precision) state.labelLevel = result.precision;
        state.scale = result.scale;
        state.valueUnits = result.units;
        if (result.metricUnit) state.metricUnit = result.metricUnit;
        state.searchQuery = '';
        state.submittedError = null;
        el.searchInput.value = '';
      } else {
        state.searchQuery = q;
        el.searchInput.value = q;
        state.submittedError = (result && result.error) || 'Could not parse linked measurement.';
      }
    } catch {
      // Ignore malformed query strings
    }
  }

  applyQueryParamOnBoot();
  render();
})();
