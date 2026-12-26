import * as THREE from 'three';
import { DEFAULT_CUSTOM_TOLERANCE_MM, FITTING_BEND_ANGLES, MM_PER_INCH } from './standards.js';
import { DEFAULT_EDGE_FINISH_PARAMS } from './edgeFinish.js';
import {
  buildHollowProfileSolid,
  hexPolarRadius,
  makeRadialAngles
} from './fittingGeometry3D.js';
import {
  AN_SWIVEL_SPECS,
  buildExternalThreadRibbon,
  buildHexCollarSolid,
  buildHollowSweptTube,
  buildInternalThreadRibbon,
  buildPlanarBendFrames,
  disposeThreeGroup,
  getAnSpec,
  getClearance,
  makeAnMaterials,
  tagBodyName
} from './anFittingsData.js';

export const DEFAULT_AN_SWIVEL_PARAMS = {
  displayUnit: 'in',
  clearancePreset: 'fdm_petg',
  customToleranceOffsetMm: DEFAULT_CUSTOM_TOLERANCE_MM,
  materialFinish: 'anodized',
  edgeFinish: DEFAULT_EDGE_FINISH_PARAMS,

  anSizeId: 'AN_6',
  angleDeg: 45,
  layoutMode: 'assembled', // 'assembled' | 'exploded' | 'print_plate'
  swivelClearanceMm: 0.30, // radial & axial gap between separate bodies for 3D printing
  hoseOdOverrideMm: null,
  socketLengthOverrideMm: null,
  bendRadiusOverrideMm: null,
  showCutterHex: true
};

export function computeAnSwivelDimensions(params) {
  const anSpec = getAnSpec(params.anSizeId);
  const spec = AN_SWIVEL_SPECS[anSpec.id] || AN_SWIVEL_SPECS.AN_6;
  const clearance = getClearance(params);
  const angleDeg = FITTING_BEND_ANGLES.includes(params.angleDeg) ? params.angleDeg : 45;
  const gap = Math.max(0.15, Math.min(1.0, params.swivelClearanceMm ?? 0.30));

  const hoseOdMm = params.hoseOdOverrideMm ? Math.max(5, Math.min(45, params.hoseOdOverrideMm)) : spec.hoseOdMm;
  const socketLenMm = params.socketLengthOverrideMm ? Math.max(12, Math.min(60, params.socketLengthOverrideMm)) : spec.socketLenMm;
  const socketAfMm = Math.max(spec.socketAfMm, hoseOdMm + 3.6);
  const cutterAfMm = Math.max(spec.cutterAfMm, socketAfMm + 1.0);
  const nutAfMm = spec.nutAfMm;
  const nutLenMm = spec.nutLenMm;
  const bendRadiusMm = params.bendRadiusOverrideMm ? Math.max(spec.tubeOdMm * 1.1, Math.min(80, params.bendRadiusOverrideMm)) : spec.bendRadiusMm;

  const tubeOdMm = spec.tubeOdMm;
  const boreMm = Math.max(2.0, Math.min(spec.hoseIdMm, tubeOdMm - 2.4));

  const partTitle = `${anSpec.dashLabel} ${angleDeg}° Reusable Swivel Hose End`;
  const exportSlug = `${anSpec.dashLabel.replace(/[^a-z0-9]/gi, '').toLowerCase()}_${angleDeg}deg_swivel_hose_end`;

  const estSpan = socketLenMm + spec.cutterLenMm + bendRadiusMm * (angleDeg > 0 ? 1.5 : 0.6) + nutLenMm + 14;

  return {
    partTitle,
    exportSlug,
    anSpec,
    spec,
    clearance,
    angleDeg,
    layoutMode: params.layoutMode || 'assembled',
    gapMm: gap,
    showCutterHex: Boolean(params.showCutterHex),
    socket: {
      lengthMm: socketLenMm,
      acrossFlatsMm: socketAfMm,
      hoseOdMm
    },
    cutter: {
      lengthMm: spec.cutterLenMm,
      acrossFlatsMm: cutterAfMm,
      nippleLenMm: socketLenMm * 0.78
    },
    tube: {
      outerDiaMm: tubeOdMm,
      boreDiaMm: boreMm,
      bendRadiusMm,
      straight1Mm: 5.5,
      straight2Mm: 6.5
    },
    nut: {
      acrossFlatsMm: nutAfMm,
      lengthMm: nutLenMm,
      majorDiaMm: anSpec.majorDiaMm - clearance.threadOdOffsetMm,
      tpi: anSpec.tpi
    },
    bodies: [
      { id: 'socket', label: 'Hose Socket' },
      { id: 'nipple_tube', label: 'Nipple / Cutter / Tube' },
      { id: 'swivel_nut', label: 'Swivel B-Nut' }
    ],
    routing: {
      boundingRadiusMm: Math.max(cutterAfMm * 0.7, tubeOdMm * 1.4),
      boundingLengthMm: Math.max(45, estSpan)
    }
  };
}

function buildSocketBody(dims, primaryMat, secondaryMat, cutaway, fast, isSoftwareGl) {
  const { socket, cutter, gapMm } = dims;
  const g = new THREE.Group();
  g.name = 'HoseSocket';
  const rInnerHose = Math.max(2.0, socket.hoseOdMm * 0.5 + gapMm * 0.4);
  const rFlat = socket.acrossFlatsMm * 0.5;
  const rCorner = hexPolarRadius(Math.PI / 6, socket.acrossFlatsMm);
  const rNoseOuter = Math.min(rFlat - 0.15, rInnerHose + 2.4);
  const x0 = -socket.lengthMm;
  const xTaperEnd = x0 + socket.lengthMm * 0.46;
  const xHexEnd = 0;

  // Tapered front nose blending into 6-sided wrench socket hex (matches photo!)
  const outer = [
    [x0, rInnerHose + 1.0],
    [x0 + 1.1, rNoseOuter],
    [xTaperEnd, rCorner],
    [xHexEnd - 1.1, rCorner],
    [xHexEnd, rFlat]
  ];
  const bore = [
    [x0, rInnerHose],
    [xHexEnd - 2.6, rInnerHose],
    [xHexEnd, Math.min(rFlat - 1.0, rInnerHose + 1.1)]
  ];
  const angles = makeRadialAngles(fast ? 36 : 72, cutaway);
  const shellGeo = buildHollowProfileSolid(outer, bore, angles, cutaway, (x, theta, baseR) => {
    if (x < x0 + 1.1) return baseR;
    const rHex = hexPolarRadius(theta, socket.acrossFlatsMm);
    if (x < xTaperEnd) {
      const t = (x - (x0 + 1.1)) / Math.max(0.1, xTaperEnd - (x0 + 1.1));
      const rSmooth = rNoseOuter + t * (rHex - rNoseOuter);
      return Math.min(rHex, rSmooth);
    }
    if (x > xHexEnd - 1.1) {
      const t = (xHexEnd - x) / 1.1;
      return Math.min(rHex, rFlat + t * (rCorner - rFlat));
    }
    return rHex;
  });
  const shellMesh = new THREE.Mesh(shellGeo, primaryMat);
  shellMesh.castShadow = !isSoftwareGl;
  shellMesh.receiveShadow = !isSoftwareGl;
  g.add(shellMesh);

  // Inner grip ring hinting at braided-hose socket threads
  const ringPitch = 1.6;
  const threadGeo = buildInternalThreadRibbon(
    x0 + 3.0,
    xHexEnd - 3.0,
    rInnerHose + 0.15,
    Math.max(1.5, rInnerHose - 0.35),
    ringPitch,
    fast
  );
  if (!cutaway) {
    const threadMesh = new THREE.Mesh(threadGeo, secondaryMat);
    g.add(threadMesh);
  } else {
    threadGeo.dispose();
  }

  // Ensure zero contact with cutter hex in assembled mode via axial gap
  g.position.x = -gapMm;
  return tagBodyName(g, 'socket');
}

function buildNippleCutterTubeBody(dims, primaryMat, secondaryMat, cutaway, fast, isSoftwareGl) {
  const { cutter, tube, anSpec, gapMm, angleDeg, socket } = dims;
  const g = new THREE.Group();
  g.name = 'NippleCutterTube';

  const rBore = tube.boreDiaMm * 0.5;
  const rTubeOuter = tube.outerDiaMm * 0.5;
  const rNippleOuter = Math.max(rBore + 1.0, Math.min(socket.hoseOdMm * 0.5 - gapMm * 1.4, rTubeOuter + 0.5));

  // Inner tapered hose nipple extending inside the socket (separate from socket!)
  const nipStart = -cutter.nippleLenMm;
  const nipOuter = [
    [nipStart, rBore + 0.65],
    [nipStart + 1.6, rNippleOuter],
    [nipStart + cutter.nippleLenMm * 0.35, rNippleOuter * 0.96],
    [nipStart + cutter.nippleLenMm * 0.55, rNippleOuter * 1.04],
    [0, rNippleOuter * 1.02]
  ];
  const nipBore = [
    [nipStart, rBore],
    [0, rBore]
  ];
  const angles = makeRadialAngles(fast ? 24 : 56, cutaway);
  const nippleMesh = new THREE.Mesh(buildHollowProfileSolid(nipOuter, nipBore, angles, cutaway), secondaryMat);
  nippleMesh.castShadow = !isSoftwareGl;
  nippleMesh.receiveShadow = !isSoftwareGl;
  g.add(nippleMesh);

  // Cutter/wrench hex collar directly behind the socket (matches photo!)
  if (dims.showCutterHex) {
    const hexMesh = new THREE.Mesh(
      buildHexCollarSolid(0, cutter.lengthMm, cutter.acrossFlatsMm, rBore, 0.9, cutaway, fast),
      primaryMat
    );
    hexMesh.castShadow = !isSoftwareGl;
    hexMesh.receiveShadow = !isSoftwareGl;
    g.add(hexMesh);
  } else {
    const rCol = cutter.acrossFlatsMm * 0.48;
    const collarGeo = buildHollowProfileSolid(
      [[0, rCol - 0.7], [0.7, rCol], [cutter.lengthMm - 0.7, rCol], [cutter.lengthMm, rCol - 0.7]],
      [[0, rBore], [cutter.lengthMm, rBore]],
      angles,
      cutaway
    );
    const collarMesh = new THREE.Mesh(collarGeo, primaryMat);
    collarMesh.castShadow = !isSoftwareGl;
    collarMesh.receiveShadow = !isSoftwareGl;
    g.add(collarMesh);
  }

  // Smooth stepped transition collar before the bent tube (like the photo's cylindrical step!)
  const stepLen = Math.max(4.5, cutter.lengthMm * 0.75);
  const rStep = Math.max(rTubeOuter + 1.8, Math.min(cutter.acrossFlatsMm * 0.45, socket.acrossFlatsMm * 0.48));
  const stepOuter = [
    [cutter.lengthMm, rStep],
    [cutter.lengthMm + stepLen - 1.1, rStep],
    [cutter.lengthMm + stepLen, rStep - 0.8]
  ];
  const stepGeo = buildHollowProfileSolid(stepOuter, [[cutter.lengthMm, rBore], [cutter.lengthMm + stepLen, rBore]], angles, cutaway);
  const stepMesh = new THREE.Mesh(stepGeo, primaryMat);
  stepMesh.castShadow = !isSoftwareGl;
  stepMesh.receiveShadow = !isSoftwareGl;
  g.add(stepMesh);

  // Swept mandrel-bent hollow tube starting at x = cutter.lengthMm + stepLen
  const tubeStartX = cutter.lengthMm + stepLen;
  const frames = buildPlanarBendFrames(
    tube.straight1Mm,
    tube.bendRadiusMm,
    angleDeg,
    tube.straight2Mm,
    fast ? 16 : 30
  );
  for (const f of frames) f.pos.x += tubeStartX;

  const tubeGeo = buildHollowSweptTube(frames, rTubeOuter, rBore, fast ? 20 : 40, cutaway);
  const tubeMesh = new THREE.Mesh(tubeGeo, primaryMat);
  tubeMesh.castShadow = !isSoftwareGl;
  tubeMesh.receiveShadow = !isSoftwareGl;
  g.add(tubeMesh);

  // End retaining shoulder + 37° cone flare seat (traps the swivel B-nut!)
  const endFrame = frames[frames.length - 1];
  const endAngle = Math.atan2(endFrame.tangent.y, endFrame.tangent.x);
  const retainShoulderR = Math.max(rTubeOuter + 1.15, (anSpec.majorDiaMm * 0.5) - 1.35);
  const tipGroup = new THREE.Group();
  tipGroup.position.copy(endFrame.pos);
  tipGroup.rotation.z = endAngle;

  const tipOuter = [
    [-0.5, rTubeOuter],
    [0.6, retainShoulderR],
    [2.0, retainShoulderR],
    [2.6, rTubeOuter * 1.08],
    [4.4, rTubeOuter * 1.02],
    [5.6, Math.max(rBore + 0.55, rTubeOuter * 0.96)]
  ];
  const tipBore = [
    [-0.5, rBore],
    [4.0, rBore],
    [5.6, Math.min(rTubeOuter * 0.85, rBore + 0.85)]
  ];
  const tipMesh = new THREE.Mesh(buildHollowProfileSolid(tipOuter, tipBore, angles, cutaway), secondaryMat);
  tipMesh.castShadow = !isSoftwareGl;
  tipMesh.receiveShadow = !isSoftwareGl;
  tipGroup.add(tipMesh);
  g.add(tipGroup);

  return {
    group: tagBodyName(g, 'nipple_tube'),
    endFrame,
    endAngle,
    retainShoulderR
  };
}

function buildSwivelNutBody(dims, endFrame, endAngle, retainShoulderR, primaryMat, secondaryMat, cutaway, fast, isSoftwareGl) {
  const { nut, tube, gapMm } = dims;
  const g = new THREE.Group();
  g.name = 'SwivelNut';

  const rThreadMajor = Math.max(3.5, nut.majorDiaMm * 0.5);
  const pitchMm = MM_PER_INCH / nut.tpi;
  const rThreadMinor = Math.max(2.6, rThreadMajor - 0.54127 * pitchMm);
  // Retaining rear collar clears the bent tube OD by swivelClearanceMm!
  const rRetainInner = Math.max(tube.outerDiaMm * 0.5 + gapMm, retainShoulderR - 0.8);
  const rNutFlat = nut.acrossFlatsMm * 0.5;
  const rNutCorner = hexPolarRadius(Math.PI / 6, nut.acrossFlatsMm);

  const nutStart = -2.2 - gapMm;
  const nutHexEnd = nutStart + nut.lengthMm - 2.6;
  const nutTip = nutStart + nut.lengthMm;

  const outer = [
    [nutStart, rNutFlat],
    [nutStart + 1.0, rNutCorner],
    [nutHexEnd - 1.1, rNutCorner],
    [nutHexEnd, rNutFlat],
    [nutHexEnd + 0.5, Math.min(rNutFlat - 0.3, rThreadMajor + 1.65)],
    [nutTip - 0.5, Math.min(rNutFlat - 0.3, rThreadMajor + 1.65)],
    [nutTip, Math.min(rNutFlat - 0.8, rThreadMajor + 1.2)]
  ];
  const bore = [
    [nutStart, rRetainInner],
    [nutStart + 2.2, rRetainInner],
    [nutStart + 2.6, rThreadMinor],
    [nutTip - 0.8, rThreadMinor],
    [nutTip, rThreadMajor + 0.4]
  ];

  const angles = makeRadialAngles(fast ? 36 : 72, cutaway);
  const nutGeo = buildHollowProfileSolid(outer, bore, angles, cutaway, (x, theta, baseR) => {
    if (x > nutHexEnd) return baseR;
    const rHex = hexPolarRadius(theta, nut.acrossFlatsMm);
    if (x < nutStart + 1.0) {
      const t = Math.max(0, (x - nutStart) / 1.0);
      return Math.min(rHex, rNutFlat + t * (rCornerOr(rHex, rNutCorner) - rNutFlat));
    }
    if (x > nutHexEnd - 1.1) {
      const t = Math.max(0, (nutHexEnd - x) / 1.1);
      return Math.min(rHex, rNutFlat + t * (rCornerOr(rHex, rNutCorner) - rNutFlat));
    }
    return rHex;
  });

  const nutMesh = new THREE.Mesh(nutGeo, primaryMat);
  nutMesh.castShadow = !isSoftwareGl;
  nutMesh.receiveShadow = !isSoftwareGl;
  g.add(nutMesh);

  // Subtle internal female threads inside B-nut
  if (!cutaway) {
    const thrGeo = buildInternalThreadRibbon(nutStart + 3.2, nutTip - 1.2, rThreadMajor, rThreadMinor, pitchMm, fast);
    const thrMesh = new THREE.Mesh(thrGeo, secondaryMat);
    g.add(thrMesh);
  }

  g.position.copy(endFrame.pos);
  g.rotation.z = endAngle;
  // Offset slightly along its own axis for print clearance
  return tagBodyName(g, 'swivel_nut');
}

function rCornerOr(rHex, rCorner) {
  return Math.min(rHex, rCorner);
}

export function buildAnSwivelHoseEndGroup(dims, options, isSoftwareGl) {
  const fast = Boolean(options.fast);
  const cutaway = Boolean(options.cutaway);
  const group = new THREE.Group();
  group.name = 'AnSwivelHoseEndAssembly';

  const { primaryMat, secondaryMat } = makeAnMaterials(options.finish, options.wireframe, isSoftwareGl);

  const socketGroup = buildSocketBody(dims, primaryMat, secondaryMat, cutaway, fast, isSoftwareGl);
  const tubeRes = buildNippleCutterTubeBody(dims, primaryMat, secondaryMat, cutaway, fast, isSoftwareGl);
  const nutGroup = buildSwivelNutBody(
    dims,
    tubeRes.endFrame,
    tubeRes.endAngle,
    tubeRes.retainShoulderR,
    primaryMat,
    secondaryMat,
    cutaway,
    fast,
    isSoftwareGl
  );

  if (dims.layoutMode === 'exploded') {
    // Separate cleanly along hose and flare axes for inspection
    socketGroup.position.x -= dims.socket.lengthMm * 0.72 + 12;
    const t = tubeRes.endFrame.tangent;
    nutGroup.position.x += t.x * (dims.nut.lengthMm * 0.95 + 10);
    nutGroup.position.y += t.y * (dims.nut.lengthMm * 0.95 + 10);
  } else if (dims.layoutMode === 'print_plate') {
    // Lay all 3 separate bodies side-by-side flat on the build plate (Y=0)!
    const pad = 10;
    const spacing = Math.max(dims.socket.acrossFlatsMm, dims.cutter.acrossFlatsMm, dims.nut.acrossFlatsMm) + pad;
    // Socket standing upright on flat end (rotated +90° Z)
    socketGroup.position.set(-spacing * 1.1, dims.socket.lengthMm, 0);
    socketGroup.rotation.set(0, 0, -Math.PI / 2);
    // Tube flat on XY plane shifted to center
    tubeRes.group.position.set(0, dims.cutter.acrossFlatsMm * 0.5, 0);
    // Swivel nut standing upright on its hex face
    nutGroup.position.set(spacing * 1.4, dims.nut.lengthMm * 0.5, 0);
    nutGroup.rotation.set(0, 0, -Math.PI / 2);
  }

  group.add(socketGroup);
  group.add(tubeRes.group);
  group.add(nutGroup);

  // Center assembly horizontally for crisp camera framing
  const box = new THREE.Box3().setFromObject(group);
  const center = box.getCenter(new THREE.Vector3());
  group.children.forEach((c) => c.position.sub(center));

  return {
    group,
    dispose: () => disposeThreeGroup(group)
  };
}
