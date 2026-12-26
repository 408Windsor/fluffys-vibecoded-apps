import { BARB_MIN_WALL_FALLBACK_MM } from './types_internal.js';
import {
  DEFAULT_CUSTOM_TOLERANCE_MM,
  HOSE_BARB_SIZES,
  INCH_THREADS,
  METRIC_THREADS,
  MM_PER_INCH,
  STANDARD_HEX_WRENCH_IN,
  STANDARD_HEX_WRENCH_MM,
  resolveClearancePreset
} from './standards.js';
import {
  DEFAULT_EDGE_FINISH_PARAMS,
  anyEdgeMatches,
  clampEdgeFinishSegments,
  clampEdgeFinishSize
} from './edgeFinish.js';

export const DEFAULT_FITTING_PARAMS = {
  displayUnit: 'in',
  clearancePreset: 'machined_brass',
  customToleranceOffsetMm: DEFAULT_CUSTOM_TOLERANCE_MM,
  materialFinish: 'brass',
  edgeFinish: DEFAULT_EDGE_FINISH_PARAMS,

  threadSystem: 'inch',
  inchThreadId: '5_8_UNF',
  metricThreadId: 'M16',
  metricPitchType: 'fine',
  customThreadMajorMm: 15.875,
  customThreadTapered: false,
  tpi: 18,
  metricPitchMm: 1.5,
  threadLengthMm: 14.0,
  threadLeadChamfer: true,
  threadReliefGroove: true,

  barbSystem: 'inch',
  barbPresetId: 'barb_in_5_16',
  customBarbIdMm: 7.938,
  barbRibCount: 4,
  barbOversizeMm: 0.75,
  barbRootOverrideMm: null,
  barbRampAngleDeg: 18,
  barbSectionLengthMm: 19.0,
  barbNeckLengthMm: 4.2,
  barbNoseTaper: true,

  hexWidthOverrideMm: null,
  hexLengthMm: 7.5,
  hexChamferMm: 1.1,
  boreOverrideMm: null,
  minWallThicknessMm: 1.25
};

export function mmToIn(mm) {
  return mm / MM_PER_INCH;
}

export function inToMm(inches) {
  return inches * MM_PER_INCH;
}

export function formatDim(mm, unit, decimals) {
  if (unit === 'in') {
    const d = decimals ?? 3;
    return `${mmToIn(mm).toFixed(d)}"`;
  }
  const d = decimals ?? 2;
  return `${mm.toFixed(d)} mm`;
}

export function computeThreadGeometry(params) {
  const clearance = resolveClearancePreset(params.clearancePreset, params.customToleranceOffsetMm);

  let label = 'Custom Thread';
  let seriesLabel = 'CUSTOM';
  let nominalMajorMm = params.customThreadMajorMm;
  let pitchMm = params.metricPitchMm;
  let tpi = MM_PER_INCH / Math.max(0.2, pitchMm);
  let tapered = params.customThreadTapered;
  let isPipeThread = false;
  let nominalDiffersFromOd = false;
  let notes = 'Custom user-defined thread profile';

  if (params.threadSystem === 'inch') {
    const safeTpi = Math.max(4, Math.min(80, params.tpi || 18));
    tpi = safeTpi;
    pitchMm = MM_PER_INCH / safeTpi;

    if (params.inchThreadId === 'CUSTOM') {
      nominalMajorMm = Math.max(3, params.customThreadMajorMm);
      label = `Custom ${mmToIn(nominalMajorMm).toFixed(3)}"-${safeTpi}`;
      seriesLabel = tapered ? 'CUSTOM-TAPER' : 'CUSTOM-IN';
    } else {
      const spec = INCH_THREADS.find((t) => t.id === params.inchThreadId) ?? INCH_THREADS[0];
      nominalMajorMm = spec.actualMajorDiaMm;
      tapered = spec.tapered;
      isPipeThread = spec.series === 'NPT' || spec.series === 'NPS';
      nominalDiffersFromOd = spec.nominalDiffersFromOd;
      seriesLabel = spec.series;
      label = `${spec.nominalLabel}-${safeTpi} ${spec.series}`;
      notes = spec.notes;
    }
  } else {
    const safePitch = Math.max(0.35, Math.min(5.0, params.metricPitchMm || 1.5));
    pitchMm = safePitch;
    tpi = MM_PER_INCH / safePitch;

    if (params.metricThreadId === 'CUSTOM') {
      nominalMajorMm = Math.max(3, params.customThreadMajorMm);
      label = `Custom M${nominalMajorMm.toFixed(1)}×${safePitch}`;
      seriesLabel = 'CUSTOM-MM';
    } else {
      const spec = METRIC_THREADS.find((t) => t.id === params.metricThreadId) ?? METRIC_THREADS[5];
      nominalMajorMm = spec.majorDiaMm;
      seriesLabel = params.metricPitchType === 'coarse' ? 'ISO Coarse' : 'ISO Fine';
      label = `${spec.designation} × ${safePitch}`;
      notes = spec.notes;
    }
  }

  const fundamentalTriangleH = (Math.sqrt(3) / 2) * pitchMm;
  const threadDepthMm = isPipeThread ? 0.8 * pitchMm : 0.61343 * pitchMm;
  const pitchOffsetMm = isPipeThread ? 0.8 * pitchMm : 0.64952 * pitchMm;

  const nominalPitchDiaMm = Math.max(1.5, nominalMajorMm - pitchOffsetMm);
  const nominalMinorMm = Math.max(1.0, nominalMajorMm - 2 * threadDepthMm);

  const effectiveMajorMm = Math.max(2.0, nominalMajorMm + clearance.threadOdOffsetMm);
  const effectiveMinorMm = Math.max(1.0, effectiveMajorMm - 2 * threadDepthMm);

  const taperHalfAngleDeg = tapered ? (Math.atan(1 / 32) * 180) / Math.PI : 0;
  const lengthMm = Math.max(4, params.threadLengthMm);
  const leadChamferMm = params.threadLeadChamfer ? Math.min(threadDepthMm * 1.15, Math.max(0.6, pitchMm * 0.65)) : 0;
  const reliefWidthMm = params.threadReliefGroove ? Math.min(2.6, Math.max(1.2, pitchMm * 1.25)) : 0;

  return {
    label,
    seriesLabel,
    nominalMajorMm,
    effectiveMajorMm,
    nominalPitchDiaMm,
    nominalMinorMm,
    effectiveMinorMm,
    threadDepthMm,
    fundamentalTriangleH,
    pitchMm,
    tpi,
    tapered,
    taperHalfAngleDeg,
    lengthMm,
    leadChamferMm,
    reliefWidthMm,
    nominalDiffersFromOd,
    notes
  };
}

export function computeBarbGeometry(params) {
  const clearance = resolveClearancePreset(params.clearancePreset, params.customToleranceOffsetMm);

  let label = 'Custom Barb';
  let nominalIdMm = params.customBarbIdMm;

  if (params.barbPresetId !== 'CUSTOM') {
    const spec = HOSE_BARB_SIZES.find((b) => b.id === params.barbPresetId);
    if (spec) {
      nominalIdMm = spec.nominalIdMm;
      label = spec.label;
    }
  } else {
    label = params.barbSystem === 'inch'
      ? `Custom ${mmToIn(nominalIdMm).toFixed(3)}" ID`
      : `Custom ${nominalIdMm.toFixed(1)} mm ID`;
  }

  nominalIdMm = Math.max(2.0, nominalIdMm);
  const effectiveOversizeMm = Math.max(0.15, params.barbOversizeMm + clearance.barbOversizeAdjustMm);
  const crestOdMm = nominalIdMm + effectiveOversizeMm;

  const autoRootMm = Math.max(2.0, nominalIdMm - Math.max(0.45, effectiveOversizeMm * 0.55));
  const rootOdMm = params.barbRootOverrideMm !== null
    ? Math.max(2.0, Math.min(crestOdMm - 0.3, params.barbRootOverrideMm))
    : autoRootMm;

  const ribCount = Math.max(2, Math.min(8, Math.round(params.barbRibCount)));
  const sectionLengthMm = Math.max(6, params.barbSectionLengthMm);
  const neckLengthMm = Math.max(1.5, params.barbNeckLengthMm);
  const rampAngleDeg = Math.max(8, Math.min(35, params.barbRampAngleDeg));

  const noseTipLengthMm = params.barbNoseTaper ? Math.min(3.8, Math.max(1.8, sectionLengthMm * 0.17)) : 0.8;
  const noseStartOdMm = params.barbNoseTaper
    ? Math.max(rootOdMm * 0.94, nominalIdMm * 0.88)
    : rootOdMm;

  const ribbedSpanMm = Math.max(4, sectionLengthMm - noseTipLengthMm);
  const ribPitchMm = ribbedSpanMm / ribCount;

  return {
    label,
    nominalIdMm,
    crestOdMm,
    rootOdMm,
    ribHeightMm: (crestOdMm - rootOdMm) / 2,
    ribCount,
    ribPitchMm,
    rampAngleDeg,
    sectionLengthMm,
    neckLengthMm,
    noseTipLengthMm,
    noseStartOdMm
  };
}

export function computeHexAndBore(params, thread, barb) {
  const clearance = resolveClearancePreset(params.clearancePreset, params.customToleranceOffsetMm);

  const maxBodyOdMm = Math.max(thread.nominalMajorMm, barb.crestOdMm);
  const targetMinAfMm = maxBodyOdMm + 2.8;

  let autoAfMm = targetMinAfMm;
  if (params.threadSystem === 'inch') {
    const targetIn = mmToIn(targetMinAfMm);
    const foundIn = STANDARD_HEX_WRENCH_IN.find((sz) => sz >= targetIn) ?? Math.ceil(targetIn * 8) / 8;
    autoAfMm = inToMm(foundIn);
  } else {
    autoAfMm = STANDARD_HEX_WRENCH_MM.find((sz) => sz >= targetMinAfMm) ?? Math.ceil(targetMinAfMm);
  }

  const isAutoSized = params.hexWidthOverrideMm === null;
  const acrossFlatsMm = Math.max(
    maxBodyOdMm + 1.4,
    (isAutoSized ? autoAfMm : (params.hexWidthOverrideMm ?? autoAfMm)) + clearance.hexAfOffsetMm
  );
  const circumRadiusMm = acrossFlatsMm / Math.sqrt(3);
  const acrossCornersMm = circumRadiusMm * 2;
  const hexLengthMm = Math.max(3.5, params.hexLengthMm);
  const hexChamferMm = Math.min(hexLengthMm * 0.35, Math.max(0.2, params.hexChamferMm));

  const minWallGuard = Math.max(0.5, params.minWallThicknessMm || BARB_MIN_WALL_FALLBACK_MM);
  const limitingOuterOdMm = Math.min(thread.effectiveMinorMm, barb.rootOdMm);
  const maxSafeDiameterMm = Math.max(1.0, limitingOuterOdMm - 2 * minWallGuard);

  const idealAutoBoreMm = Math.min(maxSafeDiameterMm, Math.max(1.2, barb.rootOdMm * 0.74));
  const isBoreAuto = params.boreOverrideMm === null;
  const requestedBoreMm = isBoreAuto ? idealAutoBoreMm : Math.max(0.8, params.boreOverrideMm ?? idealAutoBoreMm);

  let effectiveBoreMm = requestedBoreMm + clearance.boreOffsetMm;
  let wasClamped = false;
  let wallWarning = null;

  const physicalLimitMm = Math.max(1.0, limitingOuterOdMm - 0.8);
  if (isBoreAuto) {
    effectiveBoreMm = Math.min(effectiveBoreMm, physicalLimitMm);
  } else if (effectiveBoreMm > maxSafeDiameterMm) {
    if (effectiveBoreMm >= physicalLimitMm) {
      effectiveBoreMm = Math.max(0.8, physicalLimitMm);
      wasClamped = true;
    }
    const actualMinWall = (limitingOuterOdMm - effectiveBoreMm) / 2;
    wallWarning = `Thin wall warning: ${actualMinWall.toFixed(2)} mm wall is below ${minWallGuard.toFixed(2)} mm minimum guard.`;
  }

  const minWallAtThreadMm = (thread.effectiveMinorMm - effectiveBoreMm) / 2;
  const minWallAtBarbMm = (barb.rootOdMm - effectiveBoreMm) / 2;
  const limitingWallMm = Math.min(minWallAtThreadMm, minWallAtBarbMm);

  return {
    hex: {
      acrossFlatsMm,
      acrossCornersMm,
      circumRadiusMm,
      lengthMm: hexLengthMm,
      chamferMm: hexChamferMm,
      isAutoSized
    },
    bore: {
      nominalDiameterMm: requestedBoreMm,
      effectiveDiameterMm: effectiveBoreMm,
      maxSafeDiameterMm,
      isAutoSized: isBoreAuto,
      wasClamped,
      minWallAtThreadMm,
      minWallAtBarbMm,
      limitingWallMm,
      wallWarning
    }
  };
}

export function computeFittingDimensions(params) {
  const thread = computeThreadGeometry(params);
  const barb = computeBarbGeometry(params);
  const { hex, bore } = computeHexAndBore(params, thread, barb);

  const totalLengthMm =
    barb.sectionLengthMm +
    barb.neckLengthMm +
    hex.lengthMm +
    thread.reliefWidthMm +
    thread.lengthMm;

  const edgeFinish = params.edgeFinish ?? DEFAULT_EDGE_FINISH_PARAMS;
  const safeFinishSizeMm = clampEdgeFinishSize(edgeFinish.sizeMm, Math.min(hex.acrossFlatsMm * 0.25, 2.5));
  const safeFinishSegments = clampEdgeFinishSegments(edgeFinish.segments);
  const resolvedEdgeFinish = {
    ...edgeFinish,
    sizeMm: safeFinishSizeMm,
    segments: safeFinishSegments
  };

  if (anyEdgeMatches(edgeFinish, 'hex', ['hex_barb_face', 'hex_thread_face'])) {
    hex.chamferMm = safeFinishSizeMm;
  }

  const barbTipX = -totalLengthMm / 2;
  const barbEndX = barbTipX + barb.sectionLengthMm;
  const neckEndX = barbEndX + barb.neckLengthMm;
  const hexStartX = neckEndX;
  const hexEndX = hexStartX + hex.lengthMm;
  const threadReliefEndX = hexEndX + thread.reliefWidthMm;
  const threadEndX = threadReliefEndX + thread.lengthMm;

  const partTitle = `${thread.label} to ${barb.label} Hose Adapter`;

  return {
    partTitle,
    thread,
    barb,
    hex,
    bore,
    edgeFinish: resolvedEdgeFinish,
    axialLayout: {
      totalLengthMm,
      barbTipX,
      barbEndX,
      neckEndX,
      hexStartX,
      hexEndX,
      threadReliefEndX,
      threadEndX
    }
  };
}
