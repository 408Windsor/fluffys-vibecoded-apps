import {
  AN_FLARE_SIZES,
  DEFAULT_CUSTOM_TOLERANCE_MM,
  INVERTED_FLARE_SIZES,
  MM_PER_INCH,
  STANDARD_HEX_WRENCH_IN,
  resolveClearancePreset
} from './standards.js';
import { inToMm, mmToIn } from './fittingMath.js';
import {
  DEFAULT_EDGE_FINISH_PARAMS,
  anyEdgeMatches,
  clampEdgeFinishSegments,
  clampEdgeFinishSize
} from './edgeFinish.js';

export const INVERTED_FLARE_AN_PRESETS = [
  {
    id: '5_8_inv_to_an6',
    label: '5/8"-18 Inv. → -6 AN',
    invFlareSizeId: 'INV_5_8_18',
    anSizeId: 'AN_6',
    description: 'Default 3/8" SAE inverted flare port to -6 AN (9/16"-18) adapter.'
  },
  {
    id: '1_2_inv_to_an6',
    label: '1/2"-20 Inv. → -6 AN',
    invFlareSizeId: 'INV_1_2_20',
    anSizeId: 'AN_6',
    description: '5/16" transmission / fuel inverted flare port to -6 AN.'
  },
  {
    id: '11_16_inv_to_an6',
    label: '11/16"-18 Inv. → -6 AN',
    invFlareSizeId: 'INV_11_16_18',
    anSizeId: 'AN_6',
    description: 'Saginaw power steering / 7/16" inverted flare port to -6 AN.'
  },
  {
    id: '5_8_inv_to_an8',
    label: '5/8"-18 Inv. → -8 AN',
    invFlareSizeId: 'INV_5_8_18',
    anSizeId: 'AN_8',
    description: '3/8" inverted flare port stepped up to -8 AN (3/4"-16).'
  },
  {
    id: '11_16_inv_to_an8',
    label: '11/16"-18 Inv. → -8 AN',
    invFlareSizeId: 'INV_11_16_18',
    anSizeId: 'AN_8',
    description: '11/16"-18 inverted flare port to -8 AN high-flow line.'
  },
  {
    id: '1_2_inv_to_an4',
    label: '1/2"-20 Inv. → -4 AN',
    invFlareSizeId: 'INV_1_2_20',
    anSizeId: 'AN_4',
    description: '1/2"-20 inverted flare port reduced to -4 AN (7/16"-20).'
  },
  {
    id: '11_16_inv_to_an10',
    label: '11/16"-18 Inv. → -10 AN',
    invFlareSizeId: 'INV_11_16_18',
    anSizeId: 'AN_10',
    description: '11/16"-18 inverted flare port stepped up to -10 AN (7/8"-14).'
  }
];

export const DEFAULT_INVERTED_FLARE_AN_PARAMS = {
  displayUnit: 'in',
  clearancePreset: 'machined_brass',
  customToleranceOffsetMm: DEFAULT_CUSTOM_TOLERANCE_MM,
  materialFinish: 'brass',
  edgeFinish: DEFAULT_EDGE_FINISH_PARAMS,

  angleDeg: 0,
  bendRadiusOverrideMm: null,
  invLegExtensionMm: 2.0,
  anLegExtensionMm: 2.0,

  invGender: 'male',
  invFlareSizeId: 'INV_5_8_18',
  invCustomMajorDiaMm: 15.875,
  invCustomTpi: 18,
  invThreadLengthMm: 10.16,
  invLeadChamfer: true,
  invReliefGroove: true,

  anSizeId: 'AN_6',
  anCustomMajorDiaMm: 14.288,
  anCustomTpi: 18,
  anThreadLengthMm: 10.16,
  anReliefGroove: true,

  hexLeg: 'inv_flare',
  hexWidthOverrideMm: null,
  hexLengthMm: 7.5,
  hexChamferMm: 1.0,
  hexPositionPct: 50,

  swivelCollarSide: 'none',
  swivelCollarLengthMm: 8.5,
  swivelCollarPosPct: 0,

  boreOverrideMm: null,
  minWallThicknessMm: 1.25,

  mockUpMode: false,
  mockUpEnvelope: 'minor'
};

function getDefaultAnThreadLengthMm(anId) {
  switch (anId) {
    case 'AN_3': return 8.64;
    case 'AN_4': return 9.65;
    case 'AN_6': return 10.16;
    case 'AN_8': return 11.94;
    case 'AN_10': return 13.97;
    case 'AN_12': return 15.75;
    case 'AN_16': return 17.27;
    default: return 10.16;
  }
}

export function getRecommendedAnThreadLengthMm(anId) {
  return getDefaultAnThreadLengthMm(anId);
}

export function computeInvertedFlareAnDimensions(params) {
  const clearance = resolveClearancePreset(params.clearancePreset, params.customToleranceOffsetMm);

  const invSpec =
    params.invFlareSizeId !== 'CUSTOM'
      ? INVERTED_FLARE_SIZES.find((s) => s.id === params.invFlareSizeId) ?? INVERTED_FLARE_SIZES[3]
      : null;
  const invNominalMajorMm = invSpec ? invSpec.majorDiaMm : Math.max(6, params.invCustomMajorDiaMm);
  const invTpi = invSpec ? invSpec.tpi : Math.max(8, Math.min(48, params.invCustomTpi));
  const invPitchMm = MM_PER_INCH / invTpi;
  const invThreadLabel = invSpec
    ? invSpec.threadLabel
    : `${mmToIn(invNominalMajorMm).toFixed(3)}"-${invTpi} UN`;
  const invTubeOdLabel = invSpec ? invSpec.tubeOdLabel : `${mmToIn(invNominalMajorMm * 0.6).toFixed(3)}"`;

  const invThreadHeight =
    params.invGender === 'male' ? 0.61343 * invPitchMm : 0.54127 * invPitchMm;
  const invEffectiveMajorMm =
    params.invGender === 'male'
      ? Math.max(3.5, invNominalMajorMm + clearance.threadOdOffsetMm)
      : Math.max(4.0, invNominalMajorMm - clearance.threadOdOffsetMm);
  const invEffectiveMinorMm = Math.max(2.5, invEffectiveMajorMm - 2 * invThreadHeight);

  const anSpec =
    params.anSizeId !== 'CUSTOM'
      ? AN_FLARE_SIZES.find((s) => s.id === params.anSizeId) ?? AN_FLARE_SIZES[2]
      : null;
  const anNominalMajorMm = anSpec ? anSpec.majorDiaMm : Math.max(6, params.anCustomMajorDiaMm);
  const anTpi = anSpec ? anSpec.tpi : Math.max(8, Math.min(48, params.anCustomTpi));
  const anPitchMm = MM_PER_INCH / anTpi;
  const anDashLabel = anSpec ? anSpec.dashLabel : `Custom ${mmToIn(anNominalMajorMm).toFixed(3)}" AN`;
  const anThreadLabel = anSpec
    ? anSpec.threadLabel
    : `${mmToIn(anNominalMajorMm).toFixed(3)}"-${anTpi} UN`;
  const anTubeOdLabel = anSpec ? anSpec.tubeOdLabel : `${mmToIn(anNominalMajorMm * 0.66).toFixed(3)}"`;

  const anThreadHeight = 0.61343 * anPitchMm;
  const anEffectiveMajorMm = Math.max(3.5, anNominalMajorMm + clearance.threadOdOffsetMm);
  const anEffectiveMinorMm = Math.max(2.5, anEffectiveMajorMm - 2 * anThreadHeight);

  const minWallGuard = Math.max(0.5, params.minWallThicknessMm || 1.25);
  const invLimitingOdMm =
    params.invGender === 'male' ? invEffectiveMinorMm : invEffectiveMajorMm;
  const anLimitingOdMm = anEffectiveMinorMm;
  const limitingOuterOdMm = Math.min(invLimitingOdMm, anLimitingOdMm);
  const maxSafeDiameterMm = Math.max(1.2, limitingOuterOdMm - 2 * minWallGuard);

  const nominalInvLimitingOdMm =
    params.invGender === 'male'
      ? Math.max(2.5, invNominalMajorMm - 2 * invThreadHeight)
      : invNominalMajorMm;
  const nominalAnLimitingOdMm = Math.max(2.5, anNominalMajorMm - 2 * anThreadHeight);
  const nominalLimitingOdMm = Math.min(nominalInvLimitingOdMm, nominalAnLimitingOdMm);

  const idealAutoBoreMm = Math.min(maxSafeDiameterMm, Math.max(1.6, nominalLimitingOdMm * 0.56));
  const isBoreAuto = params.boreOverrideMm === null;
  const requestedBoreMm = isBoreAuto
    ? idealAutoBoreMm
    : Math.max(1.0, params.boreOverrideMm ?? idealAutoBoreMm);

  let effectiveBoreMm = requestedBoreMm + clearance.boreOffsetMm;
  let wasClamped = false;
  let wallWarning = null;
  const physicalLimitMm = Math.max(1.2, limitingOuterOdMm - 0.8);

  if (isBoreAuto) {
    effectiveBoreMm = Math.min(effectiveBoreMm, physicalLimitMm);
  } else if (effectiveBoreMm > maxSafeDiameterMm) {
    if (effectiveBoreMm >= physicalLimitMm) {
      effectiveBoreMm = Math.max(1.0, physicalLimitMm);
      wasClamped = true;
    }
    const actualMinWall = (limitingOuterOdMm - effectiveBoreMm) / 2;
    wallWarning = `Thin wall warning: ${actualMinWall.toFixed(2)} mm wall is below ${minWallGuard.toFixed(2)} mm minimum guard.`;
  }

  const limitingWallMm = (limitingOuterOdMm - effectiveBoreMm) / 2;

  const invEngagementMm = Math.max(5.0, Math.min(28.0, params.invThreadLengthMm));
  const invReliefWidthMm = params.invReliefGroove
    ? Math.min(2.4, Math.max(1.2, invPitchMm * 1.25))
    : 0;
  const invLeadChamferMm = params.invLeadChamfer
    ? Math.min(invThreadHeight * 1.15, Math.max(0.55, invPitchMm * 0.65))
    : 0;

  const maxSeatMouthMm = Math.max(effectiveBoreMm + 1.4, invEffectiveMinorMm - 1.5);
  const invSeat45MouthDiaMm = Math.min(
    maxSeatMouthMm,
    Math.max(effectiveBoreMm + 2.2, invEffectiveMinorMm * 0.78)
  );
  const invSeat45DepthMm = Math.max(0.7, (invSeat45MouthDiaMm - effectiveBoreMm) * 0.5);

  const anThreadLenMm = Math.max(5.0, Math.min(28.0, params.anThreadLengthMm));
  const anReliefWidthMm = params.anReliefGroove
    ? Math.min(2.4, Math.max(1.2, anPitchMm * 1.25))
    : 0;
  const anConeBaseOdMm = Math.max(effectiveBoreMm + 2.2, anEffectiveMinorMm - 0.15);
  const anConeTipOdMm = Math.max(
    effectiveBoreMm + 1.5,
    Math.min(anConeBaseOdMm - 1.2, effectiveBoreMm + Math.max(2.0, (anConeBaseOdMm - effectiveBoreMm) * 0.34))
  );
  const anCone37LengthMm = Math.max(
    2.4,
    (anConeBaseOdMm - anConeTipOdMm) / (2 * Math.tan((37 * Math.PI) / 180))
  );
  const anTotalEndLengthMm = anReliefWidthMm + anThreadLenMm + anCone37LengthMm;

  const invBossOdMm =
    params.invGender === 'female'
      ? Math.max(invEffectiveMajorMm + 3.6, invNominalMajorMm + 4.0)
      : invEffectiveMinorMm;

  const maxBodyRefOdMm = Math.max(
    invNominalMajorMm,
    anNominalMajorMm,
    params.invGender === 'female' ? invBossOdMm : 0
  );
  const targetMinAfMm = maxBodyRefOdMm + 2.4;
  const targetAfIn = mmToIn(targetMinAfMm);
  const foundWrenchIn =
    STANDARD_HEX_WRENCH_IN.find((w) => w >= targetAfIn) ?? Math.ceil(targetAfIn * 8) / 8;
  const autoAfMm = inToMm(foundWrenchIn);

  const isHexAutoSized = params.hexWidthOverrideMm === null;
  const hexAcrossFlatsMm = Math.max(
    maxBodyRefOdMm + 1.2,
    (isHexAutoSized ? autoAfMm : (params.hexWidthOverrideMm ?? autoAfMm)) + clearance.hexAfOffsetMm
  );
  const hexCircumRadiusMm = hexAcrossFlatsMm / Math.sqrt(3);
  const hexAcrossCornersMm = hexCircumRadiusMm * 2;
  const hexLengthMm = Math.max(4.0, Math.min(18.0, params.hexLengthMm));
  let hexChamferMm = Math.min(hexLengthMm * 0.35, Math.max(0.25, params.hexChamferMm));

  const invNeckOuterDiaMm =
    params.invGender === 'female'
      ? Math.max(invBossOdMm - 0.4, Math.min(hexAcrossFlatsMm * 0.92, invEffectiveMajorMm + 3.0))
      : Math.max(effectiveBoreMm + 2 * minWallGuard + 0.6, invEffectiveMinorMm - 0.1);
  const anNeckOuterDiaMm = Math.max(
    effectiveBoreMm + 2 * minWallGuard + 0.6,
    anEffectiveMinorMm - 0.1
  );

  const invTotalEndLengthMm =
    params.invGender === 'male'
      ? invEngagementMm + invReliefWidthMm
      : invEngagementMm + 3.8;

  const swivelSide = params.swivelCollarSide;
  const swivelBaseRefOdMm =
    swivelSide === 'an_side'
      ? anEffectiveMinorMm
      : swivelSide === 'inv_flare_side'
        ? invEffectiveMinorMm
        : anEffectiveMinorMm;
  const swivelStemOuterDiaMm = Math.max(
    effectiveBoreMm + 2.2,
    swivelBaseRefOdMm - 1.2
  );
  const swivelRadialGapMm = 0.35;
  const swivelAxialGapMm = 0.4;
  const swivelCollarInnerDiaMm = swivelStemOuterDiaMm + 2 * swivelRadialGapMm;
  const swivelRetainingLipDiaMm = swivelCollarInnerDiaMm + 1.5;
  const swivelRetainingLipWidthMm = 1.6;

  const swivelTargetAfIn = mmToIn(
    Math.max(
      swivelRetainingLipDiaMm + 2.0,
      swivelSide === 'an_side' ? anNominalMajorMm + 2.8 : invNominalMajorMm + 2.8
    )
  );
  const swivelWrenchIn =
    STANDARD_HEX_WRENCH_IN.find((w) => w >= swivelTargetAfIn) ?? Math.ceil(swivelTargetAfIn * 8) / 8;
  const swivelCollarAcrossFlatsMm = Math.max(
    swivelCollarInnerDiaMm + 2.6,
    inToMm(swivelWrenchIn) + clearance.hexAfOffsetMm
  );
  const swivelCollarCircumRadiusMm = swivelCollarAcrossFlatsMm / Math.sqrt(3);
  const swivelCollarLengthMm = Math.max(5.5, Math.min(18.0, params.swivelCollarLengthMm));
  const swivelTravelAllowanceMm = 4.2;

  const angleDeg = params.angleDeg;
  const activeHexLeg =
    angleDeg === 0
      ? params.hexLeg === 'none'
        ? 'none'
        : 'inv_flare'
      : params.hexLeg;
  const hexEnabled = activeHexLeg !== 'none';

  let invLegStraightMm = 0;
  let anLegStraightMm = 0;

  if (angleDeg === 0) {
    const swivelExtra =
      swivelSide !== 'none'
        ? swivelRetainingLipWidthMm + swivelCollarLengthMm + swivelTravelAllowanceMm + 1.6
        : 0;
    const hexNeed = hexEnabled ? hexLengthMm + 1.6 : 0;
    const userExt = Math.max(1.5, params.invLegExtensionMm) + Math.max(1.5, params.anLegExtensionMm);
    const totalMiddleStraightMm = Math.max(
      hexNeed + swivelExtra + 2.0,
      hexNeed + swivelExtra + userExt
    );
    invLegStraightMm = totalMiddleStraightMm;
    anLegStraightMm = 0;
  } else {
    const minInvForHex = hexEnabled && activeHexLeg === 'inv_flare' ? hexLengthMm + 3.2 : 0;
    const minInvForSwivel =
      swivelSide === 'inv_flare_side'
        ? swivelRetainingLipWidthMm + swivelCollarLengthMm + swivelTravelAllowanceMm + 2.2
        : 0;
    const invCombinedNeed =
      minInvForHex > 0 && minInvForSwivel > 0
        ? minInvForHex + minInvForSwivel + 1.2
        : Math.max(minInvForHex, minInvForSwivel);

    const minAnForHex = hexEnabled && activeHexLeg === 'an' ? hexLengthMm + 3.2 : 0;
    const minAnForSwivel =
      swivelSide === 'an_side'
        ? swivelRetainingLipWidthMm + swivelCollarLengthMm + swivelTravelAllowanceMm + 2.2
        : 0;
    const anCombinedNeed =
      minAnForHex > 0 && minAnForSwivel > 0
        ? minAnForHex + minAnForSwivel + 1.2
        : Math.max(minAnForHex, minAnForSwivel);

    invLegStraightMm = Math.max(3.0, params.invLegExtensionMm, invCombinedNeed);
    anLegStraightMm = Math.max(3.0, params.anLegExtensionMm, anCombinedNeed);
  }

  const maxSweepRadiusMm = Math.max(invNeckOuterDiaMm, anNeckOuterDiaMm) * 0.5;
  const minArcPinchRadiusMm = maxSweepRadiusMm * 1.18 + 1.0;

  const legAEnvRadius = Math.max(
    invEffectiveMajorMm * 0.5,
    params.invGender === 'female' ? invBossOdMm * 0.5 : 0,
    hexEnabled && activeHexLeg === 'inv_flare' ? hexCircumRadiusMm : 0,
    swivelSide === 'inv_flare_side' ? swivelCollarCircumRadiusMm : 0
  );
  const legBEnvRadius = Math.max(
    anEffectiveMajorMm * 0.5,
    hexEnabled && activeHexLeg === 'an' ? hexCircumRadiusMm : 0,
    swivelSide === 'an_side' ? swivelCollarCircumRadiusMm : 0
  );

  const minUBendRadiusMm = (legAEnvRadius + legBEnvRadius + 2.0) * 0.5;
  const acuteTightFactor = angleDeg > 90 ? (angleDeg - 90) / 90 : 0;
  const minSafeBendRadiusMm =
    angleDeg === 0
      ? 0
      : Math.max(
          minArcPinchRadiusMm,
          minArcPinchRadiusMm + acuteTightFactor * Math.max(0, minUBendRadiusMm - minArcPinchRadiusMm)
        );

  const isBendRadiusAuto = params.bendRadiusOverrideMm === null;
  const autoBendRadiusMm =
    angleDeg === 0
      ? 0
      : Math.max(minSafeBendRadiusMm, maxSweepRadiusMm * 2.1 + 3.0);

  const requestedBendRadiusMm =
    angleDeg === 0
      ? 0
      : isBendRadiusAuto
        ? autoBendRadiusMm
        : Math.max(2.0, params.bendRadiusOverrideMm ?? autoBendRadiusMm);

  let bendRadiusMm = requestedBendRadiusMm;
  let bendWarning = null;
  if (angleDeg > 0 && requestedBendRadiusMm < minSafeBendRadiusMm - 1e-3) {
    bendRadiusMm = minSafeBendRadiusMm;
    bendWarning = `Bend radius clamped to ${minSafeBendRadiusMm.toFixed(2)} mm to prevent inner wall pinching or ${angleDeg}° leg self-intersection.`;
  }

  const angleRad = (angleDeg * Math.PI) / 180;
  const arcLengthMm = angleDeg === 0 ? 0 : bendRadiusMm * angleRad;

  const sInvBodyStart = invTotalEndLengthMm;
  const sBendStart = sInvBodyStart + invLegStraightMm;
  const sBendEnd = sBendStart + arcLengthMm;
  const sAnBodyEnd = sBendEnd + anLegStraightMm;
  const totalCenterlineLengthMm = sAnBodyEnd + anTotalEndLengthMm;

  let lipStartS = 0;
  let lipEndS = 0;
  let stemStartS = 0;
  let stemEndS = 0;
  let collarStartS = 0;
  let collarEndS = 0;
  let swivelTravelSpanMm = 0;
  let swivelOffsetFromLipMm = 0;

  if (swivelSide === 'an_side') {
    lipEndS = sAnBodyEnd;
    lipStartS = lipEndS - swivelRetainingLipWidthMm;
    stemEndS = lipStartS;
    const maxStemLen =
      angleDeg === 0
        ? Math.max(swivelCollarLengthMm + 1.0, invLegStraightMm - (hexEnabled ? hexLengthMm + 1.4 : 0.8))
        : Math.max(swivelCollarLengthMm + 1.0, anLegStraightMm - (hexEnabled && activeHexLeg === 'an' ? hexLengthMm + 1.6 : 0.8));
    const targetStemLen = Math.min(maxStemLen, swivelCollarLengthMm + swivelTravelAllowanceMm);
    stemStartS = stemEndS - targetStemLen;

    const cMaxStart = lipStartS - swivelAxialGapMm - swivelCollarLengthMm;
    const cMinStart = stemStartS + 0.35;
    swivelTravelSpanMm = Math.max(0, cMaxStart - cMinStart);
    const t = Math.max(0, Math.min(1, params.swivelCollarPosPct / 100));
    collarStartS = cMaxStart - t * swivelTravelSpanMm;
    collarEndS = collarStartS + swivelCollarLengthMm;
    swivelOffsetFromLipMm = cMaxStart - collarStartS;
  } else if (swivelSide === 'inv_flare_side') {
    lipStartS = sInvBodyStart;
    lipEndS = lipStartS + swivelRetainingLipWidthMm;
    stemStartS = lipEndS;
    const maxStemLen =
      angleDeg === 0
        ? Math.max(swivelCollarLengthMm + 1.0, invLegStraightMm - (hexEnabled ? hexLengthMm + 1.4 : 0.8))
        : Math.max(swivelCollarLengthMm + 1.0, invLegStraightMm - (hexEnabled && activeHexLeg === 'inv_flare' ? hexLengthMm + 1.6 : 0.8));
    const targetStemLen = Math.min(maxStemLen, swivelCollarLengthMm + swivelTravelAllowanceMm);
    stemEndS = stemStartS + targetStemLen;

    const cMinStart = lipEndS + swivelAxialGapMm;
    const cMaxStart = stemEndS - swivelCollarLengthMm - 0.35;
    swivelTravelSpanMm = Math.max(0, cMaxStart - cMinStart);
    const t = Math.max(0, Math.min(1, params.swivelCollarPosPct / 100));
    collarStartS = cMinStart + t * swivelTravelSpanMm;
    collarEndS = collarStartS + swivelCollarLengthMm;
    swivelOffsetFromLipMm = collarStartS - cMinStart;
  }

  let hexStartS = 0;
  let hexEndS = 0;
  let hexTravelSpanMm = 0;
  let hexOffsetFromShoulderMm = 0;

  if (hexEnabled) {
    let minAllowedStart = 0;
    let maxAllowedStart = 0;

    if (angleDeg === 0) {
      minAllowedStart =
        swivelSide === 'inv_flare_side' ? stemEndS + 0.6 : sInvBodyStart + 0.5;
      maxAllowedStart =
        (swivelSide === 'an_side' ? stemStartS - 0.6 : sAnBodyEnd - 0.5) - hexLengthMm;
    } else if (activeHexLeg === 'inv_flare') {
      minAllowedStart =
        swivelSide === 'inv_flare_side' ? stemEndS + 0.6 : sInvBodyStart + 0.5;
      maxAllowedStart = sBendStart - 0.8 - hexLengthMm;
    } else {
      minAllowedStart = sBendEnd + 0.8;
      maxAllowedStart =
        (swivelSide === 'an_side' ? stemStartS - 0.6 : sAnBodyEnd - 0.5) - hexLengthMm;
    }

    if (maxAllowedStart < minAllowedStart) {
      maxAllowedStart = minAllowedStart;
    }
    hexTravelSpanMm = Math.max(0, maxAllowedStart - minAllowedStart);
    const t = Math.max(0, Math.min(1, params.hexPositionPct / 100));
    if (angleDeg > 0 && activeHexLeg === 'an') {
      hexStartS = maxAllowedStart - t * hexTravelSpanMm;
      hexOffsetFromShoulderMm = maxAllowedStart - hexStartS;
    } else {
      hexStartS = minAllowedStart + t * hexTravelSpanMm;
      hexOffsetFromShoulderMm = hexStartS - minAllowedStart;
    }
    hexEndS = hexStartS + hexLengthMm;
  }

  let centerToInvTipMm = totalCenterlineLengthMm * 0.5;
  let centerToAnTipMm = totalCenterlineLengthMm * 0.5;
  let boundingLengthMm = totalCenterlineLengthMm;
  let boundingRadiusMm = Math.max(
    hexEnabled ? hexCircumRadiusMm : 0,
    swivelSide !== 'none' ? swivelCollarCircumRadiusMm : 0,
    legAEnvRadius,
    legBEnvRadius
  );

  if (angleDeg > 0) {
    const legATotal = invTotalEndLengthMm + invLegStraightMm;
    const legBTotal = anLegStraightMm + anTotalEndLengthMm;
    if (angleDeg < 170) {
      const tanHalf = Math.tan(angleRad * 0.5);
      centerToInvTipMm = legATotal + bendRadiusMm * tanHalf;
      centerToAnTipMm = legBTotal + bendRadiusMm * tanHalf;
    } else {
      centerToInvTipMm = legATotal + bendRadiusMm;
      centerToAnTipMm = legBTotal + bendRadiusMm;
    }

    const pts = [];
    pts.push([-legATotal, -bendRadiusMm]);
    pts.push([0, -bendRadiusMm]);
    const arcSamples = 24;
    for (let i = 1; i <= arcSamples; i++) {
      const a = (i / arcSamples) * angleRad;
      pts.push([bendRadiusMm * Math.sin(a), -bendRadiusMm * Math.cos(a)]);
    }
    pts.push([
      bendRadiusMm * Math.sin(angleRad) + legBTotal * Math.cos(angleRad),
      -bendRadiusMm * Math.cos(angleRad) + legBTotal * Math.sin(angleRad)
    ]);

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [px, py] of pts) {
      minX = Math.min(minX, px);
      maxX = Math.max(maxX, px);
      minY = Math.min(minY, py);
      maxY = Math.max(maxY, py);
    }
    const pad = Math.max(legAEnvRadius, legBEnvRadius);
    const spanX = maxX - minX + pad * 2;
    const spanY = maxY - minY + pad * 2;
    boundingLengthMm = Math.max(spanX, spanY);
    boundingRadiusMm = Math.max(boundingRadiusMm, spanY * 0.5);
  }

  const angleLabel = angleDeg === 0 ? '0° Straight' : `${angleDeg}°`;
  const genderPrefix = params.invGender === 'female' ? 'Female ' : '';
  const mockSuffix = params.mockUpMode ? ' [Mock-Up]' : '';
  const partTitle = `${genderPrefix}${invThreadLabel} Inv. Flare to ${anDashLabel} (${angleLabel})${mockSuffix}`;

  const edgeFinish = params.edgeFinish ?? DEFAULT_EDGE_FINISH_PARAMS;
  const safeFinishSizeMm = clampEdgeFinishSize(edgeFinish.sizeMm, Math.min(hexAcrossFlatsMm * 0.25, 2.5));
  const safeFinishSegments = clampEdgeFinishSegments(edgeFinish.segments);
  const resolvedEdgeFinish = {
    ...edgeFinish,
    sizeMm: safeFinishSizeMm,
    segments: safeFinishSegments
  };

  if (anyEdgeMatches(edgeFinish, 'hex', ['hex_inv_face', 'hex_an_face'])) {
    hexChamferMm = safeFinishSizeMm;
  }

  return {
    partTitle,
    angleDeg,
    mockUpMode: params.mockUpMode,
    mockUpEnvelope: params.mockUpEnvelope,
    edgeFinish: resolvedEdgeFinish,
    invEnd: {
      gender: params.invGender,
      sizeLabel: invSpec ? invSpec.threadLabel : invThreadLabel,
      threadLabel: invThreadLabel,
      tubeOdLabel: invTubeOdLabel,
      nominalMajorMm: invNominalMajorMm,
      effectiveMajorMm: invEffectiveMajorMm,
      effectiveMinorMm: invEffectiveMinorMm,
      pitchMm: invPitchMm,
      tpi: invTpi,
      threadDepthMm: invThreadHeight,
      engagementLengthMm: invEngagementMm,
      reliefWidthMm: invReliefWidthMm,
      hasReliefGroove: params.invReliefGroove,
      leadChamferMm: invLeadChamferMm,
      hasLeadChamfer: params.invLeadChamfer,
      seat45MouthDiaMm: invSeat45MouthDiaMm,
      seat45DepthMm: invSeat45DepthMm,
      bossOuterDiaMm: invBossOdMm,
      neckOuterDiaMm: invNeckOuterDiaMm,
      totalEndLengthMm: invTotalEndLengthMm
    },
    anEnd: {
      dashLabel: anDashLabel,
      threadLabel: anThreadLabel,
      tubeOdLabel: anTubeOdLabel,
      nominalMajorMm: anNominalMajorMm,
      effectiveMajorMm: anEffectiveMajorMm,
      effectiveMinorMm: anEffectiveMinorMm,
      pitchMm: anPitchMm,
      tpi: anTpi,
      threadDepthMm: anThreadHeight,
      threadLengthMm: anThreadLenMm,
      reliefWidthMm: anReliefWidthMm,
      hasReliefGroove: params.anReliefGroove,
      cone37LengthMm: anCone37LengthMm,
      cone37BaseOdMm: anConeBaseOdMm,
      cone37TipOdMm: anConeTipOdMm,
      neckOuterDiaMm: anNeckOuterDiaMm,
      totalEndLengthMm: anTotalEndLengthMm
    },
    bore: {
      nominalDiameterMm: requestedBoreMm,
      effectiveDiameterMm: effectiveBoreMm,
      maxSafeDiameterMm,
      isAutoSized: isBoreAuto,
      wasClamped,
      limitingWallMm,
      wallWarning
    },
    hex: {
      enabled: hexEnabled,
      activeLeg: activeHexLeg,
      acrossFlatsMm: hexAcrossFlatsMm,
      circumRadiusMm: hexCircumRadiusMm,
      acrossCornersMm: hexAcrossCornersMm,
      lengthMm: hexLengthMm,
      chamferMm: hexChamferMm,
      isAutoSized: isHexAutoSized,
      startS: hexStartS,
      endS: hexEndS,
      travelSpanMm: hexTravelSpanMm,
      offsetFromShoulderMm: hexOffsetFromShoulderMm
    },
    swivel: {
      side: swivelSide,
      collarAcrossFlatsMm: swivelCollarAcrossFlatsMm,
      collarCircumRadiusMm: swivelCollarCircumRadiusMm,
      collarLengthMm: swivelCollarLengthMm,
      collarInnerDiaMm: swivelCollarInnerDiaMm,
      stemOuterDiaMm: swivelStemOuterDiaMm,
      retainingLipDiaMm: swivelRetainingLipDiaMm,
      retainingLipWidthMm: swivelRetainingLipWidthMm,
      radialGapMm: swivelRadialGapMm,
      axialGapMm: swivelAxialGapMm,
      lipStartS,
      lipEndS,
      stemStartS,
      stemEndS,
      collarStartS,
      collarEndS,
      travelSpanMm: swivelTravelSpanMm,
      offsetFromLipMm: swivelOffsetFromLipMm
    },
    routing: {
      bendRadiusMm,
      minSafeBendRadiusMm,
      isBendRadiusAuto,
      bendWarning,
      arcLengthMm,
      invLegStraightMm,
      anLegStraightMm,
      totalCenterlineLengthMm,
      sInvBodyStart,
      sBendStart,
      sBendEnd,
      sAnBodyEnd,
      centerToInvTipMm,
      centerToAnTipMm,
      boundingLengthMm,
      boundingRadiusMm
    }
  };
}

export function createPureCenterlineEvaluator(dims) {
  const { angleDeg, routing } = dims;
  const totalS = routing.totalCenterlineLengthMm;

  if (angleDeg === 0) {
    const halfLen = totalS * 0.5;
    return (s) => ({
      pos: [s - halfLen, 0, 0],
      tangent: [1, 0, 0],
      normal: [0, 1, 0],
      binormal: [0, 0, 1]
    });
  }

  const R = routing.bendRadiusMm;
  const legAEnd = routing.sBendStart;
  const arcEnd = routing.sBendEnd;
  const thetaTotal = (angleDeg * Math.PI) / 180;
  const cosTotal = Math.cos(thetaTotal);
  const sinTotal = Math.sin(thetaTotal);

  const evalRaw = (s) => {
    if (s <= legAEnd) {
      return {
        pos: [s - legAEnd, -R, 0],
        tangent: [1, 0, 0],
        normal: [0, 1, 0],
        binormal: [0, 0, 1]
      };
    }
    if (s <= arcEnd) {
      const alpha = R > 1e-6 ? (s - legAEnd) / R : 0;
      const ca = Math.cos(alpha);
      const sa = Math.sin(alpha);
      return {
        pos: [R * sa, -R * ca, 0],
        tangent: [ca, sa, 0],
        normal: [-sa, ca, 0],
        binormal: [0, 0, 1]
      };
    }
    const d = s - arcEnd;
    return {
      pos: [R * sinTotal + d * cosTotal, -R * cosTotal + d * sinTotal, 0],
      tangent: [cosTotal, sinTotal, 0],
      normal: [-sinTotal, cosTotal, 0],
      binormal: [0, 0, 1]
    };
  };

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  const samples = 40;
  for (let i = 0; i <= samples; i++) {
    const f = evalRaw((i / samples) * totalS);
    minX = Math.min(minX, f.pos[0]);
    maxX = Math.max(maxX, f.pos[0]);
    minY = Math.min(minY, f.pos[1]);
    maxY = Math.max(maxY, f.pos[1]);
  }
  const offsetX = (minX + maxX) * 0.5;
  const offsetY = (minY + maxY) * 0.5;

  return (s) => {
    const raw = evalRaw(s);
    return {
      ...raw,
      pos: [raw.pos[0] - offsetX, raw.pos[1] - offsetY, raw.pos[2]]
    };
  };
}
