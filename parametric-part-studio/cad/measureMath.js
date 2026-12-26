export function vec(x, y, z) { return { x, y, z }; }
export function vecAdd(a, b) { return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z }; }
export function vecSub(a, b) { return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }; }
export function vecScale(a, s) { return { x: a.x * s, y: a.y * s, z: a.z * s }; }
export function vecDot(a, b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
export function vecCross(a, b) {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x
  };
}
export function vecLenSq(a) { return a.x * a.x + a.y * a.y + a.z * a.z; }
export function vecLen(a) { return Math.sqrt(vecLenSq(a)); }
export function vecNorm(a) {
  const l = vecLen(a);
  if (l < 1e-12) return { x: 0, y: 1, z: 0 };
  return { x: a.x / l, y: a.y / l, z: a.z / l };
}
export function clampNum(val, min, max) { return Math.max(min, Math.min(max, val)); }

export function computePointToPoint(a, b) {
  const dxMm = b.x - a.x;
  const dyMm = b.y - a.y;
  const dzMm = b.z - a.z;
  const distanceMm = Math.sqrt(dxMm * dxMm + dyMm * dyMm + dzMm * dzMm);
  return { distanceMm, dxMm, dyMm, dzMm };
}

export function computeThreePointAngle(a, b, c) {
  const ba = vecSub(a, b);
  const bc = vecSub(c, b);
  const legABLengthMm = vecLen(ba);
  const legBCLengthMm = vecLen(bc);

  if (legABLengthMm < 1e-5 || legBCLengthMm < 1e-5) {
    return { valid: false, reason: 'coincident', angleDeg: 0, angleRad: 0, supplementaryDeg: 180, legABLengthMm, legBCLengthMm };
  }

  const u = vecScale(ba, 1 / legABLengthMm);
  const v = vecScale(bc, 1 / legBCLengthMm);
  const cosTheta = clampNum(vecDot(u, v), -1, 1);
  const angleRad = Math.acos(cosTheta);
  const angleDeg = (angleRad * 180) / Math.PI;
  const crossLen = vecLen(vecCross(u, v));

  if (crossLen < 1e-4) {
    return { valid: false, reason: 'collinear', angleDeg, angleRad, supplementaryDeg: 180 - angleDeg, legABLengthMm, legBCLengthMm };
  }

  return { valid: true, angleDeg, angleRad, supplementaryDeg: 180 - angleDeg, legABLengthMm, legBCLengthMm };
}

export function analyzeCaliperFaces(pickA, pickB, parallelToleranceDeg = 8.0) {
  const nA = vecNorm(pickA.normal);
  const nB = vecNorm(pickB.normal);
  const rawDot = vecDot(nA, nB);
  const absDot = clampNum(Math.abs(rawDot), 0, 1);
  const normalAngleDeg = (Math.acos(absDot) * 180) / Math.PI;

  if (normalAngleDeg > parallelToleranceDeg) return null;
  if (!pickA.isPlanar && !pickB.isPlanar && normalAngleDeg > 4.0) return null;

  const orientedB = rawDot >= 0 ? nB : vecScale(nB, -1);
  const referenceNormal = vecNorm(vecAdd(nA, orientedB));

  const delta = vecSub(pickB.point, pickA.point);
  const signedPerp = vecDot(delta, referenceNormal);
  const perpendicularDistanceMm = Math.abs(signedPerp);

  const projectedPointOnBPlane = vecAdd(pickA.point, vecScale(referenceNormal, signedPerp));
  const lateralVec = vecSub(delta, vecScale(referenceNormal, signedPerp));
  const lateralOffsetMm = vecLen(lateralVec);

  let mode;
  if (rawDot < 0) mode = 'opposing_faces';
  else if (perpendicularDistanceMm <= 0.03) mode = 'same_plane';
  else mode = 'stepped_faces';

  return { mode, normalAngleDeg, referenceNormal, perpendicularDistanceMm, lateralOffsetMm, projectedPointOnBPlane };
}

export function buildOrthonormalBasis(axis) {
  const u = vecNorm(axis);
  const helper = Math.abs(u.x) < 0.85 ? vec(1, 0, 0) : vec(0, 1, 0);
  const e1 = vecNorm(vecCross(helper, u));
  const e2 = vecNorm(vecCross(u, e1));
  return { u, e1, e2 };
}

export function fitCircle2D(pts) {
  if (pts.length < 3) return null;

  let meanX = 0;
  let meanY = 0;
  for (const p of pts) {
    meanX += p.x;
    meanY += p.y;
  }
  meanX /= pts.length;
  meanY /= pts.length;

  let sxx = 0, sxy = 0, sx = 0;
  let syy = 0, sy = 0;
  const s1 = pts.length;
  let rhs0 = 0, rhs1 = 0, rhs2 = 0;

  for (const p of pts) {
    const x = p.x - meanX;
    const y = p.y - meanY;
    const r2 = x * x + y * y;
    sxx += x * x;
    sxy += x * y;
    sx += x;
    syy += y * y;
    sy += y;
    rhs0 -= x * r2;
    rhs1 -= y * r2;
    rhs2 -= r2;
  }

  const mat = [
    [sxx, sxy, sx, rhs0],
    [sxy, syy, sy, rhs1],
    [sx, sy, s1, rhs2]
  ];

  for (let col = 0; col < 3; col++) {
    let pivotRow = col;
    for (let row = col + 1; row < 3; row++) {
      if (Math.abs(mat[row][col]) > Math.abs(mat[pivotRow][col])) pivotRow = row;
    }
    if (Math.abs(mat[pivotRow][col]) < 1e-11) return null;
    if (pivotRow !== col) {
      const tmp = mat[col];
      mat[col] = mat[pivotRow];
      mat[pivotRow] = tmp;
    }
    const diag = mat[col][col];
    for (let row = col + 1; row < 3; row++) {
      const factor = mat[row][col] / diag;
      for (let k = col; k < 4; k++) {
        mat[row][k] -= factor * mat[col][k];
      }
    }
  }

  const C = mat[2][3] / mat[2][2];
  const B = (mat[1][3] - mat[1][2] * C) / mat[1][1];
  const A = (mat[0][3] - mat[0][1] * B - mat[0][2] * C) / mat[0][0];

  const cxLocal = -A / 2;
  const cyLocal = -B / 2;
  const radSq = cxLocal * cxLocal + cyLocal * cyLocal - C;
  if (!Number.isFinite(radSq) || radSq <= 1e-6) return null;
  const radius = Math.sqrt(radSq);

  let errSqSum = 0;
  for (const p of pts) {
    const dx = p.x - meanX - cxLocal;
    const dy = p.y - meanY - cyLocal;
    const err = Math.sqrt(dx * dx + dy * dy) - radius;
    errSqSum += err * err;
  }
  const rms = Math.sqrt(errSqSum / pts.length);

  return { cx: cxLocal + meanX, cy: cyLocal + meanY, radius, rms };
}

export function fitCircleFrom3Points(a, b, c) {
  const ab = vecSub(b, a);
  const ac = vecSub(c, a);
  const abLen = vecLen(ab);
  const acLen = vecLen(ac);
  const bcLen = vecLen(vecSub(c, b));
  if (abLen < 1e-4 || acLen < 1e-4 || bcLen < 1e-4) return null;

  const cross = vecCross(ab, ac);
  const crossLen = vecLen(cross);
  if (crossLen < 1e-4 * abLen * acLen) return null;

  const axis = vecScale(cross, 1 / crossLen);
  const abLenSq = abLen * abLen;
  const acLenSq = acLen * acLen;

  const term1 = vecScale(vecCross(cross, ab), acLenSq);
  const term2 = vecScale(vecCross(ac, cross), abLenSq);
  const offset = vecScale(vecAdd(term1, term2), 1 / (2 * crossLen * crossLen));
  const center = vecAdd(a, offset);
  const radiusMm = vecLen(offset);

  if (!Number.isFinite(radiusMm) || radiusMm < 0.1 || radiusMm > 500) return null;

  return {
    kind: 'circle',
    center,
    axis,
    radiusMm,
    diameterMm: radiusMm * 2,
    fitRmsMm: 0,
    source: 'three_point_circle'
  };
}

function smallestEigenvector3x3(m) {
  const a = [
    [m[0][0], m[0][1], m[0][2]],
    [m[1][0], m[1][1], m[1][2]],
    [m[2][0], m[2][1], m[2][2]]
  ];
  const v = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1]
  ];

  for (let sweep = 0; sweep < 18; sweep++) {
    for (let p = 0; p < 2; p++) {
      for (let q = p + 1; q < 3; q++) {
        const apq = a[p][q];
        if (Math.abs(apq) < 1e-12) continue;
        const tau = (a[q][q] - a[p][p]) / (2 * apq);
        const t =
          tau >= 0
            ? 1 / (tau + Math.sqrt(1 + tau * tau))
            : -1 / (-tau + Math.sqrt(1 + tau * tau));
        const c = 1 / Math.sqrt(1 + t * t);
        const s = t * c;

        const app = a[p][p] - t * apq;
        const aqq = a[q][q] + t * apq;
        a[p][p] = app;
        a[q][q] = aqq;
        a[p][q] = 0;
        a[q][p] = 0;

        for (let r = 0; r < 3; r++) {
          if (r !== p && r !== q) {
            const arp = a[r][p];
            const arq = a[r][q];
            a[r][p] = c * arp - s * arq;
            a[p][r] = a[r][p];
            a[r][q] = s * arp + c * arq;
            a[q][r] = a[r][q];
          }
          const vrp = v[r][p];
          const vrq = v[r][q];
          v[r][p] = c * vrp - s * vrq;
          v[r][q] = s * vrp + c * vrq;
        }
      }
    }
  }

  let minIdx = 0;
  if (a[1][1] < a[minIdx][minIdx]) minIdx = 1;
  if (a[2][2] < a[minIdx][minIdx]) minIdx = 2;

  return vecNorm(vec(v[0][minIdx], v[1][minIdx], v[2][minIdx]));
}

export function detectSurfaceFeature(hitPoint, hitNormal, sample) {
  const refNormal = vecNorm(hitNormal);
  const norms = sample.triangleNormals;

  if (norms.length < 3 || sample.vertices.length < 5) {
    return { isPlanar: true, feature: null };
  }

  let maxAngleDeg = 0;
  let meanN = vec(0, 0, 0);
  const orientedNormals = [];
  for (const nRaw of norms) {
    const n = vecDot(nRaw, refNormal) >= 0 ? vecNorm(nRaw) : vecScale(vecNorm(nRaw), -1);
    orientedNormals.push(n);
    meanN = vecAdd(meanN, n);
    const angle = (Math.acos(clampNum(vecDot(n, refNormal), -1, 1)) * 180) / Math.PI;
    if (angle > maxAngleDeg) maxAngleDeg = angle;
  }

  if (maxAngleDeg < 2.2) return { isPlanar: true, feature: null };

  meanN = vecScale(meanN, 1 / orientedNormals.length);
  const cov = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0]
  ];
  for (const n of orientedNormals) {
    const dn = vecSub(n, meanN);
    cov[0][0] += dn.x * dn.x;
    cov[0][1] += dn.x * dn.y;
    cov[0][2] += dn.x * dn.z;
    cov[1][1] += dn.y * dn.y;
    cov[1][2] += dn.y * dn.z;
    cov[2][2] += dn.z * dn.z;
  }
  cov[1][0] = cov[0][1];
  cov[2][0] = cov[0][2];
  cov[2][1] = cov[1][2];

  const axis = smallestEigenvector3x3(cov);
  const { u, e1, e2 } = buildOrthonormalBasis(axis);

  const uniqueVerts = [];
  for (const pt of sample.vertices) {
    let dup = false;
    for (let i = 0; i < uniqueVerts.length; i++) {
      if (vecLenSq(vecSub(pt, uniqueVerts[i])) < 1e-6) {
        dup = true;
        break;
      }
    }
    if (!dup) uniqueVerts.push(pt);
  }
  if (uniqueVerts.length < 4) return { isPlanar: false, feature: null };

  const hitAxial = vecDot(hitPoint, u);
  let minAxial = Infinity;
  let maxAxial = -Infinity;
  const all2D = [];
  for (const pt of uniqueVerts) {
    const ax = vecDot(pt, u);
    if (ax < minAxial) minAxial = ax;
    if (ax > maxAxial) maxAxial = ax;
    all2D.push({ x: vecDot(pt, e1), y: vecDot(pt, e2), axial: ax });
  }

  const fullFit = fitCircle2D(all2D);
  const axialSpan = maxAxial - minAxial;

  if (
    fullFit &&
    fullFit.radius >= 0.4 &&
    fullFit.radius <= 150 &&
    fullFit.rms <= Math.max(0.04, fullFit.radius * 0.018)
  ) {
    const centerAxial = axialSpan > 0.3 ? (minAxial + maxAxial) * 0.5 : hitAxial;
    const center = vecAdd(
      vecScale(u, centerAxial),
      vecAdd(vecScale(e1, fullFit.cx), vecScale(e2, fullFit.cy))
    );
    const isCylinder = axialSpan >= 0.45;
    return {
      isPlanar: false,
      feature: {
        kind: isCylinder ? 'cylinder' : 'circle',
        center,
        axis: u,
        radiusMm: fullFit.radius,
        diameterMm: fullFit.radius * 2,
        lengthMm: isCylinder ? axialSpan : undefined,
        fitRmsMm: fullFit.rms,
        source: 'auto_surface'
      }
    };
  }

  const sliceTol = Math.max(0.18, Math.min(0.65, axialSpan * 0.08));
  const slice2D = all2D.filter((p) => Math.abs(p.axial - hitAxial) <= sliceTol);
  if (slice2D.length >= 4) {
    const ringFit = fitCircle2D(slice2D);
    if (
      ringFit &&
      ringFit.radius >= 0.4 &&
      ringFit.radius <= 150 &&
      ringFit.rms <= Math.max(0.04, ringFit.radius * 0.018)
    ) {
      const center = vecAdd(
        vecScale(u, hitAxial),
        vecAdd(vecScale(e1, ringFit.cx), vecScale(e2, ringFit.cy))
      );
      return {
        isPlanar: false,
        feature: {
          kind: 'circle',
          center,
          axis: u,
          radiusMm: ringFit.radius,
          diameterMm: ringFit.radius * 2,
          fitRmsMm: ringFit.rms,
          source: 'auto_surface'
        }
      };
    }
  }

  if (axialSpan > 0.2) {
    const endTol = Math.max(0.15, axialSpan * 0.12);
    const lowRing = all2D.filter((p) => Math.abs(p.axial - minAxial) <= endTol);
    const highRing = all2D.filter((p) => Math.abs(p.axial - maxAxial) <= endTol);
    const lowFit = lowRing.length >= 4 ? fitCircle2D(lowRing) : null;
    const highFit = highRing.length >= 4 ? fitCircle2D(highRing) : null;

    if (
      lowFit &&
      highFit &&
      lowFit.radius >= 0.4 &&
      highFit.radius >= 0.4 &&
      lowFit.rms <= Math.max(0.04, lowFit.radius * 0.018) &&
      highFit.rms <= Math.max(0.04, highFit.radius * 0.018)
    ) {
      const t = clampNum((hitAxial - minAxial) / axialSpan, 0, 1);
      const interpRadius = lowFit.radius + (highFit.radius - lowFit.radius) * t;
      const interpCx = lowFit.cx + (highFit.cx - lowFit.cx) * t;
      const interpCy = lowFit.cy + (highFit.cy - lowFit.cy) * t;
      const center = vecAdd(
        vecScale(u, hitAxial),
        vecAdd(vecScale(e1, interpCx), vecScale(e2, interpCy))
      );
      return {
        isPlanar: false,
        feature: {
          kind: 'circle',
          center,
          axis: u,
          radiusMm: interpRadius,
          diameterMm: interpRadius * 2,
          fitRmsMm: Math.max(lowFit.rms, highFit.rms),
          source: 'auto_surface'
        }
      };
    }
  }

  return { isPlanar: false, feature: null };
}

export function analyzeMeasureSession(picks) {
  const count = picks.length;
  if (count === 0) {
    return {
      pointCount: 0,
      pointToPoint: null,
      caliper: null,
      angle: null,
      threePointCircle: null,
      activeCircleOrCylinder: null
    };
  }

  const pA = picks[0];
  const pB = count >= 2 ? picks[1] : null;
  const pC = count >= 3 ? picks[2] : null;

  const pointToPoint = pB ? computePointToPoint(pA.point, pB.point) : null;
  const caliper = pB ? analyzeCaliperFaces(pA, pB) : null;
  const angle = pB && pC ? computeThreePointAngle(pA.point, pB.point, pC.point) : null;
  const threePointCircle = pB && pC ? fitCircleFrom3Points(pA.point, pB.point, pC.point) : null;

  let latestAutoCircle = null;
  for (let i = count - 1; i >= 0; i--) {
    if (picks[i].detectedFeature) {
      latestAutoCircle = picks[i].detectedFeature;
      break;
    }
  }

  return {
    pointCount: count,
    pointToPoint,
    caliper,
    angle,
    threePointCircle,
    activeCircleOrCylinder: latestAutoCircle ?? threePointCircle
  };
}
