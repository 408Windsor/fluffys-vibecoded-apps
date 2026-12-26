import * as THREE from 'three';
import { AN_FLARE_SIZES, MM_PER_INCH, resolveClearancePreset } from './standards.js';
import {
  buildHollowProfileSolid,
  createFittingMaterials,
  hexPolarRadius,
  makeRadialAngles
} from './fittingGeometry3D.js';

export const AN_DASH_IDS = ['AN_3', 'AN_4', 'AN_6', 'AN_8', 'AN_10', 'AN_12', 'AN_16'];

/**
 * Shared real-world sizing tables for Reusable AN Swivel Hose Ends (-3 through -16).
 * Dimensions derived from Earl's Swivel-Seal / Russell / Fragola published catalogs.
 */
export const AN_SWIVEL_SPECS = {
  AN_3:  { hoseIdMm: 3.6,  hoseOdMm: 7.5,  socketAfMm: 12.7,  socketLenMm: 16.5, cutterAfMm: 14.3, cutterLenMm: 6.2,  nutAfMm: 12.7, nutLenMm: 11.2, bendRadiusMm: 12.0, tubeOdMm: 7.2,  tubeWallMm: 1.4 },
  AN_4:  { hoseIdMm: 5.5,  hoseOdMm: 11.1, socketAfMm: 15.88, socketLenMm: 19.5, cutterAfMm: 17.46, cutterLenMm: 7.0, nutAfMm: 14.29, nutLenMm: 12.4, bendRadiusMm: 15.0, tubeOdMm: 8.6,  tubeWallMm: 1.55 },
  AN_6:  { hoseIdMm: 8.7,  hoseOdMm: 13.9, socketAfMm: 19.05, socketLenMm: 22.8, cutterAfMm: 20.64, cutterLenMm: 8.0, nutAfMm: 17.46, nutLenMm: 14.0, bendRadiusMm: 18.5, tubeOdMm: 11.0, tubeWallMm: 1.65 },
  AN_8:  { hoseIdMm: 11.1, hoseOdMm: 16.8, socketAfMm: 22.23, socketLenMm: 25.5, cutterAfMm: 23.81, cutterLenMm: 8.8, nutAfMm: 22.23, nutLenMm: 16.0, bendRadiusMm: 22.5, tubeOdMm: 14.2, tubeWallMm: 1.85 },
  AN_10: { hoseIdMm: 14.2, hoseOdMm: 20.2, socketAfMm: 25.4,  socketLenMm: 28.0, cutterAfMm: 28.58, cutterLenMm: 9.8, nutAfMm: 25.4,  nutLenMm: 18.0, bendRadiusMm: 26.5, tubeOdMm: 17.2, tubeWallMm: 2.0 },
  AN_12: { hoseIdMm: 17.5, hoseOdMm: 23.9, socketAfMm: 31.75, socketLenMm: 31.5, cutterAfMm: 34.93, cutterLenMm: 10.8, nutAfMm: 31.75, nutLenMm: 20.5, bendRadiusMm: 31.5, tubeOdMm: 20.8, tubeWallMm: 2.2 },
  AN_16: { hoseIdMm: 22.2, hoseOdMm: 29.5, socketAfMm: 38.1,  socketLenMm: 35.5, cutterAfMm: 41.28, cutterLenMm: 12.2, nutAfMm: 38.1,  nutLenMm: 22.5, bendRadiusMm: 38.0, tubeOdMm: 26.0, tubeWallMm: 2.5 }
};

/**
 * AN824 (Tee) / AN827 (Cross) authentic center-to-end leg lengths & bore sizes.
 */
export const AN_BLOCK_LEG_SPECS = {
  AN_3:  { legLenMm: 19.05, threadLenMm: 9.5,  boreMm: 3.18,  bodyWidthMm: 12.7 },
  AN_4:  { legLenMm: 21.59, threadLenMm: 11.1, boreMm: 4.37,  bodyWidthMm: 14.29 },
  AN_6:  { legLenMm: 26.16, threadLenMm: 12.2, boreMm: 7.54,  bodyWidthMm: 17.46 },
  AN_8:  { legLenMm: 30.99, threadLenMm: 14.3, boreMm: 9.91,  bodyWidthMm: 22.23 },
  AN_10: { legLenMm: 35.81, threadLenMm: 16.5, boreMm: 12.29, bodyWidthMm: 25.4 },
  AN_12: { legLenMm: 39.62, threadLenMm: 18.8, boreMm: 15.49, bodyWidthMm: 31.75 },
  AN_16: { legLenMm: 45.97, threadLenMm: 20.6, boreMm: 21.44, bodyWidthMm: 38.1 }
};

/**
 * SAE J1926-1 / MS16142 O-Ring Boss (ORB) port specifications for Distribution Blocks.
 */
export const ORB_PORT_SPECS = [
  { id: 'ORB_4',  label: '-4 ORB (7/16"-20)',     threadDiaMm: 11.113, tpi: 20, boreMm: 5.5,  cboreDiaMm: 13.0, cboreDepthMm: 2.2, depthMm: 11.5, oRingDash: '-904' },
  { id: 'ORB_6',  label: '-6 ORB (9/16"-18)',     threadDiaMm: 14.288, tpi: 18, boreMm: 7.9,  cboreDiaMm: 16.5, cboreDepthMm: 2.5, depthMm: 13.0, oRingDash: '-906' },
  { id: 'ORB_8',  label: '-8 ORB (3/4"-16)',      threadDiaMm: 19.05,  tpi: 16, boreMm: 10.8, cboreDiaMm: 21.5, cboreDepthMm: 2.9, depthMm: 15.0, oRingDash: '-908' },
  { id: 'ORB_10', label: '-10 ORB (7/8"-14)',     threadDiaMm: 22.225, tpi: 14, boreMm: 13.0, cboreDiaMm: 25.0, cboreDepthMm: 3.1, depthMm: 16.8, oRingDash: '-910' },
  { id: 'ORB_12', label: '-12 ORB (1-1/16"-12)',  threadDiaMm: 26.988, tpi: 12, boreMm: 16.5, cboreDiaMm: 30.2, cboreDepthMm: 3.5, depthMm: 19.2, oRingDash: '-912' }
];

export const DIST_OUTLET_SPECS = [
  { id: 'ORB_4',   label: '-4 ORB (7/16"-20)',  threadDiaMm: 11.113, tpi: 20, boreMm: 5.0,  cboreDiaMm: 13.0 },
  { id: 'ORB_6',   label: '-6 ORB (9/16"-18)',  threadDiaMm: 14.288, tpi: 18, boreMm: 7.5,  cboreDiaMm: 16.5 },
  { id: 'ORB_8',   label: '-8 ORB (3/4"-16)',   threadDiaMm: 19.05,  tpi: 16, boreMm: 10.2, cboreDiaMm: 21.5 },
  { id: 'ORB_10',  label: '-10 ORB (7/8"-14)',  threadDiaMm: 22.225, tpi: 14, boreMm: 12.6, cboreDiaMm: 25.0 },
  { id: 'NPT_1_8', label: '1/8"-27 NPT',        threadDiaMm: 10.287, tpi: 27, boreMm: 5.6,  cboreDiaMm: 11.2 },
  { id: 'NPT_1_4', label: '1/4"-18 NPT',        threadDiaMm: 13.716, tpi: 18, boreMm: 7.6,  cboreDiaMm: 14.8 }
];

export function getAnSpec(anId) {
  return AN_FLARE_SIZES.find((s) => s.id === anId) || AN_FLARE_SIZES[2]; // default -6 AN
}

export function getClearance(params) {
  return resolveClearancePreset(params.clearancePreset, params.customToleranceOffsetMm);
}

export function tagBodyName(obj, bodyName) {
  obj.traverse((child) => {
    if (child.isMesh) child.userData.bodyName = bodyName;
  });
  return obj;
}

export function disposeThreeGroup(group) {
  const disposed = new Set();
  group.traverse((obj) => {
    if (obj.geometry && !disposed.has(obj.geometry)) {
      disposed.add(obj.geometry);
      obj.geometry.dispose();
    }
  });
}

export function makeAnMaterials(finish, wireframe, isSoftwareGl) {
  return createFittingMaterials(finish, wireframe, isSoftwareGl);
}

/**
 * Watertight 6-sided chamfered hex collar oriented along +X from xStart to xStart+length.
 */
export function buildHexCollarSolid(xStart, length, acrossFlats, boreRadius, chamferMm, cutaway = false, fast = false) {
  const H = acrossFlats * 0.5;
  const rCorner = hexPolarRadius(Math.PI / 6, acrossFlats);
  const ch = Math.min(chamferMm, length * 0.34, Math.max(0.3, (rCorner - boreRadius) * 0.4));
  const xEnd = xStart + length;
  const rInner = Math.max(0, Math.min(boreRadius, H - 0.5));
  const outer = [
    [xStart, Math.min(H, rCorner - ch * 0.72)],
    [xStart + ch, rCorner],
    [xEnd - ch, rCorner],
    [xEnd, Math.min(H, rCorner - ch * 0.72)]
  ];
  const bore = rInner > 0.05
    ? [[xStart, rInner], [xEnd, rInner]]
    : [[xStart, 0], [xEnd, 0]];

  const steps = fast ? 36 : 72;
  const angles = cutaway ? makeRadialAngles(steps, true) : makeRadialAngles(steps, false);

  return buildHollowProfileSolid(outer, bore, angles, cutaway, (x, theta, baseR) => {
    if (baseR < 0.01) return 0;
    const rHex = hexPolarRadius(theta, acrossFlats);
    const d0 = x - xStart;
    const d1 = xEnd - x;
    if (d0 < ch) {
      const t = Math.max(0, d0 / ch);
      return Math.min(rHex, H + t * (rCorner - H) - (1 - t) * ch * 0.38);
    }
    if (d1 < ch) {
      const t = Math.max(0, d1 / ch);
      return Math.min(rHex, H + t * (rCorner - H) - (1 - t) * ch * 0.38);
    }
    return rHex;
  });
}

/**
 * Watertight closed helical external thread ribbon oriented along +X.
 */
export function buildExternalThreadRibbon(xStart, xEnd, rMinor, rMajor, pitchMm, cutaway = false, fast = false) {
  const len = Math.max(1.2, xEnd - xStart);
  const turns = len / Math.max(0.5, pitchMm);
  const segsPerTurn = fast ? 12 : 28;
  const totalSegs = Math.min(fast ? 700 : 2800, Math.max(18, Math.round(turns * segsPerTurn)));
  const startAngle = cutaway ? Math.PI * 0.5 : 0;
  const endAngle = Math.PI * 2 * turns;
  const rootHalf = pitchMm * 0.44;
  const crestHalf = pitchMm * 0.10;
  const rRoot = Math.max(1.0, rMinor - 0.08);

  const positions = [];
  const uvs = [];
  const indices = [];
  const rings = [];

  for (let i = 0; i <= totalSegs; i++) {
    const t = i / totalSegs;
    const theta = t * Math.PI * 2 * turns;
    if (cutaway) {
      const mod = ((theta % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      if (mod > 0.01 && mod < startAngle - 0.01) continue;
    }
    const cx = xStart + t * len;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    // Fade thread crest cleanly at start/end
    const fade = Math.min(1, t * 7, (1 - t) * 7);
    const rCrest = rRoot + (rMajor - rRoot) * (0.25 + 0.75 * fade);
    const pts = [
      [Math.max(xStart, cx - rootHalf), rRoot],
      [Math.max(xStart, cx - crestHalf), rCrest],
      [Math.min(xEnd, cx + crestHalf), rCrest],
      [Math.min(xEnd, cx + rootHalf), rRoot]
    ];
    const ringIdx = positions.length / 3;
    rings.push(ringIdx);
    for (let k = 0; k < 4; k++) {
      positions.push(pts[k][0], pts[k][1] * cosT, pts[k][1] * sinT);
      uvs.push(t * turns, k / 3);
    }
  }

  for (let r = 0; r < rings.length - 1; r++) {
    const a = rings[r];
    const b = rings[r + 1];
    // Skip jump across cutaway gap
    const ax = positions[a * 3];
    const bx = positions[b * 3];
    if (cutaway && Math.abs(bx - ax) > pitchMm * 0.45) continue;
    for (let k = 0; k < 4; k++) {
      const kn = (k + 1) % 4;
      indices.push(a + k, b + k, b + kn);
      indices.push(a + k, b + kn, a + kn);
    }
  }

  // Cap start and end of ribbon to keep STL watertight
  if (rings.length >= 2) {
    const s = rings[0];
    indices.push(s, s + 2, s + 1, s, s + 3, s + 2);
    const e = rings[rings.length - 1];
    indices.push(e, e + 1, e + 2, e, e + 2, e + 3);
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

/**
 * Watertight closed helical internal thread ridge oriented along +X (for ORB/female ports).
 */
export function buildInternalThreadRibbon(xStart, xEnd, rMajor, rMinor, pitchMm, fast = false) {
  const len = Math.max(1.2, xEnd - xStart);
  const turns = len / Math.max(0.5, pitchMm);
  const segsPerTurn = fast ? 12 : 24;
  const totalSegs = Math.min(fast ? 500 : 1800, Math.max(16, Math.round(turns * segsPerTurn)));
  const rootHalf = pitchMm * 0.40;
  const crestHalf = pitchMm * 0.10;
  const rRoot = rMajor + 0.08;

  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= totalSegs; i++) {
    const t = i / totalSegs;
    const theta = t * Math.PI * 2 * turns;
    const cx = xStart + t * len;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    const fade = Math.min(1, t * 6, (1 - t) * 6);
    const rCrest = rRoot - (rRoot - rMinor) * (0.25 + 0.75 * fade);
    const pts = [
      [Math.max(xStart, cx - rootHalf), rRoot],
      [Math.max(xStart, cx - crestHalf), rCrest],
      [Math.min(xEnd, cx + crestHalf), rCrest],
      [Math.min(xEnd, cx + rootHalf), rRoot]
    ];
    for (let k = 0; k < 4; k++) {
      positions.push(pts[k][0], pts[k][1] * cosT, pts[k][1] * sinT);
      uvs.push(t * turns, k / 3);
    }
  }

  for (let i = 0; i < totalSegs; i++) {
    const a = i * 4;
    const b = (i + 1) * 4;
    for (let k = 0; k < 4; k++) {
      const kn = (k + 1) % 4;
      indices.push(a + k, b + kn, b + k);
      indices.push(a + k, a + kn, b + kn);
    }
  }
  indices.push(0, 1, 2, 0, 2, 3);
  const e = totalSegs * 4;
  indices.push(e, e + 2, e + 1, e, e + 3, e + 2);

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

/**
 * Builds a complete male 37° JIC/AN flare port pointing along +X starting at x = 0:
 * [0 .. hexLen] optional hex collar, [hexLen .. hexLen+threadLen] threaded shank + 37° cone nose.
 */
export function buildMaleAnPortGroup({
  anSpec,
  clearance,
  threadLenMm,
  boreDiaMm,
  includeBaseCollar = false,
  collarAfMm = null,
  collarLenMm = 4.0,
  primaryMat,
  secondaryMat,
  cutaway = false,
  fast = false,
  isSoftwareGl = false
}) {
  const group = new THREE.Group();
  const pitchMm = MM_PER_INCH / anSpec.tpi;
  const threadH = 0.61343 * pitchMm;
  const rMajor = Math.max(2.5, (anSpec.majorDiaMm + clearance.threadOdOffsetMm) * 0.5);
  const rMinor = Math.max(1.8, rMajor - threadH);
  const rBore = Math.max(0.8, Math.min(rMinor - 0.85, boreDiaMm * 0.5));

  const xCollarEnd = includeBaseCollar ? collarLenMm : 0;
  const reliefLen = Math.min(1.8, Math.max(0.9, pitchMm * 1.1));
  const coneLen = Math.max(1.4, (rMajor - rBore) * 0.55);
  const xThreadStart = xCollarEnd + reliefLen;
  const xConeStart = xCollarEnd + threadLenMm - coneLen * 0.5;
  const xTip = xCollarEnd + threadLenMm + coneLen * 0.7;

  // 37° half-angle cone nose at tip
  const coneOuterR = Math.max(rBore + 0.5, rMinor * 0.94);
  const coneInnerR = Math.min(coneOuterR - 0.35, Math.max(rBore + 0.25, rMajor * 0.72));

  const outer = [
    [0, rMinor * 0.96],
    [xCollarEnd, rMinor * 0.96],
    [xCollarEnd + 0.25, rMinor * 0.92],
    [xThreadStart, rMinor],
    [xConeStart, rMinor],
    [xConeStart + coneLen * 0.35, coneOuterR],
    [xTip, Math.max(rBore + 0.4, coneOuterR - (xTip - (xConeStart + coneLen * 0.35)) * Math.tan((37 * Math.PI) / 180))]
  ];
  const bore = [
    [0, rBore],
    [xTip - 0.3, rBore],
    [xTip, Math.min(coneInnerR, rBore + 0.45)]
  ];

  const angles = makeRadialAngles(fast ? 24 : 56, cutaway);
  const coreMesh = new THREE.Mesh(buildHollowProfileSolid(outer, bore, angles, cutaway), secondaryMat);
  coreMesh.castShadow = !isSoftwareGl;
  coreMesh.receiveShadow = !isSoftwareGl;
  group.add(coreMesh);

  const threadMesh = new THREE.Mesh(
    buildExternalThreadRibbon(xThreadStart, xConeStart, rMinor, rMajor, pitchMm, cutaway, fast),
    primaryMat
  );
  threadMesh.castShadow = !isSoftwareGl;
  threadMesh.receiveShadow = !isSoftwareGl;
  group.add(threadMesh);

  if (includeBaseCollar && collarLenMm > 0.5) {
    const af = collarAfMm || anSpec.hexAcrossFlatsMm;
    const hexMesh = new THREE.Mesh(
      buildHexCollarSolid(0, collarLenMm, af, rBore, 0.7, cutaway, fast),
      primaryMat
    );
    hexMesh.castShadow = !isSoftwareGl;
    hexMesh.receiveShadow = !isSoftwareGl;
    group.add(hexMesh);
  }

  return group;
}

/**
 * Watertight swept hollow bent tube along an array of orthonormal frames { pos, normal, binormal }.
 */
export function buildHollowSweptTube(frames, rOuter, rInner, radialSegs = 40, cutaway = false) {
  const angles = makeRadialAngles(radialSegs, cutaway);
  const n = angles.length;
  const m = frames.length;
  const positions = [];
  const uvs = [];
  const indices = [];

  const pushRing = (f, r, vCoord) => {
    for (let i = 0; i < n; i++) {
      const th = angles[i];
      const c = Math.cos(th);
      const s = Math.sin(th);
      positions.push(
        f.pos.x + r * (c * f.normal.x + s * f.binormal.x),
        f.pos.y + r * (c * f.normal.y + s * f.binormal.y),
        f.pos.z + r * (c * f.normal.z + s * f.binormal.z)
      );
      uvs.push(i / (n - 1), vCoord);
    }
  };

  // Outer surface (0..m-1) then inner surface (m..2m-1)
  for (let j = 0; j < m; j++) pushRing(frames[j], rOuter, j / Math.max(1, m - 1));
  for (let j = 0; j < m; j++) pushRing(frames[j], rInner, j / Math.max(1, m - 1));

  // Connect outer wall
  for (let j = 0; j < m - 1; j++) {
    for (let i = 0; i < n - 1; i++) {
      const a = j * n + i;
      const b = a + 1;
      const c = (j + 1) * n + i;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  // Connect inner wall (reversed winding)
  const inOff = m * n;
  for (let j = 0; j < m - 1; j++) {
    for (let i = 0; i < n - 1; i++) {
      const a = inOff + j * n + i;
      const b = a + 1;
      const c = inOff + (j + 1) * n + i;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  // End annular caps
  for (let i = 0; i < n - 1; i++) {
    // Start cap (j=0)
    const o0 = i;
    const o1 = i + 1;
    const i0 = inOff + i;
    const i1 = inOff + i + 1;
    indices.push(o0, o1, i0, o1, i1, i0);
    // End cap (j=m-1)
    const eo0 = (m - 1) * n + i;
    const eo1 = eo0 + 1;
    const ei0 = inOff + (m - 1) * n + i;
    const ei1 = ei0 + 1;
    indices.push(eo0, ei0, eo1, eo1, ei0, ei1);
  }
  // Cutaway side walls if open arc
  if (cutaway) {
    for (let j = 0; j < m - 1; j++) {
      // i = 0
      const a = j * n;
      const b = (j + 1) * n;
      const c = inOff + j * n;
      const d = inOff + (j + 1) * n;
      indices.push(a, c, b, b, c, d);
      // i = n - 1
      const a2 = j * n + (n - 1);
      const b2 = (j + 1) * n + (n - 1);
      const c2 = inOff + j * n + (n - 1);
      const d2 = inOff + (j + 1) * n + (n - 1);
      indices.push(a2, b2, c2, b2, d2, c2);
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

/**
 * Generates frames along a straight -> circular arc -> straight centerline in the XY plane.
 * Starts at (-xStart, 0, 0) moving +X, bends upward (+Y) by angleDeg.
 */
export function buildPlanarBendFrames(straight1Len, bendRadius, angleDeg, straight2Len, arcSegs = 28) {
  const frames = [];
  const rad = (angleDeg * Math.PI) / 180;

  const pushFrame = (px, py, tx, ty) => {
    const t = new THREE.Vector3(tx, ty, 0).normalize();
    const b = new THREE.Vector3(0, 0, 1);
    const n = new THREE.Vector3().crossVectors(b, t).normalize();
    frames.push({ pos: new THREE.Vector3(px, py, 0), tangent: t, normal: n, binormal: b });
  };

  // Start segment along +X
  pushFrame(0, 0, 1, 0);
  if (straight1Len > 0.01) pushFrame(straight1Len, 0, 1, 0);

  if (rad > 1e-4) {
    const cx = straight1Len;
    const cy = bendRadius;
    const steps = Math.max(8, Math.round(arcSegs * (angleDeg / 90)));
    for (let i = 1; i <= steps; i++) {
      const a = (i / steps) * rad;
      const px = cx + Math.sin(a) * bendRadius;
      const py = cy - Math.cos(a) * bendRadius;
      pushFrame(px, py, Math.cos(a), Math.sin(a));
    }
  }

  const last = frames[frames.length - 1];
  if (straight2Len > 0.01) {
    pushFrame(
      last.pos.x + last.tangent.x * straight2Len,
      last.pos.y + last.tangent.y * straight2Len,
      last.tangent.x,
      last.tangent.y
    );
  }
  return frames;
}
