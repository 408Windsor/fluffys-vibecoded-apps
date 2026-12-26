import * as THREE from 'three';
import { createPureCenterlineEvaluator } from './invertedFlareAnMath.js';
import {
  clampEdgeFinishSegments,
  edgeMatches,
  generateConvexRimFillet
} from './edgeFinish.js';
import {
  computeHexEndBevelRadius,
  createFittingMaterials,
  hexProfileRadius,
  makeHexRadialAngles,
  makeRadialAngles
} from './fittingGeometry3D.js';

function createCenterlineEvaluator(dims) {
  const evalPure = createPureCenterlineEvaluator(dims);
  return (s) => {
    const f = evalPure(s);
    return {
      pos: new THREE.Vector3(f.pos[0], f.pos[1], f.pos[2]),
      tangent: new THREE.Vector3(f.tangent[0], f.tangent[1], f.tangent[2]),
      normal: new THREE.Vector3(f.normal[0], f.normal[1], f.normal[2]),
      binormal: new THREE.Vector3(f.binormal[0], f.binormal[1], f.binormal[2])
    };
  };
}

function makeSweptCutawayAngles(segments, angleDeg, cutaway) {
  if (!cutaway) return makeRadialAngles(segments, false);
  const start = angleDeg === 0 ? Math.PI * 0.5 : Math.PI;
  const span = angleDeg === 0 ? Math.PI * 1.5 : Math.PI;
  const angles = [];
  for (let i = 0; i <= segments; i++) angles.push(start + (i / segments) * span);
  return angles;
}

function makeSweptHexAngles(angleDeg, cutaway, edgeFinish, edgeId = 'hex_vertical_corners') {
  if (!cutaway) return makeHexRadialAngles(false, edgeFinish, edgeId);
  const start = angleDeg === 0 ? Math.PI * 0.5 : Math.PI;
  const end = Math.PI * 2;
  const isFilletedHex = edgeFinish && edgeFinish.mode === 'fillet' && edgeMatches(edgeFinish, 'hex', edgeId);
  const totalSteps = isFilletedHex ? 120 : 72;
  const angles = [];
  for (let i = 0; i <= totalSteps; i++) {
    const theta = (i / totalSteps) * Math.PI * 2;
    if (theta >= start - 1e-6 && theta <= end + 1e-6) angles.push(theta);
  }
  return angles;
}

function appendPlanarCapPolygon(points3D, proj2D, outwardNormal, positions, uvs, indices) {
  const clean3D = [];
  const clean2D = [];
  for (let i = 0; i < points3D.length; i++) {
    const p = points3D[i];
    if (clean3D.length > 0 && p.distanceToSquared(clean3D[clean3D.length - 1]) < 1e-8) continue;
    clean3D.push(p);
    clean2D.push(proj2D(p));
  }
  if (clean3D.length >= 2 && clean3D[0].distanceToSquared(clean3D[clean3D.length - 1]) < 1e-8) {
    clean3D.pop();
    clean2D.pop();
  }
  if (clean3D.length < 3) return;

  const faces = THREE.ShapeUtils.triangulateShape(clean2D, []);
  if (faces.length === 0) return;

  const baseIdx = positions.length / 3;
  for (let i = 0; i < clean3D.length; i++) {
    const p = clean3D[i];
    positions.push(p.x, p.y, p.z);
    uvs.push(i / clean3D.length, 0.5);
  }

  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const triNormal = new THREE.Vector3();
  for (const [i0, i1, i2] of faces) {
    ab.subVectors(clean3D[i1], clean3D[i0]);
    ac.subVectors(clean3D[i2], clean3D[i0]);
    triNormal.crossVectors(ab, ac);
    if (triNormal.dot(outwardNormal) >= 0) indices.push(baseIdx + i0, baseIdx + i1, baseIdx + i2);
    else indices.push(baseIdx + i0, baseIdx + i2, baseIdx + i1);
  }
}

function buildSweptHollowSolid(outerPoints, borePoints, radialAngles, angleDeg, cutaway, evalFrame, outerRadiusOverride) {
  const loop = [...outerPoints, ...[...borePoints].reverse()];
  const m = loop.length;
  const n = radialAngles.length;
  const frames = loop.map(([s]) => evalFrame(s));

  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i < n; i++) {
    const theta = radialAngles[i];
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    const u = i / Math.max(1, n - 1);

    for (let j = 0; j < m; j++) {
      const [s, baseR] = loop[j];
      const isOuter = j < outerPoints.length;
      const r = isOuter && outerRadiusOverride ? outerRadiusOverride(s, theta, baseR) : baseR;
      const f = frames[j];
      positions.push(
        f.pos.x + r * (cosT * f.normal.x + sinT * f.binormal.x),
        f.pos.y + r * (cosT * f.normal.y + sinT * f.binormal.y),
        f.pos.z + r * (cosT * f.normal.z + sinT * f.binormal.z)
      );
      uvs.push(u, j / m);
    }
  }

  for (let i = 0; i < n - 1; i++) {
    const iNext = i + 1;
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
    const buildCapPointsAtTheta = (theta) => {
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const pts = [];
      for (let j = 0; j < m; j++) {
        const [s, baseR] = loop[j];
        const isOuter = j < outerPoints.length;
        const r = isOuter && outerRadiusOverride ? outerRadiusOverride(s, theta, baseR) : baseR;
        const f = frames[j];
        pts.push(new THREE.Vector3(
          f.pos.x + r * (cosT * f.normal.x + sinT * f.binormal.x),
          f.pos.y + r * (cosT * f.normal.y + sinT * f.binormal.y),
          f.pos.z + r * (cosT * f.normal.z + sinT * f.binormal.z)
        ));
      }
      return pts;
    };

    const thetaStart = radialAngles[0];
    const thetaEnd = radialAngles[radialAngles.length - 1];
    if (angleDeg === 0) {
      appendPlanarCapPolygon(buildCapPointsAtTheta(thetaStart), (p) => new THREE.Vector2(p.x, p.z), new THREE.Vector3(0, 1, 0), positions, uvs, indices);
      appendPlanarCapPolygon(buildCapPointsAtTheta(thetaEnd), (p) => new THREE.Vector2(p.x, p.y), new THREE.Vector3(0, 0, 1), positions, uvs, indices);
    } else {
      appendPlanarCapPolygon(buildCapPointsAtTheta(thetaStart), (p) => new THREE.Vector2(p.x, p.y), new THREE.Vector3(0, 0, 1), positions, uvs, indices);
      appendPlanarCapPolygon(buildCapPointsAtTheta(thetaEnd), (p) => new THREE.Vector2(p.x, p.y), new THREE.Vector3(0, 0, 1), positions, uvs, indices);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function buildMainSweptBodyGeometry(dims, evalFrame, cutaway) {
  const { invEnd, anEnd, bore, swivel, routing, angleDeg, mockUpMode, mockUpEnvelope } = dims;
  const rBore = bore.effectiveDiameterMm * 0.5;
  const rInvNeck = invEnd.neckOuterDiaMm * 0.5;
  const rAnNeck = anEnd.neckOuterDiaMm * 0.5;

  const outer = [];
  const boreProfile = [];

  if (invEnd.gender === 'male') {
    const rInvMinor = invEnd.effectiveMinorMm * 0.5;
    const rInvMajor = invEnd.effectiveMajorMm * 0.5;
    const rInvCyl = mockUpMode ? (mockUpEnvelope === 'major' ? rInvMajor : rInvMinor) : rInvMinor;
    const rSeatMouth = invEnd.seat45MouthDiaMm * 0.5;
    const ef = dims.edgeFinish;
    const hasMaleRim = edgeMatches(ef, 'rims', 'inv_boss_rim');
    const tipChamfer = hasMaleRim
      ? Math.max(0.35, Math.min(ef.sizeMm, (rInvCyl - rSeatMouth) * 0.6))
      : mockUpMode ? 0.3 : Math.max(0.35, invEnd.leadChamferMm * 0.75);
    const rimOuterR = Math.max(rSeatMouth + 0.55, rInvCyl - tipChamfer * 0.7);

    if (hasMaleRim && ef.mode === 'fillet') {
      const segs = clampEdgeFinishSegments(ef.segments);
      const R = Math.max(0.2, Math.min(tipChamfer, rInvCyl - rSeatMouth - 0.35));
      for (let i = 0; i <= segs; i++) {
        const ang = Math.PI - (i / segs) * (Math.PI * 0.5);
        outer.push([R + R * Math.cos(ang), rInvCyl - R + R * Math.sin(ang)]);
      }
    } else {
      outer.push([0, rimOuterR]);
      outer.push([tipChamfer, rInvCyl]);
    }

    const sRelStart = invEnd.engagementLengthMm;
    const sRelEnd = routing.sInvBodyStart;
    if (!mockUpMode && invEnd.reliefWidthMm > 0.2) {
      const rRelief = Math.max(rBore + 0.55, rInvMinor - 0.25);
      outer.push([sRelStart, rInvMinor]);
      outer.push([sRelStart + invEnd.reliefWidthMm * 0.22, rRelief]);
      outer.push([sRelEnd - invEnd.reliefWidthMm * 0.22, rRelief]);
      outer.push([sRelEnd, rInvNeck]);
    } else {
      outer.push([sRelEnd, rInvCyl]);
      if (Math.abs(rInvNeck - rInvCyl) > 0.08) outer.push([sRelEnd + 0.35, rInvNeck]);
    }

    boreProfile.push([0, rSeatMouth]);
    boreProfile.push([invEnd.seat45DepthMm, rBore]);
  } else {
    const rBoss = invEnd.bossOuterDiaMm * 0.5;
    const rFemaleMajor = invEnd.effectiveMajorMm * 0.5;
    const rFemaleMinor = invEnd.effectiveMinorMm * 0.5;
    const rFemaleCyl = mockUpMode ? (mockUpEnvelope === 'major' ? rFemaleMajor : rFemaleMinor) : rFemaleMajor;
    const entryChamfer = mockUpMode ? 0.45 : 0.9;
    const rEntryMouth = Math.min(rBoss - 0.65, rFemaleCyl + entryChamfer * 0.85);
    const sPortEnd = routing.sInvBodyStart;
    const ef = dims.edgeFinish;
    const hasRimFinish = edgeMatches(ef, 'rims', 'inv_boss_rim');
    const bossFrontBevel = hasRimFinish ? Math.min(ef.sizeMm, Math.max(0.35, (rBoss - rEntryMouth) * 0.6)) : 0.5;

    if (hasRimFinish && ef.mode === 'fillet') {
      const segs = clampEdgeFinishSegments(ef.segments);
      const R = bossFrontBevel;
      const rStart = Math.max(rEntryMouth + 0.25, rBoss - R);
      for (let i = 0; i <= segs; i++) {
        const ang = Math.PI - (i / segs) * (Math.PI * 0.5);
        outer.push([R + R * Math.cos(ang), rStart + R * Math.sin(ang)]);
      }
    } else {
      outer.push([0, Math.max(rEntryMouth + 0.35, rBoss - bossFrontBevel)]);
      outer.push([bossFrontBevel, rBoss]);
    }

    const hasShoulderFinish = edgeMatches(ef, 'shoulders', 'inv_boss_shoulder');
    const stepDrop = rBoss - rInvNeck;
    if (hasShoulderFinish && stepDrop > 0.6) {
      const sDropStart = Math.max(bossFrontBevel + 0.6, sPortEnd - 1.2);
      const R = Math.min(ef.sizeMm, stepDrop * 0.45, Math.max(0.25, (sPortEnd - sDropStart) * 0.45));
      if (ef.mode === 'fillet') {
        const segs = clampEdgeFinishSegments(ef.segments);
        for (let i = 0; i <= segs; i++) {
          const ang = Math.PI * 0.5 - (i / segs) * (Math.PI * 0.5);
          outer.push([sDropStart - R + R * Math.cos(ang), rBoss - R + R * Math.sin(ang)]);
        }
        outer.push([sPortEnd, rInvNeck]);
      } else {
        outer.push([sDropStart - R, rBoss]);
        outer.push([sPortEnd, rInvNeck]);
      }
    } else {
      outer.push([Math.max(bossFrontBevel + 0.6, sPortEnd - 1.2), rBoss]);
      outer.push([sPortEnd, rInvNeck]);
    }

    const sFloor = invEnd.engagementLengthMm + 2.1;
    const rPostBase = Math.max(rBore + 1.35, Math.min(rFemaleCyl - 1.1, invEnd.seat45MouthDiaMm * 0.5 + 0.35));
    const postConeLen = Math.max(1.2, rPostBase - rBore);
    const sPostTip = Math.max(invEnd.engagementLengthMm * 0.68, sFloor - postConeLen);

    boreProfile.push([0, rEntryMouth]);
    boreProfile.push([entryChamfer, rFemaleCyl]);
    boreProfile.push([invEnd.engagementLengthMm, rFemaleCyl]);
    boreProfile.push([sFloor, rFemaleCyl]);
    boreProfile.push([sFloor, rPostBase]);
    boreProfile.push([sPostTip, rBore]);
    boreProfile.push([sPortEnd, rBore]);
  }

  if (swivel.side === 'inv_flare_side') {
    const rLip = swivel.retainingLipDiaMm * 0.5;
    const rStem = swivel.stemOuterDiaMm * 0.5;
    outer.push([swivel.lipStartS, rLip]);
    outer.push([swivel.lipEndS, rLip]);
    outer.push([swivel.stemStartS + 0.12, rStem]);
    outer.push([swivel.stemEndS - 0.12, rStem]);
    outer.push([swivel.stemEndS + 0.4, rInvNeck]);
  }

  if (angleDeg === 0) {
    if (swivel.side === 'an_side') {
      const rStem = swivel.stemOuterDiaMm * 0.5;
      const rLip = swivel.retainingLipDiaMm * 0.5;
      if (dims.hex.enabled) { outer.push([dims.hex.startS, rInvNeck]); outer.push([dims.hex.endS, rAnNeck]); }
      outer.push([swivel.stemStartS - 0.4, dims.hex.enabled ? rAnNeck : rInvNeck]);
      outer.push([swivel.stemStartS + 0.12, rStem]);
      outer.push([swivel.stemEndS - 0.12, rStem]);
      outer.push([swivel.lipStartS, rLip]);
      outer.push([swivel.lipEndS, rLip]);
    } else {
      if (dims.hex.enabled) { outer.push([dims.hex.startS, rInvNeck]); outer.push([dims.hex.endS, rAnNeck]); }
      outer.push([routing.sAnBodyEnd, rAnNeck]);
    }
    boreProfile.push([routing.sAnBodyEnd, rBore]);
  } else {
    outer.push([routing.sBendStart, rInvNeck]);
    boreProfile.push([routing.sBendStart, rBore]);
    const arcSegs = Math.max(12, Math.round(angleDeg / 4));
    for (let i = 1; i <= arcSegs; i++) {
      const t = i / arcSegs;
      const sArc = routing.sBendStart + t * routing.arcLengthMm;
      outer.push([sArc, rInvNeck + (rAnNeck - rInvNeck) * t]);
      boreProfile.push([sArc, rBore]);
    }
    if (swivel.side === 'an_side') {
      const rStem = swivel.stemOuterDiaMm * 0.5;
      const rLip = swivel.retainingLipDiaMm * 0.5;
      outer.push([swivel.stemStartS - 0.4, rAnNeck]);
      outer.push([swivel.stemStartS + 0.12, rStem]);
      outer.push([swivel.stemEndS - 0.12, rStem]);
      outer.push([swivel.lipStartS, rLip]);
      outer.push([swivel.lipEndS, rLip]);
    } else {
      outer.push([routing.sAnBodyEnd, rAnNeck]);
    }
    boreProfile.push([routing.sAnBodyEnd, rBore]);
  }

  const rAnMinor = anEnd.effectiveMinorMm * 0.5;
  const rAnMajor = anEnd.effectiveMajorMm * 0.5;
  const rAnCyl = mockUpMode ? (mockUpEnvelope === 'major' ? rAnMajor : rAnMinor) : rAnMinor;
  const sAnRelEnd = routing.sAnBodyEnd + anEnd.reliefWidthMm;
  const sAnConeStart = sAnRelEnd + anEnd.threadLengthMm;
  const sAnTip = routing.totalCenterlineLengthMm;

  if (!mockUpMode && anEnd.reliefWidthMm > 0.2) {
    const rAnRelief = Math.max(rBore + 0.55, rAnMinor - 0.25);
    outer.push([routing.sAnBodyEnd + anEnd.reliefWidthMm * 0.22, rAnRelief]);
    outer.push([sAnRelEnd - anEnd.reliefWidthMm * 0.22, rAnRelief]);
    outer.push([sAnRelEnd, rAnMinor]);
  } else {
    if (Math.abs(rAnCyl - rAnNeck) > 0.08) outer.push([routing.sAnBodyEnd + 0.35, rAnCyl]);
    outer.push([sAnRelEnd, rAnCyl]);
  }

  const rConeBase = anEnd.cone37BaseOdMm * 0.5;
  const rConeTip = anEnd.cone37TipOdMm * 0.5;
  outer.push([sAnConeStart - 0.2, rAnCyl]);
  if (Math.abs(rConeBase - rAnCyl) > 0.05) outer.push([sAnConeStart, rConeBase]);

  const ef = dims.edgeFinish;
  const hasAnRim = edgeMatches(ef, 'rims', 'an_cone_rim');
  const noseInnerChamfer = mockUpMode ? 0.2 : Math.min(0.4, (rConeTip - rBore) * 0.35);
  if (hasAnRim) {
    const rimSize = Math.max(0.2, Math.min(ef.sizeMm, (rConeTip - rBore) * 0.5));
    if (ef.mode === 'fillet') {
      const arc = generateConvexRimFillet(sAnTip, rConeTip, rimSize, ef.segments);
      for (const [ps, pr] of arc) outer.push([ps, Math.max(rBore + noseInnerChamfer, pr)]);
    } else {
      outer.push([sAnTip - rimSize, rConeTip]);
      outer.push([sAnTip, Math.max(rBore + noseInnerChamfer, rConeTip - rimSize * 0.7)]);
    }
  } else {
    outer.push([sAnTip - noseInnerChamfer * 0.35, rConeTip]);
    outer.push([sAnTip, Math.max(rBore + noseInnerChamfer, rConeTip - noseInnerChamfer * 0.45)]);
  }

  boreProfile.push([sAnTip - noseInnerChamfer, rBore]);
  boreProfile.push([sAnTip, rBore + noseInnerChamfer]);

  return buildSweptHollowSolid(outer, boreProfile, makeSweptCutawayAngles(48, angleDeg, cutaway), angleDeg, cutaway, evalFrame);
}

function buildSweptHexCollarGeometry(dims, evalFrame, cutaway) {
  const { hex, invEnd, anEnd, angleDeg, edgeFinish } = dims;
  const xStart = hex.startS;
  const xEnd = hex.endS;
  const ch = hex.chamferMm;
  const baseUnselectedCh = Math.min(1.0, hex.lengthMm * 0.32);
  const rInnerStart = (angleDeg === 0 ? invEnd.neckOuterDiaMm : hex.activeLeg === 'an' ? anEnd.neckOuterDiaMm : invEnd.neckOuterDiaMm) * 0.5 - 0.03;
  const rInnerEnd = (angleDeg === 0 ? anEnd.neckOuterDiaMm : hex.activeLeg === 'an' ? anEnd.neckOuterDiaMm : invEnd.neckOuterDiaMm) * 0.5 - 0.03;
  const rInnerStartFlat = Math.max(rInnerStart + 0.25, hex.acrossFlatsMm * 0.46);
  const rInnerEndFlat = Math.max(rInnerEnd + 0.25, hex.acrossFlatsMm * 0.46);
  const rTurnStart = Math.max(rInnerStartFlat, rInnerEndFlat, hex.acrossFlatsMm * 0.48);

  const hasInvFace = edgeMatches(edgeFinish, 'hex', 'hex_inv_face');
  const hasAnFace = edgeMatches(edgeFinish, 'hex', 'hex_an_face');
  const chStart = edgeFinish.scope === 'manual' && !hasInvFace ? baseUnselectedCh : ch;
  const chEnd = edgeFinish.scope === 'manual' && !hasAnFace ? baseUnselectedCh : ch;
  const startSteps = hasInvFace && edgeFinish.mode === 'fillet' ? Math.max(3, clampEdgeFinishSegments(edgeFinish.segments)) : 2;
  const endSteps = hasAnFace && edgeFinish.mode === 'fillet' ? Math.max(3, clampEdgeFinishSegments(edgeFinish.segments)) : 2;

  const outer = [[xStart, rInnerStartFlat]];
  for (let i = 0; i <= startSteps; i++) {
    const dist = (i / startSteps) * chStart;
    outer.push([xStart + dist, computeHexEndBevelRadius(dist, chStart, rTurnStart, hex.circumRadiusMm, edgeFinish, 'hex_inv_face')]);
  }
  for (let i = 0; i <= endSteps; i++) {
    const dist = chEnd - (i / endSteps) * chEnd;
    outer.push([xEnd - dist, computeHexEndBevelRadius(dist, chEnd, rTurnStart, hex.circumRadiusMm, edgeFinish, 'hex_an_face')]);
  }
  outer.push([xEnd, rInnerEndFlat]);

  const boreProfile = [[xStart, rInnerStart], [xEnd, rInnerEnd]];
  const angles = makeSweptHexAngles(angleDeg, cutaway, edgeFinish, 'hex_vertical_corners');
  return buildSweptHollowSolid(outer, boreProfile, angles, angleDeg, cutaway, evalFrame, (s, theta) => {
    const rHex = hexProfileRadius(theta, hex.acrossFlatsMm, edgeFinish, 'hex_vertical_corners');
    const distFromStart = s - xStart;
    const distFromEnd = xEnd - s;
    if (distFromStart <= distFromEnd && distFromStart < chStart) {
      return Math.min(rHex, computeHexEndBevelRadius(distFromStart, chStart, rTurnStart, hex.circumRadiusMm, edgeFinish, 'hex_inv_face'));
    }
    if (distFromEnd < distFromStart && distFromEnd < chEnd) {
      return Math.min(rHex, computeHexEndBevelRadius(distFromEnd, chEnd, rTurnStart, hex.circumRadiusMm, edgeFinish, 'hex_an_face'));
    }
    return rHex;
  });
}

function buildSwivelCollarGeometry(dims, evalFrame, cutaway) {
  const { swivel, angleDeg, edgeFinish } = dims;
  const s0 = swivel.collarStartS;
  const s1 = swivel.collarEndS;
  const rInner = swivel.collarInnerDiaMm * 0.5;
  const af = swivel.collarAcrossFlatsMm;
  const rCircum = swivel.collarCircumRadiusMm;
  const len = s1 - s0;
  const hasSwivelFinish = edgeMatches(edgeFinish, 'hex', 'swivel_hex_edges');
  const ch = hasSwivelFinish
    ? Math.max(0.6, Math.min(len * 0.24, Math.max(edgeFinish.sizeMm * 1.1, len * 0.16)))
    : Math.min(1.0, len * 0.16);
  const collarBandEnd = s0 + Math.min(2.1, len * 0.26);
  const rTurnedBand = Math.max(rInner + 0.8, af * 0.485);

  const outer = [
    [s0, Math.max(rInner + 0.4, rTurnedBand - ch * 0.4)],
    [s0 + ch * 0.6, rTurnedBand],
    [collarBandEnd - 0.15, rTurnedBand],
    [collarBandEnd, af * 0.5 + 0.25],
    [collarBandEnd + ch * 0.5, rCircum],
    [s1 - ch, rCircum],
    [s1 - ch * 0.45, af * 0.5 + ch * 0.35],
    [s1, Math.max(rInner + 0.4, af * 0.46)]
  ];
  const boreProfile = [[s0, rInner + 0.25], [s0 + 0.3, rInner], [s1 - 0.3, rInner], [s1, rInner + 0.25]];
  const angles = makeSweptHexAngles(angleDeg, cutaway, edgeFinish, 'swivel_hex_edges');

  return buildSweptHollowSolid(outer, boreProfile, angles, angleDeg, cutaway, evalFrame, (s, theta, baseR) => {
    if (s <= collarBandEnd - 0.05) return baseR;
    const rHex = hexProfileRadius(theta, af, edgeFinish, 'swivel_hex_edges');
    const distFromBand = s - collarBandEnd;
    const distFromEnd = s1 - s;
    if (distFromBand < ch * 0.6) {
      return Math.min(rHex, computeHexEndBevelRadius(distFromBand, ch * 0.6, rTurnedBand, rCircum, edgeFinish, 'swivel_hex_edges'));
    }
    if (distFromEnd < ch) {
      return Math.min(rHex, computeHexEndBevelRadius(distFromEnd, ch, af * 0.47, rCircum, edgeFinish, 'swivel_hex_edges'));
    }
    return rHex;
  });
}

function buildSweptHelicalThreadGeometry(sStart, sEnd, pitchMm, rRoot, rCrest, isInternal, angleDeg, evalFrame, cutaway) {
  const span = Math.max(1.5, sEnd - sStart);
  const P = pitchMm;
  const turns = span / P;
  const totalSegs = Math.max(32, Math.round(turns * 32));
  const toothProfile = isInternal
    ? [[-0.43 * P, -0.02], [-0.09 * P, 1.0], [0.09 * P, 1.0], [0.43 * P, -0.02]]
    : [[-0.43 * P, -0.02], [-0.08 * P, 1.0], [0.08 * P, 1.0], [0.43 * P, -0.02]];

  const positions = [];
  const uvs = [];
  const indices = [];
  const thetaCutMax = angleDeg === 0 ? Math.PI * 0.5 : Math.PI;

  for (let i = 0; i <= totalSegs; i++) {
    const t = i / totalSegs;
    const theta = t * turns * Math.PI * 2;
    const sCenter = sStart + t * span;
    const heightEnv = Math.min(Math.min(1, (t * turns) / 0.55), Math.min(1, ((1 - t) * turns) / 0.65));
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);

    for (let k = 0; k < toothProfile.length; k++) {
      const [ds, frac] = toothProfile[k];
      const ps = Math.max(sStart - 0.1, Math.min(sEnd + 0.1, sCenter + ds));
      const f = evalFrame(ps);
      const r = rRoot + (rCrest - rRoot) * frac * heightEnv;
      positions.push(
        f.pos.x + r * (cosT * f.normal.x + sinT * f.binormal.x),
        f.pos.y + r * (cosT * f.normal.y + sinT * f.binormal.y),
        f.pos.z + r * (cosT * f.normal.z + sinT * f.binormal.z)
      );
      uvs.push(t * turns, k / 3);
    }
  }

  for (let i = 0; i < totalSegs; i++) {
    if (cutaway) {
      const thetaMid = ((i + 0.5) / totalSegs) * turns * Math.PI * 2;
      const modTheta = ((thetaMid % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      if (modTheta >= 0 && modTheta <= thetaCutMax) continue;
    }
    const row0 = i * 4;
    const row1 = (i + 1) * 4;
    for (let k = 0; k < 4; k++) {
      if (cutaway && k === 3) continue;
      const kNext = (k + 1) % 4;
      if (isInternal) {
        indices.push(row0 + k, row1 + kNext, row1 + k);
        indices.push(row0 + k, row0 + kNext, row1 + kNext);
      } else {
        indices.push(row0 + k, row1 + k, row1 + kNext);
        indices.push(row0 + k, row1 + kNext, row0 + kNext);
      }
    }
  }

  // Close helical thread ends into a watertight manifold solid when not in cutaway
  if (!cutaway && totalSegs > 0) {
    const e = totalSegs * 4;
    if (isInternal) {
      indices.push(0, 2, 1);
      indices.push(0, 3, 2);
      indices.push(e, e + 1, e + 2);
      indices.push(e, e + 2, e + 3);
    } else {
      indices.push(0, 1, 2);
      indices.push(0, 2, 3);
      indices.push(e, e + 2, e + 1);
      indices.push(e, e + 3, e + 2);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

export function buildInvertedFlareAnGroup(dims, options, isSoftwareGl) {
  const group = new THREE.Group();
  group.name = 'InvertedFlareToAnAdapterAssembly';
  const { primaryMat, secondaryMat } = createFittingMaterials(options.finish, options.wireframe, isSoftwareGl);
  const evalFrame = createCenterlineEvaluator(dims);

  const mainBodyMesh = new THREE.Mesh(buildMainSweptBodyGeometry(dims, evalFrame, options.cutaway), primaryMat);
  mainBodyMesh.name = 'MainSweptBody';
  mainBodyMesh.castShadow = !isSoftwareGl;
  mainBodyMesh.receiveShadow = !isSoftwareGl;
  group.add(mainBodyMesh);

  if (dims.hex.enabled) {
    const hexMesh = new THREE.Mesh(buildSweptHexCollarGeometry(dims, evalFrame, options.cutaway), primaryMat);
    hexMesh.name = 'HexWrenchBoss';
    hexMesh.castShadow = !isSoftwareGl;
    hexMesh.receiveShadow = !isSoftwareGl;
    group.add(hexMesh);
  }

  if (dims.swivel.side !== 'none') {
    const swivelMesh = new THREE.Mesh(buildSwivelCollarGeometry(dims, evalFrame, options.cutaway), secondaryMat);
    swivelMesh.name = 'SwivelCollar';
    swivelMesh.castShadow = !isSoftwareGl;
    swivelMesh.receiveShadow = !isSoftwareGl;
    group.add(swivelMesh);
  }

  if (!dims.mockUpMode) {
    const { invEnd, anEnd, routing, angleDeg } = dims;
    if (invEnd.gender === 'male') {
      const invHelixMesh = new THREE.Mesh(
        buildSweptHelicalThreadGeometry(
          Math.max(0.35, invEnd.leadChamferMm * 0.7), invEnd.engagementLengthMm - 0.15,
          invEnd.pitchMm, invEnd.effectiveMinorMm * 0.5, invEnd.effectiveMajorMm * 0.5,
          false, angleDeg, evalFrame, options.cutaway
        ),
        primaryMat
      );
      invHelixMesh.name = 'InvertedFlareExternalThreads';
      invHelixMesh.castShadow = !isSoftwareGl;
      invHelixMesh.receiveShadow = !isSoftwareGl;
      group.add(invHelixMesh);
    } else {
      const invStart = 0.85;
      const invHelixMesh = new THREE.Mesh(
        buildSweptHelicalThreadGeometry(
          invStart, Math.max(invStart + 1.5, invEnd.engagementLengthMm - 0.35),
          invEnd.pitchMm, invEnd.effectiveMajorMm * 0.5, invEnd.effectiveMinorMm * 0.5,
          true, angleDeg, evalFrame, options.cutaway
        ),
        secondaryMat
      );
      invHelixMesh.name = 'InvertedFlareInternalThreads';
      invHelixMesh.castShadow = !isSoftwareGl;
      invHelixMesh.receiveShadow = !isSoftwareGl;
      group.add(invHelixMesh);
    }

    const anThreadStart = routing.sAnBodyEnd + anEnd.reliefWidthMm + 0.15;
    const anThreadEnd = routing.sAnBodyEnd + anEnd.reliefWidthMm + anEnd.threadLengthMm - 0.35;
    const anHelixMesh = new THREE.Mesh(
      buildSweptHelicalThreadGeometry(
        anThreadStart, anThreadEnd, anEnd.pitchMm,
        anEnd.effectiveMinorMm * 0.5, anEnd.effectiveMajorMm * 0.5,
        false, angleDeg, evalFrame, options.cutaway
      ),
      primaryMat
    );
    anHelixMesh.name = 'AnMaleExternalThreads';
    anHelixMesh.castShadow = !isSoftwareGl;
    anHelixMesh.receiveShadow = !isSoftwareGl;
    group.add(anHelixMesh);
  }

  return {
    group,
    dispose: () => {
      // Materials are shared/cached across rebuilds to avoid WebGL shader churn
      group.traverse((obj) => { if (obj instanceof THREE.Mesh) obj.geometry.dispose(); });
    }
  };
}
