import { DEFAULT_FITTING_PARAMS } from './fittingMath.js';
import { DEFAULT_AN_CAP_PARAMS } from './anCapMath.js';
import { DEFAULT_INVERTED_FLARE_AN_PARAMS } from './invertedFlareAnMath.js';
import { DEFAULT_AN_SWIVEL_PARAMS } from './anSwivelHoseEnd.js';
import { DEFAULT_AN_CROSS_PARAMS, DEFAULT_AN_TEE_PARAMS } from './anTeeCross.js';
import { DEFAULT_AN_DIST_BLOCK_PARAMS } from './anDistributionBlock.js';
import {
  DEFAULT_EDGE_FINISH_PARAMS,
  clampEdgeFinishSegments,
  clampEdgeFinishSize
} from './edgeFinish.js';
import { DEFAULT_SHADING_OPTIONS } from './meshModifier.js';

export const PART_JSON_SCHEMA = 'parametric-part-studio-v1';

const DEFAULTS_BY_PART_ID = {
  thread_barb_adapter: DEFAULT_FITTING_PARAMS,
  an_flare_cap: DEFAULT_AN_CAP_PARAMS,
  inverted_flare_an_adapter: DEFAULT_INVERTED_FLARE_AN_PARAMS,
  an_swivel_hose_end: DEFAULT_AN_SWIVEL_PARAMS,
  an_tee_fitting: DEFAULT_AN_TEE_PARAMS,
  an_cross_fitting: DEFAULT_AN_CROSS_PARAMS,
  an_distribution_block: DEFAULT_AN_DIST_BLOCK_PARAMS
};

const VALID_PART_IDS = new Set(Object.keys(DEFAULTS_BY_PART_ID));

function sanitizeEdgeFinish(raw) {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_EDGE_FINISH_PARAMS };
  const mode =
    raw.mode === 'chamfer' || raw.mode === 'fillet' || raw.mode === 'none'
      ? raw.mode
      : DEFAULT_EDGE_FINISH_PARAMS.mode;
  const scope =
    raw.scope === 'all' ||
    raw.scope === 'hex' ||
    raw.scope === 'shoulders' ||
    raw.scope === 'rims' ||
    raw.scope === 'manual'
      ? raw.scope
      : DEFAULT_EDGE_FINISH_PARAMS.scope;
  const sizeMm =
    typeof raw.sizeMm === 'number' && Number.isFinite(raw.sizeMm)
      ? clampEdgeFinishSize(raw.sizeMm, 3.0)
      : DEFAULT_EDGE_FINISH_PARAMS.sizeMm;
  const segments =
    typeof raw.segments === 'number' && Number.isFinite(raw.segments)
      ? clampEdgeFinishSegments(raw.segments)
      : DEFAULT_EDGE_FINISH_PARAMS.segments;
  const manualEdgeIds = Array.isArray(raw.manualEdgeIds)
    ? Array.from(
        new Set(raw.manualEdgeIds.filter((id) => typeof id === 'string' && id.trim().length > 0))
      )
    : [];
  return { mode, scope, sizeMm, segments, manualEdgeIds };
}

function sanitizeShading(raw) {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_SHADING_OPTIONS };
  const shadeSmooth =
    typeof raw.shadeSmooth === 'boolean' ? raw.shadeSmooth : DEFAULT_SHADING_OPTIONS.shadeSmooth;
  const edgeSplit =
    typeof raw.edgeSplit === 'boolean' ? raw.edgeSplit : DEFAULT_SHADING_OPTIONS.edgeSplit;
  const splitAngleDeg =
    typeof raw.splitAngleDeg === 'number' && Number.isFinite(raw.splitAngleDeg)
      ? Math.max(0, Math.min(180, raw.splitAngleDeg))
      : DEFAULT_SHADING_OPTIONS.splitAngleDeg;
  return { shadeSmooth, edgeSplit, splitAngleDeg };
}

function mergeFiniteFields(defaults, incoming) {
  const result = { ...defaults };
  for (const key of Object.keys(defaults)) {
    if (!(key in incoming)) continue;
    const defaultVal = defaults[key];
    const nextVal = incoming[key];
    if (key === 'edgeFinish') {
      result[key] = sanitizeEdgeFinish(nextVal);
    } else if (defaultVal === null) {
      if (nextVal === null || (typeof nextVal === 'number' && Number.isFinite(nextVal))) {
        result[key] = nextVal;
      }
    } else if (typeof defaultVal === 'number') {
      if (typeof nextVal === 'number' && Number.isFinite(nextVal)) {
        result[key] = nextVal;
      }
    } else if (typeof defaultVal === 'boolean') {
      if (typeof nextVal === 'boolean') {
        result[key] = nextVal;
      }
    } else if (typeof defaultVal === 'string') {
      if (typeof nextVal === 'string') {
        result[key] = nextVal;
      }
    }
  }
  return result;
}

export function serializePartToJson(input) {
  const doc = {
    schema: PART_JSON_SCHEMA,
    version: 1,
    exportedAt: new Date().toISOString(),
    partId: input.partId,
    partTitle: input.partTitle,
    params: input.params,
    shading: sanitizeShading(input.shading)
  };
  return JSON.stringify(doc, null, 2);
}

export function parseAndValidatePartJson(rawText) {
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'Invalid JSON file: could not parse JSON syntax.' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Invalid part file: expected a JSON object.' };
  }

  if (parsed.schema !== undefined && parsed.schema !== PART_JSON_SCHEMA) {
    return {
      ok: false,
      error: `Unsupported file schema "${String(parsed.schema)}". Expected a Parametric Part Studio JSON file.`
    };
  }

  if (typeof parsed.partId !== 'string' || !VALID_PART_IDS.has(parsed.partId)) {
    return {
      ok: false,
      error: 'Missing or unsupported part generator ID in JSON file.'
    };
  }

  if (!parsed.params || typeof parsed.params !== 'object' || Array.isArray(parsed.params)) {
    return { ok: false, error: 'Missing parametric configuration ("params") in JSON file.' };
  }

  const partId = parsed.partId;
  const rawParams = parsed.params;

  const params = mergeFiniteFields(DEFAULTS_BY_PART_ID[partId] || DEFAULT_FITTING_PARAMS, rawParams);

  return {
    ok: true,
    data: {
      schema: PART_JSON_SCHEMA,
      version: 1,
      exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
      partId,
      partTitle: typeof parsed.partTitle === 'string' ? parsed.partTitle : 'Imported Part',
      params,
      shading: sanitizeShading(parsed.shading)
    }
  };
}
