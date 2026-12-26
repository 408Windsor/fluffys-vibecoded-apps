/**
 * Parametric Corner / Edge Finish Tool (Chamfer & Fillet)
 */

export const DEFAULT_EDGE_FINISH_PARAMS = {
  mode: 'none',
  scope: 'all',
  sizeMm: 0.5,
  segments: 6,
  manualEdgeIds: []
};

export function scopeMatches(scope, target) {
  return scope === 'all' || scope === target;
}

export function edgeMatches(edgeFinish, category, edgeId) {
  if (!edgeFinish || edgeFinish.mode === 'none') return false;
  if (edgeFinish.scope === 'manual') {
    return Array.isArray(edgeFinish.manualEdgeIds) && edgeFinish.manualEdgeIds.includes(edgeId);
  }
  return scopeMatches(edgeFinish.scope, category);
}

export function anyEdgeMatches(edgeFinish, category, edgeIds) {
  if (!edgeFinish || edgeFinish.mode === 'none') return false;
  if (edgeFinish.scope === 'manual') {
    if (!Array.isArray(edgeFinish.manualEdgeIds) || edgeFinish.manualEdgeIds.length === 0) return false;
    return edgeIds.some((id) => edgeFinish.manualEdgeIds.includes(id));
  }
  return scopeMatches(edgeFinish.scope, category);
}

export function clampEdgeFinishSize(requestedSizeMm, maxSafeMm = 2.5) {
  if (isNaN(requestedSizeMm) || requestedSizeMm <= 0) return 0.1;
  const safeUpper = Math.max(0.15, maxSafeMm);
  return Math.max(0.05, Math.min(safeUpper, requestedSizeMm));
}

export function clampEdgeFinishSegments(segments) {
  if (isNaN(segments) || segments < 2) return 2;
  if (segments > 24) return 24;
  return Math.round(segments);
}

export function generateConcaveShoulderFillet(xStep, rLow, rHigh, radius, segments) {
  const R = Math.min(radius, (rHigh - rLow) * 0.45);
  if (R < 0.05) return [[xStep, rLow]];

  const pts = [];
  const segs = clampEdgeFinishSegments(segments);
  for (let i = 0; i <= segs; i++) {
    const t = -Math.PI * 0.5 + (i / segs) * (Math.PI * 0.5);
    const x = xStep - R + R * Math.cos(t);
    const r = rLow + R + R * Math.sin(t);
    pts.push([x, r]);
  }
  return pts;
}

export function generateConvexRimFillet(xEnd, rOuter, radius, segments) {
  const R = Math.max(0.05, radius);
  const pts = [];
  const segs = clampEdgeFinishSegments(segments);
  for (let i = 0; i <= segs; i++) {
    const t = Math.PI * 0.5 - (i / segs) * (Math.PI * 0.5);
    const x = xEnd - R + R * Math.cos(t);
    const r = rOuter - R + R * Math.sin(t);
    pts.push([x, r]);
  }
  return pts;
}

export function generateShoulderChamfer(xStep, rLow, rHigh, width) {
  const w = Math.min(width, (rHigh - rLow) * 0.5);
  if (w < 0.05) return [[xStep, rLow]];
  return [
    [xStep - w, rLow],
    [xStep, rLow + w]
  ];
}

export function generateRimChamfer(xEnd, rOuter, width) {
  const w = Math.max(0.05, width);
  return [
    [xEnd - w, rOuter],
    [xEnd, rOuter - w]
  ];
}
