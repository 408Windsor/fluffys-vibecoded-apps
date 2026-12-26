import * as THREE from 'three';
import {
  edgeMatches,
  generateConcaveShoulderFillet,
  generateConvexRimFillet,
  generateShoulderChamfer
} from './edgeFinish.js';
import {
  applyShadeSmoothAndEdgeSplit,
  buildMeshAdjacencyCache
} from './meshModifier.js';

function createBrushedMetalTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y++) {
      const n = Math.sin(y * 1.7) * 14 + Math.cos(y * 4.3) * 10 + Math.sin(y * 11.1) * 6;
      const v = Math.max(40, Math.min(220, Math.round(128 + n)));
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(0, y, 256, 1);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 6);
  return tex;
}

let cachedBrushTex = null;
function getBrushTexture() {
  if (!cachedBrushTex && typeof document !== 'undefined') {
    cachedBrushTex = createBrushedMetalTexture();
  }
  return cachedBrushTex;
}

const cachedMaterials = new Map();

export function createFittingMaterials(finish, wireframe, isSoftwareGl) {
  const key = `${finish}|${Boolean(wireframe)}|${Boolean(isSoftwareGl)}`;
  const existing = cachedMaterials.get(key);
  if (existing) return existing;

  // Avoid polar-UV anisotropy & strong radial bump maps that cause starburst streaks
  // and seam stripes on turned hex faces. Smooth satin PBR reads like real CNC billet.
  const palettes = {
    brass: { bodyColor: 0xd8b058, accentColor: 0xb98c35, metalness: 0.90, roughnessBody: 0.25, roughnessAccent: 0.42 },
    stainless: { bodyColor: 0xcfd6de, accentColor: 0x9aa6b4, metalness: 0.92, roughnessBody: 0.23, roughnessAccent: 0.40 },
    anodized: { bodyColor: 0x3f5066, accentColor: 0x263345, metalness: 0.78, roughnessBody: 0.30, roughnessAccent: 0.48 },
    nylon: { bodyColor: 0xe6e4de, accentColor: 0xcfcac0, metalness: 0.03, roughnessBody: 0.56, roughnessAccent: 0.74 }
  };
  const p = palettes[finish] || palettes.brass;
  const side = THREE.DoubleSide;

  const primaryMat = new THREE.MeshStandardMaterial({
    color: p.bodyColor,
    metalness: p.metalness,
    roughness: p.roughnessBody,
    wireframe,
    side
  });

  const secondaryMat = new THREE.MeshStandardMaterial({
    color: p.accentColor,
    metalness: Math.max(0.02, p.metalness - 0.14),
    roughness: p.roughnessAccent,
    wireframe,
    side
  });

  const pair = { primaryMat, secondaryMat };
  cachedMaterials.set(key, pair);
  return pair;
}

export function hexPolarRadius(theta, acrossFlats) {
  const sector = Math.PI / 3;
  let a = ((theta % sector) + sector) % sector;
  if (a > sector / 2) a -= sector;
  return (acrossFlats * 0.5) / Math.cos(a);
}

export function hexProfileRadius(theta, acrossFlats, edgeFinish, edgeId = 'hex_vertical_corners') {
  const baseR = hexPolarRadius(theta, acrossFlats);
  if (!edgeMatches(edgeFinish, 'hex', edgeId)) return baseR;

  const sector = Math.PI / 3;
  let a = ((theta % sector) + sector) % sector;
  if (a > sector / 2) a -= sector;
  const alpha = Math.abs(a);
  const H = acrossFlats * 0.5;
  const tan30 = Math.tan(Math.PI / 6);

  if (edgeFinish.mode === 'chamfer') {
    const rCorner = H / Math.cos(Math.PI / 6);
    const bevel = Math.max(0, Math.min(edgeFinish.sizeMm, H * 0.5));
    const rChamferCut = (rCorner - bevel) / Math.max(0.5, Math.cos(Math.PI / 6 - alpha));
    return Math.min(baseR, rChamferCut);
  }

  // Exact tangent corner fillet matching Blender's Bevel tool:
  // Circle centered on the corner bisector at (cx, cy) tangent to x = H and the adjacent face.
  const R = Math.max(0, Math.min(edgeFinish.sizeMm, H * 0.85));
  if (R < 1e-5) return baseR;
  const cx = H - R;
  const cy = cx * tan30;
  const alphaTan = Math.atan2(cy, H);

  // Straight flat face outside the corner fillet arc zone
  if (alpha <= alphaTan) return baseR;

  const cDotU = cx * Math.cos(alpha) + cy * Math.sin(alpha);
  const cSq = cx * cx + cy * cy;
  const disc = cDotU * cDotU - (cSq - R * R);
  if (disc >= 0) return Math.min(baseR, cDotU + Math.sqrt(disc));
  return baseR;
}

export function computeHexEndBevelRadius(edgeDist, ch, rInnerFlat, rCircum, edgeFinish, edgeId = 'hex_end_face') {
  const t = Math.max(0, Math.min(1, ch > 1e-5 ? edgeDist / ch : 1));
  if (edgeFinish && edgeFinish.mode === 'fillet' && edgeMatches(edgeFinish, 'hex', edgeId)) {
    return rInnerFlat + Math.sin(t * Math.PI * 0.5) * (rCircum - rInnerFlat);
  }
  return rInnerFlat + t * (rCircum - rInnerFlat);
}

export function buildHollowProfileSolid(outerPoints, borePoints, radialAngles, cutaway, outerRadiusOverride) {
  const loop = [...outerPoints, ...[...borePoints].reverse()];
  const m = loop.length;
  const fullCircleClosed = !cutaway && radialAngles.length > 3 && Math.abs((radialAngles[radialAngles.length - 1] - radialAngles[0]) - Math.PI * 2) < 1e-4;
  const n = fullCircleClosed ? radialAngles.length - 1 : radialAngles.length;

  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i < n; i++) {
    const theta = radialAngles[i];
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    const u = i / Math.max(1, fullCircleClosed ? n : n - 1);

    for (let j = 0; j < m; j++) {
      const [x, baseR] = loop[j];
      const isOuter = j < outerPoints.length;
      const r = isOuter && outerRadiusOverride ? outerRadiusOverride(x, theta, baseR) : baseR;
      positions.push(x, r * cosT, r * sinT);
      uvs.push(u, j / m);
    }
  }

  const stripCount = fullCircleClosed ? n : n - 1;
  for (let i = 0; i < stripCount; i++) {
    const iNext = fullCircleClosed ? (i + 1) % n : i + 1;
    for (let j = 0; j < m; j++) {
      const jNext = (j + 1) % m;
      const a = i * m + j;
      const b = iNext * m + j;
      const c = iNext * m + jNext;
      const d = i * m + jNext;
      indices.push(a, b, c);
      indices.push(a, c, d);
    }
  }

  if (cutaway && outerPoints.length >= 2 && borePoints.length >= 2) {
    const addCapFace = (theta, flipWinding) => {
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const rawContour = [];
      for (let j = 0; j < outerPoints.length; j++) {
        const [x, baseR] = outerPoints[j];
        const rOut = outerRadiusOverride ? outerRadiusOverride(x, theta, baseR) : baseR;
        rawContour.push(new THREE.Vector2(x, rOut));
      }
      for (let j = borePoints.length - 1; j >= 0; j--) {
        const [x, rIn] = borePoints[j];
        rawContour.push(new THREE.Vector2(x, rIn));
      }

      const contour = [];
      for (const pt of rawContour) {
        const prev = contour[contour.length - 1];
        if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) > 1e-4) contour.push(pt);
      }
      if (contour.length > 2 && Math.hypot(contour[0].x - contour[contour.length - 1].x, contour[0].y - contour[contour.length - 1].y) <= 1e-4) {
        contour.pop();
      }
      if (contour.length < 3) return;

      const tris = THREE.ShapeUtils.triangulateShape(contour, []);
      const baseIdx = positions.length / 3;
      for (let j = 0; j < contour.length; j++) {
        const pt = contour[j];
        positions.push(pt.x, pt.y * cosT, pt.y * sinT);
        uvs.push(pt.x * 0.05, pt.y * 0.05);
      }
      for (const [a, b, c] of tris) {
        if (flipWinding) indices.push(baseIdx + a, baseIdx + b, baseIdx + c);
        else indices.push(baseIdx + a, baseIdx + c, baseIdx + b);
      }
    };

    addCapFace(radialAngles[0], false);
    addCapFace(radialAngles[radialAngles.length - 1], true);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

export function makeRadialAngles(segments, cutaway) {
  const start = cutaway ? Math.PI * 0.5 : 0;
  const span = cutaway ? Math.PI * 1.5 : Math.PI * 2;
  const angles = [];
  for (let i = 0; i <= segments; i++) angles.push(start + (i / segments) * span);
  return angles;
}

export function makeHexRadialAngles(cutaway, edgeFinish, edgeId = 'hex_vertical_corners') {
  const start = cutaway ? Math.PI * 0.5 : 0;
  const end = Math.PI * 2;
  const segsPerSector =
    edgeFinish && edgeFinish.mode === 'fillet' && edgeMatches(edgeFinish, 'hex', edgeId)
      ? Math.max(18, Math.min(28, edgeFinish.segments * 2))
      : 20;
  const totalSteps = segsPerSector * 6;
  const angles = [];
  for (let i = 0; i <= totalSteps; i++) {
    const theta = (i / totalSteps) * Math.PI * 2;
    if (!cutaway || (theta >= start - 1e-6 && theta <= end + 1e-6)) angles.push(theta);
  }
  return angles;
}

function buildBarbAndNeckGeometry(dims, cutaway, fast = false) {
  const { barb, bore, axialLayout, edgeFinish } = dims;
  const rBore = bore.effectiveDiameterMm / 2;
  const rCrest = barb.crestOdMm / 2;
  const rRoot = barb.rootOdMm / 2;
  const rNose = barb.noseStartOdMm / 2;

  const outer = [];
  const x0 = axialLayout.barbTipX;
  const applyRimFinish = edgeMatches(edgeFinish, 'rims', 'barb_nose_rim');
  const applyShoulderFinish = edgeMatches(edgeFinish, 'shoulders', 'barb_neck_shoulder');

  const rawTipRim = applyRimFinish
    ? Math.min(edgeFinish.sizeMm, (rNose - rBore) * 0.42, barb.noseTipLengthMm * 0.35)
    : Math.min(0.45, (rNose - rBore) * 0.35);

  if (applyRimFinish && edgeFinish.mode === 'fillet') {
    const segs = Math.max(2, edgeFinish.segments);
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * (Math.PI * 0.5);
      outer.push([x0 + rawTipRim * (1 - Math.cos(a)), rNose - rawTipRim * (1 - Math.sin(a))]);
    }
  } else {
    outer.push([x0, Math.max(rBore + 0.15, rNose - rawTipRim)]);
    outer.push([x0 + rawTipRim * 0.85, rNose]);
  }

  const xNoseEnd = x0 + barb.noseTipLengthMm;
  outer.push([xNoseEnd, rRoot + (rCrest - rRoot) * 0.82]);
  outer.push([xNoseEnd + 0.05, rRoot]);

  const ribbedSpan = barb.sectionLengthMm - barb.noseTipLengthMm;
  const ribPitch = ribbedSpan / barb.ribCount;
  const flatStep = Math.min(0.35, ribPitch * 0.12);

  for (let i = 0; i < barb.ribCount; i++) {
    const rxStart = xNoseEnd + i * ribPitch;
    const rxPeak = rxStart + ribPitch - flatStep;
    const rxEnd = rxStart + ribPitch;
    const rampRise = Math.min(rCrest - rRoot, (rxPeak - rxStart) * Math.tan((barb.rampAngleDeg * Math.PI) / 180));
    const peakR = Math.max(rRoot + 0.25, Math.min(rCrest, rRoot + rampRise));

    outer.push([rxStart + 0.05, rRoot]);
    outer.push([rxPeak, peakR]);
    outer.push([rxEnd - 0.05, rRoot]);
  }

  outer.push([axialLayout.barbEndX + 0.2, rRoot]);
  const neckFilletR = applyShoulderFinish
    ? Math.min(rRoot + Math.max(0.65, edgeFinish.sizeMm), dims.hex.acrossFlatsMm * 0.46)
    : Math.min(rRoot + 0.65, dims.hex.acrossFlatsMm * 0.46);
  if (applyShoulderFinish && neckFilletR > rRoot + 0.2) {
    if (edgeFinish.mode === 'fillet') {
      const arc = generateConcaveShoulderFillet(
        axialLayout.neckEndX + 0.04, rRoot, neckFilletR + 0.6,
        Math.min(edgeFinish.sizeMm, barb.neckLengthMm * 0.45), edgeFinish.segments
      );
      for (const pt of arc) outer.push(pt);
    } else {
      const chPts = generateShoulderChamfer(
        axialLayout.neckEndX + 0.04, rRoot, neckFilletR + 0.6,
        Math.min(edgeFinish.sizeMm, barb.neckLengthMm * 0.4)
      );
      for (const pt of chPts) outer.push(pt);
    }
  } else {
    outer.push([axialLayout.neckEndX - 0.5, rRoot]);
    outer.push([axialLayout.neckEndX + 0.05, neckFilletR]);
  }

  const boreRimChamfer = applyRimFinish ? Math.min(edgeFinish.sizeMm * 0.7, (rNose - rBore) * 0.3) : Math.min(0.45, (rNose - rBore) * 0.35);
  const boreProfile = [
    [x0, rBore + boreRimChamfer],
    [x0 + boreRimChamfer, rBore],
    [axialLayout.neckEndX + 0.05, rBore]
  ];

  return buildHollowProfileSolid(outer, boreProfile, makeRadialAngles(fast ? 24 : 72, cutaway), cutaway);
}

function buildHexCollarGeometry(dims, cutaway) {
  const { hex, bore, axialLayout, edgeFinish } = dims;
  const rBore = bore.effectiveDiameterMm / 2;
  const xStart = axialLayout.hexStartX;
  const xEnd = axialLayout.hexEndX;
  const ch = Math.min(hex.chamferMm, hex.lengthMm * 0.32);
  const baseUnselectedCh = Math.min(1.1, hex.lengthMm * 0.32);

  const hasStartFinish = edgeMatches(edgeFinish, 'hex', 'hex_barb_face');
  const hasEndFinish = edgeMatches(edgeFinish, 'hex', 'hex_thread_face');
  const chStart = edgeFinish.scope === 'manual' && !hasStartFinish ? baseUnselectedCh : ch;
  const chEnd = edgeFinish.scope === 'manual' && !hasEndFinish ? baseUnselectedCh : ch;

  const startSteps = hasStartFinish && edgeFinish.mode === 'fillet' ? Math.max(4, Math.min(12, edgeFinish.segments)) : 4;
  const endSteps = hasEndFinish && edgeFinish.mode === 'fillet' ? Math.max(4, Math.min(12, edgeFinish.segments)) : 4;
  // Consistent inscribed-circle base radius for true flat machined hex faces & uniform lathe bevel
  const H = hex.acrossFlatsMm * 0.5;
  const rStartFlat = hasStartFinish ? Math.max(rBore + 0.4, H - chStart * 0.35) : H;
  const rEndFlat = hasEndFinish ? Math.max(rBore + 0.4, H - chEnd * 0.35) : H;

  const outer = [];
  for (let i = 0; i <= startSteps; i++) {
    const dist = (i / startSteps) * chStart;
    outer.push([xStart + dist, computeHexEndBevelRadius(dist, chStart, rStartFlat, hex.circumRadiusMm, edgeFinish, 'hex_barb_face')]);
  }
  for (let i = 0; i <= endSteps; i++) {
    const dist = chEnd - (i / endSteps) * chEnd;
    outer.push([xEnd - dist, computeHexEndBevelRadius(dist, chEnd, rEndFlat, hex.circumRadiusMm, edgeFinish, 'hex_thread_face')]);
  }

  const boreProfile = [[xStart, rBore], [xEnd, rBore]];
  const angles = makeHexRadialAngles(cutaway, edgeFinish, 'hex_vertical_corners');
  return buildHollowProfileSolid(outer, boreProfile, angles, cutaway, (x, theta) => {
    const rHex = hexProfileRadius(theta, hex.acrossFlatsMm, edgeFinish, 'hex_vertical_corners');
    const distFromStart = x - xStart;
    const distFromEnd = xEnd - x;
    if (distFromStart <= distFromEnd && distFromStart < chStart) {
      return Math.min(rHex, computeHexEndBevelRadius(distFromStart, chStart, rStartFlat, hex.circumRadiusMm, edgeFinish, 'hex_barb_face'));
    }
    if (distFromEnd < distFromStart && distFromEnd < chEnd) {
      return Math.min(rHex, computeHexEndBevelRadius(distFromEnd, chEnd, rEndFlat, hex.circumRadiusMm, edgeFinish, 'hex_thread_face'));
    }
    return rHex;
  });
}

function buildThreadCoreGeometry(dims, cutaway, fast = false) {
  const { thread, bore, axialLayout, edgeFinish } = dims;
  const rBore = bore.effectiveDiameterMm / 2;
  const rMinorBase = thread.effectiveMinorMm / 2;
  const taperSlope = thread.tapered ? Math.tan((thread.taperHalfAngleDeg * Math.PI) / 180) : 0;
  const rMinorTip = Math.max(rBore + 0.35, rMinorBase - taperSlope * thread.lengthMm);

  const applyRimFinish = edgeMatches(edgeFinish, 'rims', 'thread_tip_rim');
  const applyShoulderFinish = edgeMatches(edgeFinish, 'shoulders', 'thread_shoulder');

  const outer = [];
  const xHexEnd = axialLayout.hexEndX;
  const xRelEnd = axialLayout.threadReliefEndX;
  const xTip = axialLayout.threadEndX;

  if (thread.reliefWidthMm > 0.2) {
    const reliefR = Math.max(rBore + 0.45, rMinorBase - 0.18);
    outer.push([xHexEnd - 0.05, rMinorBase + 0.25]);
    outer.push([xHexEnd + thread.reliefWidthMm * 0.22, reliefR]);
    if (applyShoulderFinish && edgeFinish.mode === 'fillet') {
      const arc = generateConcaveShoulderFillet(
        xRelEnd, reliefR, rMinorBase + 0.4,
        Math.min(edgeFinish.sizeMm, thread.reliefWidthMm * 0.45), edgeFinish.segments
      );
      for (const pt of arc) outer.push(pt);
    } else {
      outer.push([xRelEnd - thread.reliefWidthMm * 0.18, reliefR]);
      outer.push([xRelEnd, rMinorBase]);
    }
  } else if (applyShoulderFinish) {
    const shoulderR = Math.min(rMinorBase + 0.65, dims.hex.acrossFlatsMm * 0.45);
    if (edgeFinish.mode === 'fillet') {
      const arc = generateConcaveShoulderFillet(
        xHexEnd + 0.6, rMinorBase, shoulderR + 0.5,
        Math.min(edgeFinish.sizeMm, 0.8), edgeFinish.segments
      );
      outer.push([xHexEnd - 0.05, shoulderR]);
      for (const pt of arc.reverse()) outer.push(pt);
    } else {
      outer.push([xHexEnd - 0.05, rMinorBase + Math.min(0.45, edgeFinish.sizeMm)]);
      outer.push([xHexEnd + 0.45, rMinorBase]);
    }
  } else {
    outer.push([xHexEnd - 0.05, rMinorBase]);
  }

  const tipChamfer = applyRimFinish
    ? Math.max(0.35, Math.min(edgeFinish.sizeMm, (rMinorTip - rBore) * 0.55))
    : Math.max(0.35, thread.leadChamferMm * 0.75);
  const innerChamfer = Math.min(0.45, (rMinorTip - rBore) * 0.35);

  if (applyRimFinish && edgeFinish.mode === 'fillet') {
    const arc = generateConvexRimFillet(xTip, rMinorTip, tipChamfer * 0.85, edgeFinish.segments);
    for (const [px, pr] of arc) outer.push([px, Math.max(rBore + innerChamfer, pr)]);
  } else {
    outer.push([xTip - tipChamfer, rMinorTip]);
    outer.push([xTip, Math.max(rBore + innerChamfer, rMinorTip - tipChamfer * 0.7)]);
  }

  const boreProfile = [[xHexEnd - 0.05, rBore], [xTip - innerChamfer, rBore], [xTip, rBore + innerChamfer]];
  return buildHollowProfileSolid(outer, boreProfile, makeRadialAngles(fast ? 24 : 72, cutaway), cutaway);
}

function buildHelicalThreadGeometry(dims, cutaway, fast = false) {
  const { thread, axialLayout } = dims;
  const xStart = axialLayout.threadReliefEndX;
  const xEnd = axialLayout.threadEndX - Math.max(0.25, thread.leadChamferMm * 0.7);
  const span = Math.max(1.5, xEnd - xStart);

  const P = thread.pitchMm;
  const turns = span / P;
  const segsPerTurn = fast ? 14 : 36;
  const maxSegs = fast ? 900 : 3600;
  const totalSegs = Math.min(maxSegs, Math.max(fast ? 24 : 36, Math.round(turns * segsPerTurn)));

  const rMinorBase = thread.effectiveMinorMm / 2;
  const rMajorBase = thread.effectiveMajorMm / 2;
  const depth = rMajorBase - rMinorBase;
  const taperSlope = thread.tapered ? Math.tan((thread.taperHalfAngleDeg * Math.PI) / 180) : 0;

  const toothProfile = [
    [-0.43 * P, -0.02],
    [-0.08 * P, 1.0],
    [0.08 * P, 1.0],
    [0.43 * P, -0.02]
  ];

  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= totalSegs; i++) {
    const t = i / totalSegs;
    const theta = t * turns * Math.PI * 2;
    const xCenter = xStart + t * span;
    const heightEnv = Math.min(Math.min(1, (t * turns) / 0.55), Math.min(1, ((1 - t) * turns) / 0.65));
    const rRoot = rMinorBase - taperSlope * (xCenter - xStart);
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);

    for (let k = 0; k < toothProfile.length; k++) {
      const [dx, frac] = toothProfile[k];
      const px = Math.max(xStart - 0.1, Math.min(axialLayout.threadEndX - 0.05, xCenter + dx));
      const r = rRoot + depth * frac * heightEnv;
      positions.push(px, r * cosT, r * sinT);
      uvs.push(t * turns, k / 3);
    }
  }

  for (let i = 0; i < totalSegs; i++) {
    if (cutaway) {
      const thetaMid = ((i + 0.5) / totalSegs) * turns * Math.PI * 2;
      const modTheta = ((thetaMid % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      if (modTheta >= 0 && modTheta <= Math.PI * 0.5) continue;
    }
    const row0 = i * 4;
    const row1 = (i + 1) * 4;
    for (let k = 0; k < 4; k++) {
      if (cutaway && k === 3) continue;
      const kNext = (k + 1) % 4;
      indices.push(row0 + k, row1 + k, row1 + kNext);
      indices.push(row0 + k, row1 + kNext, row0 + kNext);
    }
  }

  // Close helical thread ends into a watertight manifold solid when not in cutaway
  if (!cutaway && totalSegs > 0) {
    indices.push(0, 1, 2);
    indices.push(0, 2, 3);
    const e = totalSegs * 4;
    indices.push(e, e + 2, e + 1);
    indices.push(e, e + 3, e + 2);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

export function buildFittingGroup(dims, options, isSoftwareGl) {
  const fast = Boolean(options.fast);
  const group = new THREE.Group();
  group.name = 'ParametricFittingAssembly';
  const { primaryMat, secondaryMat } = createFittingMaterials(options.finish, options.wireframe, isSoftwareGl);

  const barbMesh = new THREE.Mesh(buildBarbAndNeckGeometry(dims, options.cutaway, fast), primaryMat);
  barbMesh.name = 'HoseBarbAndNeck';
  barbMesh.castShadow = !isSoftwareGl;
  barbMesh.receiveShadow = !isSoftwareGl;

  const hexMesh = new THREE.Mesh(buildHexCollarGeometry(dims, options.cutaway), primaryMat);
  hexMesh.name = 'HexWrenchBody';
  hexMesh.castShadow = !isSoftwareGl;
  hexMesh.receiveShadow = !isSoftwareGl;

  const threadCoreMesh = new THREE.Mesh(buildThreadCoreGeometry(dims, options.cutaway, fast), secondaryMat);
  threadCoreMesh.name = 'ThreadCoreAndBore';
  threadCoreMesh.castShadow = !isSoftwareGl;
  threadCoreMesh.receiveShadow = !isSoftwareGl;

  const helixMesh = new THREE.Mesh(buildHelicalThreadGeometry(dims, options.cutaway, fast), primaryMat);
  helixMesh.name = 'ExternalHelicalThread';
  helixMesh.castShadow = !isSoftwareGl;
  helixMesh.receiveShadow = !isSoftwareGl;

  group.add(barbMesh, hexMesh, threadCoreMesh, helixMesh);

  return {
    group,
    dispose: () => {
      // Materials are shared/cached across rebuilds to avoid WebGL shader churn
      group.traverse((obj) => { if (obj instanceof THREE.Mesh) obj.geometry.dispose(); });
    }
  };
}

export function exportGroupToBinarySTLBytes(group, options) {
  group.updateMatrixWorld(true);
  const applyEdgeSplit = options?.edgeSplit ?? true;
  const splitAngleDeg = options?.splitAngleDeg ?? 30;

  const triangles = [];
  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const n0 = new THREE.Vector3();
  const n1 = new THREE.Vector3();
  const n2 = new THREE.Vector3();

  group.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || obj.name === 'CutawayBoreHighlight') return;
    const srcGeom = obj.geometry;
    if (!srcGeom.getAttribute('position')) return;
    const mat = obj.matrixWorld;

    if (applyEdgeSplit) {
      const cloned = srcGeom.clone();
      const { geometry: splitGeom, cache } = buildMeshAdjacencyCache(cloned);
      if (splitGeom !== cloned) cloned.dispose();
      applyShadeSmoothAndEdgeSplit(cache, { shadeSmooth: true, edgeSplit: true, splitAngleDeg });

      const pos = splitGeom.getAttribute('position');
      const norm = splitGeom.getAttribute('normal');
      for (let i = 0; i < pos.count; i += 3) {
        vA.fromBufferAttribute(pos, i).applyMatrix4(mat);
        vB.fromBufferAttribute(pos, i + 1).applyMatrix4(mat);
        vC.fromBufferAttribute(pos, i + 2).applyMatrix4(mat);
        let customNormal;
        if (norm) {
          n0.fromBufferAttribute(norm, i).transformDirection(mat);
          n1.fromBufferAttribute(norm, i + 1).transformDirection(mat);
          n2.fromBufferAttribute(norm, i + 2).transformDirection(mat);
          n0.add(n1).add(n2);
          if (n0.lengthSq() > 1e-8) customNormal = n0.normalize().clone();
        }
        triangles.push([vA.clone(), vB.clone(), vC.clone(), customNormal]);
      }
      splitGeom.dispose();
      return;
    }

    const pos = srcGeom.getAttribute('position');
    const idx = srcGeom.getIndex();
    if (idx) {
      for (let i = 0; i < idx.count; i += 3) {
        vA.fromBufferAttribute(pos, idx.getX(i)).applyMatrix4(mat);
        vB.fromBufferAttribute(pos, idx.getX(i + 1)).applyMatrix4(mat);
        vC.fromBufferAttribute(pos, idx.getX(i + 2)).applyMatrix4(mat);
        triangles.push([vA.clone(), vB.clone(), vC.clone()]);
      }
    } else {
      for (let i = 0; i < pos.count; i += 3) {
        vA.fromBufferAttribute(pos, i).applyMatrix4(mat);
        vB.fromBufferAttribute(pos, i + 1).applyMatrix4(mat);
        vC.fromBufferAttribute(pos, i + 2).applyMatrix4(mat);
        triangles.push([vA.clone(), vB.clone(), vC.clone()]);
      }
    }
  });

  const buffer = new ArrayBuffer(84 + triangles.length * 50);
  const view = new DataView(buffer);
  const header = 'Parametric Part Studio Binary STL (units: mm)';
  for (let i = 0; i < 80; i++) view.setUint8(i, i < header.length ? header.charCodeAt(i) : 32);
  view.setUint32(80, triangles.length, true);

  const cb = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ta = new THREE.Vector3();
  const tb = new THREE.Vector3();
  const tc = new THREE.Vector3();
  let offset = 84;

  // Proper right-handed +90° X rotation (Y-up -> Z-up) preserves outward CCW triangle winding
  for (const [a, b, c] of triangles) {
    ta.set(a.x, -a.z, a.y);
    tb.set(b.x, -b.z, b.y);
    tc.set(c.x, -c.z, c.y);
    ab.subVectors(tb, ta);
    cb.subVectors(tc, ta);
    cb.crossVectors(ab, cb);
    if (cb.lengthSq() > 1e-12) cb.normalize();
    else cb.set(0, 0, 1);

    view.setFloat32(offset, cb.x, true);
    view.setFloat32(offset + 4, cb.y, true);
    view.setFloat32(offset + 8, cb.z, true);
    offset += 12;
    for (const v of [ta, tb, tc]) {
      view.setFloat32(offset, v.x, true);
      view.setFloat32(offset + 4, v.y, true);
      view.setFloat32(offset + 8, v.z, true);
      offset += 12;
    }
    view.setUint16(offset, 0, true);
    offset += 2;
  }

  return new Uint8Array(buffer);
}

export function exportGroupToBinarySTL(group, options) {
  const bytes = exportGroupToBinarySTLBytes(group, options);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy.buffer], { type: 'application/octet-stream' });
}
