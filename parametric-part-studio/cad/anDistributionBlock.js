import * as THREE from 'three';
import { DEFAULT_CUSTOM_TOLERANCE_MM, MM_PER_INCH } from './standards.js';
import { DEFAULT_EDGE_FINISH_PARAMS } from './edgeFinish.js';
import {
  DIST_OUTLET_SPECS,
  ORB_PORT_SPECS,
  buildInternalThreadRibbon,
  disposeThreeGroup,
  getClearance,
  makeAnMaterials
} from './anFittingsData.js';
import {
  addBeveledBoxEdges,
  buildOpenSleeveX,
  buildPerforatedWall,
  buildSpotfaceRingX
} from './anHollowFittings.js';

export const DEFAULT_AN_DIST_BLOCK_PARAMS = {
  displayUnit: 'in',
  clearancePreset: 'machined_brass',
  customToleranceOffsetMm: DEFAULT_CUSTOM_TOLERANCE_MM,
  materialFinish: 'anodized',
  edgeFinish: DEFAULT_EDGE_FINISH_PARAMS,

  mainPortId: 'ORB_8',
  endStyle: 'through', // 'through' | 'dead_head'
  outletPortId: 'ORB_6',
  outletCount: 3, // 2..6
  portLayout: 'single_side', // 'single_side' | 'dual_opposing'
  portSpacingMm: 26,
  includeGaugePort: true, // real 1/8" NPT threaded hole on front face
  includeMountEars: true
};

export function computeAnDistBlockDimensions(params) {
  const mainSpec = ORB_PORT_SPECS.find((p) => p.id === params.mainPortId) || ORB_PORT_SPECS[2];
  const outSpec = DIST_OUTLET_SPECS.find((p) => p.id === params.outletPortId) || DIST_OUTLET_SPECS[1];
  const clearance = getClearance(params);

  const outletCount = Math.max(2, Math.min(6, Math.round(params.outletCount ?? 3)));
  const portLayout = params.portLayout === 'dual_opposing' ? 'dual_opposing' : 'single_side';
  const portsPerSide = portLayout === 'dual_opposing' ? Math.ceil(outletCount / 2) : outletCount;

  const minSpacing = Math.max(outSpec.cboreDiaMm + 5.5, 22);
  const portSpacingMm = Math.max(minSpacing, Math.min(60, params.portSpacingMm ?? 26));

  const blockHeightMm = Math.max(mainSpec.cboreDiaMm + 10.5, outSpec.cboreDiaMm + 10.5, 30);
  const blockDepthMm = Math.max(mainSpec.cboreDiaMm + 10.5, outSpec.cboreDiaMm + 12.0, 30);
  const endPadMm = Math.max(16.0, outSpec.cboreDiaMm * 0.72 + 7.0);
  const blockLengthMm = Math.max(58, (portsPerSide - 1) * portSpacingMm + endPadMm * 2);

  const partTitle = `AN Distribution Block (${mainSpec.id.replace('_', '-')} / ${outletCount}× ${outSpec.id.replace('_', '-')})`;
  const exportSlug = `an_dist_block_${mainSpec.id.toLowerCase()}_${outletCount}x_${outSpec.id.toLowerCase()}`;

  return {
    partTitle,
    exportSlug,
    mainSpec,
    outSpec,
    clearance,
    endStyle: params.endStyle === 'dead_head' ? 'dead_head' : 'through',
    outletCount,
    portLayout,
    portsPerSide,
    portSpacingMm,
    blockLengthMm,
    blockHeightMm,
    blockDepthMm,
    wallThicknessMm: 5.5,
    includeGaugePort: Boolean(params.includeGaugePort),
    includeMountEars: Boolean(params.includeMountEars),
    routing: {
      boundingRadiusMm: Math.max(blockHeightMm, blockDepthMm) * 0.9,
      boundingLengthMm: blockLengthMm + 14
    }
  };
}

/**
 * Adds a REAL open hollow threaded port collar + internal UNF/NPT thread helix
 * extending from the perforated face inward into the hollow gallery!
 */
function addRealThreadedPort(group, pos, dirAxis, portSpec, sleeveDepth, primaryMat, secondaryMat, fast) {
  const portGroup = new THREE.Group();
  portGroup.position.copy(pos);
  if (dirAxis === '-x') portGroup.rotation.z = Math.PI;
  else if (dirAxis === '+y') portGroup.rotation.z = Math.PI / 2;
  else if (dirAxis === '-y') portGroup.rotation.z = -Math.PI / 2;
  else if (dirAxis === '+z') portGroup.rotation.y = -Math.PI / 2;
  else if (dirAxis === '-z') portGroup.rotation.y = Math.PI / 2;

  const rThreadMaj = portSpec.threadDiaMm * 0.5;
  const pitchMm = MM_PER_INCH / portSpec.tpi;
  const rThreadMin = Math.max(2.0, rThreadMaj - 0.54127 * pitchMm);
  const rCbore = (portSpec.cboreDiaMm || portSpec.threadDiaMm + 1.8) * 0.5;

  // Machined chamfered ORB spotface collar around the real open hole
  const collar = new THREE.Mesh(buildSpotfaceRingX(rThreadMaj + 0.1, rCbore + 0.8, 0.8, fast ? 24 : 36), secondaryMat);
  collar.position.x = -0.15;
  portGroup.add(collar);

  // Open hollow cylindrical bore wall going straight into the hollow gallery cavity
  const sleeve = new THREE.Mesh(buildOpenSleeveX(-sleeveDepth, 0.05, rThreadMaj + 0.08, fast ? 24 : 36, true), secondaryMat);
  portGroup.add(sleeve);

  // REAL internal helical threads lining the hole wall
  const thr = new THREE.Mesh(
    buildInternalThreadRibbon(-sleeveDepth + 0.5, -0.6, rThreadMaj + 0.05, rThreadMin, pitchMm, fast),
    primaryMat
  );
  portGroup.add(thr);

  group.add(portGroup);
}

/**
 * Built from 6 REAL perforated faces (`THREE.Shape` + `THREE.Path` circular holes)
 * around a hollow internal chamber — zero fake black disks, zero plugged walls!
 */
export function buildAnDistBlockGroup(dims, options, isSoftwareGl) {
  const fast = Boolean(options.fast);
  const cutaway = Boolean(options.cutaway);
  const group = new THREE.Group();
  group.name = 'AnDistributionBlockAssembly';
  const { primaryMat, secondaryMat } = makeAnMaterials(options.finish, options.wireframe, isSoftwareGl);

  const {
    blockLengthMm: L,
    blockHeightMm: H,
    blockDepthMm: D,
    wallThicknessMm: W,
    mainSpec,
    outSpec,
    outletCount,
    portLayout,
    portsPerSide,
    portSpacingMm,
    endStyle
  } = dims;

  const rMainHole = mainSpec.threadDiaMm * 0.5 + 0.08;
  const rOutHole = outSpec.threadDiaMm * 0.5 + 0.08;
  const gaugeSpec = { threadDiaMm: 10.287, tpi: 27, cboreDiaMm: 11.4 };
  const rGaugeHole = gaugeSpec.threadDiaMm * 0.5 + 0.08;

  const startX = -((portsPerSide - 1) * portSpacingMm) * 0.5;
  const topHoles = [];
  const botHoles = [];
  let placed = 0;
  for (let i = 0; i < portsPerSide && placed < outletCount; i++) {
    const px = startX + i * portSpacingMm;
    topHoles.push({ x: px, y: 0, r: rOutHole });
    placed++;
    if (portLayout === 'dual_opposing' && placed < outletCount) {
      botHoles.push({ x: px, y: 0, r: rOutHole });
      placed++;
    }
  }

  const cr = 1.6;
  const wallSegs = fast ? 18 : 30;
  const addWall = (geo, pos, rot, name) => {
    const m = new THREE.Mesh(geo, primaryMat);
    m.name = name;
    m.position.set(pos[0], pos[1], pos[2]);
    m.rotation.set(rot[0], rot[1], rot[2]);
    m.castShadow = !isSoftwareGl;
    m.receiveShadow = !isSoftwareGl;
    group.add(m);
  };

  // FRONT wall (+Z) — omitted in Cutaway mode so you can inspect the open hollow gallery & real threads!
  if (!cutaway) {
    const frontHoles = dims.includeGaugePort ? [{ x: 0, y: 0, r: rGaugeHole }] : [];
    addWall(buildPerforatedWall({ width: L, height: H, holes: frontHoles, cornerRadius: cr, thickness: W, curveSegments: wallSegs }), [0, 0, D * 0.5], [0, 0, 0], 'FrontWall');
    if (dims.includeGaugePort) {
      addRealThreadedPort(group, new THREE.Vector3(0, 0, D * 0.5), '+z', gaugeSpec, W + 0.1, primaryMat, secondaryMat, fast);
    }
  }

  // BACK wall (-Z)
  addWall(buildPerforatedWall({ width: L, height: H, holes: [], cornerRadius: cr, thickness: W, curveSegments: wallSegs }), [0, 0, -D * 0.5], [0, Math.PI, 0], 'BackWall');

  // TOP wall (+Y) with REAL circular outlet holes straight into the hollow gallery!
  addWall(buildPerforatedWall({ width: L, height: D, holes: topHoles, cornerRadius: cr, thickness: W, curveSegments: wallSegs }), [0, H * 0.5, 0], [-Math.PI / 2, 0, 0], 'TopWall');
  for (const h of topHoles) {
    addRealThreadedPort(group, new THREE.Vector3(h.x, H * 0.5, 0), '+y', outSpec, W + 0.15, primaryMat, secondaryMat, fast);
  }

  // BOTTOM wall (-Y) with REAL holes when dual_opposing
  addWall(buildPerforatedWall({ width: L, height: D, holes: botHoles, cornerRadius: cr, thickness: W, curveSegments: wallSegs }), [0, -H * 0.5, 0], [Math.PI / 2, 0, 0], 'BottomWall');
  for (const h of botHoles) {
    addRealThreadedPort(group, new THREE.Vector3(h.x, -H * 0.5, 0), '-y', outSpec, W + 0.15, primaryMat, secondaryMat, fast);
  }

  // LEFT end wall (-X) with REAL main ORB inlet hole!
  addWall(buildPerforatedWall({ width: D, height: H, holes: [{ x: 0, y: 0, r: rMainHole }], cornerRadius: cr, thickness: W, curveSegments: wallSegs }), [-L * 0.5, 0, 0], [0, -Math.PI / 2, 0], 'LeftEndWall');
  addRealThreadedPort(group, new THREE.Vector3(-L * 0.5, 0, 0), '-x', mainSpec, W + 0.2, primaryMat, secondaryMat, fast);

  // RIGHT end wall (+X) — REAL main ORB hole (Through-Flow) OR solid wall with hex plug (Dead-Head)
  const rightHoles = endStyle === 'through' ? [{ x: 0, y: 0, r: rMainHole }] : [];
  addWall(buildPerforatedWall({ width: D, height: H, holes: rightHoles, cornerRadius: cr, thickness: W, curveSegments: wallSegs }), [L * 0.5, 0, 0], [0, Math.PI / 2, 0], 'RightEndWall');
  if (endStyle === 'through') {
    addRealThreadedPort(group, new THREE.Vector3(L * 0.5, 0, 0), '+x', mainSpec, W + 0.2, primaryMat, secondaryMat, fast);
  } else {
    const plugGeo = new THREE.CylinderGeometry(mainSpec.threadDiaMm * 0.44, mainSpec.threadDiaMm * 0.44, 4.4, 6);
    plugGeo.rotateZ(Math.PI / 2);
    const plugMesh = new THREE.Mesh(plugGeo, secondaryMat);
    plugMesh.position.set(L * 0.5 + 2.1, 0, 0);
    group.add(plugMesh);
  }

  // Clean chamfered outer billet corner rounds (skip front edges in cutaway)
  if (!cutaway) addBeveledBoxEdges(group, L, H, D, 1.35, primaryMat);

  // Counterbored billet mounting ears on rear-bottom (-Z / -Y) with REAL through-holes!
  if (dims.includeMountEars) {
    const earOffsetX = L * 0.34;
    const earShape = new THREE.Shape();
    earShape.moveTo(-6, -4.5);
    earShape.lineTo(6, -4.5);
    earShape.lineTo(6, 4.5);
    earShape.lineTo(-6, 4.5);
    earShape.closePath();
    const earHole = new THREE.Path();
    earHole.absarc(0, 0, 2.65, 0, Math.PI * 2, true);
    earShape.holes.push(earHole);
    const earGeo = new THREE.ExtrudeGeometry(earShape, { depth: 5.0, bevelEnabled: true, bevelThickness: 0.5, bevelSize: 0.4, bevelSegments: 2 });
    earGeo.translate(0, 0, -2.5);
    for (const sx of [-1, 1]) {
      const earM = new THREE.Mesh(earGeo, primaryMat);
      earM.position.set(sx * earOffsetX, -H * 0.5 - 4.0, -D * 0.5 + 2.5);
      earM.castShadow = !isSoftwareGl;
      earM.receiveShadow = !isSoftwareGl;
      group.add(earM);
    }
  }

  return {
    group,
    dispose: () => disposeThreeGroup(group)
  };
}
