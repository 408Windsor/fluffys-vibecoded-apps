import { DEFAULT_FITTING_PARAMS } from './cad/fittingMath.js';
import { DEFAULT_AN_CAP_PARAMS } from './cad/anCapMath.js';
import { DEFAULT_INVERTED_FLARE_AN_PARAMS, INVERTED_FLARE_AN_PRESETS, getRecommendedAnThreadLengthMm } from './cad/invertedFlareAnMath.js';
import { DEFAULT_AN_SWIVEL_PARAMS } from './cad/anSwivelHoseEnd.js';
import { DEFAULT_AN_CROSS_PARAMS, DEFAULT_AN_TEE_PARAMS } from './cad/anTeeCross.js';
import { DEFAULT_AN_DIST_BLOCK_PARAMS } from './cad/anDistributionBlock.js';
import { DEFAULT_EDGE_FINISH_PARAMS } from './cad/edgeFinish.js';
import { DEFAULT_SHADING_OPTIONS } from './cad/meshModifier.js';
import { extractSelectableEdgesForPart } from './cad/selectableEdges.js';
import { analyzeMeasureSession } from './cad/measureMath.js';
import { parseAndValidatePartJson, serializePartToJson } from './cad/partSerializer.js';
import { PART_GENERATORS, getPartGenerator } from './cad/partRegistry.js';
import {
  EXPORT_FORMATS,
  getExportFileNames,
  runO3dvExport
} from './cad/o3dvExport.js';
import { downloadBytesAsFile } from './cad/fileDownload.js';
import {
  AN_FLARE_SIZES,
  HOSE_BARB_SIZES,
  INCH_THREADS,
  INVERTED_FLARE_SIZES,
  METRIC_THREADS
} from './cad/standards.js';
import { evaluateLiveNumericInput } from './cad/smartInputLogic.js';
import { createCadViewport } from './viewport.js';
import {
  esc,
  inToMm,
  renderAnCapInspector,
  renderAnDistBlockInspector,
  renderAnSwivelInspector,
  renderAnTeeCrossInspector,
  renderBarbInspector,
  renderDataTablesHtml,
  renderInvAnInspector,
  renderMeasureReadoutHtml
} from './panels.js';

const FINISH_OPTIONS = [
  { id: 'brass', label: 'Machined Brass', swatch: '#d4a94f' },
  { id: 'stainless', label: '316 Stainless', swatch: '#cbd2d9' },
  { id: 'anodized', label: 'Anodized Slate', swatch: '#3b495e' },
  { id: 'nylon', label: 'Nylon Print', swatch: '#e6e4de' }
];

const clone = (obj) => JSON.parse(JSON.stringify(obj));

const state = {
  activePartId: 'thread_barb_adapter',
  activeTab: 'studio',
  barbParams: clone(DEFAULT_FITTING_PARAMS),
  anCapParams: clone(DEFAULT_AN_CAP_PARAMS),
  invAnParams: clone(DEFAULT_INVERTED_FLARE_AN_PARAMS),
  anSwivelParams: clone(DEFAULT_AN_SWIVEL_PARAMS),
  anTeeParams: clone(DEFAULT_AN_TEE_PARAMS),
  anCrossParams: clone(DEFAULT_AN_CROSS_PARAMS),
  anDistBlockParams: clone(DEFAULT_AN_DIST_BLOCK_PARAMS),
  cutaway: false,
  wireframe: false,
  shading: { ...DEFAULT_SHADING_OPTIONS },
  dockCollapsed: typeof window !== 'undefined' && window.innerWidth <= 900,
  dockTab: 'material',
  isFullscreen: false,
  activeRangeDrag: false,
  measureActive: false,
  measurePicks: [],
  measureHover: null,
  edgePickActive: false,
  hideSelectedEdges: true,
  hoveredEdgeId: null,
  collapsedGroups: new Set(),
  dictTab: 'inch',
  dictSeries: 'ALL',
  tablesFilter: '',
  noticeTimer: null,
  lastGeomKey: '',
  lastPartId: '',
  lastBuildWasFast: false,
  exportFormatId: 'stl_bin',
  exportUpAxis: 'z',
  exportScaleUnit: 'mm',
  exportSurfaceNormals: 'smooth',
  exportBodyFilter: 'all'
};

const el = {
  tabStudioBtn: document.getElementById('tabStudioBtn'),
  tabTablesBtn: document.getElementById('tabTablesBtn'),
  studioView: document.getElementById('studioView'),
  tablesView: document.getElementById('tablesView'),
  partSelect: document.getElementById('partSelect'),
  inspectorBody: document.getElementById('inspectorBody'),
  viewportCanvas: document.getElementById('viewportCanvas'),
  viewportGizmo: document.getElementById('viewportGizmo'),
  gizmoTooltip: document.getElementById('gizmoTooltip'),
  hudPartTitle: document.getElementById('hudPartTitle'),
  hudTelemetry: document.getElementById('hudTelemetry'),
  activeModeBar: document.getElementById('activeModeBar'),
  measureReadout: document.getElementById('measureReadout'),
  contextLostBanner: document.getElementById('contextLostBanner'),
  viewportWrap: document.querySelector('.pps-viewport-wrap'),
  fullscreenBtn: document.getElementById('fullscreenBtn'),
  studioDock: document.getElementById('studioDock'),
  dockCollapseBtn: document.getElementById('dockCollapseBtn'),
  dockCollapseLabel: document.getElementById('dockCollapseLabel'),
  cutawayBtn: document.getElementById('cutawayBtn'),
  wireframeBtn: document.getElementById('wireframeBtn'),
  measureBtn: document.getElementById('measureBtn'),
  edgePickBtn: document.getElementById('edgePickBtn'),
  finishSwatches: document.getElementById('finishSwatches'),
  edgeSplitBtn: document.getElementById('edgeSplitBtn'),
  splitAngleRange: document.getElementById('splitAngleRange'),
  splitAngleInput: document.getElementById('splitAngleInput'),
  resetSplitBtn: document.getElementById('resetSplitBtn'),
  importJsonInput: document.getElementById('importJsonInput'),
  importJsonBtn: document.getElementById('importJsonBtn'),
  exportJsonBtn: document.getElementById('exportJsonBtn'),
  exportBtn: document.getElementById('exportBtn'),
  exportModal: document.getElementById('exportModal'),
  exportModalClose: document.getElementById('exportModalClose'),
  exportFormatSelect: document.getElementById('exportFormatSelect'),
  exportFormatDesc: document.getElementById('exportFormatDesc'),
  exportNormalsDesc: document.getElementById('exportNormalsDesc'),
  exportBodySelectWrap: document.getElementById('exportBodySelectWrap'),
  exportBodySelect: document.getElementById('exportBodySelect'),
  exportCutawayNote: document.getElementById('exportCutawayNote'),
  exportFilePreview: document.getElementById('exportFilePreview'),
  exportGeomStats: document.getElementById('exportGeomStats'),
  exportCancelBtn: document.getElementById('exportCancelBtn'),
  exportConfirmBtn: document.getElementById('exportConfirmBtn'),
  noticeBanner: document.getElementById('noticeBanner'),
  noticeText: document.getElementById('noticeText'),
  noticeCloseBtn: document.getElementById('noticeCloseBtn'),
  devicePreviewWrap: document.getElementById('devicePreviewWrap'),
  devicePreviewSelect: document.getElementById('devicePreviewSelect'),
  devicePreviewOverlay: document.getElementById('devicePreviewOverlay'),
  devicePreviewOverlaySelect: document.getElementById('devicePreviewOverlaySelect'),
  devicePreviewDims: document.getElementById('devicePreviewDims'),
  devicePreviewRotateBtn: document.getElementById('devicePreviewRotateBtn'),
  devicePreviewCloseBtn: document.getElementById('devicePreviewCloseBtn'),
  devicePreviewStage: document.getElementById('devicePreviewStage'),
  devicePreviewFrameBox: document.getElementById('devicePreviewFrameBox'),
  devicePreviewFrame: document.getElementById('devicePreviewFrame')
};

function getTheme() {
  return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
}

function getActiveParams() {
  switch (state.activePartId) {
    case 'an_flare_cap': return state.anCapParams;
    case 'inverted_flare_an_adapter': return state.invAnParams;
    case 'an_swivel_hose_end': return state.anSwivelParams;
    case 'an_tee_fitting': return state.anTeeParams;
    case 'an_cross_fitting': return state.anCrossParams;
    case 'an_distribution_block': return state.anDistBlockParams;
    default: return state.barbParams;
  }
}

function getComputed() {
  const gen = getPartGenerator(state.activePartId);
  const params = getActiveParams();
  const dims = gen.compute(params);
  const summary = gen.summarize(dims, params.displayUnit);
  const selectableEdges = extractSelectableEdgesForPart(state.activePartId, dims);
  return { gen, params, dims, summary, selectableEdges };
}

function showNotice(type, message) {
  window.clearTimeout(state.noticeTimer);
  el.noticeBanner.className = `pps-notice is-${type}`;
  el.noticeText.textContent = message;
  if (type === 'success') {
    state.noticeTimer = window.setTimeout(() => {
      el.noticeBanner.classList.add('is-hidden');
    }, 4000);
  }
}

let viewport = null;
let lastFinishHtml = '';
let pendingRebuildRaf = 0;
let pendingRebuildFast = false;
let pendingShadingRaf = 0;
let pendingShadingFast = false;
let fullRebuildCommitTimer = 0;

function scheduleFullRebuildCommit() {
  clearTimeout(fullRebuildCommitTimer);
  fullRebuildCommitTimer = setTimeout(() => {
    fullRebuildCommitTimer = 0;
    if (state.lastBuildWasFast) {
      syncAll({ skipInspectorFocus: true, deferRebuild: false, fastRebuild: false });
    }
  }, 160);
}

function scheduleViewportRebuild(fast) {
  // If a full rebuild is already queued, keep it full unless overridden explicitly
  pendingRebuildFast = pendingRebuildRaf ? (pendingRebuildFast && fast) : fast;
  if (pendingRebuildRaf) return;
  pendingRebuildRaf = requestAnimationFrame(() => {
    const useFast = pendingRebuildFast;
    pendingRebuildRaf = 0;
    pendingRebuildFast = false;
    if (viewport) viewport.rebuildModel({ fast: useFast });
  });
}

function scheduleShadingUpdate(fast) {
  pendingShadingFast = pendingShadingRaf ? (pendingShadingFast && fast) : fast;
  if (pendingShadingRaf) return;
  pendingShadingRaf = requestAnimationFrame(() => {
    const useFast = pendingShadingFast;
    pendingShadingRaf = 0;
    pendingShadingFast = false;
    if (viewport) viewport.reapplyShading({ fast: useFast });
  });
}

function renderPartSelect() {
  const categories = new Map();
  for (const g of PART_GENERATORS) {
    if (!categories.has(g.categoryLabel)) categories.set(g.categoryLabel, []);
    categories.get(g.categoryLabel).push(g);
  }
  const html = Array.from(categories.entries())
    .map(
      ([cat, items]) =>
        `<optgroup label="${esc(cat)}">${items
          .map((g) => `<option value="${esc(g.id)}">${esc(g.name)}</option>`)
          .join('')}</optgroup>`
    )
    .join('');
  if (el.partSelect.innerHTML !== html) el.partSelect.innerHTML = html;
  if (el.partSelect.value !== state.activePartId) el.partSelect.value = state.activePartId;
}

function syncRangeFill(rangeEl) {
  if (!rangeEl) return;
  const min = parseFloat(rangeEl.min || '0');
  const max = parseFloat(rangeEl.max || '100');
  const val = parseFloat(rangeEl.value || '0');
  const pct = max > min ? Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100)) : 0;
  rangeEl.style.setProperty('--pct', `${pct.toFixed(2)}%`);
}

function updateDockTabsUI() {
  el.studioDock.querySelectorAll('[data-dock-tab]').forEach((btn) => {
    const active = btn.dataset.dockTab === state.dockTab;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
  });
  el.studioDock.querySelectorAll('[data-dock-panel]').forEach((panel) => {
    panel.classList.toggle('is-hidden', panel.dataset.dockPanel !== state.dockTab);
  });
}

function renderHudAndDock(computed) {
  const { gen, params, summary } = computed;
  el.hudPartTitle.textContent = summary.partTitle;
  el.hudTelemetry.innerHTML = summary.telemetry
    .map((t) => `<span class="pps-tel-pill"><span>${esc(t.label)}</span><strong>${esc(t.value)}</strong></span>`)
    .join('');

  el.cutawayBtn.classList.toggle('is-active', state.cutaway);
  el.wireframeBtn.classList.toggle('is-active', state.wireframe);
  el.measureBtn.classList.toggle('is-active', state.measureActive);
  el.edgePickBtn.classList.toggle('is-active', state.edgePickActive);

  el.studioDock.classList.toggle('is-collapsed', state.dockCollapsed);
  el.dockCollapseBtn.setAttribute('aria-expanded', state.dockCollapsed ? 'false' : 'true');
  el.dockCollapseLabel.textContent = state.dockCollapsed ? 'Show Controls' : 'Hide Controls';
  updateDockTabsUI();

  const finishHtml = FINISH_OPTIONS.map(
    (f) =>
      `<button type="button" class="pps-swatch-btn ${params.materialFinish === f.id ? 'is-active' : ''}" data-finish="${f.id}">
        <span class="pps-swatch-dot" style="background:${f.swatch};"></span>
        <span>${esc(f.label)}</span>
      </button>`
  ).join('');
  if (finishHtml !== lastFinishHtml) {
    lastFinishHtml = finishHtml;
    el.finishSwatches.innerHTML = finishHtml;
  }

  el.edgeSplitBtn.classList.toggle('is-active', state.shading.edgeSplit);
  el.splitAngleRange.value = String(state.shading.splitAngleDeg);
  el.splitAngleInput.value = String(state.shading.splitAngleDeg);
  syncRangeFill(el.splitAngleRange);
  el.splitAngleRange.disabled = !state.shading.edgeSplit;
  el.splitAngleInput.disabled = !state.shading.edgeSplit;

  if (state.measureActive) {
    el.activeModeBar.classList.remove('is-hidden');
    el.activeModeBar.innerHTML = `<span>Measure · Click part (${state.measurePicks.length}/3)</span><button type="button" class="pps-link-btn" data-mode-exit="measure">Exit</button>`;
  } else if (state.edgePickActive) {
    const hovered = computed.selectableEdges.find((e) => e.id === state.hoveredEdgeId);
    el.activeModeBar.classList.remove('is-hidden');
    el.activeModeBar.innerHTML = `<span>${hovered ? esc(hovered.label) : 'Pick Edges · Click edge tubes'}</span><button type="button" class="pps-link-btn" data-mode-exit="edge">Done</button>`;
  } else {
    el.activeModeBar.classList.add('is-hidden');
  }

  if (state.measureActive || state.measurePicks.length > 0) {
    const analysis = analyzeMeasureSession(state.measurePicks);
    el.measureReadout.classList.remove('is-hidden');
    el.measureReadout.innerHTML = renderMeasureReadoutHtml(state.measurePicks, analysis, params.displayUnit);
  } else {
    el.measureReadout.classList.add('is-hidden');
  }
}

function renderInspector(computed, skipIfFocused) {
  if (skipIfFocused) {
    // Always protect active slider drags — iOS Safari does not always focus <input type="range">
    if (state.activeRangeDrag) return;
    const active = document.activeElement;
    if (active && el.inspectorBody.contains(active) && active.tagName === 'INPUT' && (active.type === 'number' || active.type === 'range')) {
      return;
    }
  }
  const { params, dims, selectableEdges } = computed;
  switch (state.activePartId) {
    case 'an_flare_cap':
      el.inspectorBody.innerHTML = renderAnCapInspector(params, dims, selectableEdges, state.edgePickActive, state.hideSelectedEdges, state.collapsedGroups);
      break;
    case 'inverted_flare_an_adapter':
      el.inspectorBody.innerHTML = renderInvAnInspector(params, dims, selectableEdges, state.edgePickActive, state.hideSelectedEdges, state.collapsedGroups);
      break;
    case 'an_swivel_hose_end':
      el.inspectorBody.innerHTML = renderAnSwivelInspector(params, dims, state.collapsedGroups);
      break;
    case 'an_tee_fitting':
      el.inspectorBody.innerHTML = renderAnTeeCrossInspector(params, dims, false, state.collapsedGroups);
      break;
    case 'an_cross_fitting':
      el.inspectorBody.innerHTML = renderAnTeeCrossInspector(params, dims, true, state.collapsedGroups);
      break;
    case 'an_distribution_block':
      el.inspectorBody.innerHTML = renderAnDistBlockInspector(params, dims, state.collapsedGroups);
      break;
    default:
      el.inspectorBody.innerHTML = renderBarbInspector(params, dims, selectableEdges, state.edgePickActive, state.hideSelectedEdges, state.collapsedGroups);
  }
}

function renderTables() {
  const active = document.activeElement;
  const keepSearch = active && active.id === 'tablesSearchInput';
  const caret = keepSearch ? active.selectionStart : null;
  el.tablesView.innerHTML = renderDataTablesHtml({
    activeDict: state.dictTab,
    seriesFilter: state.dictSeries,
    filterText: state.tablesFilter,
    unit: getActiveParams().displayUnit
  });
  if (keepSearch) {
    const next = document.getElementById('tablesSearchInput');
    if (next) {
      next.focus();
      if (caret !== null) next.setSelectionRange(caret, caret);
    }
  }
}

function syncAll(opts = {}) {
  const isStudio = state.activeTab === 'studio';
  el.tabStudioBtn.classList.toggle('is-active', isStudio);
  el.tabTablesBtn.classList.toggle('is-active', !isStudio);
  el.studioView.classList.toggle('is-hidden', !isStudio);
  el.tablesView.classList.toggle('is-hidden', isStudio);

  const computed = getComputed();
  renderPartSelect();
  renderHudAndDock(computed);
  renderInspector(computed, Boolean(opts.skipInspectorFocus));
  if (!isStudio) renderTables();

  const geomKey = JSON.stringify({
    id: state.activePartId,
    dims: computed.dims,
    cutaway: state.cutaway,
    wireframe: state.wireframe,
    finish: computed.params.materialFinish
  });

  const isFast = Boolean(opts.fastRebuild);
  const needsUpgradeFromFast = !isFast && state.lastBuildWasFast;
  if (viewport && (opts.forceRebuild || geomKey !== state.lastGeomKey || state.activePartId !== state.lastPartId || needsUpgradeFromFast)) {
    state.lastGeomKey = geomKey;
    state.lastPartId = state.activePartId;
    state.lastBuildWasFast = isFast;
    if (opts.deferRebuild) {
      scheduleViewportRebuild(isFast);
    } else {
      if (pendingRebuildRaf) {
        cancelAnimationFrame(pendingRebuildRaf);
        pendingRebuildRaf = 0;
        pendingRebuildFast = false;
      }
      viewport.rebuildModel({ fast: isFast });
    }
    if (isFast) {
      scheduleFullRebuildCommit();
    } else if (fullRebuildCommitTimer) {
      clearTimeout(fullRebuildCommitTimer);
      fullRebuildCommitTimer = 0;
    }
  }
}

function getActiveDefaults() {
  switch (state.activePartId) {
    case 'an_flare_cap': return DEFAULT_AN_CAP_PARAMS;
    case 'inverted_flare_an_adapter': return DEFAULT_INVERTED_FLARE_AN_PARAMS;
    case 'an_swivel_hose_end': return DEFAULT_AN_SWIVEL_PARAMS;
    case 'an_tee_fitting': return DEFAULT_AN_TEE_PARAMS;
    case 'an_cross_fitting': return DEFAULT_AN_CROSS_PARAMS;
    case 'an_distribution_block': return DEFAULT_AN_DIST_BLOCK_PARAMS;
    default: return DEFAULT_FITTING_PARAMS;
  }
}

function updateResetButtonState(key, currentVal, isNull = false) {
  const btn = el.inspectorBody.querySelector(`button[data-reset-default="${key}"]`);
  if (!btn) return;
  let defVal;
  if (key === 'ef-size') defVal = DEFAULT_EDGE_FINISH_PARAMS.sizeMm;
  else if (key === 'ef-segments') defVal = DEFAULT_EDGE_FINISH_PARAMS.segments;
  else defVal = getActiveDefaults()[key];
  if (defVal === null) btn.disabled = Boolean(isNull);
  else if (defVal === undefined) btn.disabled = false;
  else btn.disabled = !isNull && Math.abs(Number(currentVal) - Number(defVal)) < 1e-4;
}

function updateEdgeFinish(updater) {
  const params = getActiveParams();
  params.edgeFinish = updater({ ...DEFAULT_EDGE_FINISH_PARAMS, ...(params.edgeFinish || {}) });
}

function applyParamPatch(key, val) {
  const params = getActiveParams();
  params[key] = val;

  if (state.activePartId === 'thread_barb_adapter') {
    if (key === 'inchThreadId' && val !== 'CUSTOM') {
      const spec = INCH_THREADS.find((t) => t.id === val);
      if (spec) params.tpi = spec.defaultTpi;
    } else if (key === 'metricThreadId' && val !== 'CUSTOM') {
      const spec = METRIC_THREADS.find((t) => t.id === val);
      if (spec) params.metricPitchMm = params.metricPitchType === 'coarse' ? spec.coarsePitchMm : (spec.finePitchesMm[0] ?? spec.coarsePitchMm);
    } else if (key === 'metricPitchType' && params.metricThreadId !== 'CUSTOM') {
      const spec = METRIC_THREADS.find((t) => t.id === params.metricThreadId);
      if (spec) params.metricPitchMm = val === 'coarse' ? spec.coarsePitchMm : (spec.finePitchesMm[0] ?? spec.coarsePitchMm);
    } else if (key === 'barbSystem') {
      const first = HOSE_BARB_SIZES.find((b) => b.system === val);
      if (first) {
        params.barbPresetId = first.id;
        params.barbRibCount = first.recommendedRibCount;
        params.barbOversizeMm = first.recommendedOversizeMm;
        params.barbSectionLengthMm = first.recommendedBarbLengthMm;
        params.barbNeckLengthMm = first.recommendedNeckLengthMm;
      }
    } else if (key === 'barbPresetId' && val !== 'CUSTOM') {
      const spec = HOSE_BARB_SIZES.find((b) => b.id === val);
      if (spec) {
        params.barbRibCount = spec.recommendedRibCount;
        params.barbOversizeMm = spec.recommendedOversizeMm;
        params.barbSectionLengthMm = spec.recommendedBarbLengthMm;
        params.barbNeckLengthMm = spec.recommendedNeckLengthMm;
      }
    }
  } else if (state.activePartId === 'inverted_flare_an_adapter') {
    if (key === 'anSizeId' && val !== 'CUSTOM') {
      params.anThreadLengthMm = getRecommendedAnThreadLengthMm(val);
    }
  }
}

function handleInspectorFieldEvent(ev, isCommit) {
  const t = ev.target;
  if (!(t instanceof HTMLInputElement || t instanceof HTMLSelectElement)) return;

  if (t.dataset.action === 'inv-preset' && t.value) {
    const preset = INVERTED_FLARE_AN_PRESETS.find((p) => p.id === t.value);
    if (preset) {
      state.invAnParams.invFlareSizeId = preset.invFlareSizeId;
      state.invAnParams.anSizeId = preset.anSizeId;
      state.invAnParams.anThreadLengthMm = getRecommendedAnThreadLengthMm(preset.anSizeId);
      syncAll();
    }
    return;
  }

  if (t.dataset.efScope) {
    updateEdgeFinish((ef) => ({ ...ef, scope: t.value }));
    syncAll();
    return;
  }
  if (t.dataset.efSize) {
    const unit = getActiveParams().displayUnit;
    const res = evaluateLiveNumericInput(t.value, { min: 0.001, max: 3.0 });
    if (res.shouldUpdate) {
      const mm = unit === 'in' ? inToMm(res.value) : res.value;
      const clamped = Math.max(0.05, Math.min(3.0, mm));
      updateEdgeFinish((ef) => ({ ...ef, sizeMm: clamped }));
      const rangeEl = el.inspectorBody.querySelector('input[data-ef-size-range]');
      if (rangeEl) { rangeEl.value = String(clamped); syncRangeFill(rangeEl); }
      updateResetButtonState('ef-size', clamped, false);
      syncAll({ skipInspectorFocus: !isCommit, deferRebuild: !isCommit, fastRebuild: !isCommit });
    }
    return;
  }
  if (t.dataset.efSizeRange) {
    const mm = parseFloat(t.value);
    syncRangeFill(t);
    updateEdgeFinish((ef) => ({ ...ef, sizeMm: mm }));
    const numEl = el.inspectorBody.querySelector('input[data-ef-size]');
    if (numEl) {
      const u = getActiveParams().displayUnit;
      numEl.value = u === 'in' ? (mm / 25.4).toFixed(4).replace(/(\.\d*?[1-9])0+$/, '$1').replace(/\.0+$/, '') : mm.toFixed(2).replace(/(\.\d*?[1-9])0+$/, '$1').replace(/\.0+$/, '');
    }
    updateResetButtonState('ef-size', mm, false);
    syncAll({ skipInspectorFocus: !isCommit, deferRebuild: !isCommit, fastRebuild: !isCommit });
    return;
  }
  if (t.dataset.efSegments || t.dataset.efSegmentsRange) {
    const v = parseInt(t.value, 10);
    if (Number.isFinite(v) && v >= 2 && v <= 24) {
      updateEdgeFinish((ef) => ({ ...ef, segments: v }));
      if (t.dataset.efSegmentsRange) {
        syncRangeFill(t);
        const numEl = el.inspectorBody.querySelector('input[data-ef-segments]');
        if (numEl) numEl.value = String(v);
      } else {
        const rangeEl = el.inspectorBody.querySelector('input[data-ef-segments-range]');
        if (rangeEl) { rangeEl.value = String(v); syncRangeFill(rangeEl); }
      }
      updateResetButtonState('ef-segments', v, false);
      syncAll({ skipInspectorFocus: !isCommit, deferRebuild: !isCommit, fastRebuild: !isCommit });
    }
    return;
  }

  const key = t.dataset.param;
  if (!key) return;
  const kind = t.dataset.kind;

  if (kind === 'bool') {
    applyParamPatch(key, t.checked);
    syncAll();
  } else if (kind === 'string') {
    applyParamPatch(key, t.value);
    syncAll();
  } else if (kind === 'raw-mm' || kind === 'raw-num') {
    const num = parseFloat(t.value);
    syncRangeFill(t);
    if (!Number.isNaN(num)) {
      applyParamPatch(key, num);
      // Keep sibling number input synced live without losing slider drag
      const numEl = el.inspectorBody.querySelector(`input[type="number"][data-param="${key}"]`);
      if (numEl) {
        const u = getActiveParams().displayUnit;
        const disp = kind === 'raw-mm' && u === 'in' ? (num / 25.4).toFixed(4).replace(/(\.\d*?[1-9])0+$/, '$1').replace(/\.0+$/, '') : String(num);
        numEl.value = disp;
      }
      updateResetButtonState(key, num, false);
      syncAll({ skipInspectorFocus: true, deferRebuild: !isCommit, fastRebuild: !isCommit });
    }
  } else if (kind === 'length') {
    const unit = getActiveParams().displayUnit;
    const minMm = parseFloat(t.dataset.min || '0');
    const maxMm = parseFloat(t.dataset.max || '200');
    if (t.value.trim() === '' && isCommit) {
      syncAll();
      return;
    }
    const res = evaluateLiveNumericInput(t.value, {
      min: unit === 'in' ? -10 : -50,
      max: unit === 'in' ? 50 : 500
    });
    if (res.shouldUpdate) {
      const mm = unit === 'in' ? inToMm(res.value) : res.value;
      const clamped = Math.max(minMm, Math.min(maxMm, mm));
      if (isCommit || (mm >= minMm && mm <= maxMm)) {
        applyParamPatch(key, clamped);
        const rangeEl = el.inspectorBody.querySelector(`input[type="range"][data-param="${key}"]`);
        if (rangeEl) { rangeEl.value = String(clamped); syncRangeFill(rangeEl); }
        updateResetButtonState(key, clamped, false);
        syncAll({ skipInspectorFocus: !isCommit, deferRebuild: !isCommit, fastRebuild: !isCommit });
      }
    }
  } else if (kind === 'number') {
    const min = parseFloat(t.dataset.min || '0');
    const max = parseFloat(t.dataset.max || '1000');
    const res = evaluateLiveNumericInput(t.value, { min, max });
    if (res.shouldUpdate) {
      applyParamPatch(key, res.value);
      const rangeEl = el.inspectorBody.querySelector(`input[type="range"][data-param="${key}"]`);
      if (rangeEl) { rangeEl.value = String(res.value); syncRangeFill(rangeEl); }
      updateResetButtonState(key, res.value, false);
      syncAll({ skipInspectorFocus: !isCommit, deferRebuild: !isCommit, fastRebuild: !isCommit });
    } else if (isCommit) {
      syncAll();
    }
  }
}

// Mount Three.js viewport + Blender-style orientation gizmo
viewport = createCadViewport(el.viewportCanvas, {
  gizmoCanvas: el.viewportGizmo,
  gizmoTooltip: el.gizmoTooltip,
  getTheme,
  getActivePartId: () => state.activePartId,
  getSummary: () => getComputed().summary,
  getCameraPresets: () => getComputed().gen.cameraPresets,
  getShadingOptions: () => state.shading,
  buildActive3D: (isSoftwareGl, buildOpts = {}) => {
    const { gen, params, dims } = getComputed();
    return gen.build3D(
      dims,
      { cutaway: state.cutaway, wireframe: state.wireframe, finish: params.materialFinish, fast: Boolean(buildOpts.fast) },
      isSoftwareGl
    );
  },
  getMeasureState: () => ({
    active: state.measureActive,
    picks: state.measurePicks,
    hoverPick: state.measureHover,
    analysis: analyzeMeasureSession(state.measurePicks)
  }),
  getEdgeState: () => ({
    selectableEdges: getComputed().selectableEdges,
    selectedEdgeIds: getActiveParams().edgeFinish?.manualEdgeIds ?? [],
    hoveredEdgeId: state.hoveredEdgeId,
    edgePickActive: state.edgePickActive,
    hideSelectedEdges: state.hideSelectedEdges
  }),
  onMeasureHover: (hit) => {
    state.measureHover = hit;
    viewport.rebuildMeasureOverlay();
  },
  onMeasurePick: (hit) => {
    if (state.measurePicks.length >= 3) state.measurePicks = [hit];
    else state.measurePicks = [...state.measurePicks, hit];
    renderHudAndDock(getComputed());
    viewport.rebuildMeasureOverlay();
  },
  onEdgeHover: (edgeId) => {
    state.hoveredEdgeId = edgeId;
    renderHudAndDock(getComputed());
    viewport.rebuildEdgeOverlay();
  },
  onEdgeToggle: (edgeId) => {
    updateEdgeFinish((ef) => {
      const ids = ef.manualEdgeIds ?? [];
      const nextIds = ids.includes(edgeId) ? ids.filter((x) => x !== edgeId) : [...ids, edgeId];
      return { ...ef, mode: ef.mode === 'none' ? 'chamfer' : ef.mode, scope: 'manual', manualEdgeIds: nextIds };
    });
    syncAll();
  },
  onContextLost: (lost) => {
    el.contextLostBanner.classList.toggle('is-hidden', !lost);
  }
});

// Events
el.tabStudioBtn.addEventListener('click', () => { state.activeTab = 'studio'; syncAll(); });
el.tabTablesBtn.addEventListener('click', () => { state.activeTab = 'tables'; syncAll(); });

el.partSelect.addEventListener('change', (ev) => {
  const nextId = ev.target.value;
  if (nextId === state.activePartId) return;
  state.activePartId = nextId;
  state.measurePicks = [];
  state.measureHover = null;
  state.hoveredEdgeId = null;
  state.edgePickActive = false;
  syncAll({ forceRebuild: true });
});

el.inspectorBody.addEventListener('click', (ev) => {
  const toggleBtn = ev.target.closest('[data-toggle-group]');
  if (toggleBtn) {
    const gid = toggleBtn.dataset.toggleGroup;
    if (state.collapsedGroups.has(gid)) state.collapsedGroups.delete(gid);
    else state.collapsedGroups.add(gid);
    const card = toggleBtn.closest('.pps-group');
    if (card) {
      const isCol = state.collapsedGroups.has(gid);
      card.classList.toggle('is-collapsed', isCol);
      toggleBtn.setAttribute('aria-expanded', isCol ? 'false' : 'true');
    }
    return;
  }

  const btn = ev.target.closest('button');
  if (!btn) return;

  if (btn.dataset.action === 'set-display-unit') {
    const nextUnit = btn.dataset.unit === 'mm' ? 'mm' : 'in';
    if (getActiveParams().displayUnit !== nextUnit) {
      getActiveParams().displayUnit = nextUnit;
      syncAll();
    }
    return;
  }
  if (btn.dataset.action === 'reset-part') {
    switch (state.activePartId) {
      case 'an_flare_cap': state.anCapParams = clone(DEFAULT_AN_CAP_PARAMS); break;
      case 'inverted_flare_an_adapter': state.invAnParams = clone(DEFAULT_INVERTED_FLARE_AN_PARAMS); break;
      case 'an_swivel_hose_end': state.anSwivelParams = clone(DEFAULT_AN_SWIVEL_PARAMS); break;
      case 'an_tee_fitting': state.anTeeParams = clone(DEFAULT_AN_TEE_PARAMS); break;
      case 'an_cross_fitting': state.anCrossParams = clone(DEFAULT_AN_CROSS_PARAMS); break;
      case 'an_distribution_block': state.anDistBlockParams = clone(DEFAULT_AN_DIST_BLOCK_PARAMS); break;
      default: state.barbParams = clone(DEFAULT_FITTING_PARAMS);
    }
    state.cutaway = false;
    state.wireframe = false;
    state.edgePickActive = false;
    state.hideSelectedEdges = true;
    syncAll({ forceRebuild: true });
  } else if (btn.dataset.action === 'toggle-edge-pick') {
    state.edgePickActive = !state.edgePickActive;
    if (state.edgePickActive) {
      state.measureActive = false;
      updateEdgeFinish((ef) => ({ ...ef, mode: ef.mode === 'none' ? 'chamfer' : ef.mode, scope: 'manual' }));
    }
    syncAll();
    viewport.rebuildEdgeOverlay();
  } else if (btn.dataset.action === 'toggle-hide-edges') {
    state.hideSelectedEdges = !state.hideSelectedEdges;
    syncAll();
    viewport.rebuildEdgeOverlay();
  } else if (btn.dataset.action === 'clear-edges') {
    updateEdgeFinish((ef) => ({ ...ef, scope: 'manual', manualEdgeIds: [] }));
    state.hideSelectedEdges = true;
    syncAll();
  } else if (btn.dataset.toggleEdge) {
    const id = btn.dataset.toggleEdge;
    updateEdgeFinish((ef) => {
      const cur = ef.manualEdgeIds ?? [];
      return { ...ef, mode: ef.mode === 'none' ? 'chamfer' : ef.mode, scope: 'manual', manualEdgeIds: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] };
    });
    syncAll();
  } else if (btn.dataset.resetDefault) {
    const rk = btn.dataset.resetDefault;
    if (rk === 'ef-size') {
      updateEdgeFinish((ef) => ({ ...ef, sizeMm: DEFAULT_EDGE_FINISH_PARAMS.sizeMm }));
    } else if (rk === 'ef-segments') {
      updateEdgeFinish((ef) => ({ ...ef, segments: DEFAULT_EDGE_FINISH_PARAMS.segments }));
    } else {
      const defaults = getActiveDefaults();
      if (Object.prototype.hasOwnProperty.call(defaults, rk)) {
        applyParamPatch(rk, clone(defaults[rk]));
      }
    }
    syncAll();
  } else if (btn.dataset.resetKey) {
    applyParamPatch(btn.dataset.resetKey, null);
    syncAll();
  } else if (btn.dataset.efMode) {
    updateEdgeFinish((ef) => ({ ...ef, mode: btn.dataset.efMode }));
    syncAll();
  } else if (btn.dataset.set) {
    applyParamPatch(btn.dataset.set, btn.dataset.val);
    syncAll();
  } else if (btn.dataset.setNum) {
    applyParamPatch(btn.dataset.setNum, parseFloat(btn.dataset.val));
    syncAll();
  }
});

el.inspectorBody.addEventListener('pointerdown', (ev) => {
  if (ev.target instanceof HTMLInputElement && ev.target.type === 'range') {
    state.activeRangeDrag = true;
  }
});
el.inspectorBody.addEventListener('touchstart', (ev) => {
  if (ev.target instanceof HTMLInputElement && ev.target.type === 'range') {
    state.activeRangeDrag = true;
  }
}, { passive: true });
el.inspectorBody.addEventListener('input', (ev) => {
  if (ev.target instanceof HTMLInputElement && ev.target.type === 'range') {
    state.activeRangeDrag = true;
  }
  handleInspectorFieldEvent(ev, false);
});
el.inspectorBody.addEventListener('change', (ev) => {
  if (ev.target instanceof HTMLInputElement && ev.target.type === 'range') {
    state.activeRangeDrag = false;
  }
  handleInspectorFieldEvent(ev, true);
});
el.inspectorBody.addEventListener('pointerup', (ev) => {
  if (ev.target instanceof HTMLInputElement && ev.target.type === 'range') {
    state.activeRangeDrag = false;
    handleInspectorFieldEvent(ev, true);
  }
});
el.inspectorBody.addEventListener('touchend', (ev) => {
  if (ev.target instanceof HTMLInputElement && ev.target.type === 'range') {
    state.activeRangeDrag = false;
    handleInspectorFieldEvent(ev, true);
  }
});
el.inspectorBody.addEventListener('pointercancel', () => {
  state.activeRangeDrag = false;
  if (state.lastBuildWasFast) syncAll({ skipInspectorFocus: true, deferRebuild: false, fastRebuild: false });
});
el.inspectorBody.addEventListener('touchcancel', () => {
  state.activeRangeDrag = false;
  if (state.lastBuildWasFast) syncAll({ skipInspectorFocus: true, deferRebuild: false, fastRebuild: false });
});
function handleWindowRangeRelease() {
  if (!state.activeRangeDrag && !state.lastBuildWasFast) return;
  state.activeRangeDrag = false;
  if (state.lastBuildWasFast) {
    syncAll({ skipInspectorFocus: true, deferRebuild: false, fastRebuild: false });
  }
}
window.addEventListener('pointerup', handleWindowRangeRelease);
window.addEventListener('touchend', handleWindowRangeRelease);
window.addEventListener('pointercancel', handleWindowRangeRelease);
window.addEventListener('touchcancel', handleWindowRangeRelease);
el.inspectorBody.addEventListener('blur', (ev) => {
  if (ev.target instanceof HTMLInputElement && ev.target.type === 'number') handleInspectorFieldEvent(ev, true);
}, true);

el.cutawayBtn.addEventListener('click', () => { state.cutaway = !state.cutaway; syncAll(); });
el.wireframeBtn.addEventListener('click', () => { state.wireframe = !state.wireframe; syncAll(); });

el.measureBtn.addEventListener('click', () => {
  state.measureActive = !state.measureActive;
  if (state.measureActive) state.edgePickActive = false;
  else state.measureHover = null;
  renderHudAndDock(getComputed());
  viewport.rebuildEdgeOverlay();
  viewport.rebuildMeasureOverlay();
});

el.edgePickBtn.addEventListener('click', () => {
  state.edgePickActive = !state.edgePickActive;
  if (state.edgePickActive) {
    state.measureActive = false;
    state.measureHover = null;
    updateEdgeFinish((ef) => ({ ...ef, mode: ef.mode === 'none' ? 'chamfer' : ef.mode, scope: 'manual' }));
  }
  syncAll();
  viewport.rebuildEdgeOverlay();
  viewport.rebuildMeasureOverlay();
});

el.activeModeBar.addEventListener('click', (ev) => {
  const btn = ev.target.closest('[data-mode-exit]');
  if (!btn) return;
  if (btn.dataset.modeExit === 'measure') { state.measureActive = false; state.measureHover = null; }
  else state.edgePickActive = false;
  renderHudAndDock(getComputed());
  viewport.rebuildEdgeOverlay();
  viewport.rebuildMeasureOverlay();
});

el.measureReadout.addEventListener('click', (ev) => {
  const btn = ev.target.closest('[data-measure-act]');
  if (!btn) return;
  if (btn.dataset.measureAct === 'clear') state.measurePicks = [];
  else { state.measureActive = false; state.measureHover = null; state.measurePicks = []; }
  renderHudAndDock(getComputed());
  viewport.rebuildMeasureOverlay();
});

function setViewerFullscreen(enabled) {
  state.isFullscreen = Boolean(enabled);
  if (state.isFullscreen) window.scrollTo(0, 0);
  el.viewportWrap.classList.toggle('is-fullscreen', state.isFullscreen);
  document.body.classList.toggle('pps-is-fullscreen', state.isFullscreen);
  el.fullscreenBtn.setAttribute('aria-pressed', state.isFullscreen ? 'true' : 'false');
  el.fullscreenBtn.title = state.isFullscreen ? 'Exit fullscreen viewer' : 'Fullscreen viewer';
  if (state.isFullscreen && (window.innerWidth <= 900 || window.innerHeight <= 520)) {
    state.dockCollapsed = true;
    el.studioDock.classList.add('is-collapsed');
    el.dockCollapseBtn.setAttribute('aria-expanded', 'false');
    el.dockCollapseLabel.textContent = 'Show Controls';
  }
  const reframe = () => {
    viewport?.syncSize();
    viewport?.resetCamera();
  };
  requestAnimationFrame(() => requestAnimationFrame(reframe));
  window.setTimeout(reframe, 220);
}

el.fullscreenBtn.addEventListener('click', () => {
  setViewerFullscreen(!state.isFullscreen);
});

el.studioDock.addEventListener('click', (ev) => {
  const tabBtn = ev.target.closest('[data-dock-tab]');
  if (!tabBtn) return;
  state.dockTab = tabBtn.dataset.dockTab;
  updateDockTabsUI();
});

el.dockCollapseBtn.addEventListener('click', () => {
  state.dockCollapsed = !state.dockCollapsed;
  el.studioDock.classList.toggle('is-collapsed', state.dockCollapsed);
  el.dockCollapseBtn.setAttribute('aria-expanded', state.dockCollapsed ? 'false' : 'true');
  el.dockCollapseLabel.textContent = state.dockCollapsed ? 'Show Controls' : 'Hide Controls';
  updateDockTabsUI();
});

el.finishSwatches.addEventListener('click', (ev) => {
  const btn = ev.target.closest('[data-finish]');
  if (!btn) return;
  getActiveParams().materialFinish = btn.dataset.finish;
  syncAll();
});

el.edgeSplitBtn.addEventListener('click', () => {
  state.shading.edgeSplit = !state.shading.edgeSplit;
  renderHudAndDock(getComputed());
  viewport.reapplyShading();
});
el.splitAngleRange.addEventListener('input', (ev) => {
  const v = parseInt(ev.target.value, 10);
  state.shading.splitAngleDeg = v;
  el.splitAngleInput.value = String(v);
  syncRangeFill(el.splitAngleRange);
  scheduleShadingUpdate(false);
});
el.splitAngleRange.addEventListener('change', (ev) => {
  const v = parseInt(ev.target.value, 10);
  state.shading.splitAngleDeg = v;
  el.splitAngleInput.value = String(v);
  syncRangeFill(el.splitAngleRange);
  viewport.reapplyShading({ fast: false });
});
el.splitAngleInput.addEventListener('input', (ev) => {
  const v = parseInt(ev.target.value, 10);
  if (Number.isFinite(v) && v >= 0 && v <= 180) {
    state.shading.splitAngleDeg = v;
    el.splitAngleRange.value = String(v);
    syncRangeFill(el.splitAngleRange);
    scheduleShadingUpdate(false);
  }
});
el.resetSplitBtn.addEventListener('click', () => {
  state.shading.splitAngleDeg = 30;
  el.splitAngleRange.value = '30';
  el.splitAngleInput.value = '30';
  syncRangeFill(el.splitAngleRange);
  viewport.reapplyShading();
});

// Data Tables interactions
el.tablesView.addEventListener('input', (ev) => {
  if (ev.target.id === 'tablesSearchInput') {
    state.tablesFilter = ev.target.value;
    renderTables();
  }
});
el.tablesView.addEventListener('change', (ev) => {
  if (ev.target.id === 'tablesSeriesSelect') {
    state.dictSeries = ev.target.value;
    renderTables();
  }
});
el.tablesView.addEventListener('click', (ev) => {
  const tabBtn = ev.target.closest('[data-dict-tab]');
  if (tabBtn) {
    state.dictTab = tabBtn.dataset.dictTab;
    renderTables();
    return;
  }
  const dlBtn = ev.target.closest('[data-action="download-dict-json"]');
  if (dlBtn) {
    const payload = JSON.stringify({
      exportedAt: new Date().toISOString(),
      inchThreads: INCH_THREADS,
      metricThreads: METRIC_THREADS,
      hoseBarbs: HOSE_BARB_SIZES,
      anFlareSizes: AN_FLARE_SIZES,
      invertedFlareSizes: INVERTED_FLARE_SIZES
    }, null, 2);
    downloadBytesAsFile(payload, 'engineering_dictionaries.json', 'application/json');
    showNotice('success', 'Downloaded engineering_dictionaries.json');
    return;
  }
  const loadBtn = ev.target.closest('[data-load-kind]');
  if (loadBtn) {
    const kind = loadBtn.dataset.loadKind;
    const id = loadBtn.dataset.loadId;
    if (kind === 'inch') {
      state.activePartId = 'thread_barb_adapter';
      const spec = INCH_THREADS.find((t) => t.id === id);
      if (spec) { state.barbParams.threadSystem = 'inch'; state.barbParams.inchThreadId = id; state.barbParams.tpi = spec.defaultTpi; }
      showNotice('success', `Loaded ${spec ? spec.nominalLabel + ' ' + spec.series : id} into 3D Studio`);
    } else if (kind === 'metric') {
      state.activePartId = 'thread_barb_adapter';
      const spec = METRIC_THREADS.find((t) => t.id === id);
      if (spec) { state.barbParams.threadSystem = 'metric'; state.barbParams.metricThreadId = id; state.barbParams.metricPitchMm = spec.coarsePitchMm; }
      showNotice('success', `Loaded ${spec ? spec.designation : id} into 3D Studio`);
    } else if (kind === 'barb') {
      state.activePartId = 'thread_barb_adapter';
      const spec = HOSE_BARB_SIZES.find((b) => b.id === id);
      if (spec) {
        state.barbParams.barbSystem = spec.system;
        state.barbParams.barbPresetId = id;
        state.barbParams.barbRibCount = spec.recommendedRibCount;
        state.barbParams.barbOversizeMm = spec.recommendedOversizeMm;
        state.barbParams.barbSectionLengthMm = spec.recommendedBarbLengthMm;
        state.barbParams.barbNeckLengthMm = spec.recommendedNeckLengthMm;
      }
      showNotice('success', `Loaded ${spec ? spec.label : id} barb into 3D Studio`);
    } else if (kind === 'an') {
      state.activePartId = 'an_flare_cap';
      state.anCapParams.anSizeId = id;
      const spec = AN_FLARE_SIZES.find((s) => s.id === id);
      showNotice('success', `Loaded ${spec ? spec.dashLabel : id} cap into 3D Studio`);
    } else if (kind === 'inv') {
      state.activePartId = 'inverted_flare_an_adapter';
      state.invAnParams.invFlareSizeId = id;
      const spec = INVERTED_FLARE_SIZES.find((s) => s.id === id);
      showNotice('success', `Loaded ${spec ? spec.threadLabel : id} into 3D Studio`);
    }
    state.activeTab = 'studio';
    syncAll({ forceRebuild: true });
  }
});

// Online3DViewer Multi-Format Export Modal
function populateExportFormats() {
  el.exportFormatSelect.innerHTML = EXPORT_FORMATS.map(
    (f) => `<option value="${esc(f.id)}">${esc(f.label)} (.${esc(f.ext)})</option>`
  ).join('');
  el.exportFormatSelect.value = state.exportFormatId;
}

function getExportMeshStats(bodyFilter = 'all') {
  const activeGroup = viewport?.getActiveGroup();
  let meshes = 0;
  let triangles = 0;
  if (activeGroup && !state.cutaway) {
    activeGroup.traverse((obj) => {
      if (!obj.isMesh || obj.name === 'CutawayBoreHighlight') return;
      if (bodyFilter && bodyFilter !== 'all' && obj.userData?.bodyName !== bodyFilter) return;
      const g = obj.geometry;
      if (!g?.getAttribute('position')) return;
      meshes += 1;
      const idx = g.getIndex();
      triangles += Math.floor((idx ? idx.count : g.getAttribute('position').count) / 3);
    });
  }
  return { meshes, triangles };
}

function updateExportModalUI() {
  const meta = EXPORT_FORMATS.find((f) => f.id === state.exportFormatId) || EXPORT_FORMATS[0];
  const { gen, dims, summary } = getComputed();
  const isMultiBody = Boolean(gen.multiBody && Array.isArray(dims.bodies) && dims.bodies.length > 1);
  if (!isMultiBody) state.exportBodyFilter = 'all';

  if (el.exportBodySelectWrap && el.exportBodySelect) {
    el.exportBodySelectWrap.classList.toggle('is-hidden', !isMultiBody);
    if (isMultiBody) {
      const optsHtml = [
        `<option value="all">All Separate Bodies (${dims.bodies.length} parts)</option>`,
        ...dims.bodies.map((b) => `<option value="${esc(b.id)}">${esc(b.label)} only</option>`)
      ].join('');
      if (el.exportBodySelect.innerHTML !== optsHtml) el.exportBodySelect.innerHTML = optsHtml;
      el.exportBodySelect.value = state.exportBodyFilter;
    }
  }

  const effectiveSlug = isMultiBody && state.exportBodyFilter !== 'all'
    ? `${summary.exportSlug}_${state.exportBodyFilter}`
    : summary.exportSlug;

  el.exportFormatSelect.value = meta.id;
  el.exportFormatDesc.textContent = meta.desc;
  el.exportFilePreview.textContent = getExportFileNames(meta.id, effectiveSlug).join(', ');
  el.exportCutawayNote.classList.toggle('is-hidden', !(state.cutaway || state.wireframe));

  const stats = getExportMeshStats(isMultiBody ? state.exportBodyFilter : 'all');
  const bodyCountLabel = isMultiBody && state.exportBodyFilter === 'all'
    ? `${dims.bodies.length} separate bodies`
    : '1 body';
  el.exportGeomStats.textContent = stats.triangles > 0
    ? `${bodyCountLabel} · ${stats.triangles.toLocaleString()} tris`
    : 'Full solid will be generated on export';

  el.exportModal.querySelectorAll('[data-export-up]').forEach((b) => {
    b.classList.toggle('is-active', b.dataset.exportUp === state.exportUpAxis);
  });
  el.exportModal.querySelectorAll('[data-export-unit]').forEach((b) => {
    b.classList.toggle('is-active', b.dataset.exportUnit === state.exportScaleUnit);
  });
  el.exportModal.querySelectorAll('[data-export-normals]').forEach((b) => {
    b.classList.toggle('is-active', b.dataset.exportNormals === state.exportSurfaceNormals);
  });
  if (el.exportNormalsDesc) {
    el.exportNormalsDesc.textContent = state.exportSurfaceNormals === 'crisp'
      ? `Splits normals above ${state.shading.splitAngleDeg}° for sharper machined edges & chamfers.`
      : 'Continuous smooth normals across faces (recommended default).';
  }
}

function openExportModal() {
  populateExportFormats();
  updateExportModalUI();
  el.exportModal.classList.remove('is-hidden');
}

function closeExportModal() {
  el.exportModal.classList.add('is-hidden');
}

el.exportBtn.addEventListener('click', openExportModal);
el.exportModalClose.addEventListener('click', closeExportModal);
el.exportCancelBtn.addEventListener('click', closeExportModal);
el.exportModal.addEventListener('click', (ev) => {
  if (ev.target === el.exportModal) closeExportModal();
});
el.exportFormatSelect.addEventListener('change', (ev) => {
  state.exportFormatId = ev.target.value;
  updateExportModalUI();
});
if (el.exportBodySelect) {
  el.exportBodySelect.addEventListener('change', (ev) => {
    state.exportBodyFilter = ev.target.value;
    updateExportModalUI();
  });
}
el.exportModal.addEventListener('click', (ev) => {
  const upBtn = ev.target.closest('[data-export-up]');
  if (upBtn) {
    state.exportUpAxis = upBtn.dataset.exportUp;
    updateExportModalUI();
    return;
  }
  const unitBtn = ev.target.closest('[data-export-unit]');
  if (unitBtn) {
    state.exportScaleUnit = unitBtn.dataset.exportUnit;
    updateExportModalUI();
    return;
  }
  const normalsBtn = ev.target.closest('[data-export-normals]');
  if (normalsBtn) {
    state.exportSurfaceNormals = normalsBtn.dataset.exportNormals;
    updateExportModalUI();
  }
});

el.exportConfirmBtn.addEventListener('click', async () => {
  const { gen, params, dims, summary } = getComputed();
  const activeGroup = viewport.getActiveGroup();
  const wantEdgeSplit = state.exportSurfaceNormals === 'crisp';
  const needsFreshSmooth = !wantEdgeSplit && state.shading.edgeSplit;
  let exportGroup = activeGroup;
  let disposeTemp = null;

  if (!activeGroup || state.cutaway || state.wireframe || state.lastBuildWasFast || needsFreshSmooth) {
    const built = gen.build3D(dims, { cutaway: false, wireframe: false, finish: params.materialFinish, fast: false }, true);
    exportGroup = built.group;
    disposeTemp = built.dispose;
  }

  el.exportConfirmBtn.disabled = true;
  try {
    const isMultiBody = Boolean(gen.multiBody);
    const activeFilter = isMultiBody ? state.exportBodyFilter : 'all';
    const exportSlug = isMultiBody && activeFilter !== 'all'
      ? `${summary.exportSlug}_${activeFilter}`
      : summary.exportSlug;

    const { files, bundledNames, stats } = await runO3dvExport(exportGroup, {
      formatId: state.exportFormatId,
      filenameSlug: exportSlug,
      modelName: summary.partTitle,
      upAxis: state.exportUpAxis,
      scaleUnit: state.exportScaleUnit,
      edgeSplit: wantEdgeSplit,
      splitAngleDeg: state.shading.splitAngleDeg,
      keepSeparateBodies: isMultiBody && activeFilter === 'all',
      bodyFilter: activeFilter
    });

    for (const f of files) {
      downloadBytesAsFile(f.content, f.name, f.mimeType);
    }
    closeExportModal();
    const label = bundledNames && bundledNames.length > 1
      ? `${files[0].name} (${bundledNames.join(' + ')})`
      : files[0].name;
    showNotice('success', `Exported ${label} (${stats.triangles.toLocaleString()} tris)`);
  } catch (err) {
    showNotice('error', `Export failed: ${err?.message || err}`);
  } finally {
    el.exportConfirmBtn.disabled = false;
    if (disposeTemp) disposeTemp();
  }
});

el.exportJsonBtn.addEventListener('click', () => {
  const { params, summary } = getComputed();
  const jsonText = serializePartToJson({
    partId: state.activePartId,
    partTitle: summary.partTitle,
    params,
    shading: state.shading
  });
  downloadBytesAsFile(jsonText, `${summary.exportSlug}.json`, 'application/json');
  showNotice('success', `Exported ${summary.exportSlug}.json`);
});

el.importJsonBtn.addEventListener('click', () => el.importJsonInput.click());
el.importJsonInput.addEventListener('change', async (ev) => {
  const file = ev.target.files?.[0];
  ev.target.value = '';
  if (!file) return;
  try {
    const text = await file.text();
    const res = parseAndValidatePartJson(text);
    if (!res.ok) { showNotice('error', res.error); return; }
    const { partId, params, shading, partTitle } = res.data;
    switch (partId) {
      case 'an_flare_cap': state.anCapParams = params; break;
      case 'inverted_flare_an_adapter': state.invAnParams = params; break;
      case 'an_swivel_hose_end': state.anSwivelParams = params; break;
      case 'an_tee_fitting': state.anTeeParams = params; break;
      case 'an_cross_fitting': state.anCrossParams = params; break;
      case 'an_distribution_block': state.anDistBlockParams = params; break;
      default: state.barbParams = params;
    }
    state.activePartId = partId;
    state.shading = { ...shading, shadeSmooth: true };
    state.activeTab = 'studio';
    syncAll({ forceRebuild: true });
    showNotice('success', `Loaded ${partTitle}`);
  } catch {
    showNotice('error', 'Could not read the selected JSON file.');
  }
});

el.noticeCloseBtn.addEventListener('click', () => el.noticeBanner.classList.add('is-hidden'));

window.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape' && el.devicePreviewOverlay && !el.devicePreviewOverlay.classList.contains('is-hidden')) {
    closeDevicePreview();
    return;
  }
  if (ev.key === 'Escape' && !el.exportModal.classList.contains('is-hidden')) {
    closeExportModal();
    return;
  }
  if (ev.key === 'Escape' && state.isFullscreen) {
    setViewerFullscreen(false);
    return;
  }
  if (ev.key === 'Escape' && (state.measureActive || state.edgePickActive)) {
    state.measureActive = false;
    state.measureHover = null;
    state.edgePickActive = false;
    renderHudAndDock(getComputed());
    viewport.rebuildEdgeOverlay();
    viewport.rebuildMeasureOverlay();
  }
});

// Sync Three.js studio backdrop & grid with shared-menu.js fva-theme changes
const themeObserver = new MutationObserver(() => {
  const next = getTheme();
  document.documentElement.classList.toggle('dark', next === 'dark');
  viewport.applyTheme(next);
});
themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

// PC Display Size Preview Dropdown (configured via preview-devices.json; disabled when enabled: false)
let previewConfig = null;
let activePreviewDevice = null;
let previewRotated = false;

function fitDevicePreviewFrame() {
  if (!activePreviewDevice || el.devicePreviewOverlay.classList.contains('is-hidden')) return;
  const w = previewRotated ? activePreviewDevice.height : activePreviewDevice.width;
  const h = previewRotated ? activePreviewDevice.width : activePreviewDevice.height;
  const stageW = Math.max(120, el.devicePreviewStage.clientWidth - 40);
  const stageH = Math.max(120, el.devicePreviewStage.clientHeight - 40);
  const scale = Math.min(1, stageW / w, stageH / h);

  el.devicePreviewFrameBox.style.width = `${w}px`;
  el.devicePreviewFrameBox.style.height = `${h}px`;
  el.devicePreviewFrameBox.style.transform = `scale(${scale.toFixed(4)})`;
  el.devicePreviewDims.textContent = `${w} × ${h} · ${Math.round(scale * 100)}%`;
}

function closeDevicePreview() {
  activePreviewDevice = null;
  previewRotated = false;
  el.devicePreviewOverlay.classList.add('is-hidden');
  el.devicePreviewFrame.removeAttribute('src');
  if (el.devicePreviewSelect) el.devicePreviewSelect.value = 'responsive';
  if (el.devicePreviewOverlaySelect) el.devicePreviewOverlaySelect.value = 'responsive';
}

function selectPreviewDevice(deviceId) {
  if (!previewConfig) return;
  const dev = previewConfig.devices.find((d) => d.id === deviceId);
  if (!dev || dev.mode === 'responsive' || !dev.width || !dev.height) {
    closeDevicePreview();
    return;
  }
  activePreviewDevice = dev;
  previewRotated = false;
  if (el.devicePreviewSelect) el.devicePreviewSelect.value = dev.id;
  if (el.devicePreviewOverlaySelect) el.devicePreviewOverlaySelect.value = dev.id;
  if (!el.devicePreviewFrame.getAttribute('src')) {
    el.devicePreviewFrame.setAttribute('src', './?previewFrame=1');
  }
  el.devicePreviewOverlay.classList.remove('is-hidden');
  requestAnimationFrame(fitDevicePreviewFrame);
}

async function initDevicePreview() {
  // Never show nested preview switcher inside its own iframe
  const params = new URLSearchParams(window.location.search);
  if (params.get('previewFrame') === '1') return;

  try {
    const res = await fetch('./preview-devices.json', { cache: 'no-store' });
    if (!res.ok) return;
    const cfg = await res.json();
    if (!cfg || cfg.enabled !== true || !Array.isArray(cfg.devices) || cfg.devices.length === 0) return;

    previewConfig = cfg;
    const optionsHtml = cfg.devices
      .map((d) => `<option value="${esc(d.id)}">${esc(d.label)}</option>`)
      .join('');
    el.devicePreviewSelect.innerHTML = optionsHtml;
    el.devicePreviewOverlaySelect.innerHTML = optionsHtml;
    el.devicePreviewSelect.value = cfg.defaultDeviceId || 'responsive';
    el.devicePreviewWrap.classList.remove('is-hidden');

    el.devicePreviewSelect.addEventListener('change', (ev) => selectPreviewDevice(ev.target.value));
    el.devicePreviewOverlaySelect.addEventListener('change', (ev) => selectPreviewDevice(ev.target.value));
    el.devicePreviewCloseBtn.addEventListener('click', closeDevicePreview);
    el.devicePreviewRotateBtn.addEventListener('click', () => {
      previewRotated = !previewRotated;
      fitDevicePreviewFrame();
    });
    window.addEventListener('resize', fitDevicePreviewFrame);
  } catch {
    // Missing or disabled preview-devices.json simply leaves the dropdown hidden
  }
}

initDevicePreview();
syncAll({ forceRebuild: true });
