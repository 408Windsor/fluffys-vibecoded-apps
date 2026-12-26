import * as THREE from 'three';
import {
  buildOrthonormalBasis,
  detectSurfaceFeature,
  vecAdd,
  vecNorm,
  vecScale
} from './measureMath.js';

const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _ab = new THREE.Vector3();
const _ac = new THREE.Vector3();
const _faceNorm = new THREE.Vector3();
const _midAB = new THREE.Vector3();
const _midBC = new THREE.Vector3();
const _midCA = new THREE.Vector3();
const _centroid = new THREE.Vector3();
const _triNorm = new THREE.Vector3();
const _tA = new THREE.Vector3();
const _tB = new THREE.Vector3();
const _tC = new THREE.Vector3();
const _normalMat = new THREE.Matrix3();

const toVec3 = (v) => ({ x: v.x, y: v.y, z: v.z });
const toThree = (v) => new THREE.Vector3(v.x, v.y, v.z);
const vertexQuantKey = (v) => `${Math.round(v.x * 200)}_${Math.round(v.y * 200)}_${Math.round(v.z * 200)}`;

function sampleLocalGeometryNeighborhood(mesh, hitFaceIndex, hitPointWorld, hitFaceNormalWorld, windingSign, searchRadiusMm) {
  const geom = mesh.geometry;
  const pos = geom.getAttribute('position');
  const idx = geom.getIndex();
  const sample = { vertices: [], triangleNormals: [], triangleCenters: [] };
  if (!pos) return sample;

  mesh.updateMatrixWorld(true);
  const matWorld = mesh.matrixWorld;
  _normalMat.getNormalMatrix(matWorld);

  const searchSq = searchRadiusMm * searchRadiusMm;
  const triCount = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
  const maxTris = 240;

  const cands = [];
  const vertToCands = new Map();
  let seedCandIdx = -1;

  for (let t = 0; t < triCount; t++) {
    const i0 = idx ? idx.getX(t * 3) : t * 3;
    const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;

    _tA.fromBufferAttribute(pos, i0).applyMatrix4(matWorld);
    _tB.fromBufferAttribute(pos, i1).applyMatrix4(matWorld);
    _tC.fromBufferAttribute(pos, i2).applyMatrix4(matWorld);

    _centroid.copy(_tA).add(_tB).add(_tC).multiplyScalar(1 / 3);
    const distSq = _centroid.distanceToSquared(hitPointWorld);
    if (distSq > searchSq && t !== hitFaceIndex) continue;

    _ab.subVectors(_tB, _tA);
    _ac.subVectors(_tC, _tA);
    _triNorm.crossVectors(_ab, _ac);
    const lenSq = _triNorm.lengthSq();
    if (lenSq < 1e-10) continue;
    _triNorm.multiplyScalar(windingSign / Math.sqrt(lenSq));

    if (_triNorm.dot(hitFaceNormalWorld) < 0.45 && t !== hitFaceIndex) continue;

    const keys = [vertexQuantKey(_tA), vertexQuantKey(_tB), vertexQuantKey(_tC)];
    const candIdx = cands.length;
    cands.push({ t, distSq, norm: _triNorm.clone(), center: _centroid.clone(), a: _tA.clone(), b: _tB.clone(), c: _tC.clone(), keys });
    if (t === hitFaceIndex) seedCandIdx = candIdx;

    for (const k of keys) {
      let arr = vertToCands.get(k);
      if (!arr) { arr = []; vertToCands.set(k, arr); }
      arr.push(candIdx);
    }
  }

  if (cands.length === 0) return sample;
  if (seedCandIdx < 0) {
    let bestD = Infinity;
    for (let i = 0; i < cands.length; i++) {
      if (cands[i].distSq < bestD) { bestD = cands[i].distSq; seedCandIdx = i; }
    }
  }

  const visited = new Uint8Array(cands.length);
  const queue = [seedCandIdx];
  visited[seedCandIdx] = 1;
  const accepted = [];

  let head = 0;
  while (head < queue.length && accepted.length < maxTris) {
    const ci = queue[head++];
    const cur = cands[ci];
    accepted.push(cur);

    const sharedCounts = new Map();
    for (const k of cur.keys) {
      const list = vertToCands.get(k);
      if (!list) continue;
      for (const ni of list) {
        if (visited[ni]) continue;
        sharedCounts.set(ni, (sharedCounts.get(ni) ?? 0) + 1);
      }
    }

    for (const [ni, count] of sharedCounts) {
      if (count < 2) continue;
      if (cur.norm.dot(cands[ni].norm) >= 0.962) {
        visited[ni] = 1;
        queue.push(ni);
      }
    }
  }

  for (const item of accepted) {
    sample.triangleNormals.push(toVec3(item.norm));
    sample.triangleCenters.push(toVec3(item.center));
    sample.vertices.push(toVec3(item.a), toVec3(item.b), toVec3(item.c));
  }
  return sample;
}

export function performMeasureRaycast(raycaster, assemblyGroup, detectFeatures = true) {
  if (!assemblyGroup) return null;
  assemblyGroup.updateMatrixWorld(true);
  const hits = raycaster.intersectObjects(assemblyGroup.children, false);
  if (hits.length === 0) return null;

  const hit = hits[0];
  if (!(hit.object instanceof THREE.Mesh) || !hit.face) return null;

  const mesh = hit.object;
  const geom = mesh.geometry;
  const pos = geom.getAttribute('position');
  if (!pos) return null;

  const matWorld = mesh.matrixWorld;
  _vA.fromBufferAttribute(pos, hit.face.a).applyMatrix4(matWorld);
  _vB.fromBufferAttribute(pos, hit.face.b).applyMatrix4(matWorld);
  _vC.fromBufferAttribute(pos, hit.face.c).applyMatrix4(matWorld);

  _ab.subVectors(_vB, _vA);
  _ac.subVectors(_vC, _vA);
  _faceNorm.crossVectors(_ab, _ac).normalize();

  const windingSign = _faceNorm.dot(raycaster.ray.direction) > 0 ? -1 : 1;
  _faceNorm.multiplyScalar(windingSign);

  const snapRadius = Math.max(0.18, Math.min(2.4, hit.distance * 0.015));
  let snappedWorld = hit.point.clone();
  let snapKind = 'surface';

  let bestVertDist = snapRadius;
  for (const v of [_vA, _vB, _vC]) {
    const d = v.distanceTo(hit.point);
    if (d < bestVertDist) { bestVertDist = d; snappedWorld.copy(v); snapKind = 'vertex'; }
  }

  if (snapKind === 'surface') {
    _midAB.addVectors(_vA, _vB).multiplyScalar(0.5);
    _midBC.addVectors(_vB, _vC).multiplyScalar(0.5);
    _midCA.addVectors(_vC, _vA).multiplyScalar(0.5);
    let bestMidDist = snapRadius * 0.72;
    for (const m of [_midAB, _midBC, _midCA]) {
      const d = m.distanceTo(hit.point);
      if (d < bestMidDist) { bestMidDist = d; snappedWorld.copy(m); snapKind = 'edge_midpoint'; }
    }
  }

  let isPlanar = false;
  let detectedFeature = null;
  if (detectFeatures) {
    if (!geom.boundingSphere) geom.computeBoundingSphere();
    const meshRad = geom.boundingSphere ? geom.boundingSphere.radius : 12;
    const searchRadius = Math.max(3.4, Math.min(11.5, meshRad * 0.45));
    const sample = sampleLocalGeometryNeighborhood(mesh, hit.faceIndex ?? -1, hit.point, _faceNorm, windingSign, searchRadius);
    const analysis = detectSurfaceFeature(toVec3(hit.point), toVec3(_faceNorm), sample);
    isPlanar = analysis.isPlanar;
    detectedFeature = analysis.feature;
  }

  return {
    point: toVec3(snappedWorld),
    normal: toVec3(_faceNorm),
    snapKind,
    isPlanar,
    meshName: mesh.name || 'PartMesh',
    detectedFeature
  };
}

const PICK_COLORS = [0xf59e0b, 0x0ea5e9, 0x10b981];

function createLineLoopCircle(center, axis, radius, colorHex, segments = 64, opacity = 0.95) {
  const { e1, e2 } = buildOrthonormalBasis(axis);
  const pts = [];
  for (let i = 0; i < segments; i++) {
    const theta = (i / segments) * Math.PI * 2;
    const pt = vecAdd(center, vecAdd(vecScale(e1, Math.cos(theta) * radius), vecScale(e2, Math.sin(theta) * radius)));
    pts.push(toThree(pt));
  }
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity, depthTest: false });
  const loop = new THREE.LineLoop(geo, mat);
  loop.renderOrder = 22;
  return loop;
}

function createLine(points, colorHex, dashed = false, opacity = 0.95) {
  const geo = new THREE.BufferGeometry().setFromPoints(points.map(toThree));
  const mat = dashed
    ? new THREE.LineDashedMaterial({ color: colorHex, dashSize: 0.7, gapSize: 0.45, transparent: true, opacity, depthTest: false })
    : new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity, depthTest: false });
  const line = new THREE.Line(geo, mat);
  if (dashed) line.computeLineDistances();
  line.renderOrder = 22;
  return line;
}

function addMarker(group, pos, normal, colorHex, scaleRadius, snapKind) {
  const sphereGeo = new THREE.SphereGeometry(scaleRadius, 14, 14);
  const sphereMat = new THREE.MeshBasicMaterial({ color: colorHex, depthTest: false, transparent: true, opacity: 0.96 });
  const sphere = new THREE.Mesh(sphereGeo, sphereMat);
  sphere.position.set(pos.x, pos.y, pos.z);
  sphere.renderOrder = 25;
  group.add(sphere);

  const segments = snapKind === 'vertex' ? 4 : snapKind === 'edge_midpoint' ? 6 : 24;
  group.add(createLineLoopCircle(pos, normal, scaleRadius * 2.1, colorHex, segments, 0.9));
  group.add(createLine([pos, vecAdd(pos, vecScale(vecNorm(normal), scaleRadius * 3.8))], colorHex, false, 0.8));
}

function addCircleOrCylinderVisual(group, feature, colorHex, isHoverPreview = false) {
  const opacity = isHoverPreview ? 0.65 : 0.95;
  const axis = vecNorm(feature.axis);

  if (feature.kind === 'cylinder' && feature.lengthMm && feature.lengthMm > 0.4) {
    const halfLen = feature.lengthMm * 0.5;
    const endA = vecAdd(feature.center, vecScale(axis, -halfLen));
    const endB = vecAdd(feature.center, vecScale(axis, halfLen));
    group.add(createLineLoopCircle(endA, axis, feature.radiusMm, colorHex, 64, opacity));
    group.add(createLineLoopCircle(endB, axis, feature.radiusMm, colorHex, 64, opacity));
    group.add(createLineLoopCircle(feature.center, axis, feature.radiusMm, colorHex, 64, opacity * 0.55));
    const axisExt = Math.max(2.0, feature.lengthMm * 0.15);
    group.add(createLine([vecAdd(endA, vecScale(axis, -axisExt)), vecAdd(endB, vecScale(axis, axisExt))], colorHex, true, opacity));
  } else {
    group.add(createLineLoopCircle(feature.center, axis, feature.radiusMm, colorHex, 64, opacity));
    const { e1 } = buildOrthonormalBasis(axis);
    group.add(createLine([vecAdd(feature.center, vecScale(e1, -feature.radiusMm)), vecAdd(feature.center, vecScale(e1, feature.radiusMm))], colorHex, true, opacity * 0.85));
  }
}

export function buildMeasureOverlayGroup(picks, hoverPick, analysis, partSpanMm) {
  const group = new THREE.Group();
  group.name = 'MeasureOverlayGroup';
  const markerRadius = Math.max(0.28, Math.min(0.65, partSpanMm * 0.011));

  if (hoverPick) {
    addMarker(group, hoverPick.point, hoverPick.normal, 0x06b6d4, markerRadius * 0.85, hoverPick.snapKind);
    if (hoverPick.detectedFeature) addCircleOrCylinderVisual(group, hoverPick.detectedFeature, 0xa855f7, true);
  }

  for (let i = 0; i < picks.length; i++) {
    addMarker(group, picks[i].point, picks[i].normal, PICK_COLORS[i % PICK_COLORS.length], markerRadius, picks[i].snapKind);
  }

  if (picks.length >= 2) {
    const pA = picks[0];
    const pB = picks[1];
    group.add(createLine([pA.point, pB.point], 0x0ea5e9, false, 0.95));

    if (analysis.caliper) {
      const cal = analysis.caliper;
      const padRadius = markerRadius * 3.6;
      group.add(createLineLoopCircle(pA.point, pA.normal, padRadius, 0x10b981, 24, 0.75));
      group.add(createLineLoopCircle(pB.point, pB.normal, padRadius, 0x10b981, 24, 0.75));
      group.add(createLine([pA.point, cal.projectedPointOnBPlane], 0x10b981, false, 1.0));

      const { e1 } = buildOrthonormalBasis(cal.referenceNormal);
      const tickHalf = markerRadius * 2.2;
      group.add(createLine([vecAdd(pA.point, vecScale(e1, -tickHalf)), vecAdd(pA.point, vecScale(e1, tickHalf))], 0x10b981, false, 0.9));
      group.add(createLine([vecAdd(cal.projectedPointOnBPlane, vecScale(e1, -tickHalf)), vecAdd(cal.projectedPointOnBPlane, vecScale(e1, tickHalf))], 0x10b981, false, 0.9));

      if (cal.lateralOffsetMm > 0.12) {
        group.add(createLine([cal.projectedPointOnBPlane, pB.point], 0x06b6d4, true, 0.9));
      }
    }
  }

  if (picks.length >= 3 && analysis.angle?.valid) {
    const pA = picks[0].point;
    const pB = picks[1].point;
    const pC = picks[2].point;
    group.add(createLine([pB, pC], 0x10b981, false, 0.95));

    const u = vecNorm({ x: pA.x - pB.x, y: pA.y - pB.y, z: pA.z - pB.z });
    const v = vecNorm({ x: pC.x - pB.x, y: pC.y - pB.y, z: pC.z - pB.z });
    const arcRadius = Math.max(1.2, Math.min(analysis.angle.legABLengthMm, analysis.angle.legBCLengthMm) * 0.4);

    const arcSteps = 28;
    const arcPts = [];
    for (let i = 0; i <= arcSteps; i++) {
      const t = i / arcSteps;
      const omega = analysis.angle.angleRad;
      let dir;
      if (omega < 1e-4) {
        dir = u;
      } else {
        const sinO = Math.sin(omega);
        dir = vecNorm(vecAdd(vecScale(u, Math.sin((1 - t) * omega) / sinO), vecScale(v, Math.sin(t * omega) / sinO)));
      }
      arcPts.push(vecAdd(pB, vecScale(dir, arcRadius)));
    }
    group.add(createLine(arcPts, 0xf59e0b, false, 1.0));
  }

  if (analysis.activeCircleOrCylinder) {
    addCircleOrCylinderVisual(group, analysis.activeCircleOrCylinder, 0x8b5cf6, false);
  }

  return {
    group,
    dispose: () => {
      group.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.LineLoop) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
    }
  };
}
