import { createPureCenterlineEvaluator } from './invertedFlareAnMath.js';

function makeCirclePolylineX(x, radius, segments = 48) {
  const pts = [];
  for (let i = 0; i <= segments; i++) {
    const theta = (i / segments) * Math.PI * 2;
    pts.push([x, radius * Math.cos(theta), radius * Math.sin(theta)]);
  }
  return pts;
}

function makeHexPolylineX(x, circumRadiusMm) {
  const pts = [];
  for (let k = 0; k <= 6; k++) {
    const theta = Math.PI / 6 + (k % 6) * (Math.PI / 3);
    pts.push([x, circumRadiusMm * Math.cos(theta), circumRadiusMm * Math.sin(theta)]);
  }
  return pts;
}

function makeSweptCirclePolyline(frame, radius, segments = 48) {
  const pts = [];
  const [px, py, pz] = frame.pos;
  const [nx, ny, nz] = frame.normal;
  const [bx, by, bz] = frame.binormal;
  for (let i = 0; i <= segments; i++) {
    const theta = (i / segments) * Math.PI * 2;
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    pts.push([px + radius * (c * nx + s * bx), py + radius * (c * ny + s * by), pz + radius * (c * nz + s * bz)]);
  }
  return pts;
}

function makeSweptHexPolyline(frame, circumRadiusMm) {
  const pts = [];
  const [px, py, pz] = frame.pos;
  const [nx, ny, nz] = frame.normal;
  const [bx, by, bz] = frame.binormal;
  for (let k = 0; k <= 6; k++) {
    const theta = Math.PI / 6 + (k % 6) * (Math.PI / 3);
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    pts.push([
      px + circumRadiusMm * (c * nx + s * bx),
      py + circumRadiusMm * (c * ny + s * by),
      pz + circumRadiusMm * (c * nz + s * bz)
    ]);
  }
  return pts;
}

function makeSweptPoint(frame, radius, theta) {
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  return [
    frame.pos[0] + radius * (c * frame.normal[0] + s * frame.binormal[0]),
    frame.pos[1] + radius * (c * frame.normal[1] + s * frame.binormal[1]),
    frame.pos[2] + radius * (c * frame.normal[2] + s * frame.binormal[2])
  ];
}

export function extractBarbFittingEdges(dims) {
  const { barb, thread, hex, axialLayout } = dims;
  const ch = Math.min(hex.chamferMm, hex.lengthMm * 0.32);
  const rHexEdge = hex.circumRadiusMm + 0.04;
  const rNose = barb.noseStartOdMm * 0.5 + 0.04;
  const rRoot = barb.rootOdMm * 0.5 + 0.04;
  const rThreadMinorBase = thread.effectiveMinorMm * 0.5 + 0.04;
  const taperSlope = thread.tapered ? Math.tan((thread.taperHalfAngleDeg * Math.PI) / 180) : 0;
  const rThreadMinorTip =
    Math.max(dims.bore.effectiveDiameterMm * 0.5 + 0.35, thread.effectiveMinorMm * 0.5 - taperSlope * thread.lengthMm) + 0.04;

  const cornerLines = [];
  for (let k = 0; k < 6; k++) {
    const theta = Math.PI / 6 + k * (Math.PI / 3);
    const y = rHexEdge * Math.cos(theta);
    const z = rHexEdge * Math.sin(theta);
    cornerLines.push([[axialLayout.hexStartX + ch, y, z], [axialLayout.hexEndX - ch, y, z]]);
  }

  return [
    { id: 'barb_nose_rim', label: 'Barb Entry Rim', category: 'rims', polylines: [makeCirclePolylineX(axialLayout.barbTipX + 0.25, rNose)] },
    { id: 'barb_neck_shoulder', label: 'Barb-to-Hex Shoulder', category: 'shoulders', polylines: [makeCirclePolylineX(axialLayout.neckEndX, rRoot)] },
    { id: 'hex_barb_face', label: 'Hex Face — Barb Side', category: 'hex', polylines: [makeHexPolylineX(axialLayout.hexStartX + ch * 0.9, rHexEdge)] },
    { id: 'hex_vertical_corners', label: 'Hex Wrench Corners (6×)', category: 'hex', polylines: cornerLines },
    { id: 'hex_thread_face', label: 'Hex Face — Thread Side', category: 'hex', polylines: [makeHexPolylineX(axialLayout.hexEndX - ch * 0.9, rHexEdge)] },
    { id: 'thread_shoulder', label: 'Thread Base Shoulder', category: 'shoulders', polylines: [makeCirclePolylineX(axialLayout.hexEndX + 0.25, rThreadMinorBase)] },
    { id: 'thread_tip_rim', label: 'Thread Lead Rim', category: 'rims', polylines: [makeCirclePolylineX(axialLayout.threadEndX - 0.25, rThreadMinorTip)] }
  ];
}

export function extractAnCapEdges(dims) {
  const { hex, axialLayout, capStyle } = dims;
  const ch = hex.chamferMm;
  const rHexEdge = hex.circumRadiusMm + 0.04;
  const xStart = axialLayout.capClosedX;
  const xHexEnd = capStyle === 'hex_with_skirt' ? axialLayout.hexEndX : axialLayout.openFaceX;

  const cornerLines = [];
  for (let k = 0; k < 6; k++) {
    const theta = Math.PI / 6 + k * (Math.PI / 3);
    const y = rHexEdge * Math.cos(theta);
    const z = rHexEdge * Math.sin(theta);
    cornerLines.push([[xStart + ch, y, z], [xHexEnd - ch, y, z]]);
  }

  const edges = [
    { id: 'cap_closed_face', label: 'Hex Closed End Bevel', category: 'hex', polylines: [makeHexPolylineX(xStart + ch * 0.9, rHexEdge)] },
    { id: 'hex_vertical_corners', label: 'Hex Wrench Corners (6×)', category: 'hex', polylines: cornerLines }
  ];

  if (capStyle === 'hex_with_skirt') {
    const rSkirt = dims.skirtOdMm * 0.5 + 0.04;
    edges.push(
      { id: 'hex_skirt_face', label: 'Hex-to-Skirt Bevel', category: 'hex', polylines: [makeHexPolylineX(axialLayout.hexEndX - ch * 0.9, rHexEdge)] },
      { id: 'hex_skirt_shoulder', label: 'Hex-to-Skirt Step', category: 'shoulders', polylines: [makeCirclePolylineX(axialLayout.hexEndX + 0.15, rSkirt)] },
      { id: 'skirt_open_rim', label: 'Skirt Entry Rim', category: 'rims', polylines: [makeCirclePolylineX(axialLayout.openFaceX - 0.15, rSkirt)] }
    );
  } else {
    edges.push({ id: 'cap_open_face', label: 'Hex Open End Bevel', category: 'hex', polylines: [makeHexPolylineX(axialLayout.openFaceX - ch * 0.9, rHexEdge)] });
  }

  return edges;
}

export function extractInvertedFlareAnEdges(dims) {
  const evalFrame = createPureCenterlineEvaluator(dims);
  const { invEnd, anEnd, hex, swivel, routing } = dims;
  const edges = [];

  if (invEnd.gender === 'female') {
    const rBoss = invEnd.bossOuterDiaMm * 0.5 + 0.04;
    edges.push(
      { id: 'inv_boss_rim', label: 'Inv. Flare Front Rim', category: 'rims', polylines: [makeSweptCirclePolyline(evalFrame(0.2), rBoss)] },
      { id: 'inv_boss_shoulder', label: 'Inv. Boss-to-Neck Shoulder', category: 'shoulders', polylines: [makeSweptCirclePolyline(evalFrame(Math.max(0.5, routing.sInvBodyStart - 0.9)), rBoss)] }
    );
  } else {
    const rInvMinor = invEnd.effectiveMinorMm * 0.5 + 0.04;
    edges.push({ id: 'inv_boss_rim', label: 'Inv. Flare Nose Rim', category: 'rims', polylines: [makeSweptCirclePolyline(evalFrame(0.25), rInvMinor)] });
  }

  if (hex.enabled) {
    const ch = hex.chamferMm;
    const rHexEdge = hex.circumRadiusMm + 0.04;
    const fStart = evalFrame(hex.startS + ch * 0.9);
    const fEnd = evalFrame(hex.endS - ch * 0.9);
    const fCorner0 = evalFrame(hex.startS + ch);
    const fCorner1 = evalFrame(hex.endS - ch);

    const cornerLines = [];
    for (let k = 0; k < 6; k++) {
      const theta = Math.PI / 6 + k * (Math.PI / 3);
      cornerLines.push([makeSweptPoint(fCorner0, rHexEdge, theta), makeSweptPoint(fCorner1, rHexEdge, theta)]);
    }

    edges.push(
      { id: 'hex_inv_face', label: 'Hex Boss — Inv. Side', category: 'hex', polylines: [makeSweptHexPolyline(fStart, rHexEdge)] },
      { id: 'hex_vertical_corners', label: 'Hex Boss Corners (6×)', category: 'hex', polylines: cornerLines },
      { id: 'hex_an_face', label: 'Hex Boss — AN Side', category: 'hex', polylines: [makeSweptHexPolyline(fEnd, rHexEdge)] }
    );
  }

  if (swivel.side !== 'none') {
    const s0 = swivel.collarStartS;
    const s1 = swivel.collarEndS;
    const bandEnd = s0 + Math.min(2.1, (s1 - s0) * 0.26);
    const fBand = evalFrame(bandEnd + 0.45);
    const fTail = evalFrame(s1 - 0.55);
    const rSwivel = swivel.collarCircumRadiusMm + 0.04;
    const swivelPolys = [makeSweptHexPolyline(fBand, rSwivel), makeSweptHexPolyline(fTail, rSwivel)];
    for (let k = 0; k < 6; k++) {
      const theta = Math.PI / 6 + k * (Math.PI / 3);
      swivelPolys.push([makeSweptPoint(fBand, rSwivel, theta), makeSweptPoint(fTail, rSwivel, theta)]);
    }
    edges.push({ id: 'swivel_hex_edges', label: 'Swivel Collar Hex Edges', category: 'hex', polylines: swivelPolys });
  }

  edges.push({
    id: 'an_cone_rim',
    label: 'AN 37° Nose Rim',
    category: 'rims',
    polylines: [makeSweptCirclePolyline(evalFrame(routing.totalCenterlineLengthMm - 0.15), anEnd.cone37TipOdMm * 0.5 + 0.04)]
  });

  return edges;
}

export function extractSelectableEdgesForPart(partId, dims) {
  if (partId === 'thread_barb_adapter') return extractBarbFittingEdges(dims);
  if (partId === 'an_flare_cap') return extractAnCapEdges(dims);
  if (partId === 'inverted_flare_an_adapter') return extractInvertedFlareAnEdges(dims);
  return [];
}

export function closestRayToSegment(rayOrigin, rayDir, a, b) {
  const ux = rayDir[0], uy = rayDir[1], uz = rayDir[2];
  const vx = b[0] - a[0], vy = b[1] - a[1], vz = b[2] - a[2];
  const wx = rayOrigin[0] - a[0], wy = rayOrigin[1] - a[1], wz = rayOrigin[2] - a[2];

  const aDot = ux * ux + uy * uy + uz * uz;
  const bDot = ux * vx + uy * vy + uz * vz;
  const cDot = vx * vx + vy * vy + vz * vz;
  const dDot = ux * wx + uy * wy + uz * wz;
  const eDot = vx * wx + vy * wy + vz * wz;

  const denom = aDot * cDot - bDot * bDot;
  let sc, tc;

  if (cDot < 1e-10) {
    tc = 0;
    sc = Math.max(0, -dDot / Math.max(1e-10, aDot));
  } else if (denom < 1e-8) {
    sc = 0;
    tc = Math.max(0, Math.min(1, eDot / cDot));
  } else {
    sc = (bDot * eDot - cDot * dDot) / denom;
    tc = (aDot * eDot - bDot * dDot) / denom;
    if (sc < 0) {
      sc = 0;
      tc = Math.max(0, Math.min(1, eDot / cDot));
    }
    if (tc < 0) {
      tc = 0;
      sc = Math.max(0, -dDot / Math.max(1e-10, aDot));
    } else if (tc > 1) {
      tc = 1;
      sc = Math.max(0, (-dDot + bDot) / Math.max(1e-10, aDot));
    }
  }

  const rx = rayOrigin[0] + sc * ux, ry = rayOrigin[1] + sc * uy, rz = rayOrigin[2] + sc * uz;
  const sx = a[0] + tc * vx, sy = a[1] + tc * vy, sz = a[2] + tc * vz;
  const dx = rx - sx, dy = ry - sy, dz = rz - sz;

  return { distSq: dx * dx + dy * dy + dz * dz, tRay: sc, closestOnSegment: [sx, sy, sz] };
}

export function pickSelectableEdgeFromRay(rayOrigin, rayDir, edges, maxRayDistMm, meshHitPoint, depthBiasMm = 1.6) {
  const maxDistSq = maxRayDistMm * maxRayDistMm;
  let meshHitDepth = Infinity;
  if (meshHitPoint) {
    meshHitDepth =
      (meshHitPoint[0] - rayOrigin[0]) * rayDir[0] +
      (meshHitPoint[1] - rayOrigin[1]) * rayDir[1] +
      (meshHitPoint[2] - rayOrigin[2]) * rayDir[2];
  }

  let bestEdge = null;
  let bestDistSq = maxDistSq;
  let bestPoint = [0, 0, 0];

  for (const edge of edges) {
    for (const poly of edge.polylines) {
      for (let i = 0; i < poly.length - 1; i++) {
        const res = closestRayToSegment(rayOrigin, rayDir, poly[i], poly[i + 1]);
        if (res.distSq > bestDistSq) continue;
        if (meshHitPoint) {
          const segDepth =
            (res.closestOnSegment[0] - rayOrigin[0]) * rayDir[0] +
            (res.closestOnSegment[1] - rayOrigin[1]) * rayDir[1] +
            (res.closestOnSegment[2] - rayOrigin[2]) * rayDir[2];
          if (segDepth > meshHitDepth + depthBiasMm) continue;
        }
        bestDistSq = res.distSq;
        bestEdge = edge;
        bestPoint = res.closestOnSegment;
      }
    }
  }

  if (!bestEdge) return null;
  return { edge: bestEdge, rayDistanceMm: Math.sqrt(bestDistSq), closestPointOnEdge: bestPoint };
}
