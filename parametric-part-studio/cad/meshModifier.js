import * as THREE from 'three';

export const DEFAULT_SHADING_OPTIONS = {
  shadeSmooth: true,
  edgeSplit: true,
  splitAngleDeg: 30
};

export function calculateDihedralAngle(n1, n2) {
  const dot = Math.max(-1, Math.min(1, n1.dot(n2)));
  return Math.acos(dot) * (180 / Math.PI);
}

export function buildMeshAdjacencyCache(inputGeom) {
  const geometry = inputGeom.index !== null ? inputGeom.toNonIndexed() : inputGeom;
  const pos = geometry.getAttribute('position');
  if (!pos) throw new Error('Geometry has no position attribute');
  if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();

  const numTriangles = Math.floor(pos.count / 3);
  const faceNormals = new Float32Array(numTriangles * 3);
  const faceAreas = new Float32Array(numTriangles);
  const cornerSpatialVertexIds = new Int32Array(numTriangles * 3);

  const p0 = new THREE.Vector3();
  const p1 = new THREE.Vector3();
  const p2 = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const cross = new THREE.Vector3();

  for (let t = 0; t < numTriangles; t++) {
    const i = t * 3;
    p0.fromBufferAttribute(pos, i);
    p1.fromBufferAttribute(pos, i + 1);
    p2.fromBufferAttribute(pos, i + 2);

    e1.subVectors(p1, p0);
    e2.subVectors(p2, p0);
    cross.crossVectors(e1, e2);
    const len = cross.length();
    faceAreas[t] = 0.5 * len;

    if (len > 1e-10) {
      cross.divideScalar(len);
      faceNormals[t * 3] = cross.x;
      faceNormals[t * 3 + 1] = cross.y;
      faceNormals[t * 3 + 2] = cross.z;
    } else {
      faceNormals[t * 3] = 0;
      faceNormals[t * 3 + 1] = 1;
      faceNormals[t * 3 + 2] = 0;
    }
  }

  const spatialMap = new Map();
  const vertexCorners = [];

  let nextSpatialId = 0;
  for (let t = 0; t < numTriangles; t++) {
    for (let c = 0; c < 3; c++) {
      const idx = t * 3 + c;
      const x = Math.round(pos.getX(idx) * 1000);
      const y = Math.round(pos.getY(idx) * 1000);
      const z = Math.round(pos.getZ(idx) * 1000);
      const key = `${x},${y},${z}`;

      let vId = spatialMap.get(key);
      if (vId === undefined) {
        vId = nextSpatialId++;
        spatialMap.set(key, vId);
        vertexCorners.push([]);
      }

      cornerSpatialVertexIds[idx] = vId;
      vertexCorners[vId].push({ triangleIdx: t, cornerIdx: c });
    }
  }

  const edgeMap = new Map();
  for (let t = 0; t < numTriangles; t++) {
    const v0 = cornerSpatialVertexIds[t * 3];
    const v1 = cornerSpatialVertexIds[t * 3 + 1];
    const v2 = cornerSpatialVertexIds[t * 3 + 2];
    const triEdges = [[v0, v1], [v1, v2], [v2, v0]];

    for (const [u, w] of triEdges) {
      const minV = u < w ? u : w;
      const maxV = u < w ? w : u;
      const key = `${minV}:${maxV}`;
      const existing = edgeMap.get(key);
      if (!existing) {
        edgeMap.set(key, { triangleA: t, v1: minV, v2: maxV });
      } else if (existing.triangleB === undefined && existing.triangleA !== t) {
        existing.triangleB = t;
      }
    }
  }

  const edges = [];
  const vertexIncidentEdges = Array.from({ length: nextSpatialId }, () => []);
  const nA = new THREE.Vector3();
  const nB = new THREE.Vector3();

  for (const item of edgeMap.values()) {
    if (item.triangleB !== undefined) {
      const tA = item.triangleA;
      const tB = item.triangleB;
      nA.set(faceNormals[tA * 3], faceNormals[tA * 3 + 1], faceNormals[tA * 3 + 2]);
      nB.set(faceNormals[tB * 3], faceNormals[tB * 3 + 1], faceNormals[tB * 3 + 2]);
      const angle = calculateDihedralAngle(nA, nB);

      const edgeIdx = edges.length;
      edges.push({ triangleA: tA, triangleB: tB, v1: item.v1, v2: item.v2, dihedralAngleDeg: angle });
      vertexIncidentEdges[item.v1].push(edgeIdx);
      vertexIncidentEdges[item.v2].push(edgeIdx);
    }
  }

  return {
    geometry,
    cache: {
      geometry,
      numTriangles,
      faceNormals,
      faceAreas,
      cornerSpatialVertexIds,
      vertexCorners,
      edges,
      vertexIncidentEdges
    }
  };
}

export function applyShadeSmoothAndEdgeSplit(cache, options) {
  const { geometry, numTriangles, faceNormals, faceAreas, vertexCorners, edges, vertexIncidentEdges } = cache;
  const normalAttr = geometry.getAttribute('normal');
  if (!normalAttr) return;

  const normalArray = normalAttr.array;
  const { shadeSmooth, edgeSplit, splitAngleDeg } = options;

  if (!shadeSmooth) {
    for (let t = 0; t < numTriangles; t++) {
      const nx = faceNormals[t * 3];
      const ny = faceNormals[t * 3 + 1];
      const nz = faceNormals[t * 3 + 2];
      for (let c = 0; c < 3; c++) {
        const offset = (t * 3 + c) * 3;
        normalArray[offset] = nx;
        normalArray[offset + 1] = ny;
        normalArray[offset + 2] = nz;
      }
    }
    normalAttr.needsUpdate = true;
    return;
  }

  if (!edgeSplit) {
    for (let vId = 0; vId < vertexCorners.length; vId++) {
      const corners = vertexCorners[vId];
      if (corners.length === 0) continue;
      let sumX = 0, sumY = 0, sumZ = 0;
      for (let i = 0; i < corners.length; i++) {
        const t = corners[i].triangleIdx;
        const w = faceAreas[t];
        sumX += w * faceNormals[t * 3];
        sumY += w * faceNormals[t * 3 + 1];
        sumZ += w * faceNormals[t * 3 + 2];
      }
      const len = Math.sqrt(sumX * sumX + sumY * sumY + sumZ * sumZ);
      const invLen = len > 1e-10 ? 1 / len : 0;
      const nx = sumX * invLen, ny = sumY * invLen, nz = sumZ * invLen;
      for (let i = 0; i < corners.length; i++) {
        const { triangleIdx, cornerIdx } = corners[i];
        const offset = (triangleIdx * 3 + cornerIdx) * 3;
        normalArray[offset] = nx;
        normalArray[offset + 1] = ny;
        normalArray[offset + 2] = nz;
      }
    }
    normalAttr.needsUpdate = true;
    return;
  }

  const clusterId = new Int32Array(16);
  const visited = new Uint8Array(16);
  const localTriangles = [];
  const adj = [];
  const queue = [];

  for (let vId = 0; vId < vertexCorners.length; vId++) {
    const corners = vertexCorners[vId];
    const cLen = corners.length;
    if (cLen === 0) continue;
    if (cLen === 1) {
      const t = corners[0].triangleIdx;
      const offset = (t * 3 + corners[0].cornerIdx) * 3;
      normalArray[offset] = faceNormals[t * 3];
      normalArray[offset + 1] = faceNormals[t * 3 + 1];
      normalArray[offset + 2] = faceNormals[t * 3 + 2];
      continue;
    }

    localTriangles.length = 0;
    for (let i = 0; i < cLen; i++) {
      const t = corners[i].triangleIdx;
      if (localTriangles.indexOf(t) === -1) localTriangles.push(t);
    }

    const nLocal = localTriangles.length;
    adj.length = nLocal;
    for (let i = 0; i < nLocal; i++) {
      if (adj[i]) adj[i].length = 0;
      else adj[i] = [];
    }

    const incidentEdgeIndices = vertexIncidentEdges[vId];
    for (let i = 0; i < incidentEdgeIndices.length; i++) {
      const edge = edges[incidentEdgeIndices[i]];
      if (edge.dihedralAngleDeg < splitAngleDeg) {
        const u = localTriangles.indexOf(edge.triangleA);
        const w = localTriangles.indexOf(edge.triangleB);
        if (u !== -1 && w !== -1 && u !== w) {
          adj[u].push(w);
          adj[w].push(u);
        }
      }
    }

    const vis = nLocal <= visited.length ? visited : new Uint8Array(nLocal);
    const cid = nLocal <= clusterId.length ? clusterId : new Int32Array(nLocal);
    for (let i = 0; i < nLocal; i++) {
      vis[i] = 0;
      cid[i] = -1;
    }

    for (let i = 0; i < nLocal; i++) {
      if (vis[i]) continue;
      queue.length = 0;
      queue.push(i);
      vis[i] = 1;
      cid[i] = i;

      let sumX = 0, sumY = 0, sumZ = 0;
      for (let qHead = 0; qHead < queue.length; qHead++) {
        const curr = queue[qHead];
        const t = localTriangles[curr];
        const w = faceAreas[t];
        sumX += w * faceNormals[t * 3];
        sumY += w * faceNormals[t * 3 + 1];
        sumZ += w * faceNormals[t * 3 + 2];

        const neighbors = adj[curr];
        for (let j = 0; j < neighbors.length; j++) {
          const nbr = neighbors[j];
          if (!vis[nbr]) {
            vis[nbr] = 1;
            cid[nbr] = i;
            queue.push(nbr);
          }
        }
      }

      const len = Math.sqrt(sumX * sumX + sumY * sumY + sumZ * sumZ);
      const invLen = len > 1e-10 ? 1 / len : 0;
      const nx = sumX * invLen, ny = sumY * invLen, nz = sumZ * invLen;

      for (let j = 0; j < cLen; j++) {
        const { triangleIdx, cornerIdx } = corners[j];
        const lIdx = localTriangles.indexOf(triangleIdx);
        if (lIdx !== -1 && cid[lIdx] === i) {
          const offset = (triangleIdx * 3 + cornerIdx) * 3;
          normalArray[offset] = nx;
          normalArray[offset + 1] = ny;
          normalArray[offset + 2] = nz;
        }
      }
    }
  }

  normalAttr.needsUpdate = true;
}

export function applyShadingToGroup(group, options, opts = {}) {
  const fast = Boolean(opts.fast);
  group.traverse((obj) => {
    if (!obj.isMesh) return;
    if (fast && !obj.userData.__meshAdjacencyCache) {
      // Interactive slider drag fast-path: skip expensive adjacency/edge-split graph build
      if (!obj.geometry.getAttribute('normal')) obj.geometry.computeVertexNormals();
      return;
    }
    let cache = obj.userData.__meshAdjacencyCache;
    if (!cache) {
      const res = buildMeshAdjacencyCache(obj.geometry);
      if (res.geometry !== obj.geometry) obj.geometry = res.geometry;
      cache = res.cache;
      obj.userData.__meshAdjacencyCache = cache;
    }
    applyShadeSmoothAndEdgeSplit(cache, options);
  });
}
