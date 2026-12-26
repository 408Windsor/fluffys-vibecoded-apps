import {
  AN_FLARE_SIZES,
  CLEARANCE_PRESETS,
  COMMON_INCH_TPIS,
  COMMON_METRIC_PITCHES_MM,
  DEFAULT_CUSTOM_TOLERANCE_MM,
  FITTING_BEND_ANGLES,
  HOSE_BARB_SIZES,
  INCH_THREADS,
  INVERTED_FLARE_SIZES,
  METRIC_THREADS,
  MM_PER_INCH,
  deriveCustomToleranceOffsets,
  resolveClearancePreset
} from './cad/standards.js';
import { DEFAULT_FITTING_PARAMS, formatDim, inToMm, mmToIn } from './cad/fittingMath.js';
import { DEFAULT_AN_CAP_PARAMS } from './cad/anCapMath.js';
import { DEFAULT_INVERTED_FLARE_AN_PARAMS, INVERTED_FLARE_AN_PRESETS } from './cad/invertedFlareAnMath.js';
import { DEFAULT_EDGE_FINISH_PARAMS } from './cad/edgeFinish.js';
import { DIST_OUTLET_SPECS, ORB_PORT_SPECS } from './cad/anFittingsData.js';
import { DEFAULT_AN_SWIVEL_PARAMS } from './cad/anSwivelHoseEnd.js';
import { DEFAULT_AN_CROSS_PARAMS, DEFAULT_AN_TEE_PARAMS } from './cad/anTeeCross.js';
import { DEFAULT_AN_DIST_BLOCK_PARAMS } from './cad/anDistributionBlock.js';

export function esc(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function unitVal(mm, unit, precIn = 4, precMm = 2) {
  const v = unit === 'in' ? mmToIn(mm) : mm;
  const fixed = v.toFixed(unit === 'in' ? precIn : precMm);
  return fixed.replace(/(\.\d*?[1-9])0+$/, '$1').replace(/\.0+$/, '');
}

function unitLabel(unit) {
  return unit === 'in' ? 'in' : 'mm';
}

function groupCard(id, title, bodyHtml, collapsedSet) {
  const isCollapsed = collapsedSet && collapsedSet.has(id);
  return `
    <div class="pps-group ${isCollapsed ? 'is-collapsed' : ''}" data-group-id="${esc(id)}">
      <button type="button" class="pps-group-toggle" data-toggle-group="${esc(id)}" aria-expanded="${isCollapsed ? 'false' : 'true'}">
        <span>${esc(title)}</span>
        <svg class="pps-group-chev" viewBox="0 0 24 24" aria-hidden="true">
          <polyline points="6 9 12 15 18 9"></polyline>
        </svg>
      </button>
      <div class="pps-group-body">
        ${bodyHtml}
      </div>
    </div>
  `;
}

function partSection(id, title, bodyHtml, collapsedSet, displayUnit = 'in') {
  const isCollapsed = collapsedSet && collapsedSet.has(id);
  const unitsRow = `
    <div class="pps-part-units-row">
      <span class="pps-part-units-label">Display Units</span>
      <div class="pps-seg" role="group" aria-label="Display units">
        <button type="button" class="pps-seg-btn ${displayUnit === 'in' ? 'is-active' : ''}" data-action="set-display-unit" data-unit="in">in</button>
        <button type="button" class="pps-seg-btn ${displayUnit === 'mm' ? 'is-active' : ''}" data-action="set-display-unit" data-unit="mm">mm</button>
      </div>
    </div>
  `;
  return `
    <div class="pps-group pps-part-section ${isCollapsed ? 'is-collapsed' : ''}" data-group-id="${esc(id)}">
      <div class="pps-part-header">
        <button type="button" class="pps-part-collapse-btn" data-toggle-group="${esc(id)}" aria-expanded="${isCollapsed ? 'false' : 'true'}">
          <span>${esc(title)}</span>
          <svg class="pps-group-chev" viewBox="0 0 24 24" aria-hidden="true">
            <polyline points="6 9 12 15 18 9"></polyline>
          </svg>
        </button>
        <button type="button" class="pps-btn pps-btn-outline pps-btn-sm" data-action="reset-part">Reset</button>
      </div>
      <div class="pps-part-body">
        ${unitsRow}
        ${bodyHtml}
      </div>
    </div>
  `;
}

const RESET_ICON_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"></path><path d="M3 3v5h5"></path></svg>`;

function isFieldAtDefault(val, defVal, isNull) {
  if (defVal === null) return Boolean(isNull);
  if (isNull) return false;
  return Math.abs(Number(val) - Number(defVal)) < 1e-4;
}

function rangePctStyle(val, min, max) {
  const num = Number(val);
  const lo = Number(min);
  const hi = Number(max);
  const pct = hi > lo ? Math.max(0, Math.min(100, ((num - lo) / (hi - lo)) * 100)) : 0;
  return `style="--pct:${pct.toFixed(2)}%;"`;
}

function numField(opts) {
  const { key, label, valMm, unit, minMm, maxMm, stepMm, nullable, isNull, hint, autoText, defaultVal } = opts;
  const u = unit;
  const min = u === 'in' ? mmToIn(minMm) : minMm;
  const max = u === 'in' ? mmToIn(maxMm) : maxMm;
  const step = u === 'in' ? Math.max(0.001, Number(mmToIn(stepMm).toFixed(4))) : stepMm;
  const valStr = isNull ? '' : unitVal(valMm, u);
  const ph = autoText ? `Auto (${unitVal(valMm, u)} ${unitLabel(u)})` : '';
  const sliderVal = Math.max(minMm, Math.min(maxMm, valMm));
  const atDefault = defaultVal !== undefined ? isFieldAtDefault(valMm, defaultVal, isNull) : Boolean(nullable && isNull);

  return `
    <div class="pps-field">
      <div class="pps-label-row">
        <label class="pps-label" for="f-${key}">${esc(label)} (${unitLabel(u)})</label>
        ${nullable && !isNull ? `<button type="button" class="pps-link-btn" data-reset-key="${esc(key)}">Auto</button>` : ''}
      </div>
      <div class="pps-num-wrap">
        <input
          id="f-${key}"
          class="pps-input pps-input-mono pps-input-with-reset"
          type="number"
          inputmode="decimal"
          data-param="${esc(key)}"
          data-kind="length"
          data-min="${minMm}"
          data-max="${maxMm}"
          data-default="${defaultVal === null || defaultVal === undefined ? 'AUTO' : defaultVal}"
          min="${min.toFixed(4)}"
          max="${max.toFixed(4)}"
          step="${step}"
          value="${esc(valStr)}"
          placeholder="${esc(ph)}"
        />
        <button type="button" class="pps-field-reset" data-reset-default="${esc(key)}" title="${defaultVal === null ? 'Reset to Auto' : 'Reset to default'}" aria-label="Reset ${esc(label)} to default" ${atDefault ? 'disabled' : ''}>${RESET_ICON_SVG}</button>
      </div>
      <input
        class="pps-range"
        type="range"
        min="${minMm}"
        max="${maxMm}"
        step="${Math.max(0.01, stepMm)}"
        value="${sliderVal}"
        data-param="${esc(key)}"
        data-kind="raw-mm"
        ${rangePctStyle(sliderVal, minMm, maxMm)}
        aria-label="${esc(label)} slider"
      />
      ${hint ? `<div class="pps-hint">${esc(hint)}</div>` : ''}
    </div>
  `;
}

function rawNumField(opts) {
  const { key, label, value, min, max, step, suffix = '', hint, defaultVal } = opts;
  const sliderVal = Math.max(min, Math.min(max, Number(value)));
  const atDefault = defaultVal !== undefined ? isFieldAtDefault(value, defaultVal, false) : false;
  return `
    <div class="pps-field">
      <label class="pps-label" for="f-${key}">${esc(label)}${suffix ? ` (${esc(suffix)})` : ''}</label>
      <div class="pps-num-wrap">
        <input
          id="f-${key}"
          class="pps-input pps-input-mono pps-input-with-reset"
          type="number"
          inputmode="decimal"
          data-param="${esc(key)}"
          data-kind="number"
          data-min="${min}"
          data-max="${max}"
          data-default="${defaultVal ?? ''}"
          min="${min}"
          max="${max}"
          step="${step}"
          value="${esc(value)}"
        />
        <button type="button" class="pps-field-reset" data-reset-default="${esc(key)}" title="Reset to default" aria-label="Reset ${esc(label)} to default" ${atDefault ? 'disabled' : ''}>${RESET_ICON_SVG}</button>
      </div>
      <input
        class="pps-range"
        type="range"
        min="${min}"
        max="${max}"
        step="${step}"
        value="${sliderVal}"
        data-param="${esc(key)}"
        data-kind="raw-num"
        ${rangePctStyle(sliderVal, min, max)}
        aria-label="${esc(label)} slider"
      />
      ${hint ? `<div class="pps-hint">${esc(hint)}</div>` : ''}
    </div>
  `;
}

function renderToleranceBlock(params, unit, collapsedSet) {
  const preset = resolveClearancePreset(params.clearancePreset, params.customToleranceOffsetMm);
  const customMm = params.customToleranceOffsetMm ?? DEFAULT_CUSTOM_TOLERANCE_MM;
  const derived = deriveCustomToleranceOffsets(customMm);

  const body = `
    <div class="pps-field">
      <select class="pps-select" data-param="clearancePreset" data-kind="string" aria-label="Clearance preset">
        ${Object.values(CLEARANCE_PRESETS)
          .map((p) => `<option value="${esc(p.id)}" ${p.id === params.clearancePreset ? 'selected' : ''}>${esc(p.label)}</option>`)
          .join('')}
      </select>
      <div class="pps-hint">${esc(preset.description)}</div>
    </div>
    ${
      params.clearancePreset === 'custom'
        ? `
          ${numField({
            key: 'customToleranceOffsetMm',
            label: 'Custom Offset',
            valMm: customMm,
            unit,
            minMm: -1.0,
            maxMm: 1.5,
            stepMm: 0.02,
            defaultVal: DEFAULT_CUSTOM_TOLERANCE_MM
          })}
          <div class="pps-stat-grid">
            <div class="pps-stat"><span class="pps-stat-k">Thread OD</span><span class="pps-stat-v">${derived.threadOdOffsetMm >= 0 ? '+' : ''}${formatDim(derived.threadOdOffsetMm, unit)}</span></div>
            <div class="pps-stat"><span class="pps-stat-k">Bore ID</span><span class="pps-stat-v">${derived.boreOffsetMm >= 0 ? '+' : ''}${formatDim(derived.boreOffsetMm, unit)}</span></div>
            <div class="pps-stat"><span class="pps-stat-k">Hex AF</span><span class="pps-stat-v">${derived.hexAfOffsetMm >= 0 ? '+' : ''}${formatDim(derived.hexAfOffsetMm, unit)}</span></div>
            <div class="pps-stat"><span class="pps-stat-k">Barb Grip</span><span class="pps-stat-v">${derived.barbOversizeAdjustMm >= 0 ? '+' : ''}${formatDim(derived.barbOversizeAdjustMm, unit)}</span></div>
          </div>
        `
        : ''
    }
  `;
  return groupCard('tolerance', 'Clearance / Tolerance', body, collapsedSet);
}

function renderEdgeFinishBlock(params, dims, selectableEdges, edgePickActive, hideSelectedEdges, unit, collapsedSet) {
  const ef = params.edgeFinish ?? DEFAULT_EDGE_FINISH_PARAMS;
  const resolved = dims.edgeFinish ?? ef;
  const manualIds = ef.manualEdgeIds ?? [];

  const body = `
    <div class="pps-edge-actions">
      <button type="button" class="pps-btn pps-btn-outline pps-btn-sm" data-action="toggle-edge-pick">
        ${edgePickActive ? 'Done Picking' : 'Pick Edges in 3D'}
      </button>
      <button type="button" class="pps-btn pps-btn-outline pps-btn-sm" data-action="toggle-hide-edges" ${manualIds.length === 0 ? 'disabled' : ''}>
        ${hideSelectedEdges ? 'Show Selected Edges' : 'Hide Selected Edges'}
      </button>
    </div>
    <div class="pps-seg pps-seg-full">
      ${['none', 'chamfer', 'fillet']
        .map(
          (m) =>
            `<button type="button" class="pps-seg-btn ${ef.mode === m ? 'is-active' : ''}" data-ef-mode="${m}">${m === 'none' ? 'None' : m === 'chamfer' ? 'Chamfer' : 'Fillet'}</button>`
        )
        .join('')}
    </div>
    ${
      ef.mode !== 'none'
        ? `
          <div class="pps-field">
            <label class="pps-label">Target Scope</label>
            <select class="pps-select" data-ef-scope="1">
              ${[
                ['all', 'All Edges'],
                ['hex', 'Hex Wrench Faces & Corners'],
                ['shoulders', 'Shoulders & Steps'],
                ['rims', 'End & Entry Rims'],
                ['manual', `Manual Selection (${manualIds.length})`]
              ]
                .map(([v, l]) => `<option value="${v}" ${ef.scope === v ? 'selected' : ''}>${esc(l)}</option>`)
                .join('')}
            </select>
          </div>
          <div class="pps-field">
            <label class="pps-label">${ef.mode === 'fillet' ? 'Radius' : 'Bevel'} (${unitLabel(unit)})</label>
            <div class="pps-num-wrap">
              <input class="pps-input pps-input-mono pps-input-with-reset" type="number" inputmode="decimal" data-ef-size="1" data-default="${DEFAULT_EDGE_FINISH_PARAMS.sizeMm}" min="0.002" max="0.12" step="${unit === 'in' ? '0.005' : '0.05'}" value="${esc(unitVal(resolved.sizeMm, unit))}" />
              <button type="button" class="pps-field-reset" data-reset-default="ef-size" title="Reset to default" aria-label="Reset edge finish size to default" ${isFieldAtDefault(resolved.sizeMm, DEFAULT_EDGE_FINISH_PARAMS.sizeMm, false) ? 'disabled' : ''}>${RESET_ICON_SVG}</button>
            </div>
            <input class="pps-range" type="range" min="0.05" max="2.5" step="0.05" value="${resolved.sizeMm}" ${rangePctStyle(resolved.sizeMm, 0.05, 2.5)} data-ef-size-range="1" aria-label="Edge finish size slider" />
          </div>
          ${
            ef.mode === 'fillet'
              ? `<div class="pps-field">
                  <div class="pps-label-row"><label class="pps-label">Segments</label><span class="pps-mono pps-hint">${resolved.segments}</span></div>
                  <div class="pps-num-wrap">
                    <input class="pps-input pps-input-mono pps-input-with-reset" type="number" inputmode="numeric" data-ef-segments="1" data-default="${DEFAULT_EDGE_FINISH_PARAMS.segments}" min="2" max="24" step="1" value="${resolved.segments}" />
                    <button type="button" class="pps-field-reset" data-reset-default="ef-segments" title="Reset to default" aria-label="Reset fillet segments to default" ${isFieldAtDefault(resolved.segments, DEFAULT_EDGE_FINISH_PARAMS.segments, false) ? 'disabled' : ''}>${RESET_ICON_SVG}</button>
                  </div>
                  <input class="pps-range" type="range" min="2" max="24" step="1" value="${resolved.segments}" ${rangePctStyle(resolved.segments, 2, 24)} data-ef-segments-range="1" aria-label="Fillet segments slider" />
                </div>`
              : `<div class="pps-hint">45° flat bevel</div>`
          }
          ${
            ef.scope === 'manual'
              ? `
                <div class="pps-label-row">
                  <span class="pps-label">Selected Edges (${manualIds.length})</span>
                  ${manualIds.length > 0 ? `<button type="button" class="pps-link-btn" data-action="clear-edges">Clear</button>` : ''}
                </div>
                <div class="pps-edge-list">
                  ${selectableEdges
                    .map((edge) => {
                      const sel = manualIds.includes(edge.id);
                      return `<button type="button" class="pps-edge-pill ${sel ? 'is-selected' : ''}" data-toggle-edge="${esc(edge.id)}">${sel ? '✓ ' : '+ '}${esc(edge.label)}</button>`;
                    })
                    .join('')}
                </div>
              `
              : ''
          }
        `
        : ''
    }
  `;
  return groupCard('edgeFinish', 'Edge Finish', body, collapsedSet);
}

export function renderBarbInspector(params, dims, selectableEdges, edgePickActive, hideSelectedEdges, collapsedSet) {
  const u = params.displayUnit;
  const activeInch = INCH_THREADS.find((t) => t.id === params.inchThreadId);
  const activeMetric = METRIC_THREADS.find((t) => t.id === params.metricThreadId);
  const barbList = HOSE_BARB_SIZES.filter((b) => b.system === params.barbSystem);

  const threadBody = `
    <div class="pps-seg pps-seg-full">
      <button type="button" class="pps-seg-btn ${params.threadSystem === 'inch' ? 'is-active' : ''}" data-set="threadSystem" data-val="inch">Inch (UNC/UNF/NPT)</button>
      <button type="button" class="pps-seg-btn ${params.threadSystem === 'metric' ? 'is-active' : ''}" data-set="threadSystem" data-val="metric">ISO Metric</button>
    </div>
    ${
      params.threadSystem === 'inch'
        ? `
          <div class="pps-field">
            <label class="pps-label">Thread Size</label>
            <select class="pps-select" data-param="inchThreadId" data-kind="string">
              ${INCH_THREADS.map((t) => `<option value="${esc(t.id)}" ${t.id === params.inchThreadId ? 'selected' : ''}>${esc(t.nominalLabel)}-${t.defaultTpi} ${t.series}${t.nominalDiffersFromOd ? ` (OD ${t.actualMajorDiaIn.toFixed(3)}")` : ''}</option>`).join('')}
              <option value="CUSTOM" ${params.inchThreadId === 'CUSTOM' ? 'selected' : ''}>Custom Inch Thread…</option>
            </select>
          </div>
          ${
            params.inchThreadId === 'CUSTOM'
              ? `
                ${numField({ key: 'customThreadMajorMm', label: 'Major OD', valMm: params.customThreadMajorMm, unit: u, minMm: 3, maxMm: 60, stepMm: 0.25, defaultVal: DEFAULT_FITTING_PARAMS.customThreadMajorMm })}
                <label class="pps-check"><input type="checkbox" data-param="customThreadTapered" data-kind="bool" ${params.customThreadTapered ? 'checked' : ''} /><span>1:16 NPT taper</span></label>
              `
              : ''
          }
          ${rawNumField({ key: 'tpi', label: 'Threads Per Inch', value: params.tpi, min: 4, max: 80, step: 0.5, suffix: 'TPI', hint: activeInch ? `Standard: ${activeInch.commonTpis.join(', ')} TPI` : `Common: ${COMMON_INCH_TPIS.slice(0, 8).join(', ')}`, defaultVal: DEFAULT_FITTING_PARAMS.tpi })}
        `
        : `
          <div class="pps-field">
            <label class="pps-label">Metric Size</label>
            <select class="pps-select" data-param="metricThreadId" data-kind="string">
              ${METRIC_THREADS.map((t) => `<option value="${esc(t.id)}" ${t.id === params.metricThreadId ? 'selected' : ''}>${esc(t.designation)} (coarse ${t.coarsePitchMm} / fine ${t.finePitchesMm[0]})</option>`).join('')}
              <option value="CUSTOM" ${params.metricThreadId === 'CUSTOM' ? 'selected' : ''}>Custom Metric Thread…</option>
            </select>
          </div>
          ${params.metricThreadId === 'CUSTOM' ? numField({ key: 'customThreadMajorMm', label: 'Major OD', valMm: params.customThreadMajorMm, unit: u, minMm: 3, maxMm: 60, stepMm: 0.5, defaultVal: DEFAULT_FITTING_PARAMS.customThreadMajorMm }) : ''}
          <div class="pps-seg pps-seg-full">
            <button type="button" class="pps-seg-btn ${params.metricPitchType === 'coarse' ? 'is-active' : ''}" data-set="metricPitchType" data-val="coarse">Coarse</button>
            <button type="button" class="pps-seg-btn ${params.metricPitchType === 'fine' ? 'is-active' : ''}" data-set="metricPitchType" data-val="fine">Fine</button>
          </div>
          ${rawNumField({ key: 'metricPitchMm', label: 'Pitch', value: params.metricPitchMm, min: 0.35, max: 5.0, step: 0.05, suffix: 'mm', hint: activeMetric ? `Coarse ${activeMetric.coarsePitchMm} / Fine ${activeMetric.finePitchesMm.join(', ')} mm` : `Common: ${COMMON_METRIC_PITCHES_MM.join(', ')}`, defaultVal: DEFAULT_FITTING_PARAMS.metricPitchMm })}
        `
    }
    ${numField({ key: 'threadLengthMm', label: 'Thread Length', valMm: params.threadLengthMm, unit: u, minMm: 4, maxMm: 50, stepMm: 0.5, defaultVal: DEFAULT_FITTING_PARAMS.threadLengthMm })}
    <div class="pps-field-row">
      <label class="pps-check"><input type="checkbox" data-param="threadLeadChamfer" data-kind="bool" ${params.threadLeadChamfer ? 'checked' : ''} /><span>Lead Chamfer</span></label>
      <label class="pps-check"><input type="checkbox" data-param="threadReliefGroove" data-kind="bool" ${params.threadReliefGroove ? 'checked' : ''} /><span>Relief Groove</span></label>
    </div>
    <div class="pps-stat-grid">
      <div class="pps-stat"><span class="pps-stat-k">Effective OD</span><span class="pps-stat-v">${formatDim(dims.thread.effectiveMajorMm, u)}</span></div>
      <div class="pps-stat"><span class="pps-stat-k">Minor Ø</span><span class="pps-stat-v">${formatDim(dims.thread.effectiveMinorMm, u)}</span></div>
    </div>
  `;

  const barbBody = `
    <div class="pps-seg pps-seg-full">
      <button type="button" class="pps-seg-btn ${params.barbSystem === 'inch' ? 'is-active' : ''}" data-set="barbSystem" data-val="inch">Inch ID</button>
      <button type="button" class="pps-seg-btn ${params.barbSystem === 'metric' ? 'is-active' : ''}" data-set="barbSystem" data-val="metric">Metric ID</button>
    </div>
    <div class="pps-field">
      <label class="pps-label">Hose Inner Diameter</label>
      <select class="pps-select" data-param="barbPresetId" data-kind="string">
        ${barbList.map((b) => `<option value="${esc(b.id)}" ${b.id === params.barbPresetId ? 'selected' : ''}>${esc(b.label)}</option>`).join('')}
        <option value="CUSTOM" ${params.barbPresetId === 'CUSTOM' ? 'selected' : ''}>Custom Hose ID…</option>
      </select>
    </div>
    ${params.barbPresetId === 'CUSTOM' ? numField({ key: 'customBarbIdMm', label: 'Custom Hose ID', valMm: params.customBarbIdMm, unit: u, minMm: 2, maxMm: 45, stepMm: 0.25, defaultVal: DEFAULT_FITTING_PARAMS.customBarbIdMm }) : ''}
    ${rawNumField({ key: 'barbRibCount', label: 'Rib Count', value: params.barbRibCount, min: 2, max: 8, step: 1, defaultVal: DEFAULT_FITTING_PARAMS.barbRibCount })}
    ${rawNumField({ key: 'barbRampAngleDeg', label: 'Ramp Angle', value: params.barbRampAngleDeg, min: 8, max: 35, step: 1, suffix: '°', defaultVal: DEFAULT_FITTING_PARAMS.barbRampAngleDeg })}
    ${numField({ key: 'barbOversizeMm', label: 'Rib Oversize', valMm: params.barbOversizeMm, unit: u, minMm: 0.15, maxMm: 3.0, stepMm: 0.05, defaultVal: DEFAULT_FITTING_PARAMS.barbOversizeMm })}
    ${numField({ key: 'barbRootOverrideMm', label: 'Root OD', valMm: dims.barb.rootOdMm, unit: u, minMm: 2, maxMm: 45, stepMm: 0.1, nullable: true, isNull: params.barbRootOverrideMm === null, autoText: true, defaultVal: null })}
    ${numField({ key: 'barbSectionLengthMm', label: 'Barb Length', valMm: params.barbSectionLengthMm, unit: u, minMm: 6, maxMm: 60, stepMm: 0.5, defaultVal: DEFAULT_FITTING_PARAMS.barbSectionLengthMm })}
    ${numField({ key: 'barbNeckLengthMm', label: 'Neck Length', valMm: params.barbNeckLengthMm, unit: u, minMm: 1.5, maxMm: 25, stepMm: 0.25, defaultVal: DEFAULT_FITTING_PARAMS.barbNeckLengthMm })}
    <label class="pps-check"><input type="checkbox" data-param="barbNoseTaper" data-kind="bool" ${params.barbNoseTaper ? 'checked' : ''} /><span>Tapered entry nose</span></label>
  `;

  const maxPhysicalBoreMm = Math.max(1.2, Number((Math.min(dims.thread.effectiveMinorMm, dims.barb.rootOdMm) - 0.8).toFixed(2)));
  const hexBody = `
    ${numField({ key: 'hexWidthOverrideMm', label: 'Hex Flats', valMm: dims.hex.acrossFlatsMm, unit: u, minMm: 6, maxMm: 80, stepMm: 0.5, nullable: true, isNull: params.hexWidthOverrideMm === null, autoText: true, defaultVal: null })}
    ${numField({ key: 'hexLengthMm', label: 'Hex Length', valMm: params.hexLengthMm, unit: u, minMm: 3.5, maxMm: 30, stepMm: 0.5, defaultVal: DEFAULT_FITTING_PARAMS.hexLengthMm })}
    ${numField({ key: 'boreOverrideMm', label: 'Through-Bore', valMm: dims.bore.effectiveDiameterMm, unit: u, minMm: 0.8, maxMm: maxPhysicalBoreMm, stepMm: 0.1, nullable: true, isNull: params.boreOverrideMm === null, autoText: true, defaultVal: null })}
    ${numField({ key: 'minWallThicknessMm', label: 'Min Wall Guard', valMm: params.minWallThicknessMm, unit: u, minMm: 0.5, maxMm: 6, stepMm: 0.1, defaultVal: DEFAULT_FITTING_PARAMS.minWallThicknessMm })}
    <div class="pps-stat-grid">
      <div class="pps-stat"><span class="pps-stat-k">Min Wall</span><span class="pps-stat-v">${formatDim(dims.bore.limitingWallMm, u)}</span></div>
      <div class="pps-stat"><span class="pps-stat-k">Total Length</span><span class="pps-stat-v">${formatDim(dims.axialLayout.totalLengthMm, u)}</span></div>
    </div>
  `;

  const partBody = `
    ${dims.bore.wallWarning ? `<div class="pps-warn-box">${esc(dims.bore.wallWarning)}</div>` : ''}
    ${groupCard('barb-thread', 'Male Thread', threadBody, collapsedSet)}
    ${groupCard('barb-hose', 'Hose Barb', barbBody, collapsedSet)}
    ${groupCard('barb-hex', 'Hex Wrench & Through-Bore', hexBody, collapsedSet)}
  `;

  return `
    ${renderToleranceBlock(params, u, collapsedSet)}
    ${partSection('part-thread-barb', 'Thread-to-Hose-Barb', partBody, collapsedSet, u)}
    ${renderEdgeFinishBlock(params, dims, selectableEdges, edgePickActive, hideSelectedEdges, u, collapsedSet)}
  `;
}

export function renderAnCapInspector(params, dims, selectableEdges, edgePickActive, hideSelectedEdges, collapsedSet) {
  const u = params.displayUnit;

  const sizeBody = `
    <div class="pps-field">
      <select class="pps-select" data-param="anSizeId" data-kind="string">
        ${AN_FLARE_SIZES.map((s) => `<option value="${esc(s.id)}" ${s.id === params.anSizeId ? 'selected' : ''}>${esc(s.dashLabel)} — ${esc(s.threadLabel)} (${esc(s.tubeOdLabel)} tube)</option>`).join('')}
        <option value="CUSTOM" ${params.anSizeId === 'CUSTOM' ? 'selected' : ''}>Custom AN Cap Size…</option>
      </select>
    </div>
    ${
      params.anSizeId === 'CUSTOM'
        ? `
          ${numField({ key: 'customMajorDiaMm', label: 'Major OD', valMm: params.customMajorDiaMm, unit: u, minMm: 6, maxMm: 60, stepMm: 0.25, defaultVal: DEFAULT_AN_CAP_PARAMS.customMajorDiaMm })}
          ${rawNumField({ key: 'customTpi', label: 'TPI', value: params.customTpi, min: 6, max: 48, step: 1, defaultVal: DEFAULT_AN_CAP_PARAMS.customTpi })}
        `
        : ''
    }
    <div class="pps-stat-grid">
      <div class="pps-stat"><span class="pps-stat-k">Internal Major Ø</span><span class="pps-stat-v">${formatDim(dims.effectiveMajorMm, u)}</span></div>
      <div class="pps-stat"><span class="pps-stat-k">Internal Minor Ø</span><span class="pps-stat-v">${formatDim(dims.effectiveMinorMm, u)}</span></div>
    </div>
  `;

  const bodySpec = `
    <div class="pps-seg pps-seg-full">
      <button type="button" class="pps-seg-btn ${params.capStyle === 'hex_with_skirt' ? 'is-active' : ''}" data-set="capStyle" data-val="hex_with_skirt">Hex + Skirt</button>
      <button type="button" class="pps-seg-btn ${params.capStyle === 'full_hex' ? 'is-active' : ''}" data-set="capStyle" data-val="full_hex">Full Hex</button>
    </div>
    ${numField({ key: 'threadDepthMm', label: 'Thread Depth', valMm: dims.cavity.threadDepthMm, unit: u, minMm: 5, maxMm: 45, stepMm: 0.5, defaultVal: DEFAULT_AN_CAP_PARAMS.threadDepthMm })}
    ${numField({ key: 'endWallThicknessMm', label: 'End Wall', valMm: dims.cavity.endWallThicknessMm, unit: u, minMm: 1.2, maxMm: 65, stepMm: 0.25, defaultVal: DEFAULT_AN_CAP_PARAMS.endWallThicknessMm })}
    ${numField({ key: 'capLengthOverrideMm', label: 'Cap Length', valMm: dims.axialLayout.totalLengthMm, unit: u, minMm: dims.axialLayout.minCapLengthMm, maxMm: dims.axialLayout.maxCapLengthMm, stepMm: 0.5, nullable: true, isNull: params.capLengthOverrideMm === null, autoText: true, defaultVal: null })}
    ${numField({ key: 'entryChamferMm', label: 'Entry Chamfer', valMm: params.entryChamferMm, unit: u, minMm: 0.2, maxMm: 2.2, stepMm: 0.1, defaultVal: DEFAULT_AN_CAP_PARAMS.entryChamferMm })}
    ${numField({ key: 'hexWidthOverrideMm', label: 'Hex Flats', valMm: dims.hex.acrossFlatsMm, unit: u, minMm: 8, maxMm: 80, stepMm: 0.5, nullable: true, isNull: params.hexWidthOverrideMm === null, autoText: true, defaultVal: null })}
    ${numField({ key: 'hexChamferMm', label: 'Hex Chamfer', valMm: dims.hex.chamferMm, unit: u, minMm: 0.25, maxMm: 2.8, stepMm: 0.1, defaultVal: DEFAULT_AN_CAP_PARAMS.hexChamferMm })}
    <div class="pps-stat-grid">
      <div class="pps-stat"><span class="pps-stat-k">Radial Hex Wall</span><span class="pps-stat-v">${formatDim(dims.cavity.radialWallAtHexFlatMm, u)}</span></div>
      <div class="pps-stat"><span class="pps-stat-k">Total Length</span><span class="pps-stat-v">${formatDim(dims.axialLayout.totalLengthMm, u)}</span></div>
    </div>
  `;

  const partBody = `
    ${dims.cavity.wallWarning ? `<div class="pps-warn-box">${esc(dims.cavity.wallWarning)}</div>` : ''}
    ${groupCard('ancap-size', 'AN 37° Thread Size', sizeBody, collapsedSet)}
    ${groupCard('ancap-body', 'Cap Body & Cavity', bodySpec, collapsedSet)}
  `;

  return `
    ${renderToleranceBlock(params, u, collapsedSet)}
    ${partSection('part-an-cap', 'AN Hex Flare Cap', partBody, collapsedSet, u)}
    ${renderEdgeFinishBlock(params, dims, selectableEdges, edgePickActive, hideSelectedEdges, u, collapsedSet)}
  `;
}

export function renderInvAnInspector(params, dims, selectableEdges, edgePickActive, hideSelectedEdges, collapsedSet) {
  const u = params.displayUnit;

  const presetBody = `
    <select class="pps-select" data-action="inv-preset">
      <option value="">Choose common pairing…</option>
      ${INVERTED_FLARE_AN_PRESETS.map((p) => {
        const sel = p.invFlareSizeId === params.invFlareSizeId && p.anSizeId === params.anSizeId;
        return `<option value="${esc(p.id)}" ${sel ? 'selected' : ''}>${esc(p.label)}</option>`;
      }).join('')}
    </select>
  `;

  const bendBody = `
    <div class="pps-chip-grid">
      ${FITTING_BEND_ANGLES.map(
        (ang) => `<button type="button" class="pps-chip-btn ${params.angleDeg === ang ? 'is-active' : ''}" data-set-num="angleDeg" data-val="${ang}">${ang}°</button>`
      ).join('')}
    </div>
    ${
      params.angleDeg > 0
        ? numField({ key: 'bendRadiusOverrideMm', label: 'Bend Radius', valMm: dims.routing.bendRadiusMm, unit: u, minMm: 2, maxMm: 80, stepMm: 0.5, nullable: true, isNull: params.bendRadiusOverrideMm === null, autoText: true, defaultVal: null })
        : ''
    }
    ${numField({ key: 'invLegExtensionMm', label: 'Inv. Leg Ext.', valMm: params.invLegExtensionMm, unit: u, minMm: 1.5, maxMm: 60, stepMm: 0.5, defaultVal: DEFAULT_INVERTED_FLARE_AN_PARAMS.invLegExtensionMm })}
    ${numField({ key: 'anLegExtensionMm', label: 'AN Leg Ext.', valMm: params.anLegExtensionMm, unit: u, minMm: 1.5, maxMm: 60, stepMm: 0.5, defaultVal: DEFAULT_INVERTED_FLARE_AN_PARAMS.anLegExtensionMm })}
  `;

  const invBody = `
    <div class="pps-seg pps-seg-full">
      <button type="button" class="pps-seg-btn ${params.invGender === 'male' ? 'is-active' : ''}" data-set="invGender" data-val="male">Male Thread</button>
      <button type="button" class="pps-seg-btn ${params.invGender === 'female' ? 'is-active' : ''}" data-set="invGender" data-val="female">Female Port</button>
    </div>
    <select class="pps-select" data-param="invFlareSizeId" data-kind="string">
      ${INVERTED_FLARE_SIZES.map((s) => `<option value="${esc(s.id)}" ${s.id === params.invFlareSizeId ? 'selected' : ''}>${esc(s.threadLabel)} (${esc(s.tubeOdLabel)} tube)</option>`).join('')}
      <option value="CUSTOM" ${params.invFlareSizeId === 'CUSTOM' ? 'selected' : ''}>Custom Inv. Flare…</option>
    </select>
    ${
      params.invFlareSizeId === 'CUSTOM'
        ? `
          ${numField({ key: 'invCustomMajorDiaMm', label: 'Major OD', valMm: params.invCustomMajorDiaMm, unit: u, minMm: 6, maxMm: 50, stepMm: 0.25, defaultVal: DEFAULT_INVERTED_FLARE_AN_PARAMS.invCustomMajorDiaMm })}
          ${rawNumField({ key: 'invCustomTpi', label: 'TPI', value: params.invCustomTpi, min: 8, max: 48, step: 1, defaultVal: DEFAULT_INVERTED_FLARE_AN_PARAMS.invCustomTpi })}
        `
        : ''
    }
    ${numField({ key: 'invThreadLengthMm', label: 'Engagement', valMm: params.invThreadLengthMm, unit: u, minMm: 5, maxMm: 28, stepMm: 0.25, defaultVal: DEFAULT_INVERTED_FLARE_AN_PARAMS.invThreadLengthMm })}
    ${
      params.invGender === 'male'
        ? `<div class="pps-field-row">
            <label class="pps-check"><input type="checkbox" data-param="invLeadChamfer" data-kind="bool" ${params.invLeadChamfer ? 'checked' : ''} /><span>Lead Chamfer</span></label>
            <label class="pps-check"><input type="checkbox" data-param="invReliefGroove" data-kind="bool" ${params.invReliefGroove ? 'checked' : ''} /><span>Relief Groove</span></label>
          </div>`
        : ''
    }
  `;

  const anBody = `
    <select class="pps-select" data-param="anSizeId" data-kind="string">
      ${AN_FLARE_SIZES.map((s) => `<option value="${esc(s.id)}" ${s.id === params.anSizeId ? 'selected' : ''}>${esc(s.dashLabel)} — ${esc(s.threadLabel)} (${esc(s.tubeOdLabel)} tube)</option>`).join('')}
      <option value="CUSTOM" ${params.anSizeId === 'CUSTOM' ? 'selected' : ''}>Custom AN Size…</option>
    </select>
    ${
      params.anSizeId === 'CUSTOM'
        ? `
          ${numField({ key: 'anCustomMajorDiaMm', label: 'Major OD', valMm: params.anCustomMajorDiaMm, unit: u, minMm: 6, maxMm: 60, stepMm: 0.25, defaultVal: DEFAULT_INVERTED_FLARE_AN_PARAMS.anCustomMajorDiaMm })}
          ${rawNumField({ key: 'anCustomTpi', label: 'TPI', value: params.anCustomTpi, min: 8, max: 48, step: 1, defaultVal: DEFAULT_INVERTED_FLARE_AN_PARAMS.anCustomTpi })}
        `
        : ''
    }
    ${numField({ key: 'anThreadLengthMm', label: 'Thread Length', valMm: params.anThreadLengthMm, unit: u, minMm: 5, maxMm: 28, stepMm: 0.25, defaultVal: DEFAULT_INVERTED_FLARE_AN_PARAMS.anThreadLengthMm })}
    <label class="pps-check"><input type="checkbox" data-param="anReliefGroove" data-kind="bool" ${params.anReliefGroove ? 'checked' : ''} /><span>Relief Groove</span></label>
  `;

  const hexBody = `
    <div class="pps-field">
      <label class="pps-label">Hex Boss Location</label>
      <div class="pps-seg pps-seg-full">
        <button type="button" class="pps-seg-btn ${params.hexLeg === 'inv_flare' ? 'is-active' : ''}" data-set="hexLeg" data-val="inv_flare">${params.angleDeg === 0 ? 'Inline' : 'Inv. Leg'}</button>
        ${params.angleDeg > 0 ? `<button type="button" class="pps-seg-btn ${params.hexLeg === 'an' ? 'is-active' : ''}" data-set="hexLeg" data-val="an">AN Leg</button>` : ''}
        <button type="button" class="pps-seg-btn ${params.hexLeg === 'none' ? 'is-active' : ''}" data-set="hexLeg" data-val="none">None</button>
      </div>
    </div>
    ${
      params.hexLeg !== 'none'
        ? `
          ${numField({ key: 'hexWidthOverrideMm', label: 'Hex Flats', valMm: dims.hex.acrossFlatsMm, unit: u, minMm: 8, maxMm: 80, stepMm: 0.5, nullable: true, isNull: params.hexWidthOverrideMm === null, autoText: true, defaultVal: null })}
          ${numField({ key: 'hexLengthMm', label: 'Hex Length', valMm: params.hexLengthMm, unit: u, minMm: 4, maxMm: 18, stepMm: 0.5, defaultVal: DEFAULT_INVERTED_FLARE_AN_PARAMS.hexLengthMm })}
          <div class="pps-field">
            <div class="pps-label-row"><span class="pps-label">Hex Position</span><span class="pps-mono pps-hint">${Math.round(params.hexPositionPct)}%</span></div>
            <input class="pps-range" type="range" min="0" max="100" step="1" value="${params.hexPositionPct}" ${rangePctStyle(params.hexPositionPct, 0, 100)} data-param="hexPositionPct" data-kind="raw-num" />
          </div>
        `
        : ''
    }
    <div class="pps-field">
      <label class="pps-label">Swivel Collar</label>
      <div class="pps-seg pps-seg-full">
        <button type="button" class="pps-seg-btn ${params.swivelCollarSide === 'none' ? 'is-active' : ''}" data-set="swivelCollarSide" data-val="none">None</button>
        <button type="button" class="pps-seg-btn ${params.swivelCollarSide === 'inv_flare_side' ? 'is-active' : ''}" data-set="swivelCollarSide" data-val="inv_flare_side">Inv. Side</button>
        <button type="button" class="pps-seg-btn ${params.swivelCollarSide === 'an_side' ? 'is-active' : ''}" data-set="swivelCollarSide" data-val="an_side">AN Side</button>
      </div>
    </div>
    ${
      params.swivelCollarSide !== 'none'
        ? `
          ${numField({ key: 'swivelCollarLengthMm', label: 'Collar Length', valMm: params.swivelCollarLengthMm, unit: u, minMm: 5.5, maxMm: 18, stepMm: 0.5, defaultVal: DEFAULT_INVERTED_FLARE_AN_PARAMS.swivelCollarLengthMm })}
          <div class="pps-field">
            <div class="pps-label-row"><span class="pps-label">Collar Slide</span><span class="pps-mono pps-hint">${Math.round(params.swivelCollarPosPct)}%</span></div>
            <input class="pps-range" type="range" min="0" max="100" step="1" value="${params.swivelCollarPosPct}" ${rangePctStyle(params.swivelCollarPosPct, 0, 100)} data-param="swivelCollarPosPct" data-kind="raw-num" />
          </div>
        `
        : ''
    }
  `;

  const invMaxBoreMm = Math.max(1.2, Number((dims.bore.maxSafeDiameterMm ? Math.max(dims.bore.maxSafeDiameterMm + 1.5, dims.bore.effectiveDiameterMm) : 25).toFixed(2)));
  const boreBody = `
    ${numField({ key: 'boreOverrideMm', label: 'Through-Bore', valMm: dims.bore.effectiveDiameterMm, unit: u, minMm: 1.0, maxMm: invMaxBoreMm, stepMm: 0.1, nullable: true, isNull: params.boreOverrideMm === null, autoText: true, defaultVal: null })}
    ${numField({ key: 'minWallThicknessMm', label: 'Min Wall Guard', valMm: params.minWallThicknessMm, unit: u, minMm: 0.5, maxMm: 6, stepMm: 0.1, defaultVal: DEFAULT_INVERTED_FLARE_AN_PARAMS.minWallThicknessMm })}
    <label class="pps-check"><input type="checkbox" data-param="mockUpMode" data-kind="bool" ${params.mockUpMode ? 'checked' : ''} /><span>Mock-Up / Threadless Envelope Mode</span></label>
    ${
      params.mockUpMode
        ? `<div class="pps-seg pps-seg-full">
            <button type="button" class="pps-seg-btn ${params.mockUpEnvelope === 'minor' ? 'is-active' : ''}" data-set="mockUpEnvelope" data-val="minor">Minor Ø Envelope</button>
            <button type="button" class="pps-seg-btn ${params.mockUpEnvelope === 'major' ? 'is-active' : ''}" data-set="mockUpEnvelope" data-val="major">Major Ø Envelope</button>
          </div>`
        : ''
    }
  `;

  const partBody = `
    ${dims.bore.wallWarning ? `<div class="pps-warn-box">${esc(dims.bore.wallWarning)}</div>` : ''}
    ${dims.routing.bendWarning ? `<div class="pps-warn-box">${esc(dims.routing.bendWarning)}</div>` : ''}
    ${groupCard('inv-preset', 'Quick Preset', presetBody, collapsedSet)}
    ${groupCard('inv-bend', 'Bend & Routing', bendBody, collapsedSet)}
    ${groupCard('inv-flare', 'SAE J512 45° Inverted Flare', invBody, collapsedSet)}
    ${groupCard('inv-an', 'AN 37° Flare End', anBody, collapsedSet)}
    ${groupCard('inv-hex', 'Hex Boss & Swivel Collar', hexBody, collapsedSet)}
    ${groupCard('inv-bore', 'Through-Bore & Mock-Up Mode', boreBody, collapsedSet)}
  `;

  return `
    ${renderToleranceBlock(params, u, collapsedSet)}
    ${partSection('part-inv-an', 'Inverted Flare → AN', partBody, collapsedSet, u)}
    ${renderEdgeFinishBlock(params, dims, selectableEdges, edgePickActive, hideSelectedEdges, u, collapsedSet)}
  `;
}

export function renderAnSwivelInspector(params, dims, collapsedSet) {
  const u = params.displayUnit;

  const sizeBody = `
    <div class="pps-field">
      <label class="pps-label">AN Dash Size</label>
      <select class="pps-select" data-param="anSizeId" data-kind="string">
        ${AN_FLARE_SIZES.map((s) => `<option value="${esc(s.id)}" ${s.id === params.anSizeId ? 'selected' : ''}>${esc(s.dashLabel)} — ${esc(s.threadLabel)} (${esc(s.tubeOdLabel)} hose)</option>`).join('')}
      </select>
    </div>
    <div class="pps-info-box">
      <strong>Multi-body (3 separate parts):</strong> Hose Socket, Nipple/Cutter/Tube, and Swivel B-Nut are built as independent non-fused bodies for 3D printing &amp; assembly.
    </div>
  `;

  const bendBody = `
    <div class="pps-chip-grid">
      ${FITTING_BEND_ANGLES.map(
        (ang) => `<button type="button" class="pps-chip-btn ${params.angleDeg === ang ? 'is-active' : ''}" data-set-num="angleDeg" data-val="${ang}">${ang}°</button>`
      ).join('')}
    </div>
    ${
      params.angleDeg > 0
        ? numField({ key: 'bendRadiusOverrideMm', label: 'Bend Radius', valMm: dims.tube.bendRadiusMm, unit: u, minMm: 8, maxMm: 80, stepMm: 0.5, nullable: true, isNull: params.bendRadiusOverrideMm === null, autoText: true, defaultVal: null })
        : ''
    }
  `;

  const layoutBody = `
    <div class="pps-seg pps-seg-full">
      <button type="button" class="pps-seg-btn ${params.layoutMode === 'assembled' ? 'is-active' : ''}" data-set="layoutMode" data-val="assembled">Assembled</button>
      <button type="button" class="pps-seg-btn ${params.layoutMode === 'exploded' ? 'is-active' : ''}" data-set="layoutMode" data-val="exploded">Exploded</button>
      <button type="button" class="pps-seg-btn ${params.layoutMode === 'print_plate' ? 'is-active' : ''}" data-set="layoutMode" data-val="print_plate">Print Plate</button>
    </div>
    ${numField({ key: 'swivelClearanceMm', label: 'Swivel / Print Gap', valMm: params.swivelClearanceMm, unit: u, minMm: 0.15, maxMm: 1.0, stepMm: 0.05, hint: 'Radial & axial clearance separating Socket, Tube, and B-Nut.', defaultVal: DEFAULT_AN_SWIVEL_PARAMS.swivelClearanceMm })}
    <label class="pps-check"><input type="checkbox" data-param="showCutterHex" data-kind="bool" ${params.showCutterHex ? 'checked' : ''} /><span>Cutter Wrench Hex Collar</span></label>
  `;

  const socketBody = `
    ${numField({ key: 'hoseOdOverrideMm', label: 'Hose OD Bore', valMm: dims.socket.hoseOdMm, unit: u, minMm: 5, maxMm: 45, stepMm: 0.25, nullable: true, isNull: params.hoseOdOverrideMm === null, autoText: true, defaultVal: null })}
    ${numField({ key: 'socketLengthOverrideMm', label: 'Socket Length', valMm: dims.socket.lengthMm, unit: u, minMm: 12, maxMm: 60, stepMm: 0.5, nullable: true, isNull: params.socketLengthOverrideMm === null, autoText: true, defaultVal: null })}
  `;

  const partBody = `
    ${groupCard('swivel-size', 'AN Size & Construction', sizeBody, collapsedSet)}
    ${groupCard('swivel-bend', 'Bend Angle', bendBody, collapsedSet)}
    ${groupCard('swivel-layout', 'Multi-Body Layout', layoutBody, collapsedSet)}
    ${groupCard('swivel-socket', 'Socket & Hose Fit', socketBody, collapsedSet)}
  `;

  return `
    ${renderToleranceBlock(params, u, collapsedSet)}
    ${partSection('part-an-swivel', 'Reusable AN Swivel Hose End', partBody, collapsedSet, u)}
  `;
}

export function renderAnTeeCrossInspector(params, dims, isCross, collapsedSet) {
  const u = params.displayUnit;
  const prefix = isCross ? 'cross' : 'tee';

  const portsBody = `
    <div class="pps-field">
      <label class="pps-label">Run Size (Left / Right)</label>
      <select class="pps-select" data-param="runAnId" data-kind="string">
        ${AN_FLARE_SIZES.map((s) => `<option value="${esc(s.id)}" ${s.id === params.runAnId ? 'selected' : ''}>${esc(s.dashLabel)} — ${esc(s.threadLabel)}</option>`).join('')}
      </select>
    </div>
    <div class="pps-field">
      <label class="pps-label">${isCross ? 'Cross Branch Size (Top / Bottom)' : 'Branch Size (Top)'}</label>
      <select class="pps-select" data-param="branchAnId" data-kind="string">
        ${AN_FLARE_SIZES.map((s) => `<option value="${esc(s.id)}" ${s.id === params.branchAnId ? 'selected' : ''}>${esc(s.dashLabel)} — ${esc(s.threadLabel)}</option>`).join('')}
      </select>
    </div>
    ${numField({ key: 'legExtensionMm', label: 'Extra Leg Length', valMm: params.legExtensionMm, unit: u, minMm: 0, maxMm: 20, stepMm: 0.5, defaultVal: 0 })}
  `;

  const styleBody = `
    <div class="pps-seg pps-seg-full">
      <button type="button" class="pps-seg-btn ${params.bodyStyle === 'billet_block' ? 'is-active' : ''}" data-set="bodyStyle" data-val="billet_block">Billet Block</button>
      <button type="button" class="pps-seg-btn ${params.bodyStyle === 'forged' ? 'is-active' : ''}" data-set="bodyStyle" data-val="forged">Forged 37°</button>
    </div>
    ${params.bodyStyle === 'billet_block' ? `<label class="pps-check"><input type="checkbox" data-param="includeMountHole" data-kind="bool" ${params.includeMountHole ? 'checked' : ''} /><span>Center Mounting Hole</span></label>` : ''}
  `;

  const partBody = `
    ${groupCard(`${prefix}-ports`, isCross ? '4-Way AN Ports (AN827)' : '3-Way AN Ports (AN824)', portsBody, collapsedSet)}
    ${groupCard(`${prefix}-style`, 'Hub Style', styleBody, collapsedSet)}
  `;

  return `
    ${renderToleranceBlock(params, u, collapsedSet)}
    ${partSection(`part-an-${prefix}`, isCross ? 'AN Cross Fitting (AN827)' : 'AN Tee Fitting (AN824)', partBody, collapsedSet, u)}
  `;
}

export function renderAnDistBlockInspector(params, dims, collapsedSet) {
  const u = params.displayUnit;

  const mainBody = `
    <div class="pps-field">
      <label class="pps-label">Main End Port (ORB Female)</label>
      <select class="pps-select" data-param="mainPortId" data-kind="string">
        ${ORB_PORT_SPECS.map((p) => `<option value="${esc(p.id)}" ${p.id === params.mainPortId ? 'selected' : ''}>${esc(p.label)}</option>`).join('')}
      </select>
    </div>
    <div class="pps-seg pps-seg-full">
      <button type="button" class="pps-seg-btn ${params.endStyle === 'through' ? 'is-active' : ''}" data-set="endStyle" data-val="through">Through-Flow</button>
      <button type="button" class="pps-seg-btn ${params.endStyle === 'dead_head' ? 'is-active' : ''}" data-set="endStyle" data-val="dead_head">Dead-Head Plug</button>
    </div>
  `;

  const outBody = `
    <div class="pps-field">
      <label class="pps-label">Outlet Port Size</label>
      <select class="pps-select" data-param="outletPortId" data-kind="string">
        ${DIST_OUTLET_SPECS.map((p) => `<option value="${esc(p.id)}" ${p.id === params.outletPortId ? 'selected' : ''}>${esc(p.label)}</option>`).join('')}
      </select>
    </div>
    ${rawNumField({ key: 'outletCount', label: 'Outlet Count', value: params.outletCount, min: 2, max: 6, step: 1, defaultVal: DEFAULT_AN_DIST_BLOCK_PARAMS.outletCount })}
    <div class="pps-seg pps-seg-full">
      <button type="button" class="pps-seg-btn ${params.portLayout === 'single_side' ? 'is-active' : ''}" data-set="portLayout" data-val="single_side">Single Side</button>
      <button type="button" class="pps-seg-btn ${params.portLayout === 'dual_opposing' ? 'is-active' : ''}" data-set="portLayout" data-val="dual_opposing">Dual Opposing</button>
    </div>
    ${numField({ key: 'portSpacingMm', label: 'Port Spacing', valMm: dims.portSpacingMm, unit: u, minMm: 20, maxMm: 60, stepMm: 1, defaultVal: DEFAULT_AN_DIST_BLOCK_PARAMS.portSpacingMm })}
    <label class="pps-check"><input type="checkbox" data-param="includeGaugePort" data-kind="bool" ${params.includeGaugePort ? 'checked' : ''} /><span>1/8" NPT Front Gauge Port</span></label>
    <label class="pps-check"><input type="checkbox" data-param="includeMountEars" data-kind="bool" ${params.includeMountEars ? 'checked' : ''} /><span>Counterbored Mounting Ears</span></label>
  `;

  const partBody = `
    ${groupCard('dist-main', 'Main Gallery & End Ports', mainBody, collapsedSet)}
    ${groupCard('dist-outlets', 'Distribution Outlets', outBody, collapsedSet)}
  `;

  return `
    ${renderToleranceBlock(params, u, collapsedSet)}
    ${partSection('part-an-dist', 'AN Distribution Block', partBody, collapsedSet, u)}
  `;
}

export function renderMeasureReadoutHtml(picks, analysis, unit) {
  const fmt = (mm) => formatDim(mm, unit, unit === 'in' ? 4 : 2);
  let body = '';

  if (picks.length === 0) {
    body = `<div class="pps-hint">Click any surface, vertex, or cylinder on the part to place measurement points (up to 3).</div>`;
  } else {
    body += `<div class="pps-measure-block">
      <div><strong>Picked Points:</strong> ${picks.length} / 3</div>
      ${picks
        .map((p, i) => `<div class="pps-hint">${String.fromCharCode(65 + i)}: (${fmt(p.point.x)}, ${fmt(p.point.y)}, ${fmt(p.point.z)}) · ${esc(p.snapKind)}</div>`)
        .join('')}
    </div>`;
  }

  if (analysis.pointToPoint) {
    const p2p = analysis.pointToPoint;
    body += `<div class="pps-measure-block">
      <div class="pps-label">Point-to-Point (A → B)</div>
      <div class="pps-measure-big">${fmt(p2p.distanceMm)}</div>
      <div class="pps-hint pps-mono">ΔX ${fmt(p2p.dxMm)} · ΔY ${fmt(p2p.dyMm)} · ΔZ ${fmt(p2p.dzMm)}</div>
    </div>`;
  }

  if (analysis.caliper) {
    const c = analysis.caliper;
    const modeLabel = c.mode === 'opposing_faces' ? 'Opposing Faces' : c.mode === 'stepped_faces' ? 'Stepped Faces' : 'Same Plane';
    body += `<div class="pps-measure-block">
      <div class="pps-label">Caliper — ${modeLabel}</div>
      <div class="pps-measure-big">${fmt(c.perpendicularDistanceMm)}</div>
      <div class="pps-hint">Normal Δ ${c.normalAngleDeg.toFixed(1)}° · Lateral ${fmt(c.lateralOffsetMm)}</div>
    </div>`;
  }

  if (analysis.angle?.valid) {
    body += `<div class="pps-measure-block">
      <div class="pps-label">Angle (A–B–C)</div>
      <div class="pps-measure-big">${analysis.angle.angleDeg.toFixed(2)}°</div>
      <div class="pps-hint">Supplement: ${analysis.angle.supplementaryDeg.toFixed(2)}°</div>
    </div>`;
  }

  if (analysis.activeCircleOrCylinder) {
    const f = analysis.activeCircleOrCylinder;
    body += `<div class="pps-measure-block">
      <div class="pps-label">${f.kind === 'cylinder' ? 'Detected Cylinder' : 'Detected Circle'}${f.source === 'three_point_circle' ? ' (3-pt)' : ''}</div>
      <div class="pps-measure-big">Ø ${fmt(f.diameterMm)}</div>
      <div class="pps-hint">R ${fmt(f.radiusMm)}${f.lengthMm ? ` · L ${fmt(f.lengthMm)}` : ''}</div>
    </div>`;
  }

  return `
    <div class="pps-measure-head">
      <span>Measure Readout</span>
      <div style="display:flex;gap:8px;">
        ${picks.length > 0 ? `<button type="button" class="pps-link-btn" data-measure-act="clear">Clear</button>` : ''}
        <button type="button" class="pps-link-btn" data-measure-act="close">Close</button>
      </div>
    </div>
    ${body}
  `;
}

export function renderDataTablesHtml(opts) {
  const { activeDict, seriesFilter, filterText, unit } = opts;
  const q = filterText.trim().toLowerCase();
  const match = (str) => !q || String(str).toLowerCase().includes(q);

  const tabs = [
    ['inch', `Inch Threads (${INCH_THREADS.length})`],
    ['metric', `Metric Threads (${METRIC_THREADS.length})`],
    ['barbs', `Hose Barbs (${HOSE_BARB_SIZES.length})`],
    ['an', `AN Flare Sizes (${AN_FLARE_SIZES.length})`],
    ['inv', `Inverted Flare (${INVERTED_FLARE_SIZES.length})`]
  ];

  let tableHtml = '';

  if (activeDict === 'inch') {
    const rows = INCH_THREADS.filter((t) =>
      (seriesFilter === 'ALL' || t.series === seriesFilter) &&
      match(`${t.nominalLabel} ${t.series} ${t.defaultTpi} ${t.notes}`)
    );
    tableHtml = `
      <thead><tr><th>Nominal Size</th><th>Series</th><th>Actual Major Ø</th><th>Std TPI</th><th>Pitch (in / mm)</th><th>Minor Ø (mm)</th><th>Notes</th><th class="col-right">Action</th></tr></thead>
      <tbody>
        ${rows.map((t) => {
          const pitchMm = MM_PER_INCH / t.defaultTpi;
          const depth = (t.series === 'NPT' || t.series === 'NPS' ? 0.8 : 0.61343) * pitchMm;
          const minorMm = Math.max(1.0, t.actualMajorDiaMm - 2 * depth);
          return `<tr>
            <td class="pps-mono"><strong>${esc(t.nominalLabel)}</strong></td>
            <td>${esc(t.series)}</td>
            <td class="pps-mono">${t.actualMajorDiaIn.toFixed(3)}" (${t.actualMajorDiaMm.toFixed(2)} mm)</td>
            <td class="pps-mono">${t.defaultTpi}</td>
            <td class="pps-mono">${(1 / t.defaultTpi).toFixed(4)}" / ${pitchMm.toFixed(3)} mm</td>
            <td class="pps-mono">${minorMm.toFixed(2)} mm</td>
            <td class="pps-wrap">${esc(t.notes)}</td>
            <td class="col-right"><button type="button" class="pps-load-row-btn" data-load-kind="inch" data-load-id="${esc(t.id)}">Load Thread</button></td>
          </tr>`;
        }).join('') || `<tr><td colspan="8" style="text-align:center;color:var(--text-muted);padding:24px;">No matching threads.</td></tr>`}
      </tbody>
    `;
  } else if (activeDict === 'metric') {
    const rows = METRIC_THREADS.filter((t) => match(`${t.designation} ${t.coarsePitchMm} ${t.finePitchesMm.join(' ')} ${t.notes}`));
    tableHtml = `
      <thead><tr><th>Designation</th><th>Major Ø</th><th>Coarse Pitch</th><th>Fine Pitches</th><th>Notes</th><th class="col-right">Action</th></tr></thead>
      <tbody>
        ${rows.map((t) => `<tr>
          <td class="pps-mono"><strong>${esc(t.designation)}</strong></td>
          <td class="pps-mono">${formatDim(t.majorDiaMm, unit)}</td>
          <td class="pps-mono">${t.coarsePitchMm} mm</td>
          <td class="pps-mono">${t.finePitchesMm.join(', ')} mm</td>
          <td class="pps-wrap">${esc(t.notes)}</td>
          <td class="col-right"><button type="button" class="pps-load-row-btn" data-load-kind="metric" data-load-id="${esc(t.id)}">Load Thread</button></td>
        </tr>`).join('') || `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:24px;">No matching metric threads.</td></tr>`}
      </tbody>
    `;
  } else if (activeDict === 'barbs') {
    const rows = HOSE_BARB_SIZES.filter((b) => match(`${b.label} ${b.system}`));
    tableHtml = `
      <thead><tr><th>Size</th><th>System</th><th>Nominal ID</th><th>Oversize</th><th>Ribs</th><th>Barb Length</th><th>Neck Length</th><th class="col-right">Action</th></tr></thead>
      <tbody>
        ${rows.map((b) => `<tr>
          <td class="pps-mono"><strong>${esc(b.label)}</strong></td>
          <td>${b.system === 'inch' ? 'Inch' : 'Metric'}</td>
          <td class="pps-mono">${formatDim(b.nominalIdMm, unit, 3)}</td>
          <td class="pps-mono">${formatDim(b.recommendedOversizeMm, unit)}</td>
          <td class="pps-mono">${b.recommendedRibCount}</td>
          <td class="pps-mono">${formatDim(b.recommendedBarbLengthMm, unit)}</td>
          <td class="pps-mono">${formatDim(b.recommendedNeckLengthMm, unit)}</td>
          <td class="col-right"><button type="button" class="pps-load-row-btn" data-load-kind="barb" data-load-id="${esc(b.id)}">Load Barb</button></td>
        </tr>`).join('') || `<tr><td colspan="8" style="text-align:center;color:var(--text-muted);padding:24px;">No matching hose barbs.</td></tr>`}
      </tbody>
    `;
  } else if (activeDict === 'an') {
    const rows = AN_FLARE_SIZES.filter((s) => match(`${s.dashLabel} ${s.threadLabel} ${s.tubeOdLabel} ${s.notes}`));
    tableHtml = `
      <thead><tr><th>Dash</th><th>Tube OD</th><th>Thread</th><th>Major Ø</th><th>Hex AF</th><th>Thread Depth</th><th>Notes</th><th class="col-right">Action</th></tr></thead>
      <tbody>
        ${rows.map((s) => `<tr>
          <td class="pps-mono"><strong>${esc(s.dashLabel)}</strong></td>
          <td class="pps-mono">${esc(s.tubeOdLabel)}</td>
          <td class="pps-mono">${esc(s.threadLabel)}</td>
          <td class="pps-mono">${formatDim(s.majorDiaMm, unit, 3)}</td>
          <td class="pps-mono">${formatDim(s.hexAcrossFlatsMm, unit, 3)}</td>
          <td class="pps-mono">${formatDim(s.recommendedThreadDepthMm, unit)}</td>
          <td class="pps-wrap">${esc(s.notes)}</td>
          <td class="col-right"><button type="button" class="pps-load-row-btn" data-load-kind="an" data-load-id="${esc(s.id)}">Load AN Cap</button></td>
        </tr>`).join('') || `<tr><td colspan="8" style="text-align:center;color:var(--text-muted);padding:24px;">No matching AN sizes.</td></tr>`}
      </tbody>
    `;
  } else {
    const rows = INVERTED_FLARE_SIZES.filter((s) => match(`${s.threadLabel} ${s.tubeOdLabel} ${s.notes}`));
    tableHtml = `
      <thead><tr><th>Thread</th><th>Tube OD</th><th>Major Ø</th><th>TPI</th><th>Engagement</th><th>Hex AF</th><th>Notes</th><th class="col-right">Action</th></tr></thead>
      <tbody>
        ${rows.map((s) => `<tr>
          <td class="pps-mono"><strong>${esc(s.threadLabel)}</strong></td>
          <td class="pps-mono">${esc(s.tubeOdLabel)}</td>
          <td class="pps-mono">${formatDim(s.majorDiaMm, unit, 3)}</td>
          <td class="pps-mono">${s.tpi}</td>
          <td class="pps-mono">${formatDim(s.recommendedEngagementMm, unit)}</td>
          <td class="pps-mono">${formatDim(s.recommendedHexAfMm, unit, 3)}</td>
          <td class="pps-wrap">${esc(s.notes)}</td>
          <td class="col-right"><button type="button" class="pps-load-row-btn" data-load-kind="inv" data-load-id="${esc(s.id)}">Load Inv. Flare</button></td>
        </tr>`).join('') || `<tr><td colspan="8" style="text-align:center;color:var(--text-muted);padding:24px;">No matching inverted flare sizes.</td></tr>`}
      </tbody>
    `;
  }

  return `
    <div class="pps-tables-head">
      <div>
        <h2>Thread, Hose Barb &amp; AN Flare Engineering Dictionaries</h2>
        <p class="pps-tables-sub">Standardized Inch (UNC, UNF, NPT, NPS), ISO Metric (M6–M24), Hose Barb, SAE AS5202 / JIC 37° AN Flare, and SAE J512 45° Inverted Flare tables. Click any row to load it directly into the 3D Studio.</p>
      </div>
      <button type="button" class="pps-btn pps-btn-outline" data-action="download-dict-json">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
          <polyline points="7 10 12 15 17 10"></polyline>
          <line x1="12" y1="15" x2="12" y2="3"></line>
        </svg>
        <span>Download Dictionary JSON</span>
      </button>
    </div>

    <div class="pps-tables-toolbar">
      <div class="pps-dict-tabs" role="tablist">
        ${tabs.map(([id, label]) => `<button type="button" role="tab" aria-selected="${activeDict === id}" class="pps-dict-tab ${activeDict === id ? 'is-active' : ''}" data-dict-tab="${id}">${esc(label)}</button>`).join('')}
      </div>
      <div class="pps-dict-filters">
        ${
          activeDict === 'inch'
            ? `<select id="tablesSeriesSelect" class="pps-select" style="width:auto;min-width:130px;">
                ${['ALL', 'UNC', 'UNF', 'NPT', 'NPS']
                  .map((s) => `<option value="${s}" ${seriesFilter === s ? 'selected' : ''}>${s === 'ALL' ? 'All Series' : s}</option>`)
                  .join('')}
              </select>`
            : ''
        }
        <input id="tablesSearchInput" class="pps-input" style="width:220px;" type="search" placeholder="Search size or pitch…" value="${esc(filterText)}" />
      </div>
    </div>

    <div class="pps-table-card">
      <div class="pps-table-scroll">
        <table class="pps-table">${tableHtml}</table>
      </div>
    </div>
  `;
}

export { inToMm };
