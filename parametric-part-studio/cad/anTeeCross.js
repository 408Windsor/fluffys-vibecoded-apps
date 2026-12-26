import * as THREE from 'three';
import { DEFAULT_CUSTOM_TOLERANCE_MM, MM_PER_INCH } from './standards.js';
import { DEFAULT_EDGE_FINISH_PARAMS } from './edgeFinish.js';
import {
  AN_BLOCK_LEG_SPECS,
  buildMaleAnPortGroup,
  disposeThreeGroup,
  getAnSpec,
  getClearance,
  makeAnMaterials
} from './anFittingsData.js';
import {
  buildHubPortShoulderCap,
  buildPerforatedWall,
  buildPiercedRunTube,
  buildSaddleBranchTube
} from './anHollowFittings.js';

export const DEFAULT_AN_TEE_PARAMS = {
  displayUnit: 'in',
  clearancePreset: 'machined_brass',
  customToleranceOffsetMm: DEFAULT_CUSTOM_TOLERANCE_MM,
  materialFinish: 'anodized',
  edgeFinish: DEFAULT_EDGE_FINISH_PARAMS,

  runAnId: 'AN_6',
  branchAnId: 'AN_6',
  bodyStyle: 'forged',
  includeMountHole: false,
  legExtensionMm: 0
};

export const DEFAULT_AN_CROSS_PARAMS = {
  displayUnit: 'in',
  clearancePreset: 'machined_brass',
  customToleranceOffsetMm: DEFAULT_CUSTOM_TOLERANCE_MM,
  materialFinish: 'anodized',
  edgeFinish: DEFAULT_EDGE_FINISH_PARAMS,

  runAnId: 'AN_6',
  branchAnId: 'AN_6',
  bodyStyle: 'forged',
  includeMountHole: false,
  legExtensionMm: 0
};

function computeTeeOrCross(params, isCross) {
  const runSpec = getAnSpec(params.runAnId);
  const branchSpec = getAnSpec(params.branchAnId);
  const runLeg = AN_BLOCK_LEG_SPECS[runSpec.id] || AN_BLOCK_LEG_SPECS.AN_6;
  const branchLeg = AN_BLOCK_LEG_SPECS[branchSpec.id] || AN_BLOCK_LEG_SPECS.AN_6;
  const clearance = getClearance(params);

  const ext = Math.max(0, Math.min(20, params.legExtensionMm ?? 0));
  const bodyStyle = params.bodyStyle === 'billet_block' ? 'billet_block' : 'forged';
  const rRunPitch = MM_PER_INCH / runSpec.tpi;
  const rBranchPitch = MM_PER_INCH / branchSpec.tpi;
  const rRunMinor = Math.max(1.8, (runSpec.majorDiaMm + clearance.threadOdOffsetMm) * 0.5 - 0.61343 * rRunPitch);
  const rBranchMinor = Math.max(1.8, (branchSpec.majorDiaMm + clearance.threadOdOffsetMm) * 0.5 - 0.61343 * rBranchPitch);

  // Match hub cylinder closely to thread minor/root OD for authentic slim forged look!
  const rRunHub = Math.max(rRunMinor + 0.85, runLeg.boreMm * 0.5 + 2.4);
  const rBranchHub = Math.max(rBranchMinor + 0.85, branchLeg.boreMm * 0.5 + 2.4);
  const blockHalf = Math.max(rRunHub, rBranchHub) * (bodyStyle === 'forged' ? 1.25 : 1.32);

  const runCenterToTipMm = Math.max(runLeg.legLenMm, blockHalf + runLeg.threadLenMm) + ext;
  const branchCenterToTipMm = Math.max(branchLeg.legLenMm, blockHalf + branchLeg.threadLenMm) + ext;

  const sizeDesc =
    runSpec.id === branchSpec.id
      ? `${runSpec.dashLabel}`
      : `${runSpec.dashLabel} Run × ${branchSpec.dashLabel} Branch`;
  const kindLabel = isCross ? 'Cross (AN827)' : 'Tee (AN824)';
  const partTitle = `AN ${kindLabel} — ${sizeDesc}`;
  const exportSlug = `an_${isCross ? 'cross' : 'tee'}_${runSpec.dashLabel.replace(/[^0-9]/g, '')}x${branchSpec.dashLabel.replace(/[^0-9]/g, '')}`;

  return {
    partTitle,
    exportSlug,
    isCross,
    runSpec,
    branchSpec,
    runLeg,
    branchLeg,
    clearance,
    bodyStyle,
    includeMountHole: Boolean(params.includeMountHole),
    rRunHub,
    rBranchHub,
    rRunMinor,
    rBranchMinor,
    blockHalfMm: blockHalf,
    blockDepthMm: Math.max(runSpec.majorDiaMm, branchSpec.majorDiaMm) + 4.5,
    runCenterToTipMm,
    branchCenterToTipMm,
    routing: {
      boundingRadiusMm: isCross ? Math.max(runCenterToTipMm, branchCenterToTipMm) : Math.max(blockHalf * 1.4, branchCenterToTipMm),
      boundingLengthMm: runCenterToTipMm * 2 + 8
    }
  };
}

export function computeAnTeeDimensions(params) {
  return computeTeeOrCross(params, false);
}

export function computeAnCrossDimensions(params) {
  return computeTeeOrCross(params, true);
}

/**
 * Raised embossed forging pad embedded solidly into the hub barrel (matches AN824 & AN827 photos!).
 */
function buildForgedPadMesh(isCross, blockHalfMm, rRunHub, rBranchHub, zSign, mat) {
  const s = new THREE.Shape();
  if (isCross) {
    s.absarc(0, 0, Math.min(rRunHub, rBranchHub) * 0.78, 0, Math.PI * 2, false);
  } else {
    const hw = blockHalfMm * 0.62;
    const hh = rRunHub * 0.56;
    const bw = rBranchHub * 0.52;
    const bh = blockHalfMm * 0.68;
    s.moveTo(-hw, -hh);
    s.lineTo(hw, -hh);
    s.lineTo(hw, hh);
    s.lineTo(bw, hh);
    s.lineTo(bw, bh);
    s.lineTo(-bw, bh);
    s.lineTo(-bw, hh);
    s.lineTo(-hw, hh);
    s.closePath();
  }
  const embedDepth = 2.6;
  const g = new THREE.ExtrudeGeometry(s, {
    depth: embedDepth,
    bevelEnabled: true,
    bevelThickness: 0.35,
    bevelSize: 0.35,
    bevelSegments: 2,
    curveSegments: 28
  });
  // Embed back face deep inside the barrel so zero daylight gap ever shows from any angle!
  const outerZ = rRunHub * 0.99;
  g.translate(0, 0, zSign > 0 ? outerZ - embedDepth : -outerZ);
  const m = new THREE.Mesh(g, mat);
  return m;
}

/**
 * 100% EXACT gap-free watertight hollow center hub for AN824 Tee & AN827 Cross!
 * Every barrel seam shares exact mathematical saddle coordinates, and every barrel end
 * seals flush down to the male AN thread shank via `buildHubPortShoulderCap`.
 */
function buildCenterBody(dims, primaryMat, secondaryMat, cutaway, fast, isSoftwareGl) {
  const { blockHalfMm, blockDepthMm, bodyStyle, isCross, rRunHub, rBranchHub, rRunMinor, rBranchMinor, runLeg, branchLeg } = dims;
  const g = new THREE.Group();
  const rRunBore = Math.max(1.2, runLeg.boreMm * 0.5);
  const rBranchBore = Math.max(1.2, branchLeg.boreMm * 0.5);

  if (bodyStyle === 'forged') {
    const segs = fast ? 36 : 64;
    const signs = isCross ? [1, -1] : [1];

    // 1. EXACT pierced outer horizontal run barrel (zero staircase gaps!)
    const outerRun = new THREE.Mesh(
      buildPiercedRunTube({ rRun: rRunHub, halfLen: blockHalfMm, rBranch: rBranchHub, bothSides: isCross, inwardNormals: false, radialSegs: segs }),
      primaryMat
    );
    outerRun.castShadow = !isSoftwareGl;
    outerRun.receiveShadow = !isSoftwareGl;
    g.add(outerRun);

    // 2. EXACT saddle-matched outer vertical branch barrel(s)
    for (const sign of signs) {
      const outerBr = new THREE.Mesh(
        buildSaddleBranchTube({ rBranch: rBranchHub, rRun: rRunHub, endY: blockHalfMm, sign, inwardNormals: false, radialSegs: segs, axialSegs: 6 }),
        primaryMat
      );
      outerBr.castShadow = !isSoftwareGl;
      outerBr.receiveShadow = !isSoftwareGl;
      g.add(outerBr);
    }

    // 3. EXACT pierced inner hollow run bore (true open daylight passage!)
    const innerRun = new THREE.Mesh(
      buildPiercedRunTube({ rRun: rRunBore, halfLen: blockHalfMm + 0.3, rBranch: rBranchBore, bothSides: isCross, inwardNormals: true, radialSegs: segs }),
      secondaryMat
    );
    g.add(innerRun);

    // 4. EXACT saddle-matched inner hollow branch bore(s)
    for (const sign of signs) {
      const innerBr = new THREE.Mesh(
        buildSaddleBranchTube({ rBranch: rBranchBore, rRun: rRunBore, endY: blockHalfMm + 0.3, sign, inwardNormals: true, radialSegs: segs, axialSegs: 6 }),
        secondaryMat
      );
      g.add(innerBr);
    }

    // 5. WATERTIGHT tapered annular shoulder caps sealing EVERY barrel end down to its thread shank!
    for (const rotZ of [0, Math.PI]) {
      const cap = new THREE.Mesh(
        buildHubPortShoulderCap({ rOuterHub: rRunHub, rPortMinor: rRunMinor, rBore: rRunBore, stepLen: 0.75, radialSegs: segs }),
        primaryMat
      );
      cap.position.set(rotZ === 0 ? blockHalfMm : -blockHalfMm, 0, 0);
      cap.rotation.z = rotZ;
      g.add(cap);
    }
    for (const sign of signs) {
      const cap = new THREE.Mesh(
        buildHubPortShoulderCap({ rOuterHub: rBranchHub, rPortMinor: rBranchMinor, rBore: rBranchBore, stepLen: 0.75, radialSegs: segs }),
        primaryMat
      );
      cap.position.set(0, sign * blockHalfMm, 0);
      cap.rotation.z = sign > 0 ? Math.PI / 2 : -Math.PI / 2;
      g.add(cap);
    }

    // 6. Embossed forged forging pads solidly embedded into the run barrel (zero gap!)
    if (!cutaway) {
      g.add(buildForgedPadMesh(isCross, blockHalfMm, rRunHub, rBranchHub, 1, primaryMat));
      g.add(buildForgedPadMesh(isCross, blockHalfMm, rRunHub, rBranchHub, -1, primaryMat));
    }
  } else {
    // HOLLOW perforated Billet Block hub — real circular holes punched cleanly through each face!
    const W = blockHalfMm * 2.0;
    const D = blockDepthMm;
    const tWall = Math.max(3.2, (blockHalfMm - Math.max(rRunBore, rBranchBore)) * 0.72);
    const segs = fast ? 24 : 40;
    const addFace = (holes, pos, rot, wFace, hFace) => {
      const m = new THREE.Mesh(
        buildPerforatedWall({ width: wFace, height: hFace, holes, cornerRadius: 0, thickness: tWall, curveSegments: segs }),
        primaryMat
      );
      m.position.set(pos[0], pos[1], pos[2]);
      m.rotation.set(rot[0], rot[1], rot[2]);
      m.castShadow = !isSoftwareGl;
      m.receiveShadow = !isSoftwareGl;
      g.add(m);
    };

    const frontHole = dims.includeMountHole ? [{ x: 0, y: isCross ? 0 : -blockHalfMm * 0.35, r: 2.6 }] : [];
    if (!cutaway) addFace(frontHole, [0, 0, D * 0.5], [0, 0, 0], W, W);
    addFace(frontHole, [0, 0, -D * 0.5], [0, Math.PI, 0], W, W);
    addFace([{ x: 0, y: 0, r: rBranchBore }], [0, blockHalfMm, 0], [-Math.PI / 2, 0, 0], W, D);
    addFace(isCross ? [{ x: 0, y: 0, r: rBranchBore }] : [], [0, -blockHalfMm, 0], [Math.PI / 2, 0, 0], W, D);
    addFace([{ x: 0, y: 0, r: rRunBore }], [-blockHalfMm, 0, 0], [0, -Math.PI / 2, 0], D, W);
    addFace([{ x: 0, y: 0, r: rRunBore }], [blockHalfMm, 0, 0], [0, Math.PI / 2, 0], D, W);

    // Exact open inner intersecting bore sleeves
    const innerRun = new THREE.Mesh(
      buildPiercedRunTube({ rRun: rRunBore, halfLen: blockHalfMm + 0.1, rBranch: rBranchBore, bothSides: isCross, inwardNormals: true, radialSegs: segs }),
      secondaryMat
    );
    g.add(innerRun);
    for (const sign of isCross ? [1, -1] : [1]) {
      const innerBr = new THREE.Mesh(
        buildSaddleBranchTube({ rBranch: rBranchBore, rRun: rRunBore, endY: blockHalfMm + 0.1, sign, inwardNormals: true, radialSegs: segs, axialSegs: 6 }),
        secondaryMat
      );
      g.add(innerBr);
    }
  }

  return g;
}

function buildTeeOrCrossGroup(dims, options, isSoftwareGl) {
  const fast = Boolean(options.fast);
  const cutaway = Boolean(options.cutaway);
  const group = new THREE.Group();
  group.name = dims.isCross ? 'AnCrossFittingAssembly' : 'AnTeeFittingAssembly';
  const { primaryMat, secondaryMat } = makeAnMaterials(options.finish, options.wireframe, isSoftwareGl);

  group.add(buildCenterBody(dims, primaryMat, secondaryMat, cutaway, fast, isSoftwareGl));

  const { runSpec, branchSpec, runLeg, branchLeg, clearance, blockHalfMm, bodyStyle } = dims;
  const portOffset = bodyStyle === 'forged' ? blockHalfMm + 0.35 : blockHalfMm - 0.1;

  // Two opposing Run ports (+X and -X)
  for (const rotZ of [0, Math.PI]) {
    const p = buildMaleAnPortGroup({
      anSpec: runSpec,
      clearance,
      threadLenMm: Math.max(runLeg.threadLenMm, dims.runCenterToTipMm - portOffset - 2.0),
      boreDiaMm: runLeg.boreMm,
      includeBaseCollar: false,
      primaryMat,
      secondaryMat,
      cutaway,
      fast,
      isSoftwareGl
    });
    p.position.set(rotZ === 0 ? portOffset : -portOffset, 0, 0);
    p.rotation.z = rotZ;
    group.add(p);
  }

  // Branch port (+Y) and opposing Branch port (-Y for Cross)
  const branchAngles = dims.isCross ? [Math.PI / 2, -Math.PI / 2] : [Math.PI / 2];
  for (const rotZ of branchAngles) {
    const p = buildMaleAnPortGroup({
      anSpec: branchSpec,
      clearance,
      threadLenMm: Math.max(branchLeg.threadLenMm, dims.branchCenterToTipMm - portOffset - 2.0),
      boreDiaMm: branchLeg.boreMm,
      includeBaseCollar: false,
      primaryMat,
      secondaryMat,
      cutaway,
      fast,
      isSoftwareGl
    });
    p.position.set(0, rotZ > 0 ? portOffset : -portOffset, 0);
    p.rotation.z = rotZ;
    group.add(p);
  }

  const box = new THREE.Box3().setFromObject(group);
  const center = box.getCenter(new THREE.Vector3());
  group.children.forEach((c) => c.position.sub(center));

  return {
    group,
    dispose: () => disposeThreeGroup(group)
  };
}

export function buildAnTeeGroup(dims, options, isSoftwareGl) {
  return buildTeeOrCrossGroup(dims, options, isSoftwareGl);
}

export function buildAnCrossGroup(dims, options, isSoftwareGl) {
  return buildTeeOrCrossGroup(dims, options, isSoftwareGl);
}
