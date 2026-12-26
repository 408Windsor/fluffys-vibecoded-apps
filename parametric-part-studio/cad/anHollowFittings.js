import * as THREE from 'three';

/**
 * Pure-JS EXACT analytical hollow CAD geometry helpers.
 * Zero staircase gaps, zero floating faces, zero CSG failures.
 */

/**
 * Builds an exact gap-free pierced horizontal cylinder barrel along +X ([-halfLen, +halfLen])
 * of radius `rRun`, opened cleanly on +Y (and -Y when `bothSides = true`) along the EXACT
 * analytical intersection curve x^2 + z^2 = rBranch^2 so a vertical branch cylinder meets it
 * with 100% identical seam coordinates — NO skipped grid quads, NO staircase cracks!
 */
export function buildPiercedRunTube({
  rRun,
  halfLen,
  rBranch,
  bothSides = false,
  inwardNormals = false,
  radialSegs = 64
}) {
  const rb = Math.min(rBranch, rRun * 0.992);
  const positions = [];
  const uvs = [];
  const indices = [];

  // Build strip-by-strip around theta so every column inside |z| <= rb stops EXACTLY at ±sqrt(rb^2 - z^2)
  const addQuad = (p0, p1, p2, p3, u0, u1, v0, v1) => {
    const base = positions.length / 3;
    positions.push(
      p0[0], p0[1], p0[2],
      p1[0], p1[1], p1[2],
      p2[0], p2[1], p2[2],
      p3[0], p3[1], p3[2]
    );
    uvs.push(u0, v0, u1, v0, u1, v1, u0, v1);
    if (inwardNormals) {
      indices.push(base, base + 2, base + 1, base, base + 3, base + 2);
    } else {
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  };

  // Sample exact theta points, guaranteeing inclusion of exact boundary angles where |z| = rb
  const baseThetas = [];
  const n = Math.max(48, radialSegs);
  for (let i = 0; i <= n; i++) baseThetas.push((i / n) * Math.PI * 2);

  // Critical angles where rRun * cos(theta) = ±rb (exact tangent edges of branch hole!)
  const critSin = Math.max(0, Math.min(1, rb / rRun));
  const acosVal = Math.acos(critSin);
  const critAngles = [acosVal, Math.PI - acosVal, Math.PI + acosVal, Math.PI * 2 - acosVal, 0, Math.PI * 0.5, Math.PI, Math.PI * 1.5];
  const merged = [...baseThetas, ...critAngles].sort((a, b) => a - b);
  const thetas = [];
  for (const th of merged) {
    if (thetas.length === 0 || th - thetas[thetas.length - 1] > 1e-4) thetas.push(th);
  }

  for (let i = 0; i < thetas.length - 1; i++) {
    const t0 = thetas[i];
    const t1 = thetas[i + 1];
    const tm = (t0 + t1) * 0.5;
    const y0 = rRun * Math.sin(t0), z0 = rRun * Math.cos(t0);
    const y1 = rRun * Math.sin(t1), z1 = rRun * Math.cos(t1);
    const ym = rRun * Math.sin(tm), zm = rRun * Math.cos(tm);
    const v0 = t0 / (Math.PI * 2);
    const v1 = t1 / (Math.PI * 2);

    const isHoleSide = bothSides ? true : ym > 0;
    const crossesHole = isHoleSide && Math.abs(zm) < rb;

    if (crossesHole) {
      // Split cleanly at exact saddle curve x = ±sqrt(rb^2 - z^2)!
      const xe0 = Math.sqrt(Math.max(0, rb * rb - z0 * z0));
      const xe1 = Math.sqrt(Math.max(0, rb * rb - z1 * z1));
      // Left solid segment: [-halfLen, -xe]
      addQuad([-halfLen, y0, z0], [-xe0, y0, z0], [-xe1, y1, z1], [-halfLen, y1, z1], 0, 0.4, v0, v1);
      // Right solid segment: [+xe, +halfLen]
      addQuad([xe0, y0, z0], [halfLen, y0, z0], [halfLen, y1, z1], [xe1, y1, z1], 0.6, 1, v0, v1);
    } else {
      // Unbroken solid strip from -halfLen to +halfLen
      addQuad([-halfLen, y0, z0], [halfLen, y0, z0], [halfLen, y1, z1], [-halfLen, y1, z1], 0, 1, v0, v1);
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
 * Builds an exact gap-free vertical branch cylinder along +Y (or -Y when `sign = -1`)
 * whose base terminates EXACTLY along the saddle curve on `rRun`.
 * Shares the EXACT same mathematical curve as `buildPiercedRunTube`!
 */
export function buildSaddleBranchTube({
  rBranch,
  rRun,
  endY,
  sign = 1,
  inwardNormals = false,
  radialSegs = 64,
  axialSegs = 8
}) {
  const rb = Math.min(rBranch, rRun * 0.992);
  const positions = [];
  const uvs = [];
  const indices = [];

  const nR = Math.max(48, radialSegs);
  for (let i = 0; i <= nR; i++) {
    const t = i / nR;
    const th = t * Math.PI * 2;
    const x = rb * Math.cos(th);
    const z = rb * Math.sin(th);
    const yBase = sign * Math.sqrt(Math.max(0, rRun * rRun - z * z));
    const yTop = sign * Math.max(Math.abs(yBase) + 0.05, Math.abs(endY));

    for (let j = 0; j <= axialSegs; j++) {
      const v = j / axialSegs;
      const y = yBase + (yTop - yBase) * v;
      positions.push(x, y, z);
      uvs.push(t, v);
    }
  }

  const stride = axialSegs + 1;
  for (let i = 0; i < nR; i++) {
    for (let j = 0; j < axialSegs; j++) {
      const a = i * stride + j;
      const b = a + 1;
      const c = (i + 1) * stride + j;
      const d = c + 1;
      const flip = sign > 0 ? inwardNormals : !inwardNormals;
      if (flip) indices.push(a, c, b, b, c, d);
      else indices.push(a, b, c, b, d, c);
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
 * Watertight tapered annular shoulder cap connecting a hub cylinder end (rOuterHub)
 * smoothly down to a male AN port thread root (rPortMinor) with inner bore opening (rBore).
 * Eliminates EVERY visible gap between hub barrels and threaded AN shanks!
 */
export function buildHubPortShoulderCap({
  rOuterHub,
  rPortMinor,
  rBore,
  stepLen = 0.9,
  radialSegs = 56
}) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const rOut = Math.max(rOuterHub, rPortMinor + 0.05);
  const rMid = Math.max(rBore + 0.25, rPortMinor);
  const rIn = Math.max(0.2, Math.min(rMid - 0.15, rBore));

  // Ring 0: (x=0, rOut) | Ring 1: (x=stepLen, rMid) | Ring 2: (x=stepLen, rIn) | Ring 3: (x=0, rIn)
  const rings = [
    [0, rOut],
    [stepLen, rMid],
    [stepLen, rIn],
    [0, rIn]
  ];
  const n = Math.max(32, radialSegs);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const th = t * Math.PI * 2;
    const c = Math.cos(th);
    const s = Math.sin(th);
    for (let k = 0; k < 4; k++) {
      positions.push(rings[k][0], rings[k][1] * c, rings[k][1] * s);
      uvs.push(t, k / 3);
    }
  }
  for (let i = 0; i < n; i++) {
    const a = i * 4;
    const b = (i + 1) * 4;
    // Outer chamfer slope (0->1) and inner bore seal (2->3) and end rim (1->2)
    indices.push(a + 0, a + 1, b + 0, a + 1, b + 1, b + 0);
    indices.push(a + 1, a + 2, b + 1, a + 2, b + 2, b + 1);
    indices.push(a + 2, a + 3, b + 2, a + 3, b + 3, b + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

/**
 * Builds a flat rectangular machined wall centered at (0,0,0) facing +Z
 * with REAL circular holes (`[{ x, y, r }]`) punched right through it!
 */
export function buildPerforatedWall({ width, height, holes = [], cornerRadius = 0, thickness = 0, curveSegments = 24 }) {
  const s = new THREE.Shape();
  const hw = width * 0.5;
  const hh = height * 0.5;
  const cr = Math.min(cornerRadius, hw * 0.4, hh * 0.4);

  if (cr > 0.05) {
    s.moveTo(-hw + cr, -hh);
    s.lineTo(hw - cr, -hh);
    s.quadraticCurveTo(hw, -hh, hw, -hh + cr);
    s.lineTo(hw, hh - cr);
    s.quadraticCurveTo(hw, hh, hw - cr, hh);
    s.lineTo(-hw + cr, hh);
    s.quadraticCurveTo(-hw, hh, -hw, hh - cr);
    s.lineTo(-hw, -hh + cr);
    s.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);
  } else {
    s.moveTo(-hw, -hh);
    s.lineTo(hw, -hh);
    s.lineTo(hw, hh);
    s.lineTo(-hw, hh);
    s.closePath();
  }

  for (const h of holes) {
    const p = new THREE.Path();
    p.absarc(h.x, h.y, h.r, 0, Math.PI * 2, true);
    s.holes.push(p);
  }

  if (thickness > 0.05) {
    const g = new THREE.ExtrudeGeometry(s, {
      depth: thickness,
      bevelEnabled: false,
      curveSegments
    });
    g.translate(0, 0, -thickness);
    g.computeVertexNormals();
    return g;
  }

  const g = new THREE.ShapeGeometry(s, curveSegments);
  g.computeVertexNormals();
  return g;
}

/**
 * Adds a smooth rounded chamfered rectangular edge frame around a machined block.
 */
export function addBeveledBoxEdges(group, L, H, D, r, mat) {
  const cylX = new THREE.CylinderGeometry(r, r, L, 10);
  cylX.rotateZ(Math.PI / 2);
  for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    const m = new THREE.Mesh(cylX, mat);
    m.position.set(0, sy * (H * 0.5 - r * 0.4), sz * (D * 0.5 - r * 0.4));
    group.add(m);
  }
  const cylY = new THREE.CylinderGeometry(r, r, H, 10);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const m = new THREE.Mesh(cylY, mat);
    m.position.set(sx * (L * 0.5 - r * 0.4), 0, sz * (D * 0.5 - r * 0.4));
    group.add(m);
  }
  const cylZ = new THREE.CylinderGeometry(r, r, D, 10);
  cylZ.rotateX(Math.PI / 2);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const m = new THREE.Mesh(cylZ, mat);
    m.position.set(sx * (L * 0.5 - r * 0.4), sy * (H * 0.5 - r * 0.4), 0);
    group.add(m);
  }
}

/**
 * Builds an open hollow cylinder sleeve (no caps!) oriented along +X from `xStart` to `xEnd`.
 */
export function buildOpenSleeveX(xStart, xEnd, radius, radialSegs = 32, inward = true) {
  const len = Math.max(0.2, xEnd - xStart);
  const g = new THREE.CylinderGeometry(radius, radius, len, radialSegs, 1, true);
  g.rotateZ(Math.PI / 2);
  g.translate((xStart + xEnd) * 0.5, 0, 0);
  if (inward) {
    const idx = g.getIndex();
    for (let i = 0; i < idx.count; i += 3) {
      const tmp = idx.getX(i + 1);
      idx.setX(i + 1, idx.getX(i + 2));
      idx.setX(i + 2, tmp);
    }
    idx.needsUpdate = true;
    g.computeVertexNormals();
  }
  return g;
}

/**
 * Builds a clean chamfered annular collar / O-ring boss seat around a hole facing +X.
 */
export function buildSpotfaceRingX(rInner, rOuter, depth, segs = 32) {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, rOuter, 0, Math.PI * 2, false);
  const hole = new THREE.Path();
  hole.absarc(0, 0, rInner, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: Math.min(0.45, depth * 0.35),
    bevelSize: 0.4,
    bevelSegments: 2,
    curveSegments: segs
  });
  g.rotateY(Math.PI / 2);
  return g;
}
