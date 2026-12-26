import * as THREE from 'three';

export function buildEdgeSelectionOverlayGroup(opts) {
  const group = new THREE.Group();
  group.name = 'EdgeSelectionOverlayGroup';

  const geometries = [];
  const materials = [];
  const { edges, selectedEdgeIds, hoveredEdgeId, edgePickActive, spanMm, theme } = opts;
  const selectedSet = new Set(selectedEdgeIds);
  const showAllGuides = edgePickActive;
  const baseRadius = Math.max(0.12, Math.min(0.28, spanMm * 0.0044));

  const unselectedMat = new THREE.MeshBasicMaterial({
    color: theme === 'dark' ? 0x38bdf8 : 0x0284c7,
    transparent: true,
    opacity: 0.72,
    depthTest: true
  });
  const selectedMat = new THREE.MeshBasicMaterial({
    color: theme === 'dark' ? 0x34d399 : 0x059669,
    depthTest: true
  });
  const hoveredMat = new THREE.MeshBasicMaterial({ color: 0x0ea5e9, depthTest: false });
  const hoveredSelectedMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, depthTest: false });
  materials.push(unselectedMat, selectedMat, hoveredMat, hoveredSelectedMat);

  for (const edge of edges) {
    const isSelected = selectedSet.has(edge.id);
    const isHovered = edgePickActive && hoveredEdgeId === edge.id;
    if (!isSelected && !isHovered && !showAllGuides) continue;

    for (const poly of edge.polylines) {
      if (poly.length < 2) continue;
      const vecs = poly.map(([x, y, z]) => new THREE.Vector3(x, y, z));
      const first = vecs[0];
      const last = vecs[vecs.length - 1];
      const isClosed = vecs.length >= 4 && first.distanceToSquared(last) < 1e-4;
      const curvePts = isClosed ? vecs.slice(0, -1) : vecs;
      if (curvePts.length < 2) continue;

      const path = new THREE.CurvePath();
      for (let i = 0; i < curvePts.length - 1; i++) {
        path.add(new THREE.LineCurve3(curvePts[i], curvePts[i + 1]));
      }
      if (isClosed) {
        path.add(new THREE.LineCurve3(curvePts[curvePts.length - 1], curvePts[0]));
      }

      const radius = isHovered ? baseRadius * 1.55 : isSelected ? baseRadius * 1.15 : baseRadius * 0.62;
      const tubularSegs = Math.max(curvePts.length, isClosed ? curvePts.length : 1);
      const tubeGeo = new THREE.TubeGeometry(path, tubularSegs, radius, 5, isClosed);
      geometries.push(tubeGeo);

      const mat = isHovered
        ? (isSelected ? hoveredSelectedMat : hoveredMat)
        : (isSelected ? selectedMat : unselectedMat);
      const mesh = new THREE.Mesh(tubeGeo, mat);
      mesh.renderOrder = isHovered ? 12 : isSelected ? 8 : 4;
      group.add(mesh);
    }
  }

  return {
    group,
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    }
  };
}
