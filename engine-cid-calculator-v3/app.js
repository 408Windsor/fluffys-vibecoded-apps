(function () {
  'use strict';

  const C = window.CIDCalc;
  const ENGINES = window.ENGINE_CATALOG || window.FORD_ENGINES || [];
  const BRANDS = window.ENGINE_BRANDS || ['Ford'];
  const FAMILIES = window.ENGINE_FAMILIES || ['All'];
  const FAMILY_INTRO_YEAR = window.ENGINE_FAMILY_INTRO_YEAR || {};
  const SPECIFIC_FAMILIES = FAMILIES.filter((f) => f !== 'All');

  const STORAGE_KEY_COMPARISON = 'ecid_v3_comparison_builds';
  const STORAGE_KEY_COMPARISON_NAMES = 'ecid_v3_comparison_page_names';
  const STORAGE_KEY_COMPARISON_BASELINES = 'ecid_v3_comparison_page_baselines';
  const STORAGE_KEY_UNIT = 'ecid_v3_unit';
  const PRESET_SCHEMA = 'engine-cid-calculator.build-preset';
  const PRESET_VERSION = 2;
  const MIN_COMPARISON_BUILDS = 5;
  const HARD_MAX_COMPARISON_BUILDS = 38;

  function getBuildsPerPage() {
    const w = typeof window !== 'undefined' ? window.innerWidth : 1920;
    if (w >= 3400) return 16;
    if (w >= 2900) return 14;
    if (w >= 2500) return 11;
    if (w >= 2200) return 9;
    if (w >= 1800) return 8;
    if (w >= 1500) return 6;
    return MIN_COMPARISON_BUILDS;
  }

  function getComparisonPagination(totalCount, perPage, requestedPage) {
    if (totalCount <= perPage) {
      const indices = [];
      for (let i = 0; i < totalCount; i += 1) indices.push(i);
      return { page: 0, totalPages: 1, indices, pages: [{ page: 0, label: `1–${totalCount}` }] };
    }

    const extraSlots = Math.max(1, perPage - 1);
    const totalPages = 1 + Math.ceil((totalCount - perPage) / extraSlots);
    const page = Math.max(0, Math.min(totalPages - 1, requestedPage || 0));

    const pages = [{ page: 0, label: `1–${perPage}` }];
    for (let p = 1; p < totalPages; p += 1) {
      const start = perPage + (p - 1) * extraSlots;
      const end = Math.min(totalCount - 1, start + extraSlots - 1);
      pages.push({ page: p, label: start === end ? `${start + 1}` : `${start + 1}–${end + 1}` });
    }

    const indices = [];
    if (page === 0) {
      for (let i = 0; i < perPage; i += 1) indices.push(i);
    } else {
      indices.push(0); // keep #1 Baseline pinned on every tab
      const start = perPage + (page - 1) * extraSlots;
      const end = Math.min(totalCount - 1, start + extraSlots - 1);
      for (let i = start; i <= end; i += 1) indices.push(i);
    }

    return { page, totalPages, indices, pages };
  }

  function defaultAspirationForEngine(engine) {
    if (!engine) return 'na';
    if (engine.defaultAspiration && C.ASPIRATION_OPTIONS.some((a) => a.id === engine.defaultAspiration)) {
      return engine.defaultAspiration;
    }
    return (engine.defaultBoostPsi || 0) > 0.05 ? 'supercharged' : 'na';
  }

  function defaultFuelForEngine(engine) {
    if (!engine) return '91';
    if (engine.defaultFuelType && C.FUEL_TYPES.some((f) => f.id === engine.defaultFuelType)) {
      return engine.defaultFuelType;
    }
    return (engine.defaultBoostPsi || 0) > 0.05 ? '93' : '91';
  }

  function defaultFuelDeliveryForEngine(engine) {
    if (engine && engine.defaultFuelDelivery && C.FUEL_DELIVERY_OPTIONS.some((d) => d.id === engine.defaultFuelDelivery)) {
      return engine.defaultFuelDelivery;
    }
    return 'port-efi';
  }

  function defaultHeadMaterialForEngine(engine) {
    if (engine && engine.defaultHeadMaterial && C.HEAD_MATERIALS.some((h) => h.id === engine.defaultHeadMaterial)) {
      return engine.defaultHeadMaterial;
    }
    return 'aluminum';
  }

  function defaultIntercooledForEngine(engine) {
    if (engine && typeof engine.defaultIntercooled === 'boolean') return engine.defaultIntercooled;
    return defaultAspirationForEngine(engine) === 'turbo';
  }

  function defaultDieselTierForEngine(engine) {
    if (engine && engine.defaultDieselTier && C.DIESEL_BUILD_TIERS.some((t) => t.id === engine.defaultDieselTier)) {
      return engine.defaultDieselTier;
    }
    return 'diesel-stock';
  }

  const CRANK_CATEGORY_ORDER = ['factory-crank-swap', 'stroker-crank'];
  const CRANK_CATEGORY_LABELS = {
    'factory-crank-swap': 'Factory Crank Swaps',
    'stroker-crank': 'Aftermarket Stroker Cranks',
  };

  const BORE_CATEGORY_ORDER = ['stroker-overbore', 'oem-bore-swap', 'aftermarket-bore'];
  const BORE_CATEGORY_LABELS = {
    'stroker-overbore': 'Stroker Overbore Specs',
    'oem-bore-swap': 'OEM Block Bore Swaps',
    'aftermarket-bore': 'Aftermarket / Sleeved Bore Swaps',
  };

  const DEFAULT_ENGINE = ENGINES.find((e) => e.id === 'win-302') || ENGINES[0];

  /* ------------------------------------------------------------------------
     State
     ------------------------------------------------------------------------ */
  const state = {
    unit: loadUnit(),
    selectedBrand: DEFAULT_ENGINE.brand,
    selectedFamily: 'All',
    engineSearch: '',
    sortMode: 'default',
    selectedEngineId: DEFAULT_ENGINE.id,
    baseBoreIn: DEFAULT_ENGINE.boreIn,
    overboreIn: 0,
    strokeIn: DEFAULT_ENGINE.strokeIn,
    deckHeightIn: DEFAULT_ENGINE.deckHeightIn,
    rodLengthIn: DEFAULT_ENGINE.rodLengthIn,
    cylinders: DEFAULT_ENGINE.cylinders,
    activeCrankSwapId: 'stock',
    activeBoreSwapId: 'stock',
    activeDeckSwapId: 'stock',
    powerExpanded: false,
    powerHeadTierId: C.mapLegacyTierId(DEFAULT_ENGINE.defaultTier).headTierId,
    powerCamProfileId: C.mapLegacyTierId(DEFAULT_ENGINE.defaultTier).camProfileId,
    powerDieselTierId: defaultDieselTierForEngine(DEFAULT_ENGINE),
    powerHeadMaterialId: defaultHeadMaterialForEngine(DEFAULT_ENGINE),
    powerFuelDeliveryId: defaultFuelDeliveryForEngine(DEFAULT_ENGINE),
    powerAspirationId: defaultAspirationForEngine(DEFAULT_ENGINE),
    powerIntercooled: defaultIntercooledForEngine(DEFAULT_ENGINE),
    powerFuelTypeId: defaultFuelForEngine(DEFAULT_ENGINE),
    powerAdditiveMode: 'none',
    powerAdditiveValue: 0,
    powerMethNitroPct: 0,
    powerNitrousEnabled: false,
    powerNitrousShotHp: 100,
    powerPeakRpm: DEFAULT_ENGINE.defaultPeakRpm,
    powerBoostPsi: DEFAULT_ENGINE.defaultBoostPsi,
    powerCompressionRatio: DEFAULT_ENGINE.defaultCompression,
    powerDrivetrainId: 'flywheel',
    customDrivetrainLossPct: 15,
    comparisonBuilds: loadBuilds(),
    comparisonPageNames: loadPageNames(),
    comparisonPageBaselines: loadPageBaselines(),
    comparisonPage: 0,
    comparisonMode: 'page', // 'page' | 'selected'
    selectedCompareIds: [],
    addedFeedback: false,
    copyState: 'idle', // 'idle' | 'copied' | 'error'
    exportState: 'idle', // 'idle' | 'done'
    exportTimer: null,
    shareState: 'idle', // 'idle' | 'copied' | 'error'
    shareTimer: null,
    replacedId: null,
    replacedTimer: null,
    focusedField: null,
    buildPresets: {},
    presetsLoaded: false,
    presetsError: false,
  };

  function loadUnit() {
    try {
      return localStorage.getItem(STORAGE_KEY_UNIT) === 'metric' ? 'metric' : 'imperial';
    } catch (e) {
      return 'imperial';
    }
  }

  function loadBuilds() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_COMPARISON);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.slice(0, HARD_MAX_COMPARISON_BUILDS) : [];
    } catch (e) {
      return [];
    }
  }

  function saveUnit() {
    try { localStorage.setItem(STORAGE_KEY_UNIT, state.unit); } catch (e) {}
  }

  function loadPageNames() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_COMPARISON_NAMES);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch (e) {
      return {};
    }
  }

  function savePageNames() {
    try { localStorage.setItem(STORAGE_KEY_COMPARISON_NAMES, JSON.stringify(state.comparisonPageNames)); } catch (e) {}
  }

  function loadPageBaselines() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_COMPARISON_BASELINES);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch (e) {
      return {};
    }
  }

  function savePageBaselines() {
    try { localStorage.setItem(STORAGE_KEY_COMPARISON_BASELINES, JSON.stringify(state.comparisonPageBaselines)); } catch (e) {}
  }

  function getPageDisplayName(pageIndex) {
    const custom = state.comparisonPageNames && typeof state.comparisonPageNames[pageIndex] === 'string'
      ? state.comparisonPageNames[pageIndex].trim()
      : '';
    return custom || `Page ${pageIndex + 1}`;
  }

  function saveBuilds() {
    try { localStorage.setItem(STORAGE_KEY_COMPARISON, JSON.stringify(state.comparisonBuilds)); } catch (e) {}
  }

  function esc(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getSelectedEngine() {
    return ENGINES.find((e) => e.id === state.selectedEngineId) || DEFAULT_ENGINE;
  }

  function toDisplayLen(inches, decImp = 3, decMet = 2) {
    return state.unit === 'imperial'
      ? inches.toFixed(decImp)
      : C.inToMm(inches).toFixed(decMet);
  }

  function formatCompressionDisplay(cr) {
    return Math.abs(cr * 10 - Math.round(cr * 10)) < 0.05 ? cr.toFixed(1) : cr.toFixed(2);
  }

  function formatBoostDisplay(psi) {
    if (state.unit === 'imperial') {
      return Math.abs(psi - Math.round(psi)) < 0.05 ? String(Math.round(psi)) : psi.toFixed(1);
    }
    return C.psiToBar(psi).toFixed(2);
  }

  function formatLossDisplay(pct) {
    return Math.abs(pct - Math.round(pct)) < 0.05 ? String(Math.round(pct)) : pct.toFixed(1);
  }

  function getMetrics(engine) {
    return C.calculateDisplacement(
      state.baseBoreIn,
      state.overboreIn,
      state.strokeIn,
      state.cylinders,
      engine,
      state.deckHeightIn,
      state.rodLengthIn
    );
  }

  function getPowerTier() {
    return C.resolveEffectiveBuildTier({
      isDiesel: C.isDieselFuelId(state.powerFuelTypeId),
      headTierId: state.powerHeadTierId,
      camProfileId: state.powerCamProfileId,
      dieselTierId: state.powerDieselTierId,
    });
  }

  function getDrivetrain() {
    return C.DRIVETRAIN_OPTIONS.find((d) => d.id === state.powerDrivetrainId) || C.DRIVETRAIN_OPTIONS[0];
  }

  function getActiveLossPct() {
    const dt = getDrivetrain();
    return dt.id === 'custom'
      ? Math.max(0, Math.min(40, state.customDrivetrainLossPct)) / 100
      : dt.lossPercent;
  }

  function getPowerEstimate(metrics) {
    return C.calculatePowerEstimate(
      metrics.cid,
      metrics.liters,
      getPowerTier().baseBmepPsi,
      state.powerPeakRpm,
      state.powerBoostPsi,
      state.powerCompressionRatio,
      getActiveLossPct(),
      {
        aspirationId: state.powerAspirationId,
        nitrousEnabled: state.powerNitrousEnabled,
        nitrousShotHp: state.powerNitrousShotHp,
        isDiesel: C.isDieselFuelId(state.powerFuelTypeId),
      }
    );
  }

  function getFuelKnockInfo() {
    return C.evaluateFuelAndKnock({
      compressionRatio: state.powerCompressionRatio,
      fuelDeliveryId: state.powerFuelDeliveryId,
      headMaterialId: state.powerHeadMaterialId,
      aspirationId: state.powerAspirationId,
      isIntercooled: state.powerIntercooled,
      fuelTypeId: state.powerFuelTypeId,
      boostPsi: state.powerBoostPsi,
      nitrousEnabled: state.powerNitrousEnabled,
      nitrousShotHp: state.powerNitrousShotHp,
      additiveMode: state.powerAdditiveMode,
      additiveValue: state.powerAdditiveValue,
      methNitroPct: state.powerMethNitroPct,
    });
  }

  function getAdditiveModeMeta() {
    return C.PUMP_ADDITIVE_MODES.find((m) => m.id === state.powerAdditiveMode) || C.PUMP_ADDITIVE_MODES[0];
  }

  function isModifiedFromDefault(engine) {
    return (
      Math.abs(state.baseBoreIn - engine.boreIn) > 0.0005 ||
      Math.abs(state.overboreIn) > 0.0005 ||
      Math.abs(state.strokeIn - engine.strokeIn) > 0.0005 ||
      Math.abs(state.deckHeightIn - engine.deckHeightIn) > 0.0005 ||
      Math.abs(state.rodLengthIn - engine.rodLengthIn) > 0.0005 ||
      state.cylinders !== engine.cylinders ||
      state.activeCrankSwapId !== 'stock' ||
      state.activeBoreSwapId !== 'stock' ||
      state.activeDeckSwapId !== 'stock'
    );
  }

  function resolveBoreSwapId(engine, nextBaseBore, nextOverbore) {
    if (Math.abs(nextBaseBore - engine.boreIn) < 0.0005 && Math.abs(nextOverbore) < 0.0005) {
      return 'stock';
    }
    const exact = engine.boreSwaps.find(
      (s) =>
        Math.abs(s.boreIn - nextBaseBore) < 0.0005 &&
        Math.abs((s.overboreIn ?? 0) - nextOverbore) < 0.0005
    );
    if (exact) return exact.id;
    if (Math.abs(nextBaseBore - engine.boreIn) < 0.0005) return 'stock';
    const baseOnly = engine.boreSwaps.find(
      (s) => s.category !== 'stroker-overbore' && Math.abs(s.boreIn - nextBaseBore) < 0.0005
    );
    return baseOnly ? baseOnly.id : 'custom';
  }

  function resolveSwapLabel(engine) {
    const parts = [];
    const crankSwap = engine.crankSwaps.find((s) => s.id === state.activeCrankSwapId);
    if (crankSwap) parts.push(crankSwap.label);
    else if (state.activeCrankSwapId === 'custom') parts.push(`Custom Stroke (${state.strokeIn.toFixed(3)}")`);

    const boreSwap = engine.boreSwaps.find((s) => s.id === state.activeBoreSwapId);
    if (boreSwap) parts.push(boreSwap.label);
    else if (state.activeBoreSwapId === 'custom') parts.push(`Custom Bore (${state.baseBoreIn.toFixed(3)}")`);

    const coveredOverboreIn = boreSwap?.overboreIn ?? 0;
    if (state.overboreIn > 0.0005 && Math.abs(coveredOverboreIn - state.overboreIn) > 0.0005) {
      const overboreStr = state.overboreIn.toFixed(3).replace(/^0/, '');
      const effBoreStr = (state.baseBoreIn + state.overboreIn).toFixed(3);
      parts.push(`+${overboreStr}" Overbore (${effBoreStr}" Eff. Bore)`);
    }

    const deckSwap = engine.deckSwaps.find((s) => s.id === state.activeDeckSwapId);
    if (deckSwap) parts.push(deckSwap.label);
    else if (state.activeDeckSwapId === 'custom') parts.push(`Custom Deck (${state.deckHeightIn.toFixed(3)}")`);

    const expectedRodIn =
      crankSwap?.recommendedRodLengthIn ??
      deckSwap?.recommendedRodLengthIn ??
      engine.rodLengthIn;
    if (Math.abs(state.rodLengthIn - expectedRodIn) > 0.0005) {
      parts.push(`Custom Rod (${state.rodLengthIn.toFixed(3)}")`);
    }

    if (state.cylinders !== engine.cylinders) parts.push(`${state.cylinders}-Cyl`);
    return parts.length === 0 ? 'Factory Stock' : parts.join(' + ');
  }

  function resolveActiveRecipeId(engine) {
    const matchesFactory =
      Math.abs(state.baseBoreIn - engine.boreIn) < 0.0005 &&
      Math.abs(state.overboreIn) < 0.0005 &&
      Math.abs(state.strokeIn - engine.strokeIn) < 0.0005 &&
      Math.abs(state.deckHeightIn - engine.deckHeightIn) < 0.0005 &&
      Math.abs(state.rodLengthIn - engine.rodLengthIn) < 0.0005 &&
      state.cylinders === engine.cylinders;
    if (matchesFactory) return 'stock';

    const recipes = Array.isArray(state.buildPresets[engine.id]) ? state.buildPresets[engine.id] : [];
    const matched = recipes.find((r) => {
      const targetBaseBore = r.baseBoreIn ?? engine.boreIn;
      const targetOverbore = r.overboreIn ?? 0;
      const targetStroke = r.strokeIn ?? engine.strokeIn;
      const targetDeck = r.deckHeightIn ?? engine.deckHeightIn;
      const targetRod = r.rodLengthIn ?? engine.rodLengthIn;
      const targetCyl = r.cylinders ?? engine.cylinders;
      return (
        Math.abs(state.baseBoreIn - targetBaseBore) < 0.0005 &&
        Math.abs(state.overboreIn - targetOverbore) < 0.0005 &&
        Math.abs(state.strokeIn - targetStroke) < 0.0005 &&
        Math.abs(state.deckHeightIn - targetDeck) < 0.0005 &&
        Math.abs(state.rodLengthIn - targetRod) < 0.0005 &&
        state.cylinders === targetCyl
      );
    });
    return matched ? matched.id : 'custom';
  }

  function applyRecipe(engine, recipe) {
    state.baseBoreIn = recipe.baseBoreIn ?? engine.boreIn;
    state.overboreIn = recipe.overboreIn ?? 0;
    state.strokeIn = recipe.strokeIn ?? engine.strokeIn;
    state.deckHeightIn = recipe.deckHeightIn ?? engine.deckHeightIn;
    state.rodLengthIn = recipe.rodLengthIn ?? engine.rodLengthIn;
    state.cylinders = recipe.cylinders ?? engine.cylinders;

    if (Math.abs(state.strokeIn - engine.strokeIn) < 0.0005) {
      state.activeCrankSwapId = 'stock';
    } else {
      const mc = engine.crankSwaps.find((s) => Math.abs(s.strokeIn - state.strokeIn) < 0.0005);
      state.activeCrankSwapId = mc ? mc.id : 'custom';
    }
    state.activeBoreSwapId = resolveBoreSwapId(engine, state.baseBoreIn, state.overboreIn);
    if (Math.abs(state.deckHeightIn - engine.deckHeightIn) < 0.0005) {
      state.activeDeckSwapId = 'stock';
    } else {
      const md = engine.deckSwaps.find((s) => Math.abs(s.deckHeightIn - state.deckHeightIn) < 0.0005);
      state.activeDeckSwapId = md ? md.id : 'custom';
    }

    resetPowerToEngine(engine);

    const tierOverride = recipe.powerTierId ?? recipe.tierId;
    if (tierOverride) {
      const mapped = C.mapLegacyTierId(tierOverride);
      state.powerHeadTierId = mapped.headTierId;
      state.powerCamProfileId = mapped.camProfileId;
      if (!recipe.dieselTierId) state.powerDieselTierId = mapped.dieselTierId;
    }
    if (recipe.headTierId && C.HEAD_TIERS.some((h) => h.id === recipe.headTierId)) {
      state.powerHeadTierId = recipe.headTierId;
    }
    if (recipe.camProfileId && C.CAM_PROFILES.some((c) => c.id === recipe.camProfileId)) {
      state.powerCamProfileId = recipe.camProfileId;
    }
    if (recipe.dieselTierId && C.DIESEL_BUILD_TIERS.some((d) => d.id === recipe.dieselTierId)) {
      state.powerDieselTierId = recipe.dieselTierId;
    }
    if (recipe.headMaterialId && C.HEAD_MATERIALS.some((h) => h.id === recipe.headMaterialId)) {
      state.powerHeadMaterialId = recipe.headMaterialId;
    }
    if (Number.isFinite(recipe.peakRpm)) {
      state.powerPeakRpm = Math.max(1000, Math.min(9500, Math.round(recipe.peakRpm)));
    }
    if (Number.isFinite(recipe.boostPsi)) {
      state.powerBoostPsi = Math.max(0, Math.min(40, recipe.boostPsi));
    }
    if (typeof recipe.isIntercooled === 'boolean') {
      state.powerIntercooled = recipe.isIntercooled;
    }
    if (Number.isFinite(recipe.compressionRatio)) {
      state.powerCompressionRatio = Math.max(6, Math.min(22, recipe.compressionRatio));
    }
    if (recipe.drivetrainId && C.DRIVETRAIN_OPTIONS.some((d) => d.id === recipe.drivetrainId)) {
      state.powerDrivetrainId = recipe.drivetrainId;
    }
    if (Number.isFinite(recipe.customDrivetrainLossPct)) {
      state.customDrivetrainLossPct = Math.max(0, Math.min(40, recipe.customDrivetrainLossPct));
    }
    if (recipe.fuelDeliveryId && C.FUEL_DELIVERY_OPTIONS.some((d) => d.id === recipe.fuelDeliveryId)) {
      state.powerFuelDeliveryId = recipe.fuelDeliveryId;
    }
    if (recipe.aspirationId === 'nitrous') {
      state.powerAspirationId = 'na';
      state.powerNitrousEnabled = true;
    } else if (recipe.aspirationId && C.ASPIRATION_OPTIONS.some((a) => a.id === recipe.aspirationId)) {
      state.powerAspirationId = recipe.aspirationId;
    }
    if (typeof recipe.nitrousEnabled === 'boolean') {
      state.powerNitrousEnabled = recipe.nitrousEnabled;
    }
    if (recipe.fuelTypeId === 'meth-nitro') {
      state.powerFuelTypeId = 'meth';
      state.powerMethNitroPct = 50;
    } else if (recipe.fuelTypeId && C.FUEL_TYPES.some((f) => f.id === recipe.fuelTypeId)) {
      state.powerFuelTypeId = recipe.fuelTypeId;
      if (recipe.fuelTypeId === 'nitro') state.powerMethNitroPct = 100;
      else if (recipe.fuelTypeId === 'meth') state.powerMethNitroPct = 0;
    }
    if (Number.isFinite(recipe.methNitroPct)) {
      state.powerMethNitroPct = Math.max(0, Math.min(100, Math.round(recipe.methNitroPct)));
    }
    if (Number.isFinite(recipe.nitrousShotHp)) {
      state.powerNitrousShotHp = Math.max(0, Math.min(500, Math.round(recipe.nitrousShotHp)));
    }
  }

  const selectHtmlCache = new WeakMap();

  function updateSelectOptions(selectEl, html, value) {
    if (selectHtmlCache.get(selectEl) !== html) {
      selectEl.innerHTML = html;
      selectHtmlCache.set(selectEl, html);
    }
    if (selectEl.value !== value) {
      selectEl.value = value;
    }
  }

  function loadBuildPresets(attempt) {
    const tries = attempt || 0;
    fetch('./presets.json', { cache: 'no-store' })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        if (!data || typeof data !== 'object' || Array.isArray(data)) {
          throw new Error('Invalid presets.json format');
        }
        state.buildPresets = data;
        state.presetsError = false;
        state.presetsLoaded = true;
        render();
      })
      .catch((err) => {
        if (tries < 1) {
          setTimeout(() => loadBuildPresets(tries + 1), 300);
          return;
        }
        console.warn('[ECID] Failed to load presets.json:', err);
        state.presetsError = true;
        state.presetsLoaded = true;
        render();
      });
  }

  function resetPowerToEngine(engine) {
    const mapped = C.mapLegacyTierId(engine.defaultTier);
    state.powerHeadTierId = mapped.headTierId;
    state.powerCamProfileId = mapped.camProfileId;
    state.powerDieselTierId = defaultDieselTierForEngine(engine);
    state.powerHeadMaterialId = defaultHeadMaterialForEngine(engine);
    state.powerFuelDeliveryId = defaultFuelDeliveryForEngine(engine);
    state.powerAspirationId = defaultAspirationForEngine(engine);
    state.powerIntercooled = defaultIntercooledForEngine(engine);
    state.powerFuelTypeId = defaultFuelForEngine(engine);
    state.powerAdditiveMode = 'none';
    state.powerAdditiveValue = 0;
    state.powerMethNitroPct = 0;
    state.powerNitrousEnabled = false;
    state.powerNitrousShotHp = 100;
    state.powerPeakRpm = engine.defaultPeakRpm;
    state.powerBoostPsi = engine.defaultBoostPsi;
    state.powerCompressionRatio = engine.defaultCompression;
    state.powerDrivetrainId = 'flywheel';
    state.customDrivetrainLossPct = 15;
  }

  function selectEngine(engine) {
    state.selectedEngineId = engine.id;
    state.baseBoreIn = engine.boreIn;
    state.overboreIn = 0;
    state.strokeIn = engine.strokeIn;
    state.deckHeightIn = engine.deckHeightIn;
    state.rodLengthIn = engine.rodLengthIn;
    state.cylinders = engine.cylinders;
    state.activeCrankSwapId = 'stock';
    state.activeBoreSwapId = 'stock';
    state.activeDeckSwapId = 'stock';
    resetPowerToEngine(engine);
  }

  /* ------------------------------------------------------------------------
     DOM References
     ------------------------------------------------------------------------ */
  const el = {
    resetDefaultEngineBtn: document.getElementById('resetDefaultEngineBtn'),
    brandSelect: document.getElementById('engine-brand-select'),
    familySelect: document.getElementById('engine-family-select'),
    engineSearchInput: document.getElementById('engine-search-input'),
    engineSearchClearBtn: document.getElementById('engine-search-clear-btn'),
    sortSelect: document.getElementById('engine-sort-select'),
    modelSelect: document.getElementById('engine-model-select'),
    engineModelLabel: document.getElementById('engineModelLabel'),
    engineCount: document.getElementById('engineCount'),
    engineMetaNote: document.getElementById('engineMetaNote'),

    baseBoreLabel: document.getElementById('baseBoreLabel'),
    baseBoreFactory: document.getElementById('baseBoreFactory'),
    boreInput: document.getElementById('base-bore-input'),
    boreSlider: document.getElementById('base-bore-slider'),
    boreDecBtn: document.getElementById('boreDecBtn'),
    boreIncBtn: document.getElementById('boreIncBtn'),

    strokeLabel: document.getElementById('strokeLabel'),
    strokeFactory: document.getElementById('strokeFactory'),
    strokeInput: document.getElementById('stroke-input'),
    strokeSlider: document.getElementById('stroke-slider'),
    strokeDecBtn: document.getElementById('strokeDecBtn'),
    strokeIncBtn: document.getElementById('strokeIncBtn'),

    pinLabel: document.getElementById('pinLabel'),
    pinFactory: document.getElementById('pinFactory'),
    pinInput: document.getElementById('pin-height-input'),
    pinSlider: document.getElementById('pin-height-slider'),
    pinDecBtn: document.getElementById('pinDecBtn'),
    pinIncBtn: document.getElementById('pinIncBtn'),
    pinHint: document.getElementById('pinHint'),

    rodLabel: document.getElementById('rodLabel'),
    rodFactory: document.getElementById('rodFactory'),
    rodInput: document.getElementById('rod-length-input'),
    rodSlider: document.getElementById('rod-length-slider'),
    rodDecBtn: document.getElementById('rodDecBtn'),
    rodIncBtn: document.getElementById('rodIncBtn'),

    deckLabel: document.getElementById('deckLabel'),
    deckFactory: document.getElementById('deckFactory'),
    deckSelect: document.getElementById('deck-height-select'),
    deckInput: document.getElementById('deck-height-input'),
    deckSlider: document.getElementById('deck-height-slider'),
    deckDecBtn: document.getElementById('deckDecBtn'),
    deckIncBtn: document.getElementById('deckIncBtn'),
    deckNote: document.getElementById('deckNote'),

    cylindersFactory: document.getElementById('cylindersFactory'),
    cylindersSelect: document.getElementById('cylinders-select'),
    savePresetBtn: document.getElementById('savePresetBtn'),
    loadPresetBtn: document.getElementById('loadPresetBtn'),
    loadPresetInput: document.getElementById('loadPresetInput'),
    presetStatus: document.getElementById('presetStatus'),

    engineTitle: document.getElementById('engineTitle'),
    engineHeaderMeta: document.getElementById('engineHeaderMeta'),
    brandHomeLink: document.getElementById('brandHomeLink'),
    unitImperialBtn: document.getElementById('unitImperialBtn'),
    unitMetricBtn: document.getElementById('unitMetricBtn'),
    shareLinkBtn: document.getElementById('shareLinkBtn'),
    resetEngineBtn: document.getElementById('resetEngineBtn'),

    recipeCount: document.getElementById('recipeCount'),
    recipeSelect: document.getElementById('build-recipe-select'),
    recipeNote: document.getElementById('recipeNote'),

    crankSwapCount: document.getElementById('crankSwapCount'),
    crankSwapSelect: document.getElementById('crank-swap-select'),
    crankSwapNote: document.getElementById('crankSwapNote'),
    boreSwapCount: document.getElementById('boreSwapCount'),
    boreSwapSelect: document.getElementById('bore-swap-select'),
    boreSwapNote: document.getElementById('boreSwapNote'),

    overboreEquation: document.getElementById('overboreEquation'),
    overborePresets: document.getElementById('overborePresets'),
    customOverboreLabel: document.getElementById('customOverboreLabel'),
    overboreInput: document.getElementById('custom-overbore-input'),
    overboreDecBtn: document.getElementById('overboreDecBtn'),
    overboreIncBtn: document.getElementById('overboreIncBtn'),
    overboreClearBtn: document.getElementById('overboreClearBtn'),
    overboreSlider: document.getElementById('custom-overbore-slider'),
    overboreRangeLabel: document.getElementById('overboreRangeLabel'),

    primaryDisplacement: document.getElementById('primaryDisplacement'),
    metricsGrid: document.getElementById('metricsGrid'),
    cylinderDiagram: document.getElementById('cylinderDiagram'),

    kinematicsRpmBadge: document.getElementById('kinematicsRpmBadge'),
    kinematicsGrid: document.getElementById('kinematicsGrid'),

    powerToggleHeader: document.getElementById('powerToggleHeader'),
    powerToggleBtn: document.getElementById('powerToggleBtn'),
    powerToggleLabel: document.getElementById('powerToggleLabel'),
    powerChevron: document.getElementById('powerChevron'),
    powerBody: document.getElementById('power-estimator-body'),
    resetPowerBtn: document.getElementById('resetPowerBtn'),
    gasTiersWrap: document.getElementById('gasTiersWrap'),
    powerHeadTierSelect: document.getElementById('power-head-tier-select'),
    powerCamProfileSelect: document.getElementById('power-cam-profile-select'),
    dieselTierWrap: document.getElementById('dieselTierWrap'),
    powerDieselTierSelect: document.getElementById('power-diesel-tier-select'),
    powerHeadMaterialSelect: document.getElementById('power-head-material-select'),
    powerFuelDeliverySelect: document.getElementById('power-fuel-delivery-select'),
    powerAspirationSelect: document.getElementById('power-aspiration-select'),
    powerFuelTypeSelect: document.getElementById('power-fuel-type-select'),
    nitrousPanel: document.getElementById('nitrousPanel'),
    powerNitrousEnabled: document.getElementById('power-nitrous-enabled'),
    nitrousControlsWrap: document.getElementById('nitrousControlsWrap'),
    nitrousPresets: document.getElementById('nitrousPresets'),
    nitrousDecBtn: document.getElementById('nitrousDecBtn'),
    nitrousIncBtn: document.getElementById('nitrousIncBtn'),
    nitrousClearBtn: document.getElementById('nitrousClearBtn'),
    powerNitrousMeta: document.getElementById('powerNitrousMeta'),
    powerNitrousInput: document.getElementById('power-nitrous-input'),
    powerNitrousSlider: document.getElementById('power-nitrous-slider'),
    methNitroWrap: document.getElementById('methNitroWrap'),
    methNitroSummaryBadge: document.getElementById('methNitroSummaryBadge'),
    methNitroPresets: document.getElementById('methNitroPresets'),
    methNitroDecBtn: document.getElementById('methNitroDecBtn'),
    methNitroInput: document.getElementById('power-meth-nitro-input'),
    methNitroIncBtn: document.getElementById('methNitroIncBtn'),
    methNitroClearBtn: document.getElementById('methNitroClearBtn'),
    methNitroSlider: document.getElementById('power-meth-nitro-slider'),
    pumpAdditiveWrap: document.getElementById('pumpAdditiveWrap'),
    additiveModeSelect: document.getElementById('power-additive-mode-select'),
    additiveControlsWrap: document.getElementById('additiveControlsWrap'),
    additivePresets: document.getElementById('additivePresets'),
    additiveValueLabel: document.getElementById('additiveValueLabel'),
    additiveRangeLabel: document.getElementById('additiveRangeLabel'),
    additiveDecBtn: document.getElementById('additiveDecBtn'),
    additiveInput: document.getElementById('power-additive-input'),
    additiveSuffix: document.getElementById('additiveSuffix'),
    additiveIncBtn: document.getElementById('additiveIncBtn'),
    additiveClearBtn: document.getElementById('additiveClearBtn'),
    additiveSlider: document.getElementById('power-additive-slider'),
    additiveHint: document.getElementById('additiveHint'),
    powerDrivetrainSelect: document.getElementById('power-drivetrain-select'),
    resetDrivetrainBtn: document.getElementById('resetDrivetrainBtn'),
    customLossWrap: document.getElementById('customLossWrap'),
    customLossInput: document.getElementById('power-custom-loss-input'),
    customLossSlider: document.getElementById('power-custom-loss-slider'),
    powerSlidersGrid: document.getElementById('powerSlidersGrid'),
    powerRpmInput: document.getElementById('power-rpm-input'),
    powerRpmSlider: document.getElementById('power-rpm-slider'),
    boostControlWrap: document.getElementById('boostControlWrap'),
    powerBoostLabel: document.getElementById('powerBoostLabel'),
    powerBoostMeta: document.getElementById('powerBoostMeta'),
    powerBoostInput: document.getElementById('power-boost-input'),
    powerBoostSuffix: document.getElementById('powerBoostSuffix'),
    powerBoostSlider: document.getElementById('power-boost-slider'),
    powerIntercooledToggle: document.getElementById('power-intercooled-toggle'),
    intercooledHint: document.getElementById('intercooledHint'),
    powerCrMeta: document.getElementById('powerCrMeta'),
    powerCrInput: document.getElementById('power-compression-input'),
    powerCrSlider: document.getElementById('power-compression-slider'),
    powerCrHint: document.getElementById('powerCrHint'),
    powerOutputGrid: document.getElementById('powerOutputGrid'),
    powerInsights: document.getElementById('powerInsights'),
    powerMetaBar: document.getElementById('powerMetaBar'),

    cmpCount: document.getElementById('cmpCount'),
    cmpLegend: document.getElementById('cmpLegend'),
    addBuildBtn: document.getElementById('addBuildBtn'),
    copyCmpBtn: document.getElementById('copyCmpBtn'),
    exportCsvBtn: document.getElementById('exportCsvBtn'),
    clearCmpBtn: document.getElementById('clearCmpBtn'),
    cmpBody: document.getElementById('cmpBody'),
  };

  /* ------------------------------------------------------------------------
     SVG Icon Snippets
     ------------------------------------------------------------------------ */
  const ICONS = {
    plus: '<svg class="lucide" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"></path><path d="M12 5v14"></path></svg>',
    check: '<svg class="lucide" viewBox="0 0 24 24" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>',
    copy: '<svg class="lucide" viewBox="0 0 24 24" aria-hidden="true"><rect width="8" height="4" x="8" y="2" rx="1"></rect><path d="M8 4H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2"></path></svg>',
    arrowUpRight: '<svg class="lucide" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7h10v10"></path><path d="M7 17 17 7"></path></svg>',
    refresh: '<svg class="lucide" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"></path><path d="M21 3v5h-5"></path><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"></path><path d="M8 16H3v5"></path></svg>',
    x: '<svg class="lucide" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></svg>',
    link: '<svg class="lucide" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path></svg>',
    download: '<svg class="lucide" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>',
  };

  /* ------------------------------------------------------------------------
     URL Hash Sharing & Bookmarking
     ------------------------------------------------------------------------ */
  function trimNum(val, decimals) {
    return String(Number(val.toFixed(decimals))).replace(/^0(?=\.)/, '');
  }

  function buildHashString(engine) {
    const parts = [];

    if (Math.abs(state.baseBoreIn - engine.boreIn) > 0.0005) parts.push(`b${trimNum(state.baseBoreIn, 3)}`);
    if (Math.abs(state.overboreIn) > 0.0005) parts.push(`o${trimNum(state.overboreIn, 3)}`);
    if (Math.abs(state.strokeIn - engine.strokeIn) > 0.0005) parts.push(`s${trimNum(state.strokeIn, 3)}`);
    if (Math.abs(state.deckHeightIn - engine.deckHeightIn) > 0.0005) parts.push(`d${trimNum(state.deckHeightIn, 3)}`);
    if (Math.abs(state.rodLengthIn - engine.rodLengthIn) > 0.0005) parts.push(`r${trimNum(state.rodLengthIn, 3)}`);
    if (state.cylinders !== engine.cylinders) parts.push(`c${state.cylinders}`);

    const defTier = C.mapLegacyTierId(engine.defaultTier);
    const defFd = defaultFuelDeliveryForEngine(engine);
    const defHeadMat = defaultHeadMaterialForEngine(engine);
    const defIc = defaultIntercooledForEngine(engine);
    const defDiesel = defaultDieselTierForEngine(engine);

    if (state.powerHeadTierId !== defTier.headTierId) {
      const idx = C.HEAD_TIERS.findIndex((t) => t.id === state.powerHeadTierId);
      if (idx >= 0) parts.push(`h${idx}`);
    }
    if (state.powerCamProfileId !== defTier.camProfileId) {
      const idx = C.CAM_PROFILES.findIndex((t) => t.id === state.powerCamProfileId);
      if (idx >= 0) parts.push(`q${idx}`);
    }
    if (state.powerDieselTierId !== defDiesel) {
      const idx = C.DIESEL_BUILD_TIERS.findIndex((t) => t.id === state.powerDieselTierId);
      if (idx >= 0) parts.push(`z${idx}`);
    }
    if (state.powerHeadMaterialId !== defHeadMat) {
      const idx = C.HEAD_MATERIALS.findIndex((t) => t.id === state.powerHeadMaterialId);
      if (idx >= 0) parts.push(`w${idx}`);
    }
    if (state.powerFuelDeliveryId !== defFd) {
      const fdIdx = C.FUEL_DELIVERY_OPTIONS.findIndex((d) => d.id === state.powerFuelDeliveryId);
      if (fdIdx >= 0) parts.push(`f${fdIdx}`);
    }
    if (state.powerAspirationId !== defaultAspirationForEngine(engine)) {
      const aspIdx = C.ASPIRATION_OPTIONS.findIndex((a) => a.id === state.powerAspirationId);
      if (aspIdx >= 0) parts.push(`a${aspIdx}`);
    }
    if (state.powerIntercooled !== defIc) {
      parts.push(`i${state.powerIntercooled ? 1 : 0}`);
    }
    if (state.powerNitrousEnabled) {
      parts.push(`n${Math.round(state.powerNitrousShotHp)}`);
    }
    if (state.powerFuelTypeId !== defaultFuelForEngine(engine)) {
      const fuelIdx = C.FUEL_TYPES.findIndex((f) => f.id === state.powerFuelTypeId);
      if (fuelIdx >= 0) parts.push(`u${fuelIdx}`);
    }
    if (C.isMethNitroFuelId(state.powerFuelTypeId) && state.powerMethNitroPct > 0) {
      parts.push(`y${Math.round(state.powerMethNitroPct)}`);
    }
    if (state.powerAdditiveMode !== 'none') {
      const amIdx = C.PUMP_ADDITIVE_MODES.findIndex((m) => m.id === state.powerAdditiveMode);
      if (amIdx >= 0) parts.push(`m${amIdx}`);
      if (state.powerAdditiveValue > 0) parts.push(`v${trimNum(state.powerAdditiveValue, 1)}`);
    }
    if (Math.round(state.powerPeakRpm) !== engine.defaultPeakRpm) {
      parts.push(String(Math.round(state.powerPeakRpm)));
    }
    if (Math.abs(state.powerBoostPsi - engine.defaultBoostPsi) > 0.05) {
      parts.push(`p${trimNum(state.powerBoostPsi, 2)}`);
    }
    if (Math.abs(state.powerCompressionRatio - engine.defaultCompression) > 0.01) {
      parts.push(`k${trimNum(state.powerCompressionRatio, 2)}`);
    }
    if (state.powerDrivetrainId !== 'flywheel') {
      const dtIdx = C.DRIVETRAIN_OPTIONS.findIndex((opt) => opt.id === state.powerDrivetrainId);
      if (dtIdx >= 0) parts.push(`g${dtIdx}`);
      if (state.powerDrivetrainId === 'custom') {
        parts.push(`l${trimNum(state.customDrivetrainLossPct, 1)}`);
      }
    }

    if (engine.id === DEFAULT_ENGINE.id && parts.length === 0) {
      return '';
    }

    return parts.length > 0 ? `#${engine.id}/${parts.join('/')}` : `#${engine.id}`;
  }

  function buildShareUrl() {
    const base = window.location.href.split('#')[0];
    return base + buildHashString(getSelectedEngine());
  }

  function syncUrlHash() {
    const nextHash = buildHashString(getSelectedEngine());
    if (window.location.hash === nextHash) return;
    try {
      const target = window.location.pathname + window.location.search + nextHash;
      history.replaceState(null, '', target);
    } catch (e) {}
  }

  function renderShareButton() {
    if (!el.shareLinkBtn) return;
    if (state.shareState === 'copied') {
      el.shareLinkBtn.innerHTML = `${ICONS.check}<span>Copied!</span>`;
    } else if (state.shareState === 'error') {
      el.shareLinkBtn.innerHTML = `${ICONS.link}<span>Copy Failed</span>`;
    } else {
      el.shareLinkBtn.innerHTML = `${ICONS.link}<span>Share Link</span>`;
    }
  }

  function applyHashToState(hashStr) {
    const raw = String(hashStr || '').replace(/^#/, '');
    if (!raw || raw === 'calculator') return false;

    const segments = raw.split('/').filter(Boolean);
    if (segments.length === 0) return false;

    const engine = ENGINES.find((eng) => eng.id === segments[0]);
    if (!engine) return false;

    selectEngine(engine);
    state.selectedBrand = engine.brand;
    if (state.selectedFamily !== 'All' && engine.family !== state.selectedFamily) {
      state.selectedFamily = engine.family;
    }

    const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
    let powerChanged = false;

    for (let i = 1; i < segments.length; i += 1) {
      const seg = segments[i];
      if (/^\d{4}$/.test(seg)) {
        const rpm = Math.round(clamp(parseFloat(seg), 1000, 9500));
        state.powerPeakRpm = rpm;
        if (rpm !== engine.defaultPeakRpm) powerChanged = true;
        continue;
      }

      const key = seg[0];
      const num = parseFloat(seg.slice(1));
      if (!Number.isFinite(num)) continue;

      switch (key) {
        case 'b':
          state.baseBoreIn = clamp(num, 0.5, 10);
          break;
        case 'o':
          state.overboreIn = clamp(num, 0, 1.0);
          break;
        case 's':
          state.strokeIn = clamp(num, 0.5, 10);
          break;
        case 'd':
          state.deckHeightIn = clamp(num, 4.0, 16);
          break;
        case 'r':
          state.rodLengthIn = clamp(num, 1.0, 12);
          break;
        case 'c': {
          const cyl = Math.round(num);
          if ([3, 4, 5, 6, 8, 10, 12, 16].includes(cyl)) state.cylinders = cyl;
          break;
        }
        case 't': {
          const tier = C.POWER_BUILD_TIERS[Math.round(num)];
          if (tier) {
            const mapped = C.mapLegacyTierId(tier.id);
            state.powerHeadTierId = mapped.headTierId;
            state.powerCamProfileId = mapped.camProfileId;
            state.powerDieselTierId = mapped.dieselTierId;
            if (tier.id !== engine.defaultTier) powerChanged = true;
          }
          break;
        }
        case 'h': {
          const ht = C.HEAD_TIERS[Math.round(num)];
          if (ht) {
            state.powerHeadTierId = ht.id;
            powerChanged = true;
          }
          break;
        }
        case 'q': {
          const cp = C.CAM_PROFILES[Math.round(num)];
          if (cp) {
            state.powerCamProfileId = cp.id;
            powerChanged = true;
          }
          break;
        }
        case 'z': {
          const dt = C.DIESEL_BUILD_TIERS[Math.round(num)];
          if (dt) {
            state.powerDieselTierId = dt.id;
            powerChanged = true;
          }
          break;
        }
        case 'w': {
          const hm = C.HEAD_MATERIALS[Math.round(num)];
          if (hm) {
            state.powerHeadMaterialId = hm.id;
            powerChanged = true;
          }
          break;
        }
        case 'i': {
          state.powerIntercooled = num >= 1;
          powerChanged = true;
          break;
        }
        case 'y': {
          state.powerMethNitroPct = Math.round(clamp(num, 0, 100));
          powerChanged = true;
          break;
        }
        case 'f': {
          const fd = C.FUEL_DELIVERY_OPTIONS[Math.round(num)];
          if (fd) {
            state.powerFuelDeliveryId = fd.id;
            if (fd.id !== defaultFuelDeliveryForEngine(engine)) powerChanged = true;
          }
          break;
        }
        case 'a': {
          const asp = C.ASPIRATION_OPTIONS[Math.round(num)];
          if (asp) {
            state.powerAspirationId = asp.id;
            if (asp.id !== defaultAspirationForEngine(engine)) powerChanged = true;
          }
          break;
        }
        case 'u': {
          const fuel = C.FUEL_TYPES[Math.round(num)];
          if (fuel) {
            state.powerFuelTypeId = fuel.id;
            if (fuel.id !== defaultFuelForEngine(engine)) powerChanged = true;
          }
          break;
        }
        case 'm': {
          const am = C.PUMP_ADDITIVE_MODES[Math.round(num)];
          if (am) {
            state.powerAdditiveMode = am.id;
            if (am.id !== 'none') powerChanged = true;
          }
          break;
        }
        case 'v': {
          state.powerAdditiveValue = clamp(num, 0, 100);
          if (num > 0) powerChanged = true;
          break;
        }
        case 'n': {
          state.powerNitrousEnabled = true;
          state.powerNitrousShotHp = Math.round(clamp(num, 0, 500));
          powerChanged = true;
          break;
        }
        case 'p': {
          const boost = clamp(num, 0, 40);
          state.powerBoostPsi = boost;
          if (Math.abs(boost - engine.defaultBoostPsi) > 0.05) powerChanged = true;
          break;
        }
        case 'k': {
          const cr = clamp(num, 5.0, 22.0);
          state.powerCompressionRatio = cr;
          if (Math.abs(cr - engine.defaultCompression) > 0.01) powerChanged = true;
          break;
        }
        case 'g': {
          const opt = C.DRIVETRAIN_OPTIONS[Math.round(num)];
          if (opt) {
            state.powerDrivetrainId = opt.id;
            if (opt.id !== 'flywheel') powerChanged = true;
          }
          break;
        }
        case 'l':
          state.customDrivetrainLossPct = clamp(num, 0, 40);
          break;
        default:
          break;
      }
    }

    if (powerChanged) state.powerExpanded = true;

    if (Math.abs(state.strokeIn - engine.strokeIn) < 0.0005) {
      state.activeCrankSwapId = 'stock';
    } else {
      const matchedCrank = engine.crankSwaps.find((sw) => Math.abs(sw.strokeIn - state.strokeIn) < 0.0005);
      state.activeCrankSwapId = matchedCrank ? matchedCrank.id : 'custom';
    }

    state.activeBoreSwapId = resolveBoreSwapId(engine, state.baseBoreIn, state.overboreIn);

    if (Math.abs(state.deckHeightIn - engine.deckHeightIn) < 0.0005) {
      state.activeDeckSwapId = 'stock';
    } else {
      const matchedDeck = engine.deckSwaps.find((sw) => Math.abs(sw.deckHeightIn - state.deckHeightIn) < 0.0005);
      state.activeDeckSwapId = matchedDeck ? matchedDeck.id : 'custom';
    }

    return true;
  }

  /* ------------------------------------------------------------------------
     JSON Build Preset Save / Load (versioned & schema-validated)
     ------------------------------------------------------------------------ */
  let presetStatusTimer = null;

  function showPresetStatus(message, kind) {
    if (!el.presetStatus) return;
    el.presetStatus.textContent = message;
    el.presetStatus.className = `hint-text preset-status ${kind === 'error' ? 'is-critical' : 'is-ok'}`;
    el.presetStatus.hidden = false;
    if (presetStatusTimer) clearTimeout(presetStatusTimer);
    presetStatusTimer = setTimeout(() => {
      el.presetStatus.hidden = true;
    }, kind === 'error' ? 5000 : 3000);
  }

  function buildPresetPayload() {
    const engine = getSelectedEngine();
    const metrics = getMetrics(engine);
    return {
      schema: PRESET_SCHEMA,
      version: PRESET_VERSION,
      savedAt: new Date().toISOString(),
      name: engine.name,
      engine: {
        id: engine.id,
        baseBoreIn: Number(state.baseBoreIn.toFixed(5)),
        overboreIn: Number(state.overboreIn.toFixed(5)),
        strokeIn: Number(state.strokeIn.toFixed(5)),
        deckHeightIn: Number(state.deckHeightIn.toFixed(5)),
        rodLengthIn: Number(state.rodLengthIn.toFixed(5)),
        cylinders: state.cylinders,
      },
      powerEstimator: {
        headTierId: state.powerHeadTierId,
        camProfileId: state.powerCamProfileId,
        dieselTierId: state.powerDieselTierId,
        headMaterialId: state.powerHeadMaterialId,
        fuelDeliveryId: state.powerFuelDeliveryId,
        aspirationId: state.powerAspirationId,
        isIntercooled: Boolean(state.powerIntercooled),
        fuelTypeId: state.powerFuelTypeId,
        additiveMode: state.powerAdditiveMode,
        additiveValue: Number(state.powerAdditiveValue.toFixed(2)),
        methNitroPct: Math.round(state.powerMethNitroPct),
        nitrousEnabled: Boolean(state.powerNitrousEnabled),
        nitrousShotHp: Math.round(state.powerNitrousShotHp),
        peakRpm: Math.round(state.powerPeakRpm),
        boostPsi: Number(state.powerBoostPsi.toFixed(3)),
        compressionRatio: Number(state.powerCompressionRatio.toFixed(2)),
        drivetrainId: state.powerDrivetrainId,
        customDrivetrainLossPct: Number(state.customDrivetrainLossPct.toFixed(2)),
      },
      summary: {
        cid: Number(metrics.cid.toFixed(2)),
        liters: Number(metrics.liters.toFixed(3)),
      },
    };
  }

  function downloadPresetJson() {
    const payload = buildPresetPayload();
    const slug = String(payload.engine.id || 'build').toLowerCase().replace(/[^a-z0-9-]+/g, '-');
    const cidPart = `${Math.round(payload.summary.cid)}cid`;
    const filename = `${slug}-${cidPart}.json`;
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showPresetStatus(`Saved ${filename}`, 'ok');
  }

  function migratePreset(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new Error('Preset must be a JSON object.');
    }
    if (raw.schema !== PRESET_SCHEMA) {
      throw new Error('Unrecognized preset file (invalid schema).');
    }
    const version = Number(raw.version);
    if (!Number.isInteger(version) || version < 1) {
      throw new Error('Preset is missing a valid version number.');
    }
    if (version > PRESET_VERSION) {
      throw new Error(`Preset version v${version} is newer than supported (v${PRESET_VERSION}).`);
    }

    // Migrate v1 presets cleanly to v2
    if (version === 1) {
      const migrated = { ...raw, version: 2 };
      const pwr = raw.powerEstimator && typeof raw.powerEstimator === 'object' ? { ...raw.powerEstimator } : {};
      const boost = Number(pwr.boostPsi) || 0;
      if (!pwr.fuelDeliveryId) pwr.fuelDeliveryId = 'port-efi';
      if (!pwr.aspirationId) pwr.aspirationId = boost > 0.05 ? 'supercharged' : 'na';
      if (!pwr.fuelTypeId) pwr.fuelTypeId = boost > 0.05 ? '93' : '91';
      if (!pwr.additiveMode) pwr.additiveMode = 'none';
      if (pwr.additiveValue === undefined) pwr.additiveValue = 0;
      if (pwr.nitrousShotHp === undefined) pwr.nitrousShotHp = 100;
      migrated.powerEstimator = pwr;
      return migrated;
    }
    return raw;
  }

  function applyPresetObject(raw) {
    const preset = migratePreset(raw);
    const engData = preset.engine;
    if (!engData || typeof engData !== 'object' || typeof engData.id !== 'string') {
      throw new Error('Preset is missing engine data.');
    }

    const engine = ENGINES.find((eng) => eng.id === engData.id);
    if (!engine) {
      throw new Error(`Unknown engine ID: "${engData.id}".`);
    }

    selectEngine(engine);
    state.selectedBrand = engine.brand;
    if (state.selectedFamily !== 'All' && engine.family !== state.selectedFamily) {
      state.selectedFamily = engine.family;
    }

    const clampNum = (val, min, max) => {
      const n = Number(val);
      return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : null;
    };

    const b = clampNum(engData.baseBoreIn, 0.5, 10);
    if (b !== null) state.baseBoreIn = b;

    const ob = clampNum(engData.overboreIn, 0, 1.0);
    if (ob !== null) state.overboreIn = ob;

    const s = clampNum(engData.strokeIn, 0.5, 10);
    if (s !== null) state.strokeIn = s;

    const d = clampNum(engData.deckHeightIn, 4.0, 16);
    if (d !== null) state.deckHeightIn = d;

    const r = clampNum(engData.rodLengthIn, 1.0, 12);
    if (r !== null) state.rodLengthIn = r;

    if (engData.cylinders !== undefined) {
      const cyl = Math.round(Number(engData.cylinders));
      if ([3, 4, 5, 6, 8, 10, 12, 16].includes(cyl)) state.cylinders = cyl;
    }

    let powerChanged = false;
    const pwr = preset.powerEstimator && typeof preset.powerEstimator === 'object'
      ? preset.powerEstimator
      : {};

    if (typeof pwr.tierId === 'string') {
      const mapped = C.mapLegacyTierId(pwr.tierId);
      state.powerHeadTierId = mapped.headTierId;
      state.powerCamProfileId = mapped.camProfileId;
      state.powerDieselTierId = mapped.dieselTierId;
      if (pwr.tierId !== engine.defaultTier) powerChanged = true;
    }
    if (typeof pwr.headTierId === 'string' && C.HEAD_TIERS.some((h) => h.id === pwr.headTierId)) {
      state.powerHeadTierId = pwr.headTierId;
      powerChanged = true;
    }
    if (typeof pwr.camProfileId === 'string' && C.CAM_PROFILES.some((c) => c.id === pwr.camProfileId)) {
      state.powerCamProfileId = pwr.camProfileId;
      powerChanged = true;
    }
    if (typeof pwr.dieselTierId === 'string' && C.DIESEL_BUILD_TIERS.some((d) => d.id === pwr.dieselTierId)) {
      state.powerDieselTierId = pwr.dieselTierId;
      powerChanged = true;
    }
    if (typeof pwr.headMaterialId === 'string' && C.HEAD_MATERIALS.some((h) => h.id === pwr.headMaterialId)) {
      state.powerHeadMaterialId = pwr.headMaterialId;
    }
    if (typeof pwr.fuelDeliveryId === 'string' && C.FUEL_DELIVERY_OPTIONS.some((d) => d.id === pwr.fuelDeliveryId)) {
      state.powerFuelDeliveryId = pwr.fuelDeliveryId;
      if (pwr.fuelDeliveryId !== defaultFuelDeliveryForEngine(engine)) powerChanged = true;
    }
    if (pwr.aspirationId === 'nitrous') {
      state.powerAspirationId = 'na';
      state.powerNitrousEnabled = true;
      powerChanged = true;
    } else if (typeof pwr.aspirationId === 'string' && C.ASPIRATION_OPTIONS.some((a) => a.id === pwr.aspirationId)) {
      state.powerAspirationId = pwr.aspirationId;
      if (pwr.aspirationId !== defaultAspirationForEngine(engine)) powerChanged = true;
    }
    if (typeof pwr.isIntercooled === 'boolean') {
      state.powerIntercooled = pwr.isIntercooled;
    }
    if (pwr.fuelTypeId === 'meth-nitro') {
      state.powerFuelTypeId = 'meth';
      state.powerMethNitroPct = 50;
      powerChanged = true;
    } else if (typeof pwr.fuelTypeId === 'string' && C.FUEL_TYPES.some((f) => f.id === pwr.fuelTypeId)) {
      state.powerFuelTypeId = pwr.fuelTypeId;
      if (pwr.fuelTypeId !== defaultFuelForEngine(engine)) powerChanged = true;
    }
    if (Number.isFinite(pwr.methNitroPct)) {
      state.powerMethNitroPct = Math.max(0, Math.min(100, Math.round(pwr.methNitroPct)));
    }
    if (typeof pwr.nitrousEnabled === 'boolean') {
      state.powerNitrousEnabled = pwr.nitrousEnabled;
      if (pwr.nitrousEnabled) powerChanged = true;
    }
    if (typeof pwr.additiveMode === 'string' && C.PUMP_ADDITIVE_MODES.some((m) => m.id === pwr.additiveMode)) {
      state.powerAdditiveMode = pwr.additiveMode;
      if (pwr.additiveMode !== 'none') powerChanged = true;
    }
    const addVal = clampNum(pwr.additiveValue, 0, 100);
    if (addVal !== null) state.powerAdditiveValue = addVal;

    const nosVal = clampNum(pwr.nitrousShotHp, 0, 500);
    if (nosVal !== null) {
      state.powerNitrousShotHp = Math.round(nosVal);
    }

    const rpm = clampNum(pwr.peakRpm, 1000, 9500);
    if (rpm !== null) {
      state.powerPeakRpm = Math.round(rpm);
      if (state.powerPeakRpm !== engine.defaultPeakRpm) powerChanged = true;
    }

    const boost = clampNum(pwr.boostPsi, 0, 40);
    if (boost !== null) {
      state.powerBoostPsi = boost;
      if (Math.abs(boost - engine.defaultBoostPsi) > 0.05) powerChanged = true;
    }

    const cr = clampNum(pwr.compressionRatio, 5.0, 22.0);
    if (cr !== null) {
      state.powerCompressionRatio = cr;
      if (Math.abs(cr - engine.defaultCompression) > 0.01) powerChanged = true;
    }

    if (typeof pwr.drivetrainId === 'string' && C.DRIVETRAIN_OPTIONS.some((o) => o.id === pwr.drivetrainId)) {
      state.powerDrivetrainId = pwr.drivetrainId;
      if (pwr.drivetrainId !== 'flywheel') powerChanged = true;
    }

    const loss = clampNum(pwr.customDrivetrainLossPct, 0, 40);
    if (loss !== null) state.customDrivetrainLossPct = loss;

    if (powerChanged) state.powerExpanded = true;

    if (Math.abs(state.strokeIn - engine.strokeIn) < 0.0005) {
      state.activeCrankSwapId = 'stock';
    } else {
      const mc = engine.crankSwaps.find((sw) => Math.abs(sw.strokeIn - state.strokeIn) < 0.0005);
      state.activeCrankSwapId = mc ? mc.id : 'custom';
    }

    state.activeBoreSwapId = resolveBoreSwapId(engine, state.baseBoreIn, state.overboreIn);

    if (Math.abs(state.deckHeightIn - engine.deckHeightIn) < 0.0005) {
      state.activeDeckSwapId = 'stock';
    } else {
      const md = engine.deckSwaps.find((sw) => Math.abs(sw.deckHeightIn - state.deckHeightIn) < 0.0005);
      state.activeDeckSwapId = md ? md.id : 'custom';
    }

    render();
    showPresetStatus(`Loaded ${engine.name}`, 'ok');
  }

  /* ------------------------------------------------------------------------
     Render Functions
     ------------------------------------------------------------------------ */
  function render() {
    const engine = getSelectedEngine();
    const metrics = getMetrics(engine);
    const power = getPowerEstimate(metrics);

    renderUnitSuffixes();
    renderSetupPanel(engine, metrics);
    renderCalculatorPanel(engine, metrics);
    renderCylinderDiagram(engine, metrics);
    renderKinematicsCard(engine, metrics);
    renderPowerEstimator(engine, metrics, power);
    renderComparison();
    renderShareButton();
    syncUrlHash();
  }

  function renderUnitSuffixes() {
    const suffix = state.unit === 'imperial' ? 'in' : 'mm';
    document.querySelectorAll('[data-unit-suffix]').forEach((node) => {
      node.textContent = suffix;
    });
  }

  function formatEngineOption(engine) {
    const stock = C.calculateDisplacement(engine.boreIn, 0, engine.strokeIn, engine.cylinders);
    const disp =
      state.unit === 'imperial'
        ? `${stock.cid.toFixed(1)} CID`
        : `${Math.round(stock.cc).toLocaleString()} cc`;
    if (state.sortMode === 'year-asc' || state.sortMode === 'year-desc') {
      return `${engine.introYear} · ${engine.name} — ${disp}`;
    }
    return `${engine.name} — ${disp}`;
  }

  function engineMatchesBrand(e) {
    return state.selectedBrand === 'All' || e.brand === state.selectedBrand;
  }

  function computeEngineSearchMatches(queryTrimmed) {
    const queryTokens = queryTrimmed.toLowerCase().split(/\s+/).filter(Boolean);
    const pool = C.sortEngines(
      ENGINES.filter(
        (e) =>
          engineMatchesBrand(e) &&
          (state.selectedFamily === 'All' || e.family === state.selectedFamily)
      ),
      state.sortMode
    );
    if (queryTokens.length === 0) {
      return { queryTokens, engines: pool, builds: [] };
    }

    const engines = [];
    const builds = [];
    const presetsMap = state.buildPresets || {};

    for (const e of pool) {
      const baseHay = `${e.name} ${e.brand} ${e.family} ${e.id} ${e.years} ${e.configuration} ${e.notes || ''}`.toLowerCase();
      const baseMatches = queryTokens.every((tok) => baseHay.includes(tok));
      if (baseMatches) engines.push(e);

      const matchedStrokes = [];
      const recipes = presetsMap[e.id] || [];
      let engineHasBuildMatch = false;

      for (const r of recipes) {
        const base = r.baseBoreIn ?? e.boreIn;
        const over = r.overboreIn ?? 0;
        const stroke = r.strokeIn ?? e.strokeIn;
        const rCid = (Math.PI / 4) * Math.pow(base + over, 2) * stroke * (r.cylinders ?? e.cylinders);
        const rHay = `${baseHay} ${r.id || ''} ${r.label || ''} ${r.note || ''} stroker recipe build ${rCid.toFixed(1)} ${Math.round(rCid)}`.toLowerCase();
        if (queryTokens.every((tok) => rHay.includes(tok)) && !baseMatches) {
          builds.push({
            value: `recipe::${e.id}::${r.id}`,
            engine: e,
            kind: 'recipe',
            label: `${e.name} → ${r.label}`,
          });
          matchedStrokes.push(stroke);
          engineHasBuildMatch = true;
        } else if (baseMatches) {
          const ownHay = `${r.id || ''} ${r.label || ''} ${r.note || ''}`.toLowerCase();
          if (queryTokens.every((tok) => ownHay.includes(tok))) {
            builds.push({
              value: `recipe::${e.id}::${r.id}`,
              engine: e,
              kind: 'recipe',
              label: `${e.name} → ${r.label}`,
            });
            matchedStrokes.push(stroke);
            engineHasBuildMatch = true;
          }
        }
      }

      for (const s of e.crankSwaps || []) {
        const ownHay = `${s.id || ''} ${s.label || ''} ${s.note || ''} stroker crank`.toLowerCase();
        const combinedHay = `${baseHay} ${ownHay}`;
        const matchesThis = baseMatches
          ? queryTokens.every((tok) => ownHay.includes(tok))
          : queryTokens.every((tok) => combinedHay.includes(tok));
        if (!matchesThis) continue;
        // Skip duplicate crank swap if a matching recipe already covers this exact stroke
        if (matchedStrokes.some((st) => Math.abs(st - s.strokeIn) < 0.001)) continue;
        builds.push({
          value: `crank::${e.id}::${s.id}`,
          engine: e,
          kind: 'crank',
          label: `${e.name} → ${s.label}`,
        });
        matchedStrokes.push(s.strokeIn);
        engineHasBuildMatch = true;
      }

      // Only surface bore/deck swaps if this engine had no matching engine/recipe/crank entry
      if (!baseMatches && !engineHasBuildMatch) {
        for (const s of e.boreSwaps || []) {
          const hay = `${baseHay} ${s.id || ''} ${s.label || ''} ${s.note || ''} bore`.toLowerCase();
          if (queryTokens.every((tok) => hay.includes(tok))) {
            builds.push({
              value: `bore::${e.id}::${s.id}`,
              engine: e,
              kind: 'bore',
              label: `${e.name} → ${s.label}`,
            });
            engineHasBuildMatch = true;
            break;
          }
        }
        if (!engineHasBuildMatch) {
          for (const s of e.deckSwaps || []) {
            const hay = `${baseHay} ${s.id || ''} ${s.label || ''} ${s.note || ''} deck`.toLowerCase();
            if (queryTokens.every((tok) => hay.includes(tok))) {
              builds.push({
                value: `deck::${e.id}::${s.id}`,
                engine: e,
                kind: 'deck',
                label: `${e.name} → ${s.label}`,
              });
              break;
            }
          }
        }
      }
    }

    return { queryTokens, engines, builds };
  }

  function applySearchSelectionValue(val) {
    if (!val) return false;
    if (val.includes('::')) {
      const [kind, engineId, itemId] = val.split('::');
      const eng = ENGINES.find((x) => x.id === engineId);
      if (!eng) return false;
      selectEngine(eng);
      if (kind === 'recipe') {
        const recipe = (state.buildPresets[eng.id] || []).find((r) => r.id === itemId);
        if (recipe) applyRecipe(eng, recipe);
      } else if (kind === 'crank') {
        const swap = (eng.crankSwaps || []).find((s) => s.id === itemId);
        if (swap) {
          state.strokeIn = swap.strokeIn;
          state.rodLengthIn = swap.recommendedRodLengthIn ?? eng.rodLengthIn;
          state.activeCrankSwapId = swap.id;
          if (swap.recommendedOverboreIn !== undefined) {
            state.baseBoreIn = eng.boreIn;
            state.overboreIn = swap.recommendedOverboreIn;
            const matched = (eng.boreSwaps || []).find(
              (b) =>
                b.category === 'stroker-overbore' &&
                b.overboreIn !== undefined &&
                Math.abs(b.overboreIn - swap.recommendedOverboreIn) < 0.0005
            );
            state.activeBoreSwapId = matched ? matched.id : 'stock';
          }
        }
      } else if (kind === 'bore') {
        const swap = (eng.boreSwaps || []).find((s) => s.id === itemId);
        if (swap) {
          state.baseBoreIn = swap.boreIn ?? eng.boreIn;
          state.overboreIn = swap.overboreIn ?? 0;
          state.activeBoreSwapId = swap.id;
        }
      } else if (kind === 'deck') {
        const swap = (eng.deckSwaps || []).find((s) => s.id === itemId);
        if (swap) {
          state.deckHeightIn = swap.deckHeightIn;
          state.rodLengthIn = swap.recommendedRodLengthIn ?? eng.rodLengthIn;
          state.activeDeckSwapId = swap.id;
        }
      }
      return true;
    }
    const found = ENGINES.find((eng) => eng.id === val);
    if (found) {
      selectEngine(found);
      return true;
    }
    return false;
  }

  function renderSetupPanel(engine, metrics) {
    const u = state.unit;
    const suffix = u === 'imperial' ? 'in' : 'mm';

    // Reset button
    const isAtDefault = engine.id === DEFAULT_ENGINE.id && !isModifiedFromDefault(engine);
    const queryTrimmed = state.engineSearch.trim();
    const canResetDefault =
      !isAtDefault ||
      state.selectedBrand !== DEFAULT_ENGINE.brand ||
      state.selectedFamily !== 'All' ||
      queryTrimmed !== '' ||
      state.sortMode !== 'default';
    el.resetDefaultEngineBtn.disabled = !canResetDefault;
    el.resetDefaultEngineBtn.title = `Reset to default engine (${DEFAULT_ENGINE.name})`;

    // Brand select
    const brandOptionsHtml =
      '<option value="All">All Brands</option>' +
      BRANDS.map((b) => `<option value="${esc(b)}">${esc(b)}</option>`).join('');
    updateSelectOptions(el.brandSelect, brandOptionsHtml, state.selectedBrand);

    // Family select
    const availableFamilies = FAMILIES.filter(
      (f) => f === 'All' || ENGINES.some((e) => engineMatchesBrand(e) && e.family === f)
    );
    updateSelectOptions(
      el.familySelect,
      availableFamilies
        .map((f) => {
          if (f === 'All') {
            return `<option value="All">${esc(state.selectedBrand === 'All' ? 'All Engine Families' : `All ${state.selectedBrand} Engine Families`)}</option>`;
          }
          const famBrand =
            state.selectedBrand === 'All'
              ? (ENGINES.find((e) => e.family === f)?.brand || '')
              : state.selectedBrand;
          const label = famBrand ? `${famBrand} ${f} Engine Family` : `${f} Engine Family`;
          return `<option value="${esc(f)}">${esc(label)}</option>`;
        })
        .join(''),
      availableFamilies.includes(state.selectedFamily) ? state.selectedFamily : 'All'
    );

    // Search input sync (avoid overwriting while typing)
    if (el.engineSearchInput && state.focusedField !== 'engineSearch' && el.engineSearchInput.value !== state.engineSearch) {
      el.engineSearchInput.value = state.engineSearch;
    }
    if (el.engineSearchClearBtn) {
      el.engineSearchClearBtn.classList.toggle('is-hidden', state.engineSearch.length === 0);
    }

    // Filtered & sorted engines (+ stroker recipes & swaps)
    const { queryTokens, engines: filtered, builds: buildMatches } = computeEngineSearchMatches(queryTrimmed);
    const sortedFams = C.sortEngineFamilies(SPECIFIC_FAMILIES, state.sortMode, FAMILY_INTRO_YEAR, ENGINES);

    const famLabel =
      state.selectedFamily === 'All'
        ? state.selectedBrand === 'All'
          ? 'All Brands'
          : `All ${state.selectedBrand} Engine Families`
        : state.selectedBrand === 'All'
          ? `${ENGINES.find((e) => e.family === state.selectedFamily)?.brand || ''} ${state.selectedFamily} Engine Family`.trim()
          : `${state.selectedBrand} ${state.selectedFamily} Engine Family`;
    el.engineModelLabel.textContent = `Engine (${famLabel})`;
    if (queryTokens.length > 0) {
      if (filtered.length > 0 && buildMatches.length > 0) {
        el.engineCount.textContent = `${filtered.length} ${filtered.length === 1 ? 'engine' : 'engines'} · ${buildMatches.length} ${buildMatches.length === 1 ? 'build' : 'builds'}`;
      } else if (filtered.length > 0) {
        el.engineCount.textContent = `${filtered.length} ${filtered.length === 1 ? 'match' : 'matches'}`;
      } else if (buildMatches.length > 0) {
        el.engineCount.textContent = `${buildMatches.length} ${buildMatches.length === 1 ? 'build match' : 'build matches'}`;
      } else {
        el.engineCount.textContent = '0 matches';
      }
    } else {
      el.engineCount.textContent = `${filtered.length} ${filtered.length === 1 ? 'engine' : 'engines'} listed`;
    }
    el.sortSelect.value = state.sortMode;

    const totalMatches = filtered.length + buildMatches.length;
    const activeRecipeId = resolveActiveRecipeId(engine);
    const currentRecipeVal = activeRecipeId !== 'stock' && activeRecipeId !== 'custom' ? `recipe::${engine.id}::${activeRecipeId}` : '';
    const currentCrankVal = state.activeCrankSwapId !== 'stock' && state.activeCrankSwapId !== 'custom' ? `crank::${engine.id}::${state.activeCrankSwapId}` : '';
    const matchingActiveBuild = buildMatches.find((b) => b.value === currentRecipeVal || b.value === currentCrankVal);
    const currentInFiltered = filtered.some((e) => e.id === engine.id);

    let modelOptionsHtml = '';
    let desiredModelValue = engine.id;

    if (totalMatches === 0) {
      const emptyMsg =
        state.selectedFamily !== 'All'
          ? `No engines or strokers match "${queryTrimmed}" in ${state.selectedFamily}`
          : `No engines or strokers match "${queryTrimmed}"`;
      modelOptionsHtml = `<option value="">${esc(emptyMsg)}</option>`;
      desiredModelValue = '';
    } else {
      if (matchingActiveBuild && !currentInFiltered) {
        desiredModelValue = matchingActiveBuild.value;
      } else if (!currentInFiltered) {
        modelOptionsHtml += `<option value="" disabled>Select from ${totalMatches} matching ${totalMatches === 1 ? 'result' : 'results'}...</option>`;
        desiredModelValue = '';
      }

      if (filtered.length > 0) {
        if (state.selectedFamily === 'All') {
          modelOptionsHtml += sortedFams
            .map((fam) => {
              const items = filtered.filter((e) => e.family === fam);
              if (items.length === 0) return '';
              const opts = items
                .map((e) => `<option value="${esc(e.id)}">${esc(formatEngineOption(e))}</option>`)
                .join('');
              const groupBrand = state.selectedBrand === 'All' ? items[0].brand : state.selectedBrand;
              return `<optgroup label="${esc(`${groupBrand} ${fam} Engine Family`)}">${opts}</optgroup>`;
            })
            .join('');
        } else {
          modelOptionsHtml += filtered
            .map((e) => `<option value="${esc(e.id)}">${esc(formatEngineOption(e))}</option>`)
            .join('');
        }
      }

      if (buildMatches.length > 0) {
        const buildOpts = buildMatches
          .map((b) => `<option value="${esc(b.value)}">${esc(C.formatSwapText(b.label, u))}</option>`)
          .join('');
        modelOptionsHtml += `<optgroup label="Matching Stroker Recipes &amp; Swaps">${buildOpts}</optgroup>`;
      }
    }

    updateSelectOptions(el.modelSelect, modelOptionsHtml, desiredModelValue);
    el.modelSelect.disabled = totalMatches === 0;
    el.engineMetaNote.textContent = `${engine.configuration} · ${engine.years}`;

    // Labels & Factory metadata
    el.baseBoreLabel.textContent = `Base Cylinder Bore (${suffix})`;
    el.baseBoreFactory.textContent = `Factory: ${C.formatLength(engine.boreIn, u)}`;
    el.strokeLabel.textContent = `Crankshaft Stroke (${suffix})`;
    el.strokeFactory.textContent = `Factory: ${C.formatLength(engine.strokeIn, u)}`;
    el.pinLabel.textContent = `Piston Pin Height (${suffix})`;
    el.pinFactory.textContent = `Factory: ${C.formatLength(engine.pinHeightIn, u)}`;
    el.rodLabel.textContent = `Connecting Rod Length (${suffix})`;
    el.rodFactory.textContent = `Factory: ${C.formatLength(engine.rodLengthIn, u)}`;
    el.deckLabel.textContent = `Block Deck Height (${suffix})`;
    el.deckFactory.textContent = `Factory: ${C.formatLength(engine.deckHeightIn, u)}`;
    el.cylindersFactory.textContent = `Factory: ${engine.cylinders} cyl`;

    // Input attrs & draft values
    const isImp = u === 'imperial';
    setNumAttrs(el.boreInput, isImp ? '0.005' : '0.1', isImp ? '1.000' : '25', isImp ? '8.000' : '200');
    setNumAttrs(el.boreSlider, isImp ? '0.005' : '0.1', isImp ? '1.000' : '25', isImp ? '8.000' : '200');
    setNumAttrs(el.strokeInput, isImp ? '0.005' : '0.1', isImp ? '1.000' : '25', isImp ? '8.000' : '200');
    setNumAttrs(el.strokeSlider, isImp ? '0.005' : '0.1', isImp ? '1.000' : '25', isImp ? '8.000' : '200');
    setNumAttrs(el.rodInput, isImp ? '0.005' : '0.1', isImp ? '1.000' : '25', isImp ? '12.000' : '305');
    setNumAttrs(el.rodSlider, isImp ? '0.005' : '0.1', isImp ? '1.000' : '25', isImp ? '12.000' : '305');
    setNumAttrs(el.deckInput, isImp ? '0.005' : '0.1', isImp ? '4.000' : '100', isImp ? '16.000' : '405');
    setNumAttrs(el.deckSlider, isImp ? '0.005' : '0.1', isImp ? '4.000' : '100', isImp ? '16.000' : '405');

    const minPinIn = Math.max(0.25, state.deckHeightIn - state.strokeIn / 2 - 12.0);
    const maxPinIn = Math.min(6.0, state.deckHeightIn - state.strokeIn / 2 - 1.0);
    const pinStep = isImp ? '0.005' : '0.1';
    const pinMinStr = isImp ? minPinIn.toFixed(3) : C.inToMm(minPinIn).toFixed(1);
    const pinMaxStr = isImp ? maxPinIn.toFixed(3) : C.inToMm(maxPinIn).toFixed(1);
    setNumAttrs(el.pinInput, pinStep, pinMinStr, pinMaxStr);
    setNumAttrs(el.pinSlider, pinStep, pinMinStr, pinMaxStr);

    if (state.focusedField !== 'bore') el.boreInput.value = toDisplayLen(state.baseBoreIn);
    if (state.focusedField !== 'stroke') el.strokeInput.value = toDisplayLen(state.strokeIn);
    if (state.focusedField !== 'pin') el.pinInput.value = toDisplayLen(metrics.compressionHeightIn);
    if (state.focusedField !== 'rod') el.rodInput.value = toDisplayLen(state.rodLengthIn);
    if (state.focusedField !== 'deck') el.deckInput.value = toDisplayLen(state.deckHeightIn);

    el.boreSlider.value = toDisplayLen(Math.max(1.0, Math.min(8.0, state.baseBoreIn)));
    el.strokeSlider.value = toDisplayLen(Math.max(1.0, Math.min(8.0, state.strokeIn)));
    el.pinSlider.value = toDisplayLen(Math.max(minPinIn, Math.min(maxPinIn, metrics.compressionHeightIn)));
    el.rodSlider.value = toDisplayLen(Math.max(1.0, Math.min(12.0, state.rodLengthIn)));
    el.deckSlider.value = toDisplayLen(Math.max(4.0, Math.min(16.0, state.deckHeightIn)));

    // Pin hint
    const pinH = metrics.compressionHeightIn;
    el.pinHint.className = 'hint-text' + (pinH <= 0 ? ' is-critical' : pinH < 0.85 ? ' is-warn' : '');
    el.pinHint.textContent =
      pinH <= 0
        ? 'Piston sits above deck height for current stroke & rod length.'
        : 'Determined by deck height − (stroke / 2) − rod length; adjusting updates rod length.';

    // Deck swaps
    const deckOpts = [
      `<option value="stock">Factory Stock Deck (${esc(C.formatLength(engine.deckHeightIn, u))})</option>`,
      ...engine.deckSwaps.map(
        (s) => `<option value="${esc(s.id)}">${esc(C.formatSwapText(s.label, u))}</option>`
      ),
      `<option value="custom">Custom Deck Height</option>`,
    ];
    updateSelectOptions(el.deckSelect, deckOpts.join(''), state.activeDeckSwapId);

    const activeDeck = engine.deckSwaps.find((s) => s.id === state.activeDeckSwapId);
    el.deckNote.textContent = activeDeck
      ? C.formatSwapText(activeDeck.note, u)
      : state.activeDeckSwapId === 'custom'
        ? 'Custom block deck height entered manually.'
        : `Factory ${C.formatLength(engine.deckHeightIn, u)} block deck height.`;

    el.cylindersSelect.value = String(state.cylinders);
  }

  function setNumAttrs(input, step, min, max) {
    input.step = step;
    input.min = min;
    input.max = max;
  }

  function renderCalculatorPanel(engine, metrics) {
    const u = state.unit;
    const isImp = u === 'imperial';
    const suffix = isImp ? 'in' : 'mm';

    el.engineTitle.textContent = engine.name;
    el.engineHeaderMeta.innerHTML = `
      <span>${esc(engine.brand)}</span>
      <span aria-hidden="true">&middot;</span>
      <span>${esc(engine.family)} Family</span>
      <span aria-hidden="true">&middot;</span>
      <span>${esc(engine.years)}</span>
      <span aria-hidden="true">&middot;</span>
      <span class="font-mono stock-spec">Stock ${esc(C.formatLength(engine.boreIn, u))} &times; ${esc(C.formatLength(engine.strokeIn, u))}</span>
    `;

    el.unitImperialBtn.classList.toggle('active', isImp);
    el.unitMetricBtn.classList.toggle('active', !isImp);
    el.resetEngineBtn.disabled = !isModifiedFromDefault(engine);

    // Quick Build Recipes
    const recipes = Array.isArray(state.buildPresets[engine.id]) ? state.buildPresets[engine.id] : [];
    const activeRecipeId = resolveActiveRecipeId(engine);
    let recipeHtml = `<option value="stock">Factory Stock Spec (${esc(C.formatLength(engine.boreIn, u))} &times; ${esc(C.formatLength(engine.strokeIn, u))})</option>`;
    if (recipes.length > 0) {
      recipeHtml += '<optgroup label="Common Stroker &amp; Sleeve Combos">';
      recipeHtml += recipes
        .map((r) => `<option value="${esc(r.id)}">${esc(C.formatSwapText(r.label, u))}</option>`)
        .join('');
      recipeHtml += '</optgroup>';
    }
    if (activeRecipeId === 'custom') {
      recipeHtml += '<option value="custom">Custom Configuration</option>';
    }
    updateSelectOptions(el.recipeSelect, recipeHtml, activeRecipeId);
    const recipeDisabled = recipes.length === 0 && activeRecipeId !== 'custom';
    el.recipeSelect.disabled = recipeDisabled;
    el.recipeSelect.title = recipeDisabled
      ? (state.presetsError
        ? 'Could not load presets.json — serve over HTTP or refresh'
        : state.presetsLoaded
          ? 'No preset recipes listed for this engine yet'
          : 'Loading preset recipes...')
      : '';

    if (!state.presetsLoaded) {
      el.recipeCount.textContent = 'Loading...';
    } else if (state.presetsError) {
      el.recipeCount.textContent = 'Load failed';
    } else if (recipes.length === 0) {
      el.recipeCount.textContent = 'Factory spec only';
    } else {
      el.recipeCount.textContent = `${recipes.length} ${recipes.length === 1 ? 'recipe' : 'recipes'}`;
    }

    const activeRecipe = recipes.find((r) => r.id === activeRecipeId);
    if (activeRecipe) {
      el.recipeNote.textContent = activeRecipe.note
        ? C.formatSwapText(activeRecipe.note, u)
        : `Preset recipe applied for ${engine.name}.`;
    } else if (activeRecipeId === 'custom') {
      el.recipeNote.textContent = 'Custom bore, stroke, rod, deck, or cylinder combination active. Pick a recipe above to apply a preset and reset Power Estimator defaults.';
    } else if (recipes.length > 0) {
      el.recipeNote.textContent = `Factory ${C.formatLength(engine.boreIn, u)} × ${C.formatLength(engine.strokeIn, u)} spec active. Select a recipe to load bore, stroke, rod, and Power Estimator defaults.`;
    } else if (state.presetsError) {
      el.recipeNote.textContent = 'Could not load presets.json — make sure you are viewing via a local server (http://127.0.0.1:8000/) or refresh the page.';
    } else if (state.presetsLoaded) {
      el.recipeNote.textContent = 'No preset recipes listed for this engine yet — add them in presets.json.';
    } else {
      el.recipeNote.textContent = 'Loading preset recipes...';
    }

    // Crank swaps
    el.crankSwapCount.textContent = `${engine.crankSwaps.length} options`;
    let crankHtml = `<option value="stock">Factory Stock Crankshaft (${esc(C.formatLength(engine.strokeIn, u))})</option>`;
    for (const cat of CRANK_CATEGORY_ORDER) {
      const items = engine.crankSwaps.filter((s) => s.category === cat);
      if (items.length === 0) continue;
      crankHtml += `<optgroup label="${esc(CRANK_CATEGORY_LABELS[cat])}">`;
      crankHtml += items
        .map((s) => `<option value="${esc(s.id)}">${esc(C.formatSwapText(s.label, u))}</option>`)
        .join('');
      crankHtml += '</optgroup>';
    }
    if (state.activeCrankSwapId === 'custom') {
      crankHtml += `<option value="custom">Custom Stroke (${esc(C.formatLength(state.strokeIn, u))})</option>`;
    }
    updateSelectOptions(el.crankSwapSelect, crankHtml, state.activeCrankSwapId);

    const activeCrank = engine.crankSwaps.find((s) => s.id === state.activeCrankSwapId);
    el.crankSwapNote.textContent = activeCrank
      ? C.formatSwapText(activeCrank.note, u)
      : state.activeCrankSwapId === 'custom'
        ? 'Custom crankshaft stroke entered directly in Base Bore & Stroke.'
        : `Factory ${C.formatLength(engine.strokeIn, u)} crankshaft stroke.`;

    // Bore swaps
    el.boreSwapCount.textContent = `${engine.boreSwaps.length} options`;
    let boreHtml = `<option value="stock">Factory Stock Block Bore (${esc(C.formatLength(engine.boreIn, u))})</option>`;
    for (const cat of BORE_CATEGORY_ORDER) {
      const items = engine.boreSwaps.filter((s) => s.category === cat);
      if (items.length === 0) continue;
      boreHtml += `<optgroup label="${esc(BORE_CATEGORY_LABELS[cat])}">`;
      boreHtml += items
        .map((s) => `<option value="${esc(s.id)}">${esc(C.formatSwapText(s.label, u))}</option>`)
        .join('');
      boreHtml += '</optgroup>';
    }
    if (state.activeBoreSwapId === 'custom') {
      boreHtml += `<option value="custom">Custom Base Bore (${esc(C.formatLength(state.baseBoreIn, u))})</option>`;
    }
    updateSelectOptions(el.boreSwapSelect, boreHtml, state.activeBoreSwapId);

    const activeBore = engine.boreSwaps.find((s) => s.id === state.activeBoreSwapId);
    el.boreSwapNote.textContent = activeBore
      ? C.formatSwapText(activeBore.note, u)
      : state.activeBoreSwapId === 'custom'
        ? 'Custom base bore entered directly in Base Bore & Stroke.'
        : `Factory ${C.formatLength(engine.boreIn, u)} cylinder block bore.`;

    // Overbore presets & equation
    const eqOverbore = state.overboreIn > 0.0005
      ? C.formatOverbore(state.overboreIn, u).replace(/^\+/, '')
      : (isImp ? '.000"' : '0.00 mm');
    el.overboreEquation.innerHTML = `Effective Bore = ${esc(C.formatLength(state.baseBoreIn, u))} + ${esc(eqOverbore)} = <strong class="text-strong">${esc(C.formatLength(metrics.effectiveBoreIn, u))}</strong>`;
    el.overborePresets.innerHTML = '';
    for (const preset of C.OVERBORE_PRESETS_IN) {
      const isSelected = Math.abs(state.overboreIn - preset) < 0.0005;
      const label =
        preset === 0
          ? 'Stock'
          : isImp
            ? `+${preset.toFixed(3).replace(/^0/, '')}`
            : `+${C.inToMm(preset).toFixed(2)} mm`;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'preset-btn' + (isSelected ? ' active' : '');
      btn.setAttribute('aria-pressed', String(isSelected));
      btn.textContent = label;
      btn.addEventListener('click', () => {
        setOverbore(preset);
        render();
      });
      el.overborePresets.appendChild(btn);
    }

    el.customOverboreLabel.textContent = `Custom Overbore (${suffix})`;
    setNumAttrs(el.overboreInput, isImp ? '0.005' : '0.1', '0', isImp ? '1.000' : '25.4');
    setNumAttrs(el.overboreSlider, isImp ? '0.005' : '0.1', '0', isImp ? '1.000' : '25.4');
    el.overboreSlider.value = isImp
      ? String(Math.min(1.0, state.overboreIn))
      : String(Number(Math.min(25.4, C.inToMm(state.overboreIn)).toFixed(2)));
    el.overboreRangeLabel.textContent = isImp ? '0.000"–1.000"' : '0.00–25.40 mm';
    if (state.focusedField !== 'overbore') {
      el.overboreInput.value = toDisplayLen(state.overboreIn);
    }
    el.overboreDecBtn.disabled = state.overboreIn <= 0;
    el.overboreIncBtn.disabled = state.overboreIn >= 1.0;
    const isClearHidden = state.overboreIn <= 0;
    el.overboreClearBtn.classList.toggle('is-invisible', isClearHidden);
    el.overboreClearBtn.setAttribute('aria-hidden', String(isClearHidden));
    el.overboreClearBtn.tabIndex = isClearHidden ? -1 : 0;
    el.overboreClearBtn.disabled = isClearHidden;

    // Primary displacement readout
    if (isImp) {
      el.primaryDisplacement.innerHTML = `
        <span class="font-mono primary-cid">${metrics.cid.toFixed(2)}<span class="primary-unit">CID</span></span>
        <span class="font-mono secondary-disp">${metrics.liters.toFixed(3)} L<span class="dot-sep">&middot;</span>${Math.round(metrics.cc).toLocaleString()} cc</span>
      `;
    } else {
      el.primaryDisplacement.innerHTML = `
        <span class="font-mono primary-cid">${Math.round(metrics.cc).toLocaleString()}<span class="primary-unit">cc</span></span>
        <span class="font-mono secondary-disp">${metrics.liters.toFixed(3)} L<span class="dot-sep">&middot;</span>${metrics.cid.toFixed(2)} CID</span>
      `;
    }

    // 6-metric calibrated grid
    const deltaZero = Math.abs(metrics.deltaCid) < 0.05;
    const deltaClass = deltaZero ? '' : metrics.deltaCid > 0 ? 'text-emerald' : 'text-amber';
    const deltaMain = deltaZero
      ? 'Stock Spec'
      : `${metrics.deltaCid > 0 ? '+' : ''}${
          isImp
            ? `${metrics.deltaCid.toFixed(2)} CID`
            : `${Math.round(metrics.deltaCid * C.CID_TO_CC).toLocaleString()} cc`
        }`;
    const deltaSub = deltaZero
      ? `${isImp ? `${metrics.stockCid.toFixed(1)} CID` : `${Math.round(metrics.stockCid * C.CID_TO_CC).toLocaleString()} cc`} base`
      : `${metrics.deltaPercent > 0 ? '+' : ''}${metrics.deltaPercent.toFixed(1)}%`;

    el.metricsGrid.innerHTML = `
      <div>
        <div class="metric-label">Effective Bore</div>
        <div class="font-mono metric-value">${esc(C.formatLength(metrics.effectiveBoreIn, u))}</div>
        <div class="font-mono metric-sub">${state.overboreIn > 0.0005 ? esc(C.formatOverbore(state.overboreIn, u)) : 'Standard bore'}</div>
      </div>
      <div>
        <div class="metric-label">Crank Stroke</div>
        <div class="font-mono metric-value">${esc(C.formatLength(metrics.strokeIn, u))}</div>
        <div class="font-mono metric-sub">${state.cylinders} cylinders</div>
      </div>
      <div>
        <div class="metric-label">Bore-to-Stroke Ratio</div>
        <div class="font-mono metric-value">${metrics.boreStrokeRatio.toFixed(3)}</div>
        <div class="font-mono metric-sub">${esc(metrics.geometryType)}</div>
      </div>
      <div>
        <div class="metric-label">Block Deck Height</div>
        <div class="font-mono metric-value">${esc(C.formatLength(metrics.deckHeightIn, u))}</div>
        <div class="font-mono metric-sub ${metrics.compressionHeightIn < 0.85 ? 'text-amber' : ''}" title="Piston Pin Height = Deck Height - (Stroke / 2) - Rod Length">
          Pin Height: ${esc(C.formatLength(metrics.compressionHeightIn, u))}
        </div>
      </div>
      <div>
        <div class="metric-label">Single Cylinder</div>
        <div class="font-mono metric-value">${isImp ? `${metrics.singleCylinderCid.toFixed(2)} CID` : `${metrics.singleCylinderCc.toFixed(1)} cc`}</div>
        <div class="font-mono metric-sub">${isImp ? `${metrics.singleCylinderCc.toFixed(0)} cc` : `${metrics.singleCylinderCid.toFixed(2)} CID`}</div>
      </div>
      <div>
        <div class="metric-label">vs Factory Stock</div>
        <div class="font-mono metric-value ${deltaClass}">${esc(deltaMain)}</div>
        <div class="font-mono metric-sub">${esc(deltaSub)}</div>
      </div>
    `;
  }

  function renderCylinderDiagram(engine, metrics) {
    const u = state.unit;
    const baseBoreIn = state.baseBoreIn;
    const overboreIn = state.overboreIn;
    const strokeIn = state.strokeIn;
    const pinHeightIn = metrics.compressionHeightIn;
    const factoryPinHeightIn = engine.pinHeightIn;
    const effectiveBoreIn = baseBoreIn + overboreIn;

    const maxDim = Math.max(effectiveBoreIn, strokeIn, 4.6);
    const scale = 96 / maxDim;
    const borePx = Math.max(44, Math.min(108, effectiveBoreIn * scale));
    const baseBorePx = Math.max(44, Math.min(108, baseBoreIn * scale));
    const strokePx = Math.max(42, Math.min(108, strokeIn * scale));

    const pinToPx = (p) => Math.max(0, Math.min(32, p * scale * 0.62));
    const pinOffsetPx = pinToPx(pinHeightIn);
    const factoryPinOffsetPx = pinToPx(factoryPinHeightIn);

    const cx = 132;
    const topY = 34;
    const pistonTopY = topY + strokePx * 0.52;
    const pinCenterY = pistonTopY + pinOffsetPx;
    const factoryPinCenterY = pistonTopY + factoryPinOffsetPx;
    const pistonHeight = Math.max(18, pinOffsetPx + 8);
    const bottomY = Math.max(topY + strokePx + 24, pistonTopY + pistonHeight + 16);

    const pinDeltaIn = pinHeightIn - factoryPinHeightIn;
    const isPinChanged = Math.abs(pinDeltaIn) > 0.0005;
    const isPinCritical = pinHeightIn <= 0;
    const isPinThin = !isPinCritical && pinHeightIn < 0.85;

    const pinColor = isPinCritical
      ? 'var(--diag-rose)'
      : isPinChanged
        ? 'var(--diag-amber)'
        : 'var(--diag-dim)';
    const pinTextColor = isPinCritical
      ? 'var(--diag-rose)'
      : isPinChanged
        ? 'var(--diag-amber)'
        : 'var(--diag-dim-text)';

    const absDelta = Math.abs(pinDeltaIn);
    const signedDelta = `${pinDeltaIn > 0 ? '+' : '-'}${
      u === 'imperial' ? `${absDelta.toFixed(3)}"` : `${C.inToMm(absDelta).toFixed(2)} mm`
    }`;

    const overboreLines =
      overboreIn > 0.0005
        ? `
          <line x1="${cx - baseBorePx / 2}" y1="${topY}" x2="${cx - baseBorePx / 2}" y2="${topY + strokePx}" stroke="var(--diag-base-bore)" stroke-width="1" stroke-dasharray="3 3" />
          <line x1="${cx + baseBorePx / 2}" y1="${topY}" x2="${cx + baseBorePx / 2}" y2="${topY + strokePx}" stroke="var(--diag-base-bore)" stroke-width="1" stroke-dasharray="3 3" />
        `
        : '';

    const secondRing =
      pinOffsetPx >= 11
        ? `<line x1="${cx - borePx / 2 + 2}" y1="${pistonTopY + 7.5}" x2="${cx + borePx / 2 - 2}" y2="${pistonTopY + 7.5}" stroke="var(--diag-ring)" stroke-width="1" />`
        : '';

    const ghostPin =
      isPinChanged && Math.abs(factoryPinCenterY - pinCenterY) >= 1
        ? `<circle cx="${cx}" cy="${factoryPinCenterY}" r="3.5" fill="none" stroke="var(--diag-pin-ghost)" stroke-width="1" stroke-dasharray="2 1.5" />`
        : '';

    const mono = 'JetBrains Mono, ui-monospace, monospace';
    const pinFooterClass = isPinCritical ? 'text-rose' : isPinThin ? 'text-amber' : 'text-strong';

    el.cylinderDiagram.innerHTML = `
      <div class="diagram-head">
        <span style="font-weight:500">Cylinder Geometry</span>
        <span class="font-mono">${metrics.boreStrokeRatio.toFixed(3)} &middot; ${esc(metrics.geometryType)}</span>
      </div>
      <svg viewBox="0 0 264 190" class="diagram-svg" role="img" aria-label="Cylinder cross-section diagram">
        <rect x="${cx - borePx / 2 - 8}" y="${topY - 6}" width="${borePx + 16}" height="${bottomY - topY + 16}" rx="2" fill="none" stroke="var(--diag-wall)" stroke-width="1.5" />
        <rect x="${cx - borePx / 2}" y="${topY}" width="${borePx}" height="${strokePx}" fill="var(--diag-chamber-fill)" stroke="var(--diag-chamber-stroke)" stroke-width="1.5" />
        ${overboreLines}
        <rect x="${cx - borePx / 2 + 2}" y="${pistonTopY}" width="${borePx - 4}" height="${pistonHeight}" rx="2" fill="var(--diag-piston-fill)" stroke="var(--diag-piston-stroke)" stroke-width="1" />
        <line x1="${cx - borePx / 2 + 2}" y1="${pistonTopY + 4}" x2="${cx + borePx / 2 - 2}" y2="${pistonTopY + 4}" stroke="var(--diag-ring)" stroke-width="1" />
        ${secondRing}
        ${ghostPin}
        <line x1="${cx}" y1="${pinCenterY + 3.5}" x2="${cx}" y2="${bottomY + 4}" stroke="var(--diag-rod)" stroke-width="3" stroke-linecap="round" />
        <circle cx="${cx}" cy="${pinCenterY}" r="3.5" fill="var(--diag-pin-fill)" stroke="${isPinChanged ? 'var(--diag-amber)' : 'var(--diag-pin-stroke)'}" stroke-width="1.25" />

        <line x1="${cx - borePx / 2}" y1="${topY - 14}" x2="${cx + borePx / 2}" y2="${topY - 14}" stroke="var(--diag-bore-line)" stroke-width="1" />
        <line x1="${cx - borePx / 2}" y1="${topY - 18}" x2="${cx - borePx / 2}" y2="${topY - 10}" stroke="var(--diag-bore-line)" stroke-width="1" />
        <line x1="${cx + borePx / 2}" y1="${topY - 18}" x2="${cx + borePx / 2}" y2="${topY - 10}" stroke="var(--diag-bore-line)" stroke-width="1" />
        <text x="${cx}" y="13" text-anchor="middle" fill="var(--diag-bore-text)" font-family="${mono}" font-size="10">Bore ${esc(C.formatLength(effectiveBoreIn, u))}</text>

        <line x1="${cx - borePx / 2 - 16}" y1="${pistonTopY}" x2="${cx - borePx / 2 - 16}" y2="${pinCenterY}" stroke="${pinColor}" stroke-width="1" />
        <line x1="${cx - borePx / 2 - 20}" y1="${pistonTopY}" x2="${cx - borePx / 2 - 12}" y2="${pistonTopY}" stroke="${pinColor}" stroke-width="1" />
        <line x1="${cx - borePx / 2 - 20}" y1="${pinCenterY}" x2="${cx - borePx / 2 - 12}" y2="${pinCenterY}" stroke="${pinColor}" stroke-width="1" />
        <line x1="${cx - borePx / 2 - 12}" y1="${pistonTopY}" x2="${cx - borePx / 2 + 2}" y2="${pistonTopY}" stroke="var(--diag-guide)" stroke-width="0.75" stroke-dasharray="2 2" />
        <line x1="${cx - borePx / 2 - 12}" y1="${pinCenterY}" x2="${cx - 4}" y2="${pinCenterY}" stroke="var(--diag-guide)" stroke-width="0.75" stroke-dasharray="2 2" />
        <text x="${cx - borePx / 2 - 22}" y="${(pistonTopY + pinCenterY) / 2 - 2}" text-anchor="end" fill="var(--text-muted)" font-family="${mono}" font-size="8.5">Pin Height</text>
        <text x="${cx - borePx / 2 - 22}" y="${(pistonTopY + pinCenterY) / 2 + 9}" text-anchor="end" fill="${pinTextColor}" font-family="${mono}" font-size="10" font-weight="600">${esc(C.formatLength(pinHeightIn, u))}</text>

        <line x1="${cx + borePx / 2 + 16}" y1="${topY}" x2="${cx + borePx / 2 + 16}" y2="${topY + strokePx}" stroke="var(--diag-dim)" stroke-width="1" />
        <line x1="${cx + borePx / 2 + 12}" y1="${topY}" x2="${cx + borePx / 2 + 20}" y2="${topY}" stroke="var(--diag-dim)" stroke-width="1" />
        <line x1="${cx + borePx / 2 + 12}" y1="${topY + strokePx}" x2="${cx + borePx / 2 + 20}" y2="${topY + strokePx}" stroke="var(--diag-dim)" stroke-width="1" />
        <text x="${cx + borePx / 2 + 22}" y="${topY + strokePx / 2 + 3}" text-anchor="start" fill="var(--diag-dim-text)" font-family="${mono}" font-size="10">${esc(C.formatLength(strokeIn, u))}</text>
      </svg>
      <div class="diagram-footer font-mono">
        <div class="diagram-footer-row">
          <span>TDC &rarr; BDC Stroke</span>
          <span class="text-strong">${esc(C.formatLength(strokeIn, u))}</span>
        </div>
        <div class="diagram-footer-row">
          <span>Piston Pin Height</span>
          <span class="${pinFooterClass}" style="${isPinCritical || isPinThin ? 'font-weight:600' : ''}">
            ${esc(C.formatLength(pinHeightIn, u))}${isPinChanged ? `<span style="margin-left:6px" class="${isPinCritical ? 'text-rose' : 'text-amber'}">(${esc(signedDelta)})</span>` : ''}
          </span>
        </div>
      </div>
    `;
  }

  function renderKinematicsCard(engine, metrics) {
    if (!el.kinematicsGrid) return;
    const u = state.unit;
    const isImp = u === 'imperial';
    const rpm = Math.round(state.powerPeakRpm);
    const pistonFpm = C.calculatePistonSpeedFpm(metrics.strokeIn, rpm);
    const pistonMps = pistonFpm * C.FPM_TO_MPS;
    const speedStatus = C.getPistonSpeedStatus(pistonFpm);
    const angleCls = C.getMaxRodAngleClass(metrics.maxRodAngleDeg);

    if (el.kinematicsRpmBadge) {
      el.kinematicsRpmBadge.textContent = `Synced to ${rpm.toLocaleString()} RPM`;
    }

    el.kinematicsGrid.innerHTML = `
      <div class="kinematics-tile">
        <div class="metric-label">Average Piston Speed</div>
        <div class="font-mono metric-value ${speedStatus.cls}">${isImp ? `${Math.round(pistonFpm).toLocaleString()} ft/min` : `${pistonMps.toFixed(1)} m/s`}</div>
        <div class="font-mono metric-sub">${esc(speedStatus.label)} &middot; ${isImp ? `${pistonMps.toFixed(1)} m/s` : `${Math.round(pistonFpm).toLocaleString()} ft/min`}</div>
      </div>
      <div class="kinematics-tile">
        <div class="metric-label">Rod-to-Stroke Ratio</div>
        <div class="font-mono metric-value ${C.getRodStrokeRatioClass(metrics.rodStrokeRatio)}">${metrics.rodStrokeRatio.toFixed(3)} : 1</div>
        <div class="font-mono metric-sub">${esc(C.formatLength(metrics.rodLengthIn, u))} rod &middot; ${esc(C.formatLength(metrics.strokeIn, u))} stroke</div>
      </div>
      <div class="kinematics-tile">
        <div class="metric-label">Max Rod Angle</div>
        <div class="font-mono metric-value ${angleCls}">${metrics.maxRodAngleDeg.toFixed(1)}&deg;</div>
        <div class="font-mono metric-sub">${metrics.maxRodAngleDeg < 19 ? 'Low side load' : metrics.maxRodAngleDeg <= 21.5 ? 'Moderate side load' : 'High side load'}</div>
      </div>
    `;
  }

  function renderPowerEstimator(engine, metrics, est) {
    const u = state.unit;
    const isImp = u === 'imperial';
    const defTier = C.mapLegacyTierId(engine.defaultTier);
    const defFd = defaultFuelDeliveryForEngine(engine);
    const defAsp = defaultAspirationForEngine(engine);
    const defFuel = defaultFuelForEngine(engine);
    const defHeadMat = defaultHeadMaterialForEngine(engine);
    const defIc = defaultIntercooledForEngine(engine);
    const defDiesel = defaultDieselTierForEngine(engine);
    const asp = C.ASPIRATION_OPTIONS.find((a) => a.id === state.powerAspirationId) || C.ASPIRATION_OPTIONS[0];
    const fuel = C.FUEL_TYPES.find((f) => f.id === state.powerFuelTypeId) || C.FUEL_TYPES[2];
    const isDiesel = Boolean(fuel.isDiesel);
    const isMethNitro = Boolean(fuel.isMethNitro);
    const addMode = getAdditiveModeMeta();
    const knock = getFuelKnockInfo();
    const rpmWin = C.estimateRpmWindows(getPowerTier(), metrics.rodStrokeRatio, state.powerAspirationId, {
      isDiesel,
      nitrousEnabled: state.powerNitrousEnabled,
      nitrousShotHp: state.powerNitrousShotHp,
    });

    el.powerBody.hidden = !state.powerExpanded;
    el.powerToggleLabel.textContent = state.powerExpanded ? 'Hide' : 'Expand';
    el.powerToggleHeader.setAttribute('aria-expanded', String(state.powerExpanded));
    el.powerToggleBtn.setAttribute('aria-expanded', String(state.powerExpanded));
    el.powerChevron.innerHTML = state.powerExpanded
      ? '<path d="m18 15-6-6-6 6"></path>'
      : '<path d="m6 9 6 6 6-6"></path>';

    const isModified =
      state.powerHeadTierId !== defTier.headTierId ||
      state.powerCamProfileId !== defTier.camProfileId ||
      state.powerDieselTierId !== defDiesel ||
      state.powerHeadMaterialId !== defHeadMat ||
      state.powerFuelDeliveryId !== defFd ||
      state.powerAspirationId !== defAsp ||
      state.powerIntercooled !== defIc ||
      state.powerFuelTypeId !== defFuel ||
      state.powerAdditiveMode !== 'none' ||
      state.powerAdditiveValue > 0 ||
      state.powerMethNitroPct > 0 ||
      state.powerNitrousEnabled ||
      state.powerPeakRpm !== engine.defaultPeakRpm ||
      Math.abs(state.powerBoostPsi - engine.defaultBoostPsi) > 0.05 ||
      Math.abs(state.powerCompressionRatio - engine.defaultCompression) > 0.01 ||
      state.powerDrivetrainId !== 'flywheel';
    el.resetPowerBtn.disabled = !isModified;

    // Toggle Gasoline Head/Cam vs Diesel Tune tiers
    el.gasTiersWrap.hidden = isDiesel;
    el.dieselTierWrap.hidden = !isDiesel;

    updateSelectOptions(
      el.powerHeadTierSelect,
      C.HEAD_TIERS.map((t) => {
        const lbl = isImp
          ? t.label
          : `${t.name} (~${C.psiToBar(t.baseBmepPsi).toFixed(1)} bar BMEP)`;
        return `<option value="${esc(t.id)}">${esc(lbl)}</option>`;
      }).join(''),
      state.powerHeadTierId
    );
    updateSelectOptions(
      el.powerCamProfileSelect,
      C.CAM_PROFILES.map((c) => {
        const lbl = c.bmepDelta > 0
          ? isImp
            ? `${c.name} (+${c.bmepDelta} BMEP)`
            : `${c.name} (+${C.psiToBar(c.bmepDelta).toFixed(1)} bar)`
          : c.name;
        return `<option value="${esc(c.id)}">${esc(lbl)}</option>`;
      }).join(''),
      state.powerCamProfileId
    );
    updateSelectOptions(
      el.powerDieselTierSelect,
      C.DIESEL_BUILD_TIERS.map((t) => `<option value="${esc(t.id)}">${esc(C.formatPowerTierLabel(t, u))}</option>`).join(''),
      state.powerDieselTierId
    );
    updateSelectOptions(
      el.powerHeadMaterialSelect,
      C.HEAD_MATERIALS.map((h) => `<option value="${esc(h.id)}">${esc(h.label)}${h.octaneModifier > 0 ? ` (+${h.octaneModifier.toFixed(1)} oct)` : ''}</option>`).join(''),
      state.powerHeadMaterialId
    );
    updateSelectOptions(
      el.powerFuelDeliverySelect,
      C.FUEL_DELIVERY_OPTIONS.map((d) => `<option value="${esc(d.id)}">${esc(d.label)}</option>`).join(''),
      state.powerFuelDeliveryId
    );
    updateSelectOptions(
      el.powerAspirationSelect,
      C.ASPIRATION_OPTIONS.map((a) => `<option value="${esc(a.id)}">${esc(a.label)}</option>`).join(''),
      state.powerAspirationId
    );

    const modernGasFuels = C.FUEL_TYPES.filter((f) => !f.historical && !f.isDiesel && !f.isLpg);
    const lpgFuels = C.FUEL_TYPES.filter((f) => f.isLpg);
    const dieselFuels = C.FUEL_TYPES.filter((f) => f.isDiesel);
    const historicalFuels = C.FUEL_TYPES.filter((f) => f.historical);
    const fuelSelectHtml =
      `<optgroup label="Modern Pump, Ethanol &amp; Race Fuels">${modernGasFuels.map((f) => `<option value="${esc(f.id)}">${esc(f.label)}</option>`).join('')}</optgroup>` +
      `<optgroup label="Alternative Fuels (LPG)">${lpgFuels.map((f) => `<option value="${esc(f.id)}">${esc(f.label)}</option>`).join('')}</optgroup>` +
      `<optgroup label="Diesel &amp; Biodiesel">${dieselFuels.map((f) => `<option value="${esc(f.id)}">${esc(f.label)}</option>`).join('')}</optgroup>` +
      `<optgroup label="Historical Pre-1975 Leaded Gasoline">${historicalFuels.map((f) => `<option value="${esc(f.id)}">${esc(f.label)}</option>`).join('')}</optgroup>`;
    updateSelectOptions(el.powerFuelTypeSelect, fuelSelectHtml, state.powerFuelTypeId);

    // Stackable Nitrous Oxide (N2O) Panel
    el.powerNitrousEnabled.checked = Boolean(state.powerNitrousEnabled);
    el.nitrousControlsWrap.hidden = !state.powerNitrousEnabled;
    if (state.powerNitrousEnabled) {
      const shot = Math.max(0, Math.min(500, Math.round(state.powerNitrousShotHp)));
      const nosPresets = [50, 100, 150, 200, 250, 300];
      el.nitrousPresets.innerHTML = nosPresets
        .map((hp) => `<button type="button" class="ob-btn${shot === hp ? ' active' : ''}" data-nitrous-preset="${hp}">+${hp} HP</button>`)
        .join('');
      el.powerNitrousMeta.textContent = `+${shot} HP shot`;
      if (state.focusedField !== 'nitrous') el.powerNitrousInput.value = String(shot);
      el.powerNitrousSlider.value = String(shot);
      el.nitrousDecBtn.disabled = shot <= 0;
      el.nitrousIncBtn.disabled = shot >= 500;
      const canClearNos = shot > 0;
      el.nitrousClearBtn.classList.toggle('is-invisible', !canClearNos);
      el.nitrousClearBtn.setAttribute('aria-hidden', String(!canClearNos));
      el.nitrousClearBtn.tabIndex = canClearNos ? 0 : -1;
    }

    // Conditional Pump Gas Additive / Blend UI (87–93 AKI only)
    const showAdditivePanel = fuel.isPumpGas;
    el.pumpAdditiveWrap.hidden = !showAdditivePanel;
    if (showAdditivePanel) {
      updateSelectOptions(
        el.additiveModeSelect,
        C.PUMP_ADDITIVE_MODES.map((m) => `<option value="${esc(m.id)}">${esc(m.label)}</option>`).join(''),
        state.powerAdditiveMode
      );
      const showControls = addMode.id !== 'none';
      el.additiveControlsWrap.hidden = !showControls;
      if (showControls) {
        const clampedAdd = Math.max(addMode.min, Math.min(addMode.max, state.powerAdditiveValue));
        el.additivePresets.innerHTML = addMode.presets
          .map((p) => {
            const active = Math.abs(clampedAdd - p) < 0.01;
            const pLabel = addMode.presetPrefix === 'E'
              ? `E${p}`
              : addMode.presetPrefix === '+'
                ? `+${p} ${addMode.unit}`
                : `${p}${addMode.unit}`;
            return `<button type="button" class="ob-btn${active ? ' active' : ''}" data-additive-preset="${p}">${esc(pLabel)}</button>`;
          })
          .join('');
        el.additiveValueLabel.textContent = addMode.id === 'ethanol-blend'
          ? 'Custom Ethanol Blend'
          : addMode.id === 'octane-booster'
            ? 'Octane Gain'
            : 'Water / Meth Flow';
        el.additiveRangeLabel.textContent = `${addMode.min}–${addMode.max}${addMode.unit === 'pts' ? ' pts' : addMode.unit}`;
        el.additiveSuffix.textContent = addMode.unit;
        setNumAttrs(el.additiveInput, String(addMode.step), String(addMode.min), String(addMode.max));
        setNumAttrs(el.additiveSlider, String(addMode.step), String(addMode.min), String(addMode.max));
        if (state.focusedField !== 'additive') {
          el.additiveInput.value = String(addMode.step < 1 ? Number(clampedAdd.toFixed(1)) : Math.round(clampedAdd));
        }
        el.additiveSlider.value = String(clampedAdd);
        el.additiveDecBtn.disabled = clampedAdd <= addMode.min;
        el.additiveIncBtn.disabled = clampedAdd >= addMode.max;
        const canClear = clampedAdd > 0.001;
        el.additiveClearBtn.classList.toggle('is-invisible', !canClear);
        el.additiveClearBtn.setAttribute('aria-hidden', String(!canClear));
        el.additiveClearBtn.tabIndex = canClear ? 0 : -1;
        el.additiveHint.textContent = addMode.hint;
      }
    }

    // Conditional Methanol / Nitromethane Blend UI
    el.methNitroWrap.hidden = !isMethNitro;
    if (isMethNitro) {
      const pctN = Math.max(0, Math.min(100, Math.round(state.powerMethNitroPct)));
      el.methNitroSummaryBadge.textContent = `${100 - pctN}% Meth / ${pctN}% Nitro`;
      el.methNitroPresets.innerHTML = C.METH_NITRO_BLEND_PRESETS
        .map((p) => `<button type="button" class="ob-btn${pctN === p.pctNitro ? ' active' : ''}" data-meth-nitro-preset="${p.pctNitro}">${esc(p.label)}</button>`)
        .join('');
      if (state.focusedField !== 'methNitro') el.methNitroInput.value = String(pctN);
      el.methNitroSlider.value = String(pctN);
      el.methNitroDecBtn.disabled = pctN <= 0;
      el.methNitroIncBtn.disabled = pctN >= 100;
      const canClearMn = pctN > 0;
      el.methNitroClearBtn.classList.toggle('is-invisible', !canClearMn);
      el.methNitroClearBtn.setAttribute('aria-hidden', String(!canClearMn));
      el.methNitroClearBtn.tabIndex = canClearMn ? 0 : -1;
    }

    updateSelectOptions(
      el.powerDrivetrainSelect,
      C.DRIVETRAIN_OPTIONS.map((d) => `<option value="${esc(d.id)}">${esc(d.label)}</option>`).join(''),
      state.powerDrivetrainId
    );

    el.resetDrivetrainBtn.hidden = state.powerDrivetrainId === 'flywheel';
    el.customLossWrap.hidden = state.powerDrivetrainId !== 'custom';
    if (state.focusedField !== 'customLoss') {
      el.customLossInput.value = formatLossDisplay(state.customDrivetrainLossPct);
    }
    el.customLossSlider.value = String(Math.max(0, Math.min(40, state.customDrivetrainLossPct)));

    if (state.focusedField !== 'rpm') el.powerRpmInput.value = String(state.powerPeakRpm);
    el.powerRpmSlider.value = String(state.powerPeakRpm);

    // Hide Boost Pressure + Intercooled when Naturally Aspirated
    const showBoost = asp.usesBoost;
    el.boostControlWrap.hidden = !showBoost;
    el.powerSlidersGrid.classList.toggle('is-two-col', !showBoost);

    if (showBoost) {
      el.powerBoostLabel.textContent = `Boost Pressure (${isImp ? 'PSI' : 'bar'})`;
      el.powerBoostSuffix.textContent = isImp ? 'PSI' : 'bar';
      el.powerBoostInput.disabled = false;
      el.powerBoostSlider.disabled = false;
      el.powerBoostMeta.textContent = state.powerBoostPsi <= 0.001
        ? isImp ? '0 PSI' : '0.00 bar'
        : `${est.boostMultiplier.toFixed(2)}× boost`;
      setNumAttrs(el.powerBoostInput, isImp ? '1' : '0.05', '0', isImp ? '40' : '2.8');
      setNumAttrs(el.powerBoostSlider, isImp ? '1' : '0.05', '0', isImp ? '40' : '2.8');
      if (state.focusedField !== 'boost') {
        el.powerBoostInput.value = formatBoostDisplay(state.powerBoostPsi);
      }
      el.powerBoostSlider.value = isImp
        ? String(Math.min(40, state.powerBoostPsi))
        : String(Number(Math.min(2.8, C.psiToBar(state.powerBoostPsi)).toFixed(2)));
      el.powerIntercooledToggle.checked = Boolean(state.powerIntercooled);
      el.intercooledHint.textContent = isDiesel
        ? '(Charge-air cooled)'
        : state.powerIntercooled
          ? '(~0.35 AKI/psi)'
          : '(~0.85 AKI/psi)';
    }

    const refCr = isDiesel ? 16.5 : 10.0;
    const crShift = (est.compressionFactor - 1) * 100;
    el.powerCrMeta.textContent =
      Math.abs(crShift) < 0.05
        ? `Baseline ${refCr.toFixed(1)}:1`
        : `${crShift > 0 ? '+' : ''}${crShift.toFixed(1)}% BMEP`;
    el.powerCrHint.textContent = isDiesel
      ? '±1.5% BMEP per point vs 16.5:1 (compression ignition)'
      : '±3% BMEP per point vs 10.0:1';
    if (state.focusedField !== 'cr') {
      el.powerCrInput.value = formatCompressionDisplay(state.powerCompressionRatio);
    }
    el.powerCrSlider.value = String(Math.max(6.0, Math.min(22.0, state.powerCompressionRatio)));

    const hasLoss = est.drivetrainLossPct > 0.0001;
    const wheelLabel = C.isRwdDrivetrain(state.powerDrivetrainId) ? 'RWHP' : 'WHP';
    const lossLabel = `${formatLossDisplay(est.drivetrainLossPct * 100)}%`;

    let hpBlock;
    let tqBlock;
    let specBlock;

    if (isImp) {
      const dispHp = Math.round(hasLoss ? est.wheelHp : est.peakHp).toLocaleString();
      const dispHpUnit = hasLoss ? wheelLabel : 'HP';
      const hpSub = hasLoss
        ? `@ ${state.powerPeakRpm.toLocaleString()} RPM · Flywheel: ${Math.round(est.peakHp).toLocaleString()} HP (${Math.round(est.peakHp * C.HP_TO_KW).toLocaleString()} kW)`
        : `@ ${state.powerPeakRpm.toLocaleString()} RPM (${Math.round(est.peakHp * C.HP_TO_KW).toLocaleString()} kW)`;
      hpBlock = `
        <div>
          <div class="metric-label">${hasLoss ? 'Estimated Wheel Horsepower' : 'Estimated Flywheel Power'}</div>
          <div class="font-mono power-big">${dispHp}<span class="power-big-unit">${dispHpUnit}</span></div>
          <div class="font-mono power-sub">${esc(hpSub)}</div>
        </div>`;

      const dispTq = Math.round(hasLoss ? est.wheelTorqueLbFt : est.peakTorqueLbFt).toLocaleString();
      const tqSub = hasLoss
        ? `${Math.round(est.wheelTorqueNm).toLocaleString()} Nm · Flywheel: ${Math.round(est.peakTorqueLbFt).toLocaleString()} lb-ft`
        : `${Math.round(est.peakTorqueNm).toLocaleString()} Nm`;
      tqBlock = `
        <div>
          <div class="metric-label">${hasLoss ? 'Estimated Wheel Torque' : 'Estimated Flywheel Torque'}</div>
          <div class="font-mono power-big">${dispTq}<span class="power-big-unit">lb-ft</span></div>
          <div class="font-mono power-sub">${esc(tqSub)}</div>
        </div>`;

      const specVal = (hasLoss ? est.wheelHpPerCid : est.hpPerCid).toFixed(2);
      const specUnit = hasLoss ? `${wheelLabel}/CID` : 'HP/CID';
      const specSub = hasLoss
        ? `${est.wheelHpPerLiter.toFixed(1)} ${wheelLabel}/L · Flywheel: ${est.hpPerCid.toFixed(2)} HP/CID`
        : `${est.hpPerLiter.toFixed(1)} HP/L`;
      specBlock = `
        <div>
          <div class="metric-label">${hasLoss ? 'Specific Output (Wheel)' : 'Specific Output'}</div>
          <div class="font-mono power-big">${specVal}<span class="power-big-unit power-big-unit-sm">${esc(specUnit)}</span></div>
          <div class="font-mono power-sub">${esc(specSub)}</div>
        </div>`;
    } else {
      const dispKw = Math.round((hasLoss ? est.wheelHp : est.peakHp) * C.HP_TO_KW).toLocaleString();
      const hpSub = hasLoss
        ? `@ ${state.powerPeakRpm.toLocaleString()} RPM (${Math.round(est.wheelHp).toLocaleString()} ${wheelLabel}) · Flywheel: ${Math.round(est.peakHp * C.HP_TO_KW).toLocaleString()} kW (${Math.round(est.peakHp).toLocaleString()} HP)`
        : `@ ${state.powerPeakRpm.toLocaleString()} RPM (${Math.round(est.peakHp).toLocaleString()} HP)`;
      hpBlock = `
        <div>
          <div class="metric-label">${hasLoss ? 'Estimated Wheel Horsepower' : 'Estimated Flywheel Power'}</div>
          <div class="font-mono power-big">${dispKw}<span class="power-big-unit">kW</span></div>
          <div class="font-mono power-sub">${esc(hpSub)}</div>
        </div>`;

      const dispNm = Math.round(hasLoss ? est.wheelTorqueNm : est.peakTorqueNm).toLocaleString();
      const tqSub = hasLoss
        ? `${Math.round(est.wheelTorqueLbFt).toLocaleString()} lb-ft · Flywheel: ${Math.round(est.peakTorqueNm).toLocaleString()} Nm`
        : `${Math.round(est.peakTorqueLbFt).toLocaleString()} lb-ft`;
      tqBlock = `
        <div>
          <div class="metric-label">${hasLoss ? 'Estimated Wheel Torque' : 'Estimated Flywheel Torque'}</div>
          <div class="font-mono power-big">${dispNm}<span class="power-big-unit">Nm</span></div>
          <div class="font-mono power-sub">${esc(tqSub)}</div>
        </div>`;

      const specVal = ((hasLoss ? est.wheelHpPerLiter : est.hpPerLiter) * C.HP_TO_KW).toFixed(1);
      const specSub = hasLoss
        ? `${est.wheelHpPerCid.toFixed(2)} ${wheelLabel}/CID · Flywheel: ${(est.hpPerLiter * C.HP_TO_KW).toFixed(1)} kW/L`
        : `${est.hpPerCid.toFixed(2)} HP/CID`;
      specBlock = `
        <div>
          <div class="metric-label">${hasLoss ? 'Specific Output (Wheel)' : 'Specific Output'}</div>
          <div class="font-mono power-big">${specVal}<span class="power-big-unit power-big-unit-sm">kW/L</span></div>
          <div class="font-mono power-sub">${esc(specSub)}</div>
        </div>`;
    }

    el.powerOutputGrid.innerHTML = hpBlock + tqBlock + specBlock;

    if (el.powerInsights) {
      let badgeCls;
      let fuelDetailLine;
      let recLine;
      if (knock.isDiesel) {
        badgeCls = 'is-diesel';
        fuelDetailLine = `Fuel: <strong>${esc(knock.fuelLabel)}</strong> &middot; Rating: <strong>~${knock.cetane} Cetane</strong>`;
        recLine = `Gasoline knock risk: <strong>Compression Ignition — N/A</strong>`;
      } else {
        badgeCls = knock.status === 'risk' ? 'is-risk' : knock.status === 'borderline' ? 'is-borderline' : 'is-safe';
        fuelDetailLine = `Effective: <strong>${knock.effectiveOctane.toFixed(1)} oct</strong> (${esc(knock.fuelLabel)}) &middot; Est. Req: <strong>${knock.requiredOctane.toFixed(1)} oct</strong>`;
        recLine = knock.status === 'safe'
          ? `Adequate knock margin (+${knock.margin.toFixed(1)} oct) for ${esc(knock.fuelLabel)}.`
          : `Min recommended fuel: <strong>${esc(knock.minRecommendedText)}</strong>`;
      }
      const warnHtml = knock.warnings.length > 0
        ? knock.warnings.map((w) => `<p class="insight-warn">&#9888; ${esc(w)}</p>`).join('')
        : `<p class="insight-meta">${esc(knock.delivery.flowNote)} &middot; ${esc(knock.headMaterial.shortLabel)} heads.</p>`;

      el.powerInsights.innerHTML = `
        <div class="insight-card">
          <div class="insight-head">
            <span class="metric-label" style="margin:0">${knock.isDiesel ? 'Diesel Fuel &amp; Ignition' : 'Fuel Knock &amp; Compatibility'}</span>
            <span class="knock-badge ${badgeCls}">${esc(knock.statusLabel)}</span>
          </div>
          <div class="font-mono insight-meta">${fuelDetailLine}</div>
          <div class="insight-meta">${recLine}</div>
          ${warnHtml}
        </div>
        <div class="insight-card">
          <div class="insight-head">
            <span class="metric-label" style="margin:0">Estimated RPM Windows &amp; Curve Shape</span>
            <span class="font-mono field-meta">0.88 redline drop</span>
          </div>
          <div class="rpm-window-row font-mono">
            <span>Est. Peak Torque</span>
            <strong>${rpmWin.tqLow.toLocaleString()}&ndash;${rpmWin.tqHigh.toLocaleString()} RPM</strong>
          </div>
          <div class="rpm-window-row font-mono">
            <span>Est. Peak Power</span>
            <strong>${rpmWin.hpLow.toLocaleString()}&ndash;${rpmWin.hpHigh.toLocaleString()} RPM</strong>
          </div>
          <div class="insight-meta">${esc(rpmWin.shape)}.</div>
        </div>
      `;
    }

    el.powerMetaBar.innerHTML = isImp
      ? `<span>Active Displacement: ${metrics.cid.toFixed(2)} CID (${metrics.liters.toFixed(3)} L) · ${esc(asp.shortLabel)} · ${esc(knock.delivery.shortLabel)}</span><span>Effective BMEP: ${est.effectiveBmepPsi.toFixed(0)} PSI · Drivetrain Loss: ${lossLabel} · Torque Drop Factor: 0.88</span>`
      : `<span>Active Displacement: ${metrics.liters.toFixed(3)} L (${metrics.cid.toFixed(2)} CID) · ${esc(asp.shortLabel)} · ${esc(knock.delivery.shortLabel)}</span><span>Effective BMEP: ${C.psiToBar(est.effectiveBmepPsi).toFixed(2)} bar · Drivetrain Loss: ${lossLabel} · Torque Drop Factor: 0.88</span>`;
  }

  function badgeSpan(extremum, text, opts = {}) {
    const title =
      extremum === 'highest'
        ? ' title="Highest in comparison"'
        : extremum === 'lowest'
          ? ' title="Lowest in comparison"'
          : '';
    if (extremum === 'highest') {
      return `<span class="badge-high${opts.bold ? ' bold' : ''}"${title}>${esc(text)}</span>`;
    }
    if (extremum === 'lowest') {
      return `<span class="badge-low${opts.bold ? ' bold' : ''}"${title}>${esc(text)}</span>`;
    }
    const cls = opts.cls ? ` class="${opts.cls}"` : '';
    return `<span${cls}>${esc(text)}</span>`;
  }

  function getPageIndexForBuild(buildIndex, perPage) {
    if (buildIndex < perPage) return 0;
    const extraSlots = Math.max(1, perPage - 1);
    return 1 + Math.floor((buildIndex - perPage) / extraSlots);
  }

  function syncSelectedCompareIds() {
    const validIds = new Set(state.comparisonBuilds.map((b) => b.id));
    state.selectedCompareIds = state.selectedCompareIds.filter((id) => validIds.has(id));
    if (state.selectedCompareIds.length === 0) {
      state.comparisonMode = 'page';
    }
  }

  function getSelectedBuildsWithIndices() {
    const builds = state.comparisonBuilds;
    const idToIndex = new Map();
    builds.forEach((b, i) => idToIndex.set(b.id, i));
    return state.selectedCompareIds
      .map((id) => {
        const idx = idToIndex.get(id);
        return idx === undefined ? null : { idx, build: builds[idx] };
      })
      .filter(Boolean);
  }

  function isInSelectedCompareMode() {
    return state.comparisonMode === 'selected' && state.selectedCompareIds.length > 0;
  }

  function renderComparison() {
    const builds = state.comparisonBuilds;
    const u = state.unit;
    const isImp = u === 'imperial';

    syncSelectedCompareIds();

    const perPage = getBuildsPerPage();
    const isSelectedMode = isInSelectedCompareMode();
    const selectedEntries = isSelectedMode ? getSelectedBuildsWithIndices() : [];
    const selectedCount = selectedEntries.length;
    const isAtLimit = builds.length >= HARD_MAX_COMPARISON_BUILDS;
    el.cmpCount.textContent = `${builds.length} / ${HARD_MAX_COMPARISON_BUILDS} saved`;
    el.cmpLegend.hidden = false;
    const legendActive = isSelectedMode ? selectedCount >= 2 : builds.length >= 2;
    el.cmpLegend.classList.toggle('is-invisible', !legendActive);
    el.cmpLegend.setAttribute('aria-hidden', String(!legendActive));

    el.addBuildBtn.disabled = isAtLimit;
    el.addBuildBtn.title = isAtLimit
      ? `Maximum of ${HARD_MAX_COMPARISON_BUILDS} saved configurations reached. Remove or replace one to add another.`
      : 'Add the current engine configuration to comparison';
    const activeAddLabel = state.addedFeedback
      ? `${ICONS.check}<span>Added</span>`
      : isAtLimit
        ? `<span>Limit Reached (${HARD_MAX_COMPARISON_BUILDS}/${HARD_MAX_COMPARISON_BUILDS})</span>`
        : `${ICONS.plus}<span>Add Current Configuration</span>`;
    el.addBuildBtn.innerHTML =
      `<span class="btn-sizer" aria-hidden="true">${ICONS.plus}<span>Add Current Configuration</span></span>` +
      `<span class="btn-face">${activeAddLabel}</span>`;

    el.copyCmpBtn.disabled = builds.length === 0;
    el.copyCmpBtn.title = isSelectedMode
      ? `Copy ${selectedCount} selected ${selectedCount === 1 ? 'build' : 'builds'} to clipboard`
      : 'Copy all saved builds to clipboard';
    el.copyCmpBtn.innerHTML =
      state.copyState === 'copied'
        ? `${ICONS.check}<span>Copied to Clipboard</span>`
        : `${ICONS.copy}<span>${state.copyState === 'error' ? 'Copy Failed' : isSelectedMode ? `Copy Selected (${selectedCount})` : 'Save to Clipboard'}</span>`;

    if (el.exportCsvBtn) {
      el.exportCsvBtn.disabled = builds.length === 0;
      el.exportCsvBtn.title = isSelectedMode
        ? `Export ${selectedCount} selected ${selectedCount === 1 ? 'build' : 'builds'} to CSV`
        : 'Export all saved builds to CSV';
      el.exportCsvBtn.innerHTML =
        state.exportState === 'done'
          ? `${ICONS.check}<span>Exported!</span>`
          : `${ICONS.download}<span>${isSelectedMode ? `Export Selected CSV` : 'Export CSV'}</span>`;
    }

    el.clearCmpBtn.disabled = builds.length === 0;

    if (builds.length === 0) {
      el.cmpBody.innerHTML = `
        <div class="cmp-empty">
          <p class="cmp-empty-title">No engine combinations queued for comparison yet</p>
          <p class="cmp-empty-sub">Configure any bore, stroke, overbore, or crank/bore swap above and click Add Current Configuration to evaluate setups side by side.</p>
        </div>
      `;
      return;
    }

    const paging = getComparisonPagination(builds.length, perPage, state.comparisonPage);
    state.comparisonPage = paging.page;

    const selectedSet = new Set(state.selectedCompareIds);
    const visibleIndices = isSelectedMode
      ? selectedEntries.map((e) => e.idx)
      : paging.indices;

    const activeBuilds = isSelectedMode ? selectedEntries.map((e) => e.build) : builds;
    let baselineGlobalIdx = isSelectedMode ? visibleIndices[0] : 0;
    if (!isSelectedMode) {
      const pageBaselineId = state.comparisonPageBaselines && state.comparisonPageBaselines[paging.page];
      if (pageBaselineId) {
        const matchIdx = visibleIndices.find((i) => builds[i] && builds[i].id === pageBaselineId);
        if (matchIdx !== undefined) {
          baselineGlobalIdx = matchIdx;
        }
      }
    }
    const baselineBuild = isSelectedMode ? activeBuilds[0] : builds[baselineGlobalIdx];
    const baselineCid = baselineBuild.cid;
    const hi = C.getComparisonMetricHighlights(activeBuilds, u);
    const hiIdx = (globalIdx, pos) => (isSelectedMode ? pos : globalIdx);
    const hasRodSpread = hi.rodStrokeRatio.some((s) => s !== 'neutral');
    const showCompareToggle = builds.length >= 2;

    const headColsHtml = visibleIndices
      .map((idx) => {
        const b = builds[idx];
        const isReplaced = state.replacedId === b.id;
        const isPicked = selectedSet.has(b.id);
        const isBaselineCol = idx === baselineGlobalIdx;
        const pageLabel = paging.totalPages > 1 ? getPageDisplayName(getPageIndexForBuild(idx, perPage)) : '';
        const colTag = isSelectedMode
          ? `#${idx + 1}${isBaselineCol ? ' · Baseline' : ''}${pageLabel ? ` · ${esc(pageLabel)}` : ''}`
          : `#${idx + 1}${isBaselineCol ? ' · Baseline' : ''}`;
        const compareBtnHtml = showCompareToggle
          ? `<button type="button" class="act-btn act-compare${isPicked ? ' is-selected' : ''}" data-action="toggle-compare" data-id="${esc(b.id)}" aria-pressed="${isPicked}" title="${isPicked ? 'Remove from cross-page selection' : 'Select this build to compare across pages'}">
              ${isPicked ? `${ICONS.check}<span>Selected</span>` : `${ICONS.plus}<span>Compare</span>`}
            </button>`
          : '';
        const promoteBtnHtml = !isBaselineCol && visibleIndices.length >= 2
          ? `<button type="button" class="act-btn act-baseline" data-action="promote-baseline" data-id="${esc(b.id)}" title="Make #${idx + 1} the baseline for ${isSelectedMode ? 'selected comparison' : getPageDisplayName(paging.page)} deltas">
              <span>Set Baseline</span>
            </button>`
          : '';
        return `
          <th class="cmp-build-col${isPicked && !isSelectedMode ? ' is-compare-selected' : ''}" scope="col">
            <div class="cmp-col-head">
              <div class="cmp-col-top">
                <span class="font-mono cmp-col-num">${colTag}</span>
                <button type="button" class="act-btn act-remove" data-action="remove" data-id="${esc(b.id)}" aria-label="Remove ${esc(b.engineName)} from comparison" title="Remove">
                  ${ICONS.x}
                </button>
              </div>
              <div class="cmp-engine-name">${esc(b.engineName)}</div>
              <div class="cmp-engine-sub">${esc(b.brand || 'Ford')} &middot; ${esc(b.family)} &middot; ${b.cylinders} cyl</div>
              <div class="cmp-col-actions">
                ${compareBtnHtml}
                ${promoteBtnHtml}
                <button type="button" class="act-btn act-load" data-action="load" data-id="${esc(b.id)}" title="Load this configuration back into the calculator">
                  <span>Load</span>${ICONS.arrowUpRight}
                </button>
                <button type="button" class="act-btn act-replace${isReplaced ? ' is-done' : ''}" data-action="replace" data-id="${esc(b.id)}" title="Replace this saved combination with the current calculator configuration">
                  ${isReplaced ? `${ICONS.check}<span>Replaced</span>` : `${ICONS.refresh}<span>Replace</span>`}
                </button>
              </div>
            </div>
          </th>
        `;
      })
      .join('');

    const metricRow = (label, cellsHtml, extraClass = '') => `
      <tr${extraClass ? ` class="${extraClass}"` : ''}>
        <th class="cmp-metric-col" scope="row">${label}</th>
        ${cellsHtml.join('')}
      </tr>
    `;

    const setupCells = [];
    const baseBoreCells = [];
    const overboreCells = [];
    const effBoreCells = [];
    const strokeCells = [];
    const deckCells = [];
    const cidCells = [];
    const ccCells = [];
    const bsCells = [];
    const rodCells = [];
    const rodAngleCells = [];
    const pistonSpeedCells = [];
    const dtCells = [];
    const buildCamCells = [];
    const specCells = [];
    const outCells = [];
    const deltaCells = [];

    visibleIndices.forEach((idx, pos) => {
      const b = builds[idx];
      const h = hiIdx(idx, pos);
      const deltaCid = b.cid - baselineCid;
      const deltaPct = baselineCid > 0 ? (deltaCid / baselineCid) * 100 : 0;

      setupCells.push(`<td class="cmp-val-wrap"><div class="cmp-swap-text">${esc(C.formatSwapText(b.swapLabel, u))}</div></td>`);
      baseBoreCells.push(`<td class="font-mono">${badgeSpan(hi.baseBore[h], C.formatLength(b.baseBoreIn, u))}</td>`);
      overboreCells.push(`<td class="font-mono">${badgeSpan(hi.overbore[h], C.formatOverbore(b.overboreIn, u))}</td>`);
      effBoreCells.push(`<td class="font-mono">${badgeSpan(hi.effectiveBore[h], C.formatLength(b.effectiveBoreIn, u), { bold: true })}</td>`);
      strokeCells.push(`<td class="font-mono">${badgeSpan(hi.stroke[h], C.formatLength(b.strokeIn, u))}</td>`);
      deckCells.push(`<td class="font-mono">${b.deckHeightIn !== undefined ? badgeSpan(hi.deckHeight[h], C.formatLength(b.deckHeightIn, u)) : '—'}</td>`);
      cidCells.push(`<td class="font-mono cmp-cid-cell">${badgeSpan(hi.cid[h], b.cid.toFixed(2), { bold: true })}</td>`);
      ccCells.push(`<td class="font-mono">${badgeSpan(hi.cc[h], `${b.liters.toFixed(2)} L · ${Math.round(b.cc).toLocaleString()} cc`)}</td>`);
      bsCells.push(`<td class="font-mono">${badgeSpan(hi.boreStrokeRatio[h], b.boreStrokeRatio.toFixed(3))}</td>`);

      const rodHtml =
        b.rodStrokeRatio !== undefined
          ? hi.rodStrokeRatio[h] !== 'neutral'
            ? badgeSpan(hi.rodStrokeRatio[h], `${b.rodStrokeRatio.toFixed(3)}:1`)
            : hasRodSpread
              ? `<span class="text-muted">${b.rodStrokeRatio.toFixed(3)}:1</span>`
              : `<span class="${C.getRodStrokeRatioClass(b.rodStrokeRatio)}" style="font-weight:600">${b.rodStrokeRatio.toFixed(3)}:1</span>`
          : '<span class="text-muted">—</span>';
      rodCells.push(`<td class="font-mono">${rodHtml}</td>`);

      rodAngleCells.push(
        b.maxRodAngleDeg !== undefined
          ? `<td class="font-mono">${hi.maxRodAngle[h] !== 'neutral' ? badgeSpan(hi.maxRodAngle[h], `${b.maxRodAngleDeg.toFixed(1)}°`) : `<span class="${C.getMaxRodAngleClass(b.maxRodAngleDeg)}" style="font-weight:600">${b.maxRodAngleDeg.toFixed(1)}&deg;</span>`}</td>`
          : '<td class="font-mono"><span class="text-muted">—</span></td>'
      );

      pistonSpeedCells.push(
        b.avgPistonSpeedFpm !== undefined
          ? `<td class="font-mono">${badgeSpan(hi.avgPistonSpeed[h], isImp ? `${Math.round(b.avgPistonSpeedFpm).toLocaleString()} ft/min` : `${(b.avgPistonSpeedFpm * C.FPM_TO_MPS).toFixed(1)} m/s`)}</td>`
          : '<td class="font-mono"><span class="text-muted">—</span></td>'
      );

      if (b.drivetrainLabel) {
        const boostParts = [];
        if (b.boostPsi !== undefined && b.boostPsi > 0.05) {
          boostParts.push(
            isImp
              ? `${b.boostPsi.toFixed(1).replace(/\.0$/, '')} PSI${b.isIntercooled ? ' IC' : ''}`
              : `${C.psiToBar(b.boostPsi).toFixed(2)} bar${b.isIntercooled ? ' IC' : ''}`
          );
        }
        const hasNos = (b.nitrousEnabled || b.aspirationId === 'nitrous') && (b.nitrousShotHp ?? 0) > 0;
        if (hasNos) boostParts.push(`${Math.round(b.nitrousShotHp)} HP N2O`);
        const boostTxt = boostParts.length > 0 ? `+${boostParts.join(' + ')}` : 'NA';
        const fuelTag = C.isDieselFuelId(b.fuelTypeId) ? ' · Diesel (CI)' : '';
        const rpmHtml =
          b.peakRpm !== undefined
            ? ` <span aria-hidden="true">&middot;</span> ${badgeSpan(hi.peakRpm[h], `${b.peakRpm.toLocaleString()} RPM`)}`
            : '';
        dtCells.push(`
          <td class="cmp-val-wrap">
            <div style="font-weight:500">${esc(b.drivetrainLabel)}${esc(fuelTag)}</div>
            <div class="font-mono metric-sub" style="margin-top:2px">${badgeSpan(hi.boostPsi[h], boostTxt)}${rpmHtml}</div>
          </td>
        `);
      } else {
        dtCells.push('<td><span class="text-muted">—</span></td>');
      }

      if (b.headTierId || b.camProfileId || b.dieselTierId || b.powerTierName) {
        if (C.isDieselFuelId(b.fuelTypeId) && b.dieselTierId) {
          const dTier = C.DIESEL_BUILD_TIERS.find((t) => t.id === b.dieselTierId);
          const dName = dTier ? dTier.name : (b.powerTierName || 'Stock / Factory Emissions');
          buildCamCells.push(`
            <td class="cmp-val-wrap">
              <div style="font-weight:500">${esc(dName)}</div>
              <div class="font-mono metric-sub" style="margin-top:2px">Diesel Tune / Fueling</div>
            </td>
          `);
        } else if (b.headTierId || b.camProfileId) {
          const hTier = C.HEAD_TIERS.find((t) => t.id === b.headTierId);
          const cTier = C.CAM_PROFILES.find((t) => t.id === b.camProfileId);
          const hName = hTier ? hTier.name : (b.powerTierName || '—');
          const cName = cTier ? `${cTier.name} Cam` : '';
          buildCamCells.push(`
            <td class="cmp-val-wrap">
              <div style="font-weight:500">${esc(hName)}</div>
              ${cName ? `<div class="font-mono metric-sub" style="margin-top:2px">${esc(cName)}</div>` : ''}
            </td>
          `);
        } else {
          buildCamCells.push(`
            <td class="cmp-val-wrap">
              <div style="font-weight:500">${esc(b.powerTierName)}</div>
            </td>
          `);
        }
      } else {
        buildCamCells.push('<td><span class="text-muted">—</span></td>');
      }

      if (b.headMaterialId || b.fuelTypeId || b.isIntercooled !== undefined) {
        const hm = C.HEAD_MATERIALS.find((m) => m.id === b.headMaterialId);
        const hmLabel = hm ? `${hm.shortLabel} Heads` : '—';
        const fuelObj = C.FUEL_TYPES.find((f) => f.id === b.fuelTypeId);
        const fuelTxt = fuelObj ? fuelObj.shortLabel : (b.fuelTypeId || '—');
        const icTxt = b.boostPsi !== undefined && b.boostPsi > 0.05
          ? (b.isIntercooled ? 'Intercooled' : 'Non-Intercooled')
          : 'NA';
        specCells.push(`
          <td class="cmp-val-wrap">
            <div style="font-weight:500">${esc(hmLabel)}</div>
            <div class="font-mono metric-sub" style="margin-top:2px">${esc(icTxt)} &middot; ${esc(fuelTxt)}</div>
          </td>
        `);
      } else {
        specCells.push('<td><span class="text-muted">—</span></td>');
      }

      if (b.flywheelHp !== undefined && b.flywheelTorqueLbFt !== undefined) {
        const lossPct = b.drivetrainLossPct ?? 0;
        const hasLoss = lossPct > 0.0001;
        const wheelHp = b.wheelHp ?? b.flywheelHp * (1 - lossPct);
        const wheelTq = b.wheelTorqueLbFt ?? b.flywheelTorqueLbFt * (1 - lossPct);
        const wheelUnit = C.isRwdDrivetrain(b.drivetrainId) ? 'RWHP' : 'WHP';

        if (isImp) {
          const pTxt = `${Math.round(hasLoss ? wheelHp : b.flywheelHp)} ${hasLoss ? wheelUnit : 'HP'}`;
          const tTxt = `${Math.round(hasLoss ? wheelTq : b.flywheelTorqueLbFt)} lb-ft`;
          const sub = hasLoss
            ? `Crank: ${Math.round(b.flywheelHp)} HP / ${Math.round(b.flywheelTorqueLbFt)} lb-ft`
            : 'Flywheel (0% loss)';
          outCells.push(`
            <td class="font-mono cmp-val-wrap">
              <div style="font-weight:600">${badgeSpan(hi.outputPower[h], pTxt)} <span class="text-muted">/</span> ${badgeSpan(hi.outputTorque[h], tTxt)}</div>
              <div class="metric-sub" style="margin-top:2px">${esc(sub)}</div>
            </td>
          `);
        } else {
          const cKw = Math.round(b.flywheelHp * C.HP_TO_KW);
          const cNm = Math.round(b.flywheelTorqueLbFt * C.LB_FT_TO_NM);
          const wKw = Math.round(wheelHp * C.HP_TO_KW);
          const wNm = Math.round(wheelTq * C.LB_FT_TO_NM);
          const sub = hasLoss ? `Crank: ${cKw} kW / ${cNm} Nm` : 'Flywheel (0% loss)';
          outCells.push(`
            <td class="font-mono cmp-val-wrap">
              <div style="font-weight:600">${badgeSpan(hi.outputPower[h], `${hasLoss ? wKw : cKw} kW`)} <span class="text-muted">/</span> ${badgeSpan(hi.outputTorque[h], `${hasLoss ? wNm : cNm} Nm`)}</div>
              <div class="metric-sub" style="margin-top:2px">${esc(sub)}</div>
            </td>
          `);
        }
      } else {
        outCells.push('<td><span class="text-muted">—</span></td>');
      }

      if (idx === baselineGlobalIdx) {
        deltaCells.push('<td class="font-mono"><span class="text-muted" style="font-weight:500">Baseline</span></td>');
      } else {
        const dTxt = `${deltaCid > 0 ? '+' : ''}${
          isImp
            ? `${deltaCid.toFixed(2)} CID`
            : `${Math.round(deltaCid * C.CID_TO_CC).toLocaleString()} cc`
        } (${deltaPct > 0 ? '+' : ''}${deltaPct.toFixed(1)}%)`;
        if (hi.baselineDelta[h] !== 'neutral') {
          deltaCells.push(`<td class="font-mono">${badgeSpan(hi.baselineDelta[h], dTxt)}</td>`);
        } else if (Math.abs(deltaCid) < 0.05) {
          deltaCells.push(`<td class="font-mono"><span class="text-muted">${isImp ? '0.00 CID' : '0 cc'}</span></td>`);
        } else {
          deltaCells.push(`<td class="font-mono"><span class="${deltaCid > 0 ? 'text-emerald' : 'text-rose'}" style="font-weight:600">${esc(dTxt)}</span></td>`);
        }
      }
    });

    const bodyRowsHtml = [
      metricRow('Crank &amp; Bore Setup', setupCells),
      metricRow('Base Bore', baseBoreCells),
      metricRow('Overbore', overboreCells),
      metricRow('Eff. Bore', effBoreCells),
      metricRow('Stroke', strokeCells),
      metricRow('Deck Height', deckCells),
      metricRow('CID', cidCells, 'cmp-row-highlight'),
      metricRow('L / cc', ccCells),
      metricRow('B/S Ratio', bsCells),
      metricRow('Rod / Stroke', rodCells),
      metricRow('Max Rod Angle', rodAngleCells),
      metricRow('Avg Piston Speed', pistonSpeedCells),
      metricRow('Drivetrain', dtCells),
      metricRow('Build / Cam', buildCamCells),
      metricRow('Heads / Cooling / Fuel', specCells),
      metricRow('Est. Output', outCells),
      metricRow(`vs #${baselineGlobalIdx + 1} Baseline`, deltaCells),
    ].join('');

    const hasSelected = state.selectedCompareIds.length > 0;
    const compareTabHtml = hasSelected
      ? `<button type="button" role="tab" aria-selected="${isSelectedMode}" class="cmp-tab-btn cmp-tab-compare${isSelectedMode ? ' active' : ''}" data-cmp-mode="selected" title="Compare only your selected builds side by side across all pages">Compare Selected <span class="font-mono cmp-tab-range">${state.selectedCompareIds.length}</span></button>`
      : '';
    const pageActionsHtml = !isSelectedMode && paging.totalPages > 1
      ? `
        <button type="button" class="btn btn-outline btn-outline-sm" data-cmp-rename-page="${paging.page}" title="Rename ${esc(getPageDisplayName(paging.page))}">Rename</button>
        <button type="button" class="btn btn-outline btn-outline-sm btn-outline-danger" data-cmp-delete-page="${paging.page}" title="Delete all builds on ${esc(getPageDisplayName(paging.page))}">Delete ${esc(getPageDisplayName(paging.page))}</button>
      `
      : '';
    const clearSelectedBtnHtml = hasSelected
      ? `<button type="button" class="btn btn-outline btn-outline-sm" data-cmp-clear-selected="1" title="Clear cross-page selection and return to pages">Clear Selection</button>`
      : '';
    const tabsNoteText = isSelectedMode
      ? `Comparing ${visibleIndices.length} selected · #${baselineGlobalIdx + 1} baseline`
      : `${paging.page > 0 ? `#1 pinned · ` : ''}${baselineGlobalIdx !== 0 ? `#${baselineGlobalIdx + 1} baseline · ` : ''}${perPage} per page`;

    const tabsHtml =
      paging.totalPages > 1 || hasSelected
        ? `
          <div class="cmp-tabs-bar" role="tablist" aria-label="Comparison pages">
            <div class="cmp-tabs">
              ${paging.pages
                .map(
                  (p) =>
                    `<button type="button" role="tab" aria-selected="${!isSelectedMode && p.page === paging.page}" class="cmp-tab-btn${!isSelectedMode && p.page === paging.page ? ' active' : ''}" data-cmp-page="${p.page}" title="Click to switch · Double-click to rename">${esc(getPageDisplayName(p.page))} <span class="font-mono cmp-tab-range">${esc(p.label)}</span></button>`
                )
                .join('')}
              ${compareTabHtml}
            </div>
            <div class="cmp-tabs-right">
              <span class="cmp-tabs-note">${tabsNoteText}</span>
              ${clearSelectedBtnHtml}
              ${pageActionsHtml}
            </div>
          </div>
        `
        : '';

    const isMobile = typeof window !== 'undefined' && window.innerWidth <= 640;
    const metricColW = isMobile ? 116 : 148;
    const availContainerW = el.cmpBody.clientWidth || (typeof window !== 'undefined' ? window.innerWidth - 64 : 1800);
    const buildColW = Math.max(228, Math.floor((availContainerW - metricColW) / Math.max(1, perPage)));
    const tableW = metricColW + visibleIndices.length * buildColW;
    const colgroupHtml = `<colgroup><col style="width:${metricColW}px" />${visibleIndices.map(() => `<col style="width:${buildColW}px" />`).join('')}</colgroup>`;
    const partialClass = visibleIndices.length < perPage ? ' is-partial-page' : '';

    el.cmpBody.innerHTML = `
      ${tabsHtml}
      <div class="table-scroll">
        <table class="cmp-table cmp-table-cols${partialClass}" style="width:${tableW}px">
          ${colgroupHtml}
          <thead>
            <tr>
              <th class="cmp-metric-col cmp-corner" scope="col">Metric</th>
              ${headColsHtml}
            </tr>
          </thead>
          <tbody>${bodyRowsHtml}</tbody>
        </table>
      </div>
    `;
  }

  /* ------------------------------------------------------------------------
     Mutators
     ------------------------------------------------------------------------ */
  function setBaseBore(valIn) {
    const engine = getSelectedEngine();
    state.baseBoreIn = valIn;
    state.activeBoreSwapId = resolveBoreSwapId(engine, valIn, state.overboreIn);
  }

  function setStroke(valIn) {
    const engine = getSelectedEngine();
    state.strokeIn = valIn;
    if (Math.abs(valIn - engine.strokeIn) < 0.0005) {
      state.activeCrankSwapId = 'stock';
    } else {
      const m = engine.crankSwaps.find((s) => Math.abs(s.strokeIn - valIn) < 0.0005);
      state.activeCrankSwapId = m ? m.id : 'custom';
    }
  }

  function setOverbore(valIn) {
    const engine = getSelectedEngine();
    state.overboreIn = valIn;
    state.activeBoreSwapId = resolveBoreSwapId(engine, state.baseBoreIn, valIn);
  }

  function setDeckHeight(valIn) {
    const engine = getSelectedEngine();
    state.deckHeightIn = valIn;
    if (Math.abs(valIn - engine.deckHeightIn) < 0.0005) {
      state.activeDeckSwapId = 'stock';
    } else {
      const m = engine.deckSwaps.find((s) => Math.abs(s.deckHeightIn - valIn) < 0.0005);
      state.activeDeckSwapId = m ? m.id : 'custom';
    }
  }

  function setPinHeight(valIn) {
    const nextRod = state.deckHeightIn - state.strokeIn / 2 - valIn;
    state.rodLengthIn = Math.max(1.0, Math.min(12.0, Number(nextRod.toFixed(5))));
  }

  function stepVal(currentIn, deltaImp, deltaMet, minIn, maxIn, setter) {
    const nextIn =
      state.unit === 'imperial'
        ? currentIn + deltaImp
        : C.mmToIn(C.inToMm(currentIn) + deltaMet);
    setter(Number(Math.max(minIn, Math.min(maxIn, nextIn)).toFixed(5)));
    render();
  }

  function buildSnapshot() {
    const engine = getSelectedEngine();
    const metrics = getMetrics(engine);
    const tier = getPowerTier();
    const dt = getDrivetrain();
    const lossPct = getActiveLossPct();
    const est = getPowerEstimate(metrics);

    const customPctStr =
      Math.abs(state.customDrivetrainLossPct - Math.round(state.customDrivetrainLossPct)) < 0.05
        ? String(Math.round(state.customDrivetrainLossPct))
        : state.customDrivetrainLossPct.toFixed(1);

    return {
      engineId: engine.id,
      engineName: engine.name,
      brand: engine.brand,
      family: engine.family,
      swapLabel: resolveSwapLabel(engine),
      cylinders: state.cylinders,
      baseBoreIn: state.baseBoreIn,
      overboreIn: state.overboreIn,
      effectiveBoreIn: metrics.effectiveBoreIn,
      strokeIn: state.strokeIn,
      deckHeightIn: state.deckHeightIn,
      rodLengthIn: state.rodLengthIn,
      pinHeightIn: metrics.compressionHeightIn,
      rodStrokeRatio: metrics.rodStrokeRatio,
      maxRodAngleDeg: metrics.maxRodAngleDeg,
      avgPistonSpeedFpm: C.calculatePistonSpeedFpm(state.strokeIn, state.powerPeakRpm),
      cid: metrics.cid,
      cc: metrics.cc,
      liters: metrics.liters,
      boreStrokeRatio: metrics.boreStrokeRatio,
      deltaVsStockCid: metrics.deltaCid,
      powerTierId: tier.id,
      powerTierName: tier.name,
      headTierId: state.powerHeadTierId,
      camProfileId: state.powerCamProfileId,
      dieselTierId: state.powerDieselTierId,
      headMaterialId: state.powerHeadMaterialId,
      fuelDeliveryId: state.powerFuelDeliveryId,
      aspirationId: state.powerAspirationId,
      isIntercooled: Boolean(state.powerIntercooled),
      fuelTypeId: state.powerFuelTypeId,
      additiveMode: state.powerAdditiveMode,
      additiveValue: state.powerAdditiveValue,
      methNitroPct: state.powerMethNitroPct,
      nitrousEnabled: Boolean(state.powerNitrousEnabled),
      nitrousShotHp: state.powerNitrousShotHp,
      peakRpm: state.powerPeakRpm,
      boostPsi: est.effectiveBoostPsi,
      compressionRatio: state.powerCompressionRatio,
      drivetrainId: dt.id,
      drivetrainLabel: dt.id === 'custom' ? `Custom (${customPctStr}%)` : dt.shortLabel,
      drivetrainLossPct: lossPct,
      flywheelHp: est.peakHp,
      flywheelTorqueLbFt: est.peakTorqueLbFt,
      wheelHp: est.wheelHp,
      wheelTorqueLbFt: est.wheelTorqueLbFt,
    };
  }

  /* ------------------------------------------------------------------------
     Event Wiring
     ------------------------------------------------------------------------ */
  function bindFocus(input, fieldName) {
    input.addEventListener('focus', () => { state.focusedField = fieldName; });
    input.addEventListener('blur', () => {
      state.focusedField = null;
      render();
    });
  }

  function wireEvents() {
    el.brandHomeLink?.addEventListener('click', (e) => {
      e.preventDefault();
      document.getElementById('calculator')?.scrollIntoView({ behavior: 'smooth' });
    });

    el.shareLinkBtn?.addEventListener('click', async () => {
      const url = buildShareUrl();
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(url);
        } else {
          throw new Error('Clipboard unavailable');
        }
        state.shareState = 'copied';
      } catch (err) {
        try {
          const ta = document.createElement('textarea');
          ta.value = url;
          ta.setAttribute('readonly', '');
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          document.body.removeChild(ta);
          state.shareState = 'copied';
        } catch (err2) {
          state.shareState = 'error';
        }
      }
      renderShareButton();
      if (state.shareTimer) clearTimeout(state.shareTimer);
      state.shareTimer = setTimeout(() => {
        state.shareState = 'idle';
        renderShareButton();
      }, 1800);
    });

    window.addEventListener('hashchange', () => {
      if (applyHashToState(window.location.hash)) {
        render();
      }
    });

    el.unitImperialBtn.addEventListener('click', () => {
      state.unit = 'imperial';
      saveUnit();
      render();
    });
    el.unitMetricBtn.addEventListener('click', () => {
      state.unit = 'metric';
      saveUnit();
      render();
    });

    el.resetDefaultEngineBtn.addEventListener('click', () => {
      state.selectedBrand = DEFAULT_ENGINE.brand;
      state.selectedFamily = 'All';
      state.engineSearch = '';
      if (el.engineSearchInput) el.engineSearchInput.value = '';
      state.sortMode = 'default';
      selectEngine(DEFAULT_ENGINE);
      render();
    });

    el.resetEngineBtn.addEventListener('click', () => {
      const e = getSelectedEngine();
      state.baseBoreIn = e.boreIn;
      state.overboreIn = 0;
      state.strokeIn = e.strokeIn;
      state.deckHeightIn = e.deckHeightIn;
      state.rodLengthIn = e.rodLengthIn;
      state.cylinders = e.cylinders;
      state.activeCrankSwapId = 'stock';
      state.activeBoreSwapId = 'stock';
      state.activeDeckSwapId = 'stock';
      render();
    });

    el.brandSelect.addEventListener('change', (e) => {
      state.selectedBrand = e.target.value;
      if (
        state.selectedFamily !== 'All' &&
        !ENGINES.some((eng) => engineMatchesBrand(eng) && eng.family === state.selectedFamily)
      ) {
        state.selectedFamily = 'All';
      }
      if (!engineMatchesBrand(getSelectedEngine())) {
        const match = ENGINES.find(
          (eng) => engineMatchesBrand(eng) && (state.selectedFamily === 'All' || eng.family === state.selectedFamily)
        );
        if (match) selectEngine(match);
      }
      render();
    });

    el.familySelect.addEventListener('change', (e) => {
      state.selectedFamily = e.target.value;
      if (state.selectedFamily !== 'All' && getSelectedEngine().family !== state.selectedFamily) {
        const match = ENGINES.find(
          (eng) => engineMatchesBrand(eng) && eng.family === state.selectedFamily
        );
        if (match) selectEngine(match);
      }
      render();
    });

    el.sortSelect.addEventListener('change', (e) => {
      state.sortMode = e.target.value;
      render();
    });

    if (el.engineSearchInput) {
      bindFocus(el.engineSearchInput, 'engineSearch');
      el.engineSearchInput.addEventListener('input', (e) => {
        state.engineSearch = e.target.value;
        render();
      });
      el.engineSearchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && state.engineSearch) {
          e.preventDefault();
          state.engineSearch = '';
          el.engineSearchInput.value = '';
          render();
        } else if (e.key === 'Enter') {
          const { queryTokens, engines: matchedEngines, builds: matchedBuilds } = computeEngineSearchMatches(state.engineSearch.trim());
          if (queryTokens.length > 0) {
            if (matchedEngines.length > 0) {
              e.preventDefault();
              selectEngine(matchedEngines[0]);
              render();
            } else if (matchedBuilds.length > 0) {
              e.preventDefault();
              applySearchSelectionValue(matchedBuilds[0].value);
              render();
            }
          }
        }
      });
    }

    if (el.engineSearchClearBtn) {
      el.engineSearchClearBtn.addEventListener('click', () => {
        state.engineSearch = '';
        if (el.engineSearchInput) {
          el.engineSearchInput.value = '';
          el.engineSearchInput.focus();
        }
        render();
      });
    }

    el.modelSelect.addEventListener('change', (e) => {
      if (applySearchSelectionValue(e.target.value)) render();
    });

    // Bore input & steppers
    bindFocus(el.boreInput, 'bore');
    el.boreInput.addEventListener('input', (e) => {
      const parsed = parseFloat(e.target.value);
      if (!Number.isNaN(parsed) && parsed > 0) {
        const inches = state.unit === 'imperial' ? parsed : C.mmToIn(parsed);
        if (inches >= 0.5 && inches <= 10) {
          setBaseBore(inches);
          render();
        }
      }
    });
    el.boreDecBtn.addEventListener('click', () => stepVal(state.baseBoreIn, -0.01, -0.25, 0.5, 10, setBaseBore));
    el.boreIncBtn.addEventListener('click', () => stepVal(state.baseBoreIn, 0.01, 0.25, 0.5, 10, setBaseBore));
    el.boreSlider.addEventListener('input', (e) => {
      const parsed = parseFloat(e.target.value);
      if (!Number.isNaN(parsed)) {
        const inches = state.unit === 'imperial' ? parsed : C.mmToIn(parsed);
        setBaseBore(Math.max(1.0, Math.min(8.0, inches)));
        render();
      }
    });

    // Stroke input & steppers
    bindFocus(el.strokeInput, 'stroke');
    el.strokeInput.addEventListener('input', (e) => {
      const parsed = parseFloat(e.target.value);
      if (!Number.isNaN(parsed) && parsed > 0) {
        const inches = state.unit === 'imperial' ? parsed : C.mmToIn(parsed);
        if (inches >= 0.5 && inches <= 10) {
          setStroke(inches);
          render();
        }
      }
    });
    el.strokeDecBtn.addEventListener('click', () => stepVal(state.strokeIn, -0.025, -0.5, 0.5, 10, setStroke));
    el.strokeIncBtn.addEventListener('click', () => stepVal(state.strokeIn, 0.025, 0.5, 0.5, 10, setStroke));
    el.strokeSlider.addEventListener('input', (e) => {
      const parsed = parseFloat(e.target.value);
      if (!Number.isNaN(parsed)) {
        const inches = state.unit === 'imperial' ? parsed : C.mmToIn(parsed);
        setStroke(Math.max(1.0, Math.min(8.0, inches)));
        render();
      }
    });

    // Pin height input & steppers
    bindFocus(el.pinInput, 'pin');
    el.pinInput.addEventListener('input', (e) => {
      const parsed = parseFloat(e.target.value);
      if (!Number.isNaN(parsed) && parsed > 0) {
        const inches = state.unit === 'imperial' ? parsed : C.mmToIn(parsed);
        if (inches >= 0.25 && inches <= 6.0) {
          setPinHeight(inches);
          render();
        }
      }
    });
    el.pinDecBtn.addEventListener('click', () => {
      const curPin = getMetrics(getSelectedEngine()).compressionHeightIn;
      const minPin = Math.max(0.25, state.deckHeightIn - state.strokeIn / 2 - 12.0);
      const maxPin = Math.min(6.0, state.deckHeightIn - state.strokeIn / 2 - 1.0);
      stepVal(curPin, -0.01, -0.25, minPin, maxPin, setPinHeight);
    });
    el.pinIncBtn.addEventListener('click', () => {
      const curPin = getMetrics(getSelectedEngine()).compressionHeightIn;
      const minPin = Math.max(0.25, state.deckHeightIn - state.strokeIn / 2 - 12.0);
      const maxPin = Math.min(6.0, state.deckHeightIn - state.strokeIn / 2 - 1.0);
      stepVal(curPin, 0.01, 0.25, minPin, maxPin, setPinHeight);
    });
    el.pinSlider.addEventListener('input', (e) => {
      const parsed = parseFloat(e.target.value);
      if (!Number.isNaN(parsed)) {
        const inches = state.unit === 'imperial' ? parsed : C.mmToIn(parsed);
        const minPin = Math.max(0.25, state.deckHeightIn - state.strokeIn / 2 - 12.0);
        const maxPin = Math.min(6.0, state.deckHeightIn - state.strokeIn / 2 - 1.0);
        setPinHeight(Math.max(minPin, Math.min(maxPin, inches)));
        render();
      }
    });

    // Rod length input & steppers
    bindFocus(el.rodInput, 'rod');
    el.rodInput.addEventListener('input', (e) => {
      const parsed = parseFloat(e.target.value);
      if (!Number.isNaN(parsed) && parsed > 0) {
        const inches = state.unit === 'imperial' ? parsed : C.mmToIn(parsed);
        if (inches >= 1.0 && inches <= 12) {
          state.rodLengthIn = inches;
          render();
        }
      }
    });
    el.rodDecBtn.addEventListener('click', () => stepVal(state.rodLengthIn, -0.025, -0.5, 1.0, 12, (v) => { state.rodLengthIn = v; }));
    el.rodIncBtn.addEventListener('click', () => stepVal(state.rodLengthIn, 0.025, 0.5, 1.0, 12, (v) => { state.rodLengthIn = v; }));
    el.rodSlider.addEventListener('input', (e) => {
      const parsed = parseFloat(e.target.value);
      if (!Number.isNaN(parsed)) {
        const inches = state.unit === 'imperial' ? parsed : C.mmToIn(parsed);
        state.rodLengthIn = Math.max(1.0, Math.min(12.0, inches));
        render();
      }
    });

    // Deck height select, input & steppers
    el.deckSelect.addEventListener('change', (e) => {
      const swapId = e.target.value;
      const engine = getSelectedEngine();
      const activeCrank = engine.crankSwaps.find((s) => s.id === state.activeCrankSwapId);
      const baseRod = activeCrank?.recommendedRodLengthIn ?? engine.rodLengthIn;

      if (swapId === 'stock') {
        state.deckHeightIn = engine.deckHeightIn;
        state.rodLengthIn = baseRod;
        state.activeDeckSwapId = 'stock';
      } else if (swapId === 'custom') {
        state.activeDeckSwapId = 'custom';
        requestAnimationFrame(() => {
          el.deckInput.focus();
          el.deckInput.select();
        });
      } else {
        const swap = engine.deckSwaps.find((s) => s.id === swapId);
        if (swap) {
          state.deckHeightIn = swap.deckHeightIn;
          state.rodLengthIn = swap.recommendedRodLengthIn ?? baseRod;
          state.activeDeckSwapId = swap.id;
        }
      }
      render();
    });
    bindFocus(el.deckInput, 'deck');
    el.deckInput.addEventListener('input', (e) => {
      const parsed = parseFloat(e.target.value);
      if (!Number.isNaN(parsed) && parsed > 0) {
        const inches = state.unit === 'imperial' ? parsed : C.mmToIn(parsed);
        if (inches >= 4.0 && inches <= 16) {
          setDeckHeight(inches);
          render();
        }
      }
    });
    el.deckDecBtn.addEventListener('click', () => stepVal(state.deckHeightIn, -0.025, -0.5, 4.0, 16, setDeckHeight));
    el.deckIncBtn.addEventListener('click', () => stepVal(state.deckHeightIn, 0.025, 0.5, 4.0, 16, setDeckHeight));
    el.deckSlider.addEventListener('input', (e) => {
      const parsed = parseFloat(e.target.value);
      if (!Number.isNaN(parsed)) {
        const inches = state.unit === 'imperial' ? parsed : C.mmToIn(parsed);
        setDeckHeight(Math.max(4.0, Math.min(16.0, inches)));
        render();
      }
    });

    el.cylindersSelect.addEventListener('change', (e) => {
      state.cylinders = Number(e.target.value);
      render();
    });

    el.savePresetBtn?.addEventListener('click', downloadPresetJson);
    el.loadPresetBtn?.addEventListener('click', () => {
      el.loadPresetInput?.click();
    });
    el.loadPresetInput?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        applyPresetObject(parsed);
      } catch (err) {
        const msg = err instanceof SyntaxError
          ? 'Could not parse file: invalid JSON.'
          : (err && err.message ? err.message : 'Could not load preset file.');
        showPresetStatus(msg, 'error');
      }
    });

    // Quick Build Recipe select
    el.recipeSelect.addEventListener('change', (e) => {
      const recipeId = e.target.value;
      const engine = getSelectedEngine();
      if (recipeId === 'stock') {
        selectEngine(engine);
        render();
        return;
      }
      const recipes = Array.isArray(state.buildPresets[engine.id]) ? state.buildPresets[engine.id] : [];
      const recipe = recipes.find((r) => r.id === recipeId);
      if (recipe) {
        applyRecipe(engine, recipe);
        render();
      }
    });

    // Crank swap
    el.crankSwapSelect.addEventListener('change', (e) => {
      const swapId = e.target.value;
      const engine = getSelectedEngine();
      const curBoreSwap = engine.boreSwaps.find((s) => s.id === state.activeBoreSwapId);
      const activeDeck = engine.deckSwaps.find((s) => s.id === state.activeDeckSwapId);
      const baseRod = activeDeck?.recommendedRodLengthIn ?? engine.rodLengthIn;

      if (swapId === 'stock') {
        state.strokeIn = engine.strokeIn;
        state.rodLengthIn = baseRod;
        state.activeCrankSwapId = 'stock';
        if (curBoreSwap?.category === 'stroker-overbore') {
          state.baseBoreIn = engine.boreIn;
          state.overboreIn = 0;
          state.activeBoreSwapId = 'stock';
        }
      } else {
        const swap = engine.crankSwaps.find((s) => s.id === swapId);
        if (swap) {
          state.strokeIn = swap.strokeIn;
          state.rodLengthIn = swap.recommendedRodLengthIn ?? baseRod;
          state.activeCrankSwapId = swap.id;
          if (state.activeBoreSwapId === 'stock' || curBoreSwap?.category === 'stroker-overbore') {
            if (swap.recommendedOverboreIn !== undefined) {
              state.baseBoreIn = engine.boreIn;
              state.overboreIn = swap.recommendedOverboreIn;
              const matched = engine.boreSwaps.find(
                (b) =>
                  b.category === 'stroker-overbore' &&
                  b.overboreIn !== undefined &&
                  Math.abs(b.overboreIn - swap.recommendedOverboreIn) < 0.0005
              );
              state.activeBoreSwapId = matched ? matched.id : 'stock';
            } else if (curBoreSwap?.category === 'stroker-overbore') {
              state.baseBoreIn = engine.boreIn;
              state.overboreIn = 0;
              state.activeBoreSwapId = 'stock';
            }
          }
        }
      }
      render();
    });

    // Bore swap
    el.boreSwapSelect.addEventListener('change', (e) => {
      const swapId = e.target.value;
      const engine = getSelectedEngine();
      if (swapId === 'stock') {
        state.baseBoreIn = engine.boreIn;
        state.overboreIn = 0;
        state.activeBoreSwapId = 'stock';
      } else {
        const swap = engine.boreSwaps.find((s) => s.id === swapId);
        if (swap) {
          state.baseBoreIn = swap.boreIn;
          state.overboreIn = swap.overboreIn ?? 0;
          state.activeBoreSwapId = swap.id;
        }
      }
      render();
    });

    // Overbore input & steppers
    bindFocus(el.overboreInput, 'overbore');
    el.overboreInput.addEventListener('input', (e) => {
      const raw = e.target.value;
      if (raw.trim() === '' || raw === '.') {
        setOverbore(0);
        render();
        return;
      }
      const parsed = parseFloat(raw);
      if (!Number.isNaN(parsed) && parsed >= 0) {
        const inches = state.unit === 'imperial' ? parsed : C.mmToIn(parsed);
        if (inches <= 1.0) {
          setOverbore(inches);
          render();
        }
      }
    });
    el.overboreDecBtn.addEventListener('click', () => stepVal(state.overboreIn, -0.005, -0.1, 0, 1.0, setOverbore));
    el.overboreIncBtn.addEventListener('click', () => stepVal(state.overboreIn, 0.005, 0.1, 0, 1.0, setOverbore));
    el.overboreClearBtn.addEventListener('click', () => {
      setOverbore(0);
      render();
    });
    el.overboreSlider.addEventListener('input', (e) => {
      const val = Number(e.target.value);
      const inches = state.unit === 'imperial' ? val : C.mmToIn(val);
      setOverbore(Math.max(0, Math.min(1.0, Number(inches.toFixed(5)))));
      render();
    });

    // Power estimator
    const togglePower = () => {
      state.powerExpanded = !state.powerExpanded;
      render();
    };
    el.powerToggleHeader.addEventListener('click', togglePower);
    el.powerToggleBtn.addEventListener('click', togglePower);

    el.resetPowerBtn.addEventListener('click', () => {
      resetPowerToEngine(getSelectedEngine());
      render();
    });

    el.powerHeadTierSelect.addEventListener('change', (e) => {
      state.powerHeadTierId = e.target.value;
      render();
    });

    el.powerCamProfileSelect.addEventListener('change', (e) => {
      state.powerCamProfileId = e.target.value;
      render();
    });

    el.powerDieselTierSelect.addEventListener('change', (e) => {
      state.powerDieselTierId = e.target.value;
      render();
    });

    el.powerHeadMaterialSelect.addEventListener('change', (e) => {
      state.powerHeadMaterialId = e.target.value;
      render();
    });

    el.powerFuelDeliverySelect.addEventListener('change', (e) => {
      state.powerFuelDeliveryId = e.target.value;
      render();
    });

    el.powerAspirationSelect.addEventListener('change', (e) => {
      const nextAsp = e.target.value;
      const prevAsp = state.powerAspirationId;
      state.powerAspirationId = nextAsp;
      if (nextAsp === 'turbo' && prevAsp !== 'turbo') {
        state.powerIntercooled = true;
      }
      render();
    });

    el.powerIntercooledToggle.addEventListener('change', (e) => {
      state.powerIntercooled = Boolean(e.target.checked);
      render();
    });

    el.powerFuelTypeSelect.addEventListener('change', (e) => {
      state.powerFuelTypeId = e.target.value;
      const f = C.FUEL_TYPES.find((ft) => ft.id === state.powerFuelTypeId);
      if (f && !f.isPumpGas) {
        state.powerAdditiveMode = 'none';
        state.powerAdditiveValue = 0;
      }
      if (f && f.id === 'meth') state.powerMethNitroPct = 0;
      if (f && f.id === 'nitro') state.powerMethNitroPct = 100;
      render();
    });

    el.powerNitrousEnabled.addEventListener('change', (e) => {
      state.powerNitrousEnabled = Boolean(e.target.checked);
      render();
    });

    el.nitrousPresets.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-nitrous-preset]');
      if (!btn) return;
      state.powerNitrousShotHp = Number(btn.dataset.nitrousPreset);
      render();
    });

    el.nitrousDecBtn.addEventListener('click', () => {
      state.powerNitrousShotHp = Math.max(0, state.powerNitrousShotHp - 25);
      render();
    });
    el.nitrousIncBtn.addEventListener('click', () => {
      state.powerNitrousShotHp = Math.min(500, state.powerNitrousShotHp + 25);
      render();
    });
    el.nitrousClearBtn.addEventListener('click', () => {
      state.powerNitrousShotHp = 0;
      render();
    });

    el.methNitroPresets.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-meth-nitro-preset]');
      if (!btn) return;
      state.powerMethNitroPct = Number(btn.dataset.methNitroPreset);
      render();
    });
    bindFocus(el.methNitroInput, 'methNitro');
    el.methNitroInput.addEventListener('input', (e) => {
      const raw = e.target.value.trim();
      if (raw === '') { state.powerMethNitroPct = 0; render(); return; }
      const parsed = parseFloat(raw);
      if (!Number.isNaN(parsed)) {
        state.powerMethNitroPct = Math.max(0, Math.min(100, Math.round(parsed)));
        render();
      }
    });
    el.methNitroDecBtn.addEventListener('click', () => {
      state.powerMethNitroPct = Math.max(0, state.powerMethNitroPct - 5);
      render();
    });
    el.methNitroIncBtn.addEventListener('click', () => {
      state.powerMethNitroPct = Math.min(100, state.powerMethNitroPct + 5);
      render();
    });
    el.methNitroClearBtn.addEventListener('click', () => {
      state.powerMethNitroPct = 0;
      render();
    });
    el.methNitroSlider.addEventListener('input', (e) => {
      state.powerMethNitroPct = Math.max(0, Math.min(100, Math.round(Number(e.target.value))));
      render();
    });

    el.additiveModeSelect.addEventListener('change', (e) => {
      state.powerAdditiveMode = e.target.value;
      const meta = getAdditiveModeMeta();
      if (meta.id === 'none') {
        state.powerAdditiveValue = 0;
      } else {
        state.powerAdditiveValue = meta.presets[0] ?? meta.min;
      }
      render();
    });

    el.additivePresets.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-additive-preset]');
      if (!btn) return;
      state.powerAdditiveValue = Number(btn.dataset.additivePreset);
      render();
    });

    bindFocus(el.additiveInput, 'additive');
    el.additiveInput.addEventListener('input', (e) => {
      const meta = getAdditiveModeMeta();
      const raw = e.target.value.trim();
      if (raw === '') {
        state.powerAdditiveValue = 0;
        render();
        return;
      }
      const parsed = parseFloat(raw);
      if (!Number.isNaN(parsed)) {
        state.powerAdditiveValue = Math.max(meta.min, Math.min(meta.max, parsed));
        render();
      }
    });
    el.additiveDecBtn.addEventListener('click', () => {
      const meta = getAdditiveModeMeta();
      state.powerAdditiveValue = Math.max(meta.min, Number((state.powerAdditiveValue - meta.step).toFixed(2)));
      render();
    });
    el.additiveIncBtn.addEventListener('click', () => {
      const meta = getAdditiveModeMeta();
      state.powerAdditiveValue = Math.min(meta.max, Number((state.powerAdditiveValue + meta.step).toFixed(2)));
      render();
    });
    el.additiveClearBtn.addEventListener('click', () => {
      state.powerAdditiveValue = 0;
      render();
    });
    el.additiveSlider.addEventListener('input', (e) => {
      const meta = getAdditiveModeMeta();
      state.powerAdditiveValue = Math.max(meta.min, Math.min(meta.max, Number(e.target.value)));
      render();
    });

    bindFocus(el.powerNitrousInput, 'nitrous');
    el.powerNitrousInput.addEventListener('input', (e) => {
      const raw = e.target.value.trim();
      if (raw === '') {
        state.powerNitrousShotHp = 0;
        render();
        return;
      }
      const parsed = parseFloat(raw);
      if (!Number.isNaN(parsed)) {
        state.powerNitrousShotHp = Math.max(0, Math.min(500, Math.round(parsed)));
        render();
      }
    });
    el.powerNitrousSlider.addEventListener('input', (e) => {
      state.powerNitrousShotHp = Math.max(0, Math.min(500, Math.round(Number(e.target.value))));
      render();
    });

    el.powerDrivetrainSelect.addEventListener('change', (e) => {
      state.powerDrivetrainId = e.target.value;
      render();
    });

    el.resetDrivetrainBtn.addEventListener('click', () => {
      state.powerDrivetrainId = 'flywheel';
      state.customDrivetrainLossPct = 15;
      render();
    });

    bindFocus(el.customLossInput, 'customLoss');
    el.customLossInput.addEventListener('input', (e) => {
      if (e.target.value.trim() === '') {
        state.customDrivetrainLossPct = 0;
        render();
        return;
      }
      const parsed = parseFloat(e.target.value);
      if (!Number.isNaN(parsed)) {
        state.customDrivetrainLossPct = Math.max(0, Math.min(40, parsed));
        render();
      }
    });
    el.customLossSlider.addEventListener('input', (e) => {
      state.customDrivetrainLossPct = Number(e.target.value);
      render();
    });

    el.powerRpmInput.addEventListener('focus', () => { state.focusedField = 'rpm'; });
    el.powerRpmInput.addEventListener('input', (e) => {
      const raw = e.target.value.trim();
      if (raw === '') return;
      const parsed = parseFloat(raw);
      if (!Number.isNaN(parsed) && parsed >= 1000 && parsed <= 9500) {
        state.powerPeakRpm = Math.round(parsed);
        render();
      }
    });
    el.powerRpmInput.addEventListener('blur', (e) => {
      const raw = e.target.value.trim();
      const parsed = parseFloat(raw);
      if (raw !== '' && !Number.isNaN(parsed)) {
        state.powerPeakRpm = Math.max(1000, Math.min(9500, Math.round(parsed)));
      }
      state.focusedField = null;
      render();
    });
    el.powerRpmSlider.addEventListener('input', (e) => {
      state.powerPeakRpm = Number(e.target.value);
      render();
    });

    bindFocus(el.powerBoostInput, 'boost');
    el.powerBoostInput.addEventListener('input', (e) => {
      if (e.target.value.trim() === '') {
        state.powerBoostPsi = 0;
        render();
        return;
      }
      const parsed = parseFloat(e.target.value);
      if (!Number.isNaN(parsed)) {
        state.powerBoostPsi =
          state.unit === 'imperial'
            ? Math.max(0, Math.min(40, parsed))
            : C.barToPsi(Math.max(0, Math.min(2.8, parsed)));
        render();
      }
    });
    el.powerBoostSlider.addEventListener('input', (e) => {
      state.powerBoostPsi =
        state.unit === 'imperial' ? Number(e.target.value) : C.barToPsi(Number(e.target.value));
      render();
    });

    bindFocus(el.powerCrInput, 'cr');
    el.powerCrInput.addEventListener('input', (e) => {
      if (e.target.value.trim() === '') {
        state.powerCompressionRatio = getSelectedEngine().defaultCompression;
        render();
        return;
      }
      const parsed = parseFloat(e.target.value);
      if (!Number.isNaN(parsed) && parsed >= 5.0 && parsed <= 22.0) {
        state.powerCompressionRatio = parsed;
        render();
      }
    });
    el.powerCrSlider.addEventListener('input', (e) => {
      state.powerCompressionRatio = Number(e.target.value);
      render();
    });

    // Comparison actions
    el.addBuildBtn.addEventListener('click', () => {
      if (state.comparisonBuilds.length >= HARD_MAX_COMPARISON_BUILDS) return;
      state.comparisonBuilds.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        ...buildSnapshot(),
        createdAt: Date.now(),
      });
      const nextPaging = getComparisonPagination(state.comparisonBuilds.length, getBuildsPerPage(), 999);
      state.comparisonMode = 'page';
      state.comparisonPage = nextPaging.totalPages - 1;
      saveBuilds();
      state.addedFeedback = true;
      renderComparison();
      setTimeout(() => {
        state.addedFeedback = false;
        renderComparison();
      }, 1600);
    });

    el.copyCmpBtn.addEventListener('click', async () => {
      if (state.comparisonBuilds.length === 0) return;
      syncSelectedCompareIds();
      const exportBuilds = isInSelectedCompareMode()
        ? getSelectedBuildsWithIndices().map((e) => e.build)
        : state.comparisonBuilds;
      const text = C.formatComparisonClipboardText(exportBuilds, state.unit);
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(text);
        } else {
          throw new Error('Clipboard unavailable');
        }
        state.copyState = 'copied';
      } catch (err) {
        try {
          const ta = document.createElement('textarea');
          ta.value = text;
          ta.setAttribute('readonly', '');
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          document.body.removeChild(ta);
          state.copyState = 'copied';
        } catch (err2) {
          state.copyState = 'error';
        }
      }
      renderComparison();
      setTimeout(() => {
        state.copyState = 'idle';
        renderComparison();
      }, 2400);
    });

    el.exportCsvBtn?.addEventListener('click', () => {
      if (state.comparisonBuilds.length === 0) return;
      syncSelectedCompareIds();
      const selectedOnly = isInSelectedCompareMode();
      const exportEntries = selectedOnly
        ? getSelectedBuildsWithIndices()
        : state.comparisonBuilds.map((build, idx) => ({ idx, build }));
      if (exportEntries.length === 0) return;

      const u = state.unit;
      const isImp = u === 'imperial';
      const baselineEntry = exportEntries[0];
      const baselineCid = baselineEntry.build.cid;
      const baselineNum = baselineEntry.idx + 1;
      const lenUnit = isImp ? 'in' : 'mm';
      const pwrUnit = isImp ? 'HP' : 'kW';
      const tqUnit = isImp ? 'lb-ft' : 'Nm';
      const boostUnit = isImp ? 'PSI' : 'bar';

      const csvCell = (val) => {
        const s = String(val ?? '');
        return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
      };

      const headers = [
        '#',
        'Engine',
        'Family',
        'Cylinders',
        'Crank & Bore Setup',
        `Base Bore (${lenUnit})`,
        `Overbore (${lenUnit})`,
        `Eff. Bore (${lenUnit})`,
        `Stroke (${lenUnit})`,
        `Deck Height (${lenUnit})`,
        `Rod Length (${lenUnit})`,
        `Pin Height (${lenUnit})`,
        'CID',
        'Liters',
        'cc',
        'B/S Ratio',
        'Rod/Stroke',
        'Max Rod Angle (deg)',
        isImp ? 'Avg Piston Speed (ft/min)' : 'Avg Piston Speed (m/s)',
        'Power Tier',
        'Head Material',
        'Intercooled',
        'Fuel Type',
        'Nitrous (HP)',
        'Peak RPM',
        `Boost (${boostUnit})`,
        'Compression Ratio',
        'Drivetrain',
        'Drivetrain Loss (%)',
        `Flywheel Power (${pwrUnit})`,
        `Flywheel Torque (${tqUnit})`,
        `Wheel Power (${pwrUnit})`,
        `Wheel Torque (${tqUnit})`,
        isImp ? `vs #${baselineNum} Baseline (CID)` : `vs #${baselineNum} Baseline (cc)`,
      ];

      const fmtLenNum = (inches) => {
        if (inches === undefined || !Number.isFinite(inches)) return '';
        return isImp ? inches.toFixed(3) : C.inToMm(inches).toFixed(2);
      };

      const rows = exportEntries.map(({ idx: origIdx, build: b }, pos) => {
        const lossPct = b.drivetrainLossPct ?? 0;
        const hasPwr = b.flywheelHp !== undefined && b.flywheelTorqueLbFt !== undefined;
        const fwHp = hasPwr ? (isImp ? Math.round(b.flywheelHp) : Math.round(b.flywheelHp * C.HP_TO_KW)) : '';
        const fwTq = hasPwr ? (isImp ? Math.round(b.flywheelTorqueLbFt) : Math.round(b.flywheelTorqueLbFt * C.LB_FT_TO_NM)) : '';
        const whRaw = b.wheelHp ?? (hasPwr ? b.flywheelHp * (1 - lossPct) : undefined);
        const wtRaw = b.wheelTorqueLbFt ?? (hasPwr ? b.flywheelTorqueLbFt * (1 - lossPct) : undefined);
        const whPwr = whRaw !== undefined ? (isImp ? Math.round(whRaw) : Math.round(whRaw * C.HP_TO_KW)) : '';
        const whTq = wtRaw !== undefined ? (isImp ? Math.round(wtRaw) : Math.round(wtRaw * C.LB_FT_TO_NM)) : '';
        const boostVal = b.boostPsi !== undefined
          ? (isImp ? Number(b.boostPsi.toFixed(1)) : Number(C.psiToBar(b.boostPsi).toFixed(2)))
          : '';
        const deltaCid = b.cid - baselineCid;
        const deltaVal = pos === 0
          ? 'Baseline'
          : (isImp ? deltaCid.toFixed(2) : Math.round(deltaCid * C.CID_TO_CC));

        return [
          origIdx + 1,
          b.engineName,
          b.family,
          b.cylinders,
          C.formatSwapText(b.swapLabel, u),
          fmtLenNum(b.baseBoreIn),
          fmtLenNum(b.overboreIn),
          fmtLenNum(b.effectiveBoreIn),
          fmtLenNum(b.strokeIn),
          fmtLenNum(b.deckHeightIn),
          fmtLenNum(b.rodLengthIn),
          fmtLenNum(b.pinHeightIn),
          b.cid.toFixed(2),
          b.liters.toFixed(3),
          Math.round(b.cc),
          b.boreStrokeRatio.toFixed(3),
          b.rodStrokeRatio !== undefined ? b.rodStrokeRatio.toFixed(3) : '',
          b.maxRodAngleDeg !== undefined ? b.maxRodAngleDeg.toFixed(1) : '',
          b.avgPistonSpeedFpm !== undefined
            ? (isImp ? Math.round(b.avgPistonSpeedFpm) : Number((b.avgPistonSpeedFpm * C.FPM_TO_MPS).toFixed(1)))
            : '',
          b.powerTierName || '',
          (C.HEAD_MATERIALS.find((m) => m.id === b.headMaterialId) || {}).shortLabel || '',
          b.boostPsi !== undefined && b.boostPsi > 0.05 ? (b.isIntercooled ? 'Yes' : 'No') : 'N/A',
          (C.FUEL_TYPES.find((f) => f.id === b.fuelTypeId) || {}).shortLabel || b.fuelTypeId || '',
          (b.nitrousEnabled || b.aspirationId === 'nitrous') && (b.nitrousShotHp ?? 0) > 0 ? Math.round(b.nitrousShotHp) : 0,
          b.peakRpm !== undefined ? Math.round(b.peakRpm) : '',
          boostVal,
          b.compressionRatio !== undefined ? b.compressionRatio.toFixed(1) : '',
          b.drivetrainLabel || '',
          Number((lossPct * 100).toFixed(1)),
          fwHp,
          fwTq,
          whPwr,
          whTq,
          deltaVal,
        ].map(csvCell).join(',');
      });

      const csv = '\uFEFF' + [headers.map(csvCell).join(','), ...rows].join('\r\n');
      const now = new Date();
      const pad = (n) => String(n).padStart(2, '0');
      const filename = `ecid-comparison${selectedOnly ? '-selected' : ''}-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.csv`;

      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);

      state.exportState = 'done';
      renderComparison();
      if (state.exportTimer) clearTimeout(state.exportTimer);
      state.exportTimer = setTimeout(() => {
        state.exportState = 'idle';
        renderComparison();
      }, 1800);
    });

    function openConfirmModal({ title, message, confirmLabel, onConfirm }) {
      const backdrop = document.createElement('div');
      backdrop.className = 'cmp-confirm-backdrop';
      backdrop.innerHTML = `
        <div class="cmp-confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="cmpConfirmTitle">
          <h3 id="cmpConfirmTitle" class="cmp-confirm-title">${esc(title)}</h3>
          <p class="cmp-confirm-msg">${message}</p>
          <div class="cmp-confirm-actions">
            <button type="button" class="btn btn-outline" data-confirm="cancel">Cancel</button>
            <button type="button" class="btn cmp-btn-danger" data-confirm="delete">${esc(confirmLabel)}</button>
          </div>
        </div>
      `;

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
          onConfirm();
        }
      });

      document.addEventListener('keydown', onKeyDown);
      document.body.appendChild(backdrop);
      backdrop.querySelector('button[data-confirm="cancel"]')?.focus();
    }

    el.clearCmpBtn.addEventListener('click', () => {
      const count = state.comparisonBuilds.length;
      if (count === 0) return;
      const countText = `${count} ${count === 1 ? 'build' : 'builds'}`;
      openConfirmModal({
        title: 'Clear all saved builds?',
        message: `This will permanently remove all <strong>${countText}</strong> from your comparison list across all pages.`,
        confirmLabel: 'Clear Comparison',
        onConfirm: () => {
          state.comparisonBuilds = [];
          state.comparisonPageNames = {};
          state.comparisonPageBaselines = {};
          state.comparisonPage = 0;
          state.selectedCompareIds = [];
          state.comparisonMode = 'page';
          saveBuilds();
          savePageNames();
          savePageBaselines();
          renderComparison();
        },
      });
    });

    function openDeletePageModal(targetPage) {
      const perPage = getBuildsPerPage();
      const paging = getComparisonPagination(state.comparisonBuilds.length, perPage, targetPage);
      if (paging.totalPages <= 1) return;

      // On Page 2+, #1 Baseline (index 0) is only pinned — never delete it with the page
      const removeIndices = paging.page === 0
        ? paging.indices
        : paging.indices.filter((i) => i !== 0);
      if (removeIndices.length === 0) return;

      const firstNum = removeIndices[0] + 1;
      const lastNum = removeIndices[removeIndices.length - 1] + 1;
      const rangeText = firstNum === lastNum ? `#${firstNum}` : `#${firstNum}–#${lastNum}`;
      const countText = `${removeIndices.length} ${removeIndices.length === 1 ? 'build' : 'builds'}`;
      const baselineNote = paging.page === 0
        ? `Build #${lastNum + 1} will shift up to become the new #1 Baseline.`
        : 'Your pinned #1 Baseline build will be kept safe.';

      const pageDisplay = getPageDisplayName(paging.page);
      openConfirmModal({
        title: `Delete ${pageDisplay}?`,
        message: `This will permanently remove <strong>${countText}</strong> (${rangeText}) from your comparison list. ${esc(baselineNote)}`,
        confirmLabel: `Delete ${pageDisplay}`,
        onConfirm: () => {
          const removeSet = new Set(removeIndices);
          state.comparisonBuilds = state.comparisonBuilds.filter((_, idx) => !removeSet.has(idx));
          const nextNames = {};
          Object.keys(state.comparisonPageNames).forEach((k) => {
            const pIdx = Number(k);
            if (!Number.isInteger(pIdx) || pIdx === paging.page) return;
            const shifted = pIdx > paging.page ? pIdx - 1 : pIdx;
            if (shifted >= 0) nextNames[shifted] = state.comparisonPageNames[k];
          });
          state.comparisonPageNames = nextNames;
          const nextBaselines = {};
          Object.keys(state.comparisonPageBaselines).forEach((k) => {
            const pIdx = Number(k);
            if (!Number.isInteger(pIdx) || pIdx === paging.page) return;
            const shifted = pIdx > paging.page ? pIdx - 1 : pIdx;
            if (shifted >= 0) nextBaselines[shifted] = state.comparisonPageBaselines[k];
          });
          state.comparisonPageBaselines = nextBaselines;
          const afterPaging = getComparisonPagination(state.comparisonBuilds.length, getBuildsPerPage(), state.comparisonPage);
          state.comparisonPage = afterPaging.page;
          saveBuilds();
          savePageNames();
          savePageBaselines();
          renderComparison();
        },
      });
    }

    function openRenamePageModal(targetPage) {
      const currentName = state.comparisonPageNames[targetPage] || '';
      const backdrop = document.createElement('div');
      backdrop.className = 'cmp-confirm-backdrop';
      backdrop.innerHTML = `
        <div class="cmp-confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="cmpRenameTitle">
          <h3 id="cmpRenameTitle" class="cmp-confirm-title">Rename Page ${targetPage + 1}</h3>
          <p class="cmp-confirm-msg">Enter a custom label for this tab. Leave blank to reset to <strong>Page ${targetPage + 1}</strong>.</p>
          <input id="cmpRenameInput" type="text" class="select-input cmp-rename-input" maxlength="28" placeholder="Page ${targetPage + 1}" value="${esc(currentName)}" />
          <div class="cmp-confirm-actions">
            <button type="button" class="btn btn-outline" data-rename="cancel">Cancel</button>
            <button type="button" class="btn btn-primary" data-rename="save">Save Name</button>
          </div>
        </div>
      `;

      const input = backdrop.querySelector('#cmpRenameInput');
      const cleanup = () => {
        document.removeEventListener('keydown', onKeyDown);
        backdrop.remove();
      };
      const commit = () => {
        const cleaned = (input.value || '').trim().slice(0, 28);
        if (cleaned) state.comparisonPageNames[targetPage] = cleaned;
        else delete state.comparisonPageNames[targetPage];
        savePageNames();
        cleanup();
        renderComparison();
      };
      const onKeyDown = (ev) => {
        if (ev.key === 'Escape') cleanup();
        else if (ev.key === 'Enter' && document.activeElement === input) commit();
      };

      backdrop.addEventListener('click', (ev) => {
        if (ev.target === backdrop || ev.target.closest('button[data-rename="cancel"]')) {
          cleanup();
          return;
        }
        if (ev.target.closest('button[data-rename="save"]')) {
          commit();
        }
      });

      document.addEventListener('keydown', onKeyDown);
      document.body.appendChild(backdrop);
      input.focus();
      input.select();
    }

    el.cmpBody.addEventListener('dblclick', (e) => {
      const pageBtn = e.target.closest('button[data-cmp-page]');
      if (!pageBtn) return;
      openRenamePageModal(Number(pageBtn.dataset.cmpPage) || 0);
    });

    el.cmpBody.addEventListener('click', (e) => {
      const renamePageBtn = e.target.closest('button[data-cmp-rename-page]');
      if (renamePageBtn) {
        openRenamePageModal(Number(renamePageBtn.dataset.cmpRenamePage) || 0);
        return;
      }
      const delPageBtn = e.target.closest('button[data-cmp-delete-page]');
      if (delPageBtn) {
        openDeletePageModal(Number(delPageBtn.dataset.cmpDeletePage) || 0);
        return;
      }
      const clearSelectedBtn = e.target.closest('button[data-cmp-clear-selected]');
      if (clearSelectedBtn) {
        state.selectedCompareIds = [];
        state.comparisonMode = 'page';
        renderComparison();
        return;
      }
      const modeBtn = e.target.closest('button[data-cmp-mode]');
      if (modeBtn) {
        state.comparisonMode = modeBtn.dataset.cmpMode === 'selected' ? 'selected' : 'page';
        renderComparison();
        return;
      }
      const pageBtn = e.target.closest('button[data-cmp-page]');
      if (pageBtn) {
        state.comparisonMode = 'page';
        state.comparisonPage = Number(pageBtn.dataset.cmpPage) || 0;
        renderComparison();
        return;
      }
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      const id = btn.dataset.id;
      const build = state.comparisonBuilds.find((b) => b.id === id);
      if (!build) return;

      if (action === 'toggle-compare') {
        const pos = state.selectedCompareIds.indexOf(id);
        if (pos >= 0) {
          state.selectedCompareIds.splice(pos, 1);
        } else {
          state.selectedCompareIds.push(id);
        }
        syncSelectedCompareIds();
        renderComparison();
      } else if (action === 'promote-baseline') {
        if (isInSelectedCompareMode()) {
          const pos = state.selectedCompareIds.indexOf(id);
          if (pos > 0) {
            state.selectedCompareIds.splice(pos, 1);
            state.selectedCompareIds.unshift(id);
            renderComparison();
          }
        } else {
          const pageIdx = state.comparisonPage;
          const isFirstBuild = state.comparisonBuilds[0] && state.comparisonBuilds[0].id === id;
          if (isFirstBuild) {
            delete state.comparisonPageBaselines[pageIdx];
          } else {
            state.comparisonPageBaselines[pageIdx] = id;
          }
          savePageBaselines();
          renderComparison();
        }
      } else if (action === 'remove') {
        state.comparisonBuilds = state.comparisonBuilds.filter((b) => b.id !== id);
        syncSelectedCompareIds();
        saveBuilds();
        renderComparison();
      } else if (action === 'replace') {
        state.comparisonBuilds = C.replaceBuildInComparison(state.comparisonBuilds, id, buildSnapshot());
        saveBuilds();
        state.replacedId = id;
        if (state.replacedTimer) clearTimeout(state.replacedTimer);
        state.replacedTimer = setTimeout(() => {
          state.replacedId = null;
          renderComparison();
        }, 1600);
        renderComparison();
      } else if (action === 'load') {
        const eng = ENGINES.find((en) => en.id === build.engineId) || getSelectedEngine();
        state.selectedEngineId = eng.id;
        state.selectedBrand = eng.brand;
        if (state.selectedFamily !== 'All' && eng.family !== state.selectedFamily) {
          state.selectedFamily = eng.family;
        }
        state.baseBoreIn = build.baseBoreIn;
        state.overboreIn = build.overboreIn;
        state.strokeIn = build.strokeIn;
        state.cylinders = build.cylinders;
        state.deckHeightIn = build.deckHeightIn ?? eng.deckHeightIn;
        state.rodLengthIn = build.rodLengthIn ?? eng.rodLengthIn;
        const mappedTier = C.mapLegacyTierId(build.powerTierId ?? eng.defaultTier);
        state.powerHeadTierId = build.headTierId ?? mappedTier.headTierId;
        state.powerCamProfileId = build.camProfileId ?? mappedTier.camProfileId;
        state.powerDieselTierId = build.dieselTierId ?? defaultDieselTierForEngine(eng);
        state.powerHeadMaterialId = build.headMaterialId ?? defaultHeadMaterialForEngine(eng);
        state.powerFuelDeliveryId = build.fuelDeliveryId ?? defaultFuelDeliveryForEngine(eng);
        if (build.aspirationId === 'nitrous') {
          state.powerAspirationId = 'na';
          state.powerNitrousEnabled = true;
        } else {
          state.powerAspirationId = build.aspirationId ?? defaultAspirationForEngine(eng);
          state.powerNitrousEnabled = Boolean(build.nitrousEnabled);
        }
        state.powerIntercooled = typeof build.isIntercooled === 'boolean' ? build.isIntercooled : defaultIntercooledForEngine(eng);
        if (build.fuelTypeId === 'meth-nitro') {
          state.powerFuelTypeId = 'meth';
          state.powerMethNitroPct = 50;
        } else {
          state.powerFuelTypeId = build.fuelTypeId ?? defaultFuelForEngine(eng);
          state.powerMethNitroPct = build.methNitroPct ?? (state.powerFuelTypeId === 'nitro' ? 100 : 0);
        }
        state.powerAdditiveMode = build.additiveMode ?? 'none';
        state.powerAdditiveValue = build.additiveValue ?? 0;
        state.powerNitrousShotHp = build.nitrousShotHp ?? 100;
        state.powerPeakRpm = build.peakRpm ?? eng.defaultPeakRpm;
        state.powerBoostPsi = build.boostPsi ?? eng.defaultBoostPsi;
        state.powerCompressionRatio = build.compressionRatio ?? eng.defaultCompression;
        state.powerDrivetrainId = build.drivetrainId ?? 'flywheel';
        state.customDrivetrainLossPct =
          build.drivetrainId === 'custom' && build.drivetrainLossPct !== undefined
            ? Number((build.drivetrainLossPct * 100).toFixed(1))
            : 15;

        if (Math.abs(build.strokeIn - eng.strokeIn) < 0.0005) state.activeCrankSwapId = 'stock';
        else {
          const mc = eng.crankSwaps.find((s) => Math.abs(s.strokeIn - build.strokeIn) < 0.0005);
          state.activeCrankSwapId = mc ? mc.id : 'custom';
        }
        state.activeBoreSwapId = resolveBoreSwapId(eng, build.baseBoreIn, build.overboreIn);
        if (Math.abs(state.deckHeightIn - eng.deckHeightIn) < 0.0005) state.activeDeckSwapId = 'stock';
        else {
          const md = eng.deckSwaps.find((s) => Math.abs(s.deckHeightIn - state.deckHeightIn) < 0.0005);
          state.activeDeckSwapId = md ? md.id : 'custom';
        }
        render();
        document.getElementById('calculator')?.scrollIntoView({ behavior: 'smooth' });
      }
    });
  }

  let lastPerPage = getBuildsPerPage();
  let resizeCmpTimer = null;
  window.addEventListener('resize', () => {
    if (resizeCmpTimer) clearTimeout(resizeCmpTimer);
    resizeCmpTimer = setTimeout(() => {
      const nextPerPage = getBuildsPerPage();
      if (nextPerPage !== lastPerPage) {
        lastPerPage = nextPerPage;
        renderComparison();
      }
    }, 100);
  });

  // PC Display Size Preview Dropdown (configured via preview-devices.json; disabled when enabled: false)
  let previewConfig = null;
  let activePreviewDevice = null;
  let previewRotated = false;

  const previewEl = {
    wrap: document.getElementById('devicePreviewWrap'),
    select: document.getElementById('devicePreviewSelect'),
    overlay: document.getElementById('devicePreviewOverlay'),
    overlaySelect: document.getElementById('devicePreviewOverlaySelect'),
    dims: document.getElementById('devicePreviewDims'),
    rotateBtn: document.getElementById('devicePreviewRotateBtn'),
    closeBtn: document.getElementById('devicePreviewCloseBtn'),
    stage: document.getElementById('devicePreviewStage'),
    frameBox: document.getElementById('devicePreviewFrameBox'),
    frame: document.getElementById('devicePreviewFrame'),
  };

  function fitDevicePreviewFrame() {
    if (!activePreviewDevice || !previewEl.overlay || previewEl.overlay.hidden) return;
    const w = previewRotated ? activePreviewDevice.height : activePreviewDevice.width;
    const h = previewRotated ? activePreviewDevice.width : activePreviewDevice.height;
    const stageW = Math.max(120, previewEl.stage.clientWidth - 40);
    const stageH = Math.max(120, previewEl.stage.clientHeight - 40);
    const scale = Math.min(1, stageW / w, stageH / h);
    previewEl.frameBox.style.width = `${w}px`;
    previewEl.frameBox.style.height = `${h}px`;
    previewEl.frameBox.style.transform = `scale(${scale.toFixed(4)})`;
    previewEl.dims.textContent = `${w} × ${h} · ${Math.round(scale * 100)}%`;
  }

  function closeDevicePreview() {
    activePreviewDevice = null;
    previewRotated = false;
    if (previewEl.overlay) previewEl.overlay.hidden = true;
    if (previewEl.frame) previewEl.frame.removeAttribute('src');
    if (previewEl.select) previewEl.select.value = 'responsive';
    if (previewEl.overlaySelect) previewEl.overlaySelect.value = 'responsive';
  }

  function selectPreviewDevice(deviceId) {
    if (!previewConfig) return;
    const dev = previewConfig.devices.find((d) => d.id === deviceId);
    if (!dev || dev.mode === 'responsive') {
      closeDevicePreview();
      return;
    }
    activePreviewDevice = dev;
    previewRotated = false;
    if (previewEl.select) previewEl.select.value = dev.id;
    if (previewEl.overlaySelect) previewEl.overlaySelect.value = dev.id;
    if (previewEl.frame && !previewEl.frame.getAttribute('src')) {
      previewEl.frame.setAttribute('src', './?previewFrame=1');
    }
    if (previewEl.overlay) previewEl.overlay.hidden = false;
    requestAnimationFrame(fitDevicePreviewFrame);
  }

  async function initDevicePreview() {
    if (window.location.search.includes('previewFrame=1')) return;
    if (!previewEl.wrap || !previewEl.select || !previewEl.overlay) return;
    try {
      const res = await fetch('./preview-devices.json', { cache: 'no-store' });
      if (!res.ok) return;
      const cfg = await res.json();
      if (!cfg || cfg.enabled !== true || !Array.isArray(cfg.devices) || cfg.devices.length < 2) return;
      previewConfig = cfg;
      const optionsHtml = cfg.devices
        .map((d) => `<option value="${esc(d.id)}">${esc(d.label)}</option>`)
        .join('');
      previewEl.select.innerHTML = optionsHtml;
      previewEl.overlaySelect.innerHTML = optionsHtml;
      previewEl.select.value = cfg.defaultDeviceId || 'responsive';
      previewEl.wrap.hidden = false;

      previewEl.select.addEventListener('change', (ev) => selectPreviewDevice(ev.target.value));
      previewEl.overlaySelect.addEventListener('change', (ev) => selectPreviewDevice(ev.target.value));
      previewEl.closeBtn.addEventListener('click', closeDevicePreview);
      previewEl.rotateBtn.addEventListener('click', () => {
        previewRotated = !previewRotated;
        fitDevicePreviewFrame();
      });
      document.addEventListener('keydown', (ev) => {
        if (ev.key === 'Escape' && previewEl.overlay && !previewEl.overlay.hidden) {
          closeDevicePreview();
        }
      });
      window.addEventListener('resize', fitDevicePreviewFrame);
    } catch {
      // Missing or disabled preview-devices.json simply leaves the dropdown hidden
    }
  }

  // Mobile-Only Collapsible Top-Level Section Cards (persisted per card; desktop/tablet stay fully open)
  const MOBILE_SECTIONS_KEY = 'ecid_v3_mobile_sections';
  const mobileMq = window.matchMedia ? window.matchMedia('(max-width: 768px)') : null;

  function loadMobileSectionState() {
    try {
      const raw = localStorage.getItem(MOBILE_SECTIONS_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }

  function saveMobileSectionState(map) {
    try {
      localStorage.setItem(MOBILE_SECTIONS_KEY, JSON.stringify(map));
    } catch {}
  }

  function updateMobileCardSummaries() {
    const engEl = document.getElementById('mobileSummaryEngine');
    const dispEl = document.getElementById('mobileSummaryDisp');
    const eng = getSelectedEngine();
    if (engEl && eng) engEl.textContent = eng.name;
    if (dispEl && eng) {
      const m = getMetrics(eng);
      dispEl.textContent = `${m.cid.toFixed(1)} CID · ${m.liters.toFixed(2)} L · ${Math.round(m.cc).toLocaleString()} cc`;
    }
  }

  function initMobileCollapsibleSections() {
    const sections = Array.from(document.querySelectorAll('[data-mobile-collapse]'));
    if (sections.length === 0) return;
    const saved = loadMobileSectionState();

    const applyStates = () => {
      const isMobile = Boolean(mobileMq && mobileMq.matches);
      updateMobileCardSummaries();
      const DEFAULT_COLLAPSED = {
        'engine-selection': false,
        'calculator': false,
        'kinematics': false,
        'comparison': true,
      };
      sections.forEach((sec) => {
        const key = sec.dataset.mobileCollapse;
        const toggle = sec.querySelector(`[data-mobile-toggle="${key}"]`);
        const hasSaved = Object.prototype.hasOwnProperty.call(saved, key);
        const collapsed = isMobile
          ? (hasSaved ? Boolean(saved[key]) : Boolean(DEFAULT_COLLAPSED[key]))
          : false;
        sec.classList.toggle('is-mobile-collapsed', collapsed);
        if (toggle) {
          toggle.setAttribute('aria-expanded', String(!collapsed));
          toggle.tabIndex = isMobile ? 0 : -1;
        }
      });
    };

    sections.forEach((sec) => {
      const key = sec.dataset.mobileCollapse;
      const toggle = sec.querySelector(`[data-mobile-toggle="${key}"]`);
      if (!toggle) return;
      toggle.addEventListener('click', () => {
        if (!mobileMq || !mobileMq.matches) return;
        const nextCollapsed = !sec.classList.contains('is-mobile-collapsed');
        sec.classList.toggle('is-mobile-collapsed', nextCollapsed);
        toggle.setAttribute('aria-expanded', String(!nextCollapsed));
        saved[key] = nextCollapsed;
        saveMobileSectionState(saved);
        updateMobileCardSummaries();
      });
    });

    if (mobileMq) {
      if (typeof mobileMq.addEventListener === 'function') mobileMq.addEventListener('change', applyStates);
      else if (typeof mobileMq.addListener === 'function') mobileMq.addListener(applyStates);
    }

    const origRender = render;
    render = function () {
      origRender.apply(this, arguments);
      updateMobileCardSummaries();
    };
    applyStates();
  }

  applyHashToState(window.location.hash);
  wireEvents();
  render();
  loadBuildPresets();
  initMobileCollapsibleSections();
  initDevicePreview();
})();
