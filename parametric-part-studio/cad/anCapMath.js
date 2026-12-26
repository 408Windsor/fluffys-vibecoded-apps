import {
  AN_FLARE_SIZES,
  DEFAULT_CUSTOM_TOLERANCE_MM,
  MM_PER_INCH,
  STANDARD_HEX_WRENCH_IN,
  resolveClearancePreset
} from './standards.js';
import { mmToIn, inToMm } from './fittingMath.js';
import {
  DEFAULT_EDGE_FINISH_PARAMS,
  anyEdgeMatches,
  clampEdgeFinishSegments,
  clampEdgeFinishSize
} from './edgeFinish.js';

export const DEFAULT_AN_CAP_PARAMS = {
  displayUnit: 'in',
  clearancePreset: 'machined_brass',
  customToleranceOffsetMm: DEFAULT_CUSTOM_TOLERANCE_MM,
  materialFinish: 'anodized',
  edgeFinish: DEFAULT_EDGE_FINISH_PARAMS,

  anSizeId: 'AN_6',
  customMajorDiaMm: 14.288,
  customTpi: 18,

  threadDepthMm: 14.0,
  endWallThicknessMm: 3.5,
  capLengthOverrideMm: null,
  entryChamferMm: 1.0,

  capStyle: 'hex_with_skirt',
  hexWidthOverrideMm: null,
  hexChamferMm: 1.1
};

export function computeAnCapDimensions(params) {
  const clearance = resolveClearancePreset(params.clearancePreset, params.customToleranceOffsetMm);
  const spec = params.anSizeId !== 'CUSTOM'
    ? AN_FLARE_SIZES.find((s) => s.id === params.anSizeId) ?? AN_FLARE_SIZES[2]
    : null;

  const nominalMajorMm = spec ? spec.majorDiaMm : Math.max(6, params.customMajorDiaMm);
  const tpi = spec ? spec.tpi : Math.max(6, Math.min(48, params.customTpi));
  const pitchMm = MM_PER_INCH / tpi;
  const dashLabel = spec ? spec.dashLabel : `Custom ${mmToIn(nominalMajorMm).toFixed(3)}"`;
  const threadLabel = spec ? spec.threadLabel : `${mmToIn(nominalMajorMm).toFixed(3)}"-${tpi} UN`;

  const femaleClearanceOffset = -clearance.threadOdOffsetMm;
  const effectiveMajorMm = nominalMajorMm + femaleClearanceOffset;
  const threadHeight = 0.54127 * pitchMm;
  const effectiveMinorMm = Math.max(3.0, effectiveMajorMm - 2 * threadHeight);

  const autoAfMm = spec
    ? spec.hexAcrossFlatsMm
    : (() => {
        const minAfIn = mmToIn(nominalMajorMm + 4.0);
        const stdIn = STANDARD_HEX_WRENCH_IN.find((s) => s >= minAfIn) ?? Math.ceil(minAfIn * 8) / 8;
        return inToMm(stdIn);
      })();

  const isAutoSized = params.hexWidthOverrideMm === null;
  const acrossFlatsMm = Math.max(
    effectiveMajorMm + 1.8,
    (isAutoSized ? autoAfMm : (params.hexWidthOverrideMm ?? autoAfMm)) + clearance.hexAfOffsetMm
  );
  const circumRadiusMm = acrossFlatsMm / Math.sqrt(3);
  const acrossCornersMm = circumRadiusMm * 2;
  let hexChamferMm = Math.max(0.25, Math.min(2.8, params.hexChamferMm));

  const entryChamferMm = Math.max(0.2, Math.min(2.2, params.entryChamferMm));
  const requestedThreadDepthMm = Math.max(5.0, Math.min(45.0, params.threadDepthMm));
  const requestedEndWallMm = Math.max(1.2, Math.min(65.0, params.endWallThicknessMm));

  const minCapLengthMm = Number((1.2 + 5.0).toFixed(4));
  const maxCapLengthMm = 100.0;
  const autoTotalLengthMm = requestedEndWallMm + requestedThreadDepthMm;

  const isAutoLength =
    params.capLengthOverrideMm === null ||
    params.capLengthOverrideMm === undefined ||
    !Number.isFinite(params.capLengthOverrideMm);
  const totalLengthMm = isAutoLength
    ? autoTotalLengthMm
    : Math.max(minCapLengthMm, Math.min(maxCapLengthMm, params.capLengthOverrideMm));

  const endWallThicknessMm = isAutoLength
    ? requestedEndWallMm
    : Math.min(requestedEndWallMm, Math.max(1.2, totalLengthMm - 5.0));
  const threadDepthMm = Math.max(5.0, totalLengthMm - endWallThicknessMm);

  const skirtLengthMm = params.capStyle === 'hex_with_skirt' ? Math.max(2.5, Math.min(threadDepthMm * 0.48, 7.5)) : 0;
  const skirtOdMm = Math.max(effectiveMajorMm + 2.4, acrossFlatsMm - 0.6);

  const capClosedX = -totalLengthMm / 2;
  const boreBottomX = capClosedX + endWallThicknessMm;
  const openFaceX = boreBottomX + threadDepthMm;
  const hexEndX = openFaceX - skirtLengthMm;

  const radialWallAtHexFlatMm = (acrossFlatsMm - effectiveMajorMm) * 0.5;
  let wallWarning = null;
  if (radialWallAtHexFlatMm < 1.2) {
    wallWarning = `Thin hex wall (${radialWallAtHexFlatMm.toFixed(2)} mm) around internal thread major Ø.`;
  } else if (endWallThicknessMm < 2.0) {
    wallWarning = `Thin blind end wall (${endWallThicknessMm.toFixed(2)} mm).`;
  }

  const partTitle = `${dashLabel} (${threadLabel}) Hex Flare Cap`;

  const edgeFinish = params.edgeFinish ?? DEFAULT_EDGE_FINISH_PARAMS;
  const safeFinishSizeMm = clampEdgeFinishSize(edgeFinish.sizeMm, Math.min(acrossFlatsMm * 0.25, 2.5));
  const safeFinishSegments = clampEdgeFinishSegments(edgeFinish.segments);
  const resolvedEdgeFinish = {
    ...edgeFinish,
    sizeMm: safeFinishSizeMm,
    segments: safeFinishSegments
  };

  if (anyEdgeMatches(edgeFinish, 'hex', ['cap_closed_face', 'hex_skirt_face', 'cap_open_face'])) {
    hexChamferMm = safeFinishSizeMm;
  }
  const maxSafeHexChamfer = Math.max(0.25, ((params.capStyle === 'hex_with_skirt' ? hexEndX : openFaceX) - capClosedX) * 0.35);
  hexChamferMm = Math.min(hexChamferMm, maxSafeHexChamfer);

  return {
    partTitle,
    dashLabel,
    threadLabel,
    nominalMajorMm,
    effectiveMajorMm,
    effectiveMinorMm,
    threadDepthMm: threadHeight,
    pitchMm,
    tpi,
    capStyle: params.capStyle,
    edgeFinish: resolvedEdgeFinish,
    hex: {
      acrossFlatsMm,
      circumRadiusMm,
      acrossCornersMm,
      chamferMm: hexChamferMm,
      isAutoSized
    },
    skirtOdMm,
    skirtLengthMm,
    cavity: {
      threadDepthMm,
      entryChamferMm,
      endWallThicknessMm,
      radialWallAtHexFlatMm,
      wallWarning
    },
    axialLayout: {
      totalLengthMm,
      capClosedX,
      boreBottomX,
      hexEndX,
      openFaceX,
      isAutoLength,
      minCapLengthMm,
      maxCapLengthMm
    }
  };
}
