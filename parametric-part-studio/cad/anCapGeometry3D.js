import * as THREE from 'three';
import {
  edgeMatches,
  generateConvexRimFillet,
  generateConcaveShoulderFillet
} from './edgeFinish.js';
import {
  buildHollowProfileSolid,
  computeHexEndBevelRadius,
  createFittingMaterials,
  hexProfileRadius,
  makeHexRadialAngles
} from './fittingGeometry3D.js';

function buildAnCapBodyGeometry(dims, cutaway) {
  const { hex, cavity, axialLayout, capStyle, edgeFinish } = dims;
  const xStart = axialLayout.capClosedX;
  const xBoreBottom = axialLayout.boreBottomX;
  const xHexEnd = axialLayout.hexEndX;
  const xOpen = axialLayout.openFaceX;
  const ch = hex.chamferMm;
  const baseUnselectedCh = Math.min(1.1, Math.max(0.4, (xHexEnd - xStart) * 0.2));

  const rMajor = dims.effectiveMajorMm * 0.5;
  const rOpenChamfer = Math.min(rMajor + cavity.entryChamferMm * 0.85, dims.skirtOdMm * 0.46);
  const rSkirt = dims.skirtOdMm * 0.5;

  const closedFaceFinished = edgeMatches(edgeFinish, 'hex', 'cap_closed_face');
  const openOrSkirtFaceId = capStyle === 'hex_with_skirt' ? 'hex_skirt_face' : 'cap_open_face';
  const endFaceFinished = edgeMatches(edgeFinish, 'hex', openOrSkirtFaceId);
  const rimFinished = edgeMatches(edgeFinish, 'rims', 'skirt_open_rim');
  const shoulderFinished = edgeMatches(edgeFinish, 'shoulders', 'hex_skirt_shoulder');

  const chStart = edgeFinish.scope === 'manual' && !closedFaceFinished ? baseUnselectedCh : ch;
  const chEnd = edgeFinish.scope === 'manual' && !endFaceFinished ? baseUnselectedCh : ch;
  const startSteps = closedFaceFinished && edgeFinish.mode === 'fillet' ? Math.max(3, Math.min(12, edgeFinish.segments)) : 2;
  const endSteps = endFaceFinished && edgeFinish.mode === 'fillet' ? Math.max(3, Math.min(12, edgeFinish.segments)) : 2;
  const H = hex.acrossFlatsMm * 0.5;
  const rBaseFlat = H;

  const outer = [[xStart, 0]];
  for (let i = 0; i <= startSteps; i++) {
    const dist = (i / startSteps) * chStart;
    outer.push([xStart + dist, computeHexEndBevelRadius(dist, chStart, rBaseFlat, hex.circumRadiusMm, edgeFinish, 'cap_closed_face')]);
  }

  if (capStyle === 'hex_with_skirt') {
    for (let i = 0; i <= endSteps; i++) {
      const dist = chEnd - (i / endSteps) * chEnd;
      outer.push([xHexEnd - dist, computeHexEndBevelRadius(dist, chEnd, Math.max(rSkirt, rBaseFlat), hex.circumRadiusMm, edgeFinish, 'hex_skirt_face')]);
    }
    if (shoulderFinished && edgeFinish.mode === 'fillet') {
      const arc = generateConcaveShoulderFillet(xHexEnd + 0.55, rSkirt, hex.acrossFlatsMm * 0.5, Math.min(edgeFinish.sizeMm, 0.7), edgeFinish.segments);
      for (const pt of arc.reverse()) outer.push(pt);
    } else if (shoulderFinished && edgeFinish.mode === 'chamfer') {
      const stepW = Math.min(edgeFinish.sizeMm, 0.65);
      outer.push([xHexEnd, rSkirt + stepW * 0.6]);
      outer.push([xHexEnd + stepW * 0.6, rSkirt]);
    } else {
      outer.push([xHexEnd, rSkirt]);
    }

    const skirtRimSize = rimFinished ? Math.min(edgeFinish.sizeMm, Math.max(0.2, rSkirt - rOpenChamfer - 0.35)) : 0.45;
    if (rimFinished && edgeFinish.mode === 'fillet') {
      const arc = generateConvexRimFillet(xOpen, rSkirt, skirtRimSize, edgeFinish.segments);
      for (const [px, pr] of arc) outer.push([px, Math.max(rOpenChamfer + 0.3, pr)]);
    } else {
      outer.push([xOpen - skirtRimSize, rSkirt]);
      outer.push([xOpen, Math.max(rOpenChamfer + 0.35, rSkirt - skirtRimSize)]);
    }
  } else {
    const minEndR = Math.max(rOpenChamfer + 0.35, H);
    for (let i = 0; i <= endSteps; i++) {
      const dist = chEnd - (i / endSteps) * chEnd;
      outer.push([xOpen - dist, computeHexEndBevelRadius(dist, chEnd, minEndR, hex.circumRadiusMm, edgeFinish, 'cap_open_face')]);
    }
  }

  const boreProfile = [
    [xStart, 0],
    [xBoreBottom, 0],
    [xBoreBottom, rMajor],
    [xOpen - cavity.entryChamferMm, rMajor],
    [xOpen, rOpenChamfer]
  ];

  const angles = makeHexRadialAngles(cutaway, edgeFinish, 'hex_vertical_corners');
  return buildHollowProfileSolid(outer, boreProfile, angles, cutaway, (x, theta, baseR) => {
    if (baseR < 0.01) return 0;
    if (capStyle === 'hex_with_skirt' && x >= xHexEnd - 1e-4) return baseR;
    const rHex = hexProfileRadius(theta, hex.acrossFlatsMm, edgeFinish, 'hex_vertical_corners');
    const distFromStart = x - xStart;
    const distFromHexEnd = (capStyle === 'hex_with_skirt' ? xHexEnd : xOpen) - x;
    if (distFromStart <= distFromHexEnd && distFromStart < chStart) {
      return Math.min(rHex, computeHexEndBevelRadius(distFromStart, chStart, H, hex.circumRadiusMm, edgeFinish, 'cap_closed_face'));
    }
    if (distFromHexEnd < distFromStart && distFromHexEnd < chEnd) {
      return Math.min(rHex, computeHexEndBevelRadius(distFromHexEnd, chEnd, capStyle === 'hex_with_skirt' ? H : Math.max(rOpenChamfer + 0.35, H), hex.circumRadiusMm, edgeFinish, openOrSkirtFaceId));
    }
    return rHex;
  });
}

function buildInternalHelicalThreadGeometry(dims, cutaway) {
  const { cavity, axialLayout } = dims;
  const xStart = axialLayout.boreBottomX + 0.4;
  const xEnd = axialLayout.openFaceX - Math.max(0.35, cavity.entryChamferMm * 0.9);
  const span = Math.max(1.5, xEnd - xStart);

  const P = dims.pitchMm;
  const turns = span / P;
  const totalSegs = Math.max(36, Math.round(turns * 36));
  const rMajor = dims.effectiveMajorMm * 0.5;
  const rMinor = dims.effectiveMinorMm * 0.5;
  const depth = rMajor - rMinor;

  const toothProfile = [
    [-0.43 * P, -0.02],
    [-0.09 * P, 1.0],
    [0.09 * P, 1.0],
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
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);

    for (let k = 0; k < toothProfile.length; k++) {
      const [dx, frac] = toothProfile[k];
      const px = Math.max(xStart - 0.1, Math.min(axialLayout.openFaceX - 0.1, xCenter + dx));
      const r = rMajor - depth * frac * heightEnv;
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
      indices.push(row0 + k, row1 + kNext, row1 + k);
      indices.push(row0 + k, row0 + kNext, row1 + kNext);
    }
  }

  // Close internal helical thread ends into a watertight manifold solid when not in cutaway
  if (!cutaway && totalSegs > 0) {
    indices.push(0, 2, 1);
    indices.push(0, 3, 2);
    const e = totalSegs * 4;
    indices.push(e, e + 1, e + 2);
    indices.push(e, e + 2, e + 3);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

export function buildAnCapGroup(dims, options, isSoftwareGl) {
  const group = new THREE.Group();
  group.name = 'AnHexFlareCapAssembly';
  const { primaryMat, secondaryMat } = createFittingMaterials(options.finish, options.wireframe, isSoftwareGl);

  const bodyMesh = new THREE.Mesh(buildAnCapBodyGeometry(dims, options.cutaway), primaryMat);
  bodyMesh.name = 'AnCapHexBody';
  bodyMesh.castShadow = !isSoftwareGl;
  bodyMesh.receiveShadow = !isSoftwareGl;

  const threadMesh = new THREE.Mesh(buildInternalHelicalThreadGeometry(dims, options.cutaway), secondaryMat);
  threadMesh.name = 'AnCapInternalThreads';
  threadMesh.castShadow = !isSoftwareGl;
  threadMesh.receiveShadow = !isSoftwareGl;

  group.add(bodyMesh, threadMesh);

  return {
    group,
    dispose: () => {
      // Materials are shared/cached across rebuilds to avoid WebGL shader churn
      group.traverse((obj) => { if (obj instanceof THREE.Mesh) obj.geometry.dispose(); });
    }
  };
}
