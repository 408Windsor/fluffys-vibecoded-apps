export const FITTING_BEND_ANGLES = [0, 30, 45, 60, 90, 120, 150, 180];

export const DEFAULT_CUSTOM_TOLERANCE_MM = 0.22;

export const MM_PER_INCH = 25.4;

function clampTolerance(val, min, max, fallback) {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

export function deriveCustomToleranceOffsets(toleranceMm) {
  const t = clampTolerance(toleranceMm, -1.0, 1.5, DEFAULT_CUSTOM_TOLERANCE_MM);
  return {
    threadOdOffsetMm: -t,
    hexAfOffsetMm: -0.55 * t,
    boreOffsetMm: 0.66 * t,
    barbOversizeAdjustMm: -0.28 * t
  };
}

/**
 * Standard Inch Thread Dictionary (UNC, UNF, NPT, NPS)
 * Reference dimensions per ASME B1.1 (UN) and ASME B1.20.1 (NPT/NPS).
 */
export const INCH_THREADS = [
  // 1/8"
  {
    id: '1_8_NPT',
    nominalLabel: '1/8"',
    series: 'NPT',
    actualMajorDiaIn: 0.405,
    actualMajorDiaMm: 10.287,
    defaultTpi: 27,
    commonTpis: [27],
    tapered: true,
    nominalDiffersFromOd: true,
    notes: 'Nominal 1/8" pipe; actual OD is 0.405" (10.29 mm), 1:16 taper.'
  },
  {
    id: '1_8_NPS',
    nominalLabel: '1/8"',
    series: 'NPS',
    actualMajorDiaIn: 0.405,
    actualMajorDiaMm: 10.287,
    defaultTpi: 27,
    commonTpis: [27],
    tapered: false,
    nominalDiffersFromOd: true,
    notes: 'Straight pipe thread; actual OD is 0.405" (10.29 mm).'
  },
  // 1/4"
  {
    id: '1_4_UNC',
    nominalLabel: '1/4"',
    series: 'UNC',
    actualMajorDiaIn: 0.250,
    actualMajorDiaMm: 6.350,
    defaultTpi: 20,
    commonTpis: [20, 28, 32],
    tapered: false,
    nominalDiffersFromOd: false,
    notes: 'Unified National Coarse machine thread (0.250" major OD).'
  },
  {
    id: '1_4_UNF',
    nominalLabel: '1/4"',
    series: 'UNF',
    actualMajorDiaIn: 0.250,
    actualMajorDiaMm: 6.350,
    defaultTpi: 28,
    commonTpis: [28, 20, 32],
    tapered: false,
    nominalDiffersFromOd: false,
    notes: 'Unified National Fine machine thread (0.250" major OD).'
  },
  {
    id: '1_4_NPT',
    nominalLabel: '1/4"',
    series: 'NPT',
    actualMajorDiaIn: 0.540,
    actualMajorDiaMm: 13.716,
    defaultTpi: 18,
    commonTpis: [18],
    tapered: true,
    nominalDiffersFromOd: true,
    notes: 'Nominal 1/4" pipe; actual OD is 0.540" (13.72 mm), 1:16 taper.'
  },
  {
    id: '1_4_NPS',
    nominalLabel: '1/4"',
    series: 'NPS',
    actualMajorDiaIn: 0.540,
    actualMajorDiaMm: 13.716,
    defaultTpi: 18,
    commonTpis: [18],
    tapered: false,
    nominalDiffersFromOd: true,
    notes: 'Straight pipe thread; actual OD is 0.540" (13.72 mm).'
  },
  // 3/8"
  {
    id: '3_8_UNC',
    nominalLabel: '3/8"',
    series: 'UNC',
    actualMajorDiaIn: 0.375,
    actualMajorDiaMm: 9.525,
    defaultTpi: 16,
    commonTpis: [16, 24, 32],
    tapered: false,
    nominalDiffersFromOd: false,
    notes: 'Unified National Coarse machine thread (0.375" major OD).'
  },
  {
    id: '3_8_UNF',
    nominalLabel: '3/8"',
    series: 'UNF',
    actualMajorDiaIn: 0.375,
    actualMajorDiaMm: 9.525,
    defaultTpi: 24,
    commonTpis: [24, 16, 32],
    tapered: false,
    nominalDiffersFromOd: false,
    notes: 'Unified National Fine machine thread (0.375" major OD).'
  },
  {
    id: '3_8_NPT',
    nominalLabel: '3/8"',
    series: 'NPT',
    actualMajorDiaIn: 0.675,
    actualMajorDiaMm: 17.145,
    defaultTpi: 18,
    commonTpis: [18],
    tapered: true,
    nominalDiffersFromOd: true,
    notes: 'Nominal 3/8" pipe; actual OD is 0.675" (17.15 mm), 1:16 taper.'
  },
  {
    id: '3_8_NPS',
    nominalLabel: '3/8"',
    series: 'NPS',
    actualMajorDiaIn: 0.675,
    actualMajorDiaMm: 17.145,
    defaultTpi: 18,
    commonTpis: [18],
    tapered: false,
    nominalDiffersFromOd: true,
    notes: 'Straight pipe thread; actual OD is 0.675" (17.15 mm).'
  },
  // 1/2"
  {
    id: '1_2_UNC',
    nominalLabel: '1/2"',
    series: 'UNC',
    actualMajorDiaIn: 0.500,
    actualMajorDiaMm: 12.700,
    defaultTpi: 13,
    commonTpis: [13, 20, 28],
    tapered: false,
    nominalDiffersFromOd: false,
    notes: 'Unified National Coarse machine thread (0.500" major OD).'
  },
  {
    id: '1_2_UNF',
    nominalLabel: '1/2"',
    series: 'UNF',
    actualMajorDiaIn: 0.500,
    actualMajorDiaMm: 12.700,
    defaultTpi: 20,
    commonTpis: [20, 13, 28],
    tapered: false,
    nominalDiffersFromOd: false,
    notes: 'Unified National Fine machine thread (0.500" major OD).'
  },
  {
    id: '1_2_NPT',
    nominalLabel: '1/2"',
    series: 'NPT',
    actualMajorDiaIn: 0.840,
    actualMajorDiaMm: 21.336,
    defaultTpi: 14,
    commonTpis: [14],
    tapered: true,
    nominalDiffersFromOd: true,
    notes: 'Nominal 1/2" pipe; actual OD is 0.840" (21.34 mm), 1:16 taper.'
  },
  {
    id: '1_2_NPS',
    nominalLabel: '1/2"',
    series: 'NPS',
    actualMajorDiaIn: 0.840,
    actualMajorDiaMm: 21.336,
    defaultTpi: 14,
    commonTpis: [14],
    tapered: false,
    nominalDiffersFromOd: true,
    notes: 'Straight pipe thread; actual OD is 0.840" (21.34 mm).'
  },
  // 5/8"
  {
    id: '5_8_UNC',
    nominalLabel: '5/8"',
    series: 'UNC',
    actualMajorDiaIn: 0.625,
    actualMajorDiaMm: 15.875,
    defaultTpi: 11,
    commonTpis: [11, 18, 24],
    tapered: false,
    nominalDiffersFromOd: false,
    notes: 'Unified National Coarse machine thread (0.625" major OD).'
  },
  {
    id: '5_8_UNF',
    nominalLabel: '5/8"',
    series: 'UNF',
    actualMajorDiaIn: 0.625,
    actualMajorDiaMm: 15.875,
    defaultTpi: 18,
    commonTpis: [18, 11, 24],
    tapered: false,
    nominalDiffersFromOd: false,
    notes: 'SAE/UNF 5/8"-18 thread (0.625" major OD). Note: 5/8" is not a standard NPT size.'
  },
  // 3/4"
  {
    id: '3_4_UNC',
    nominalLabel: '3/4"',
    series: 'UNC',
    actualMajorDiaIn: 0.750,
    actualMajorDiaMm: 19.050,
    defaultTpi: 10,
    commonTpis: [10, 16, 20],
    tapered: false,
    nominalDiffersFromOd: false,
    notes: 'Unified National Coarse machine thread (0.750" major OD).'
  },
  {
    id: '3_4_UNF',
    nominalLabel: '3/4"',
    series: 'UNF',
    actualMajorDiaIn: 0.750,
    actualMajorDiaMm: 19.050,
    defaultTpi: 16,
    commonTpis: [16, 10, 20],
    tapered: false,
    nominalDiffersFromOd: false,
    notes: 'Unified National Fine machine thread (0.750" major OD).'
  },
  {
    id: '3_4_NPT',
    nominalLabel: '3/4"',
    series: 'NPT',
    actualMajorDiaIn: 1.050,
    actualMajorDiaMm: 26.670,
    defaultTpi: 14,
    commonTpis: [14],
    tapered: true,
    nominalDiffersFromOd: true,
    notes: 'Nominal 3/4" pipe (also matches GHT pitch family at 11.5); actual OD 1.050" (26.67 mm).'
  },
  {
    id: '3_4_NPS',
    nominalLabel: '3/4"',
    series: 'NPS',
    actualMajorDiaIn: 1.050,
    actualMajorDiaMm: 26.670,
    defaultTpi: 14,
    commonTpis: [14],
    tapered: false,
    nominalDiffersFromOd: true,
    notes: 'Straight pipe thread; actual OD is 1.050" (26.67 mm).'
  },
  // 1"
  {
    id: '1_UNC',
    nominalLabel: '1"',
    series: 'UNC',
    actualMajorDiaIn: 1.000,
    actualMajorDiaMm: 25.400,
    defaultTpi: 8,
    commonTpis: [8, 12, 14, 20],
    tapered: false,
    nominalDiffersFromOd: false,
    notes: 'Unified National Coarse machine thread (1.000" major OD).'
  },
  {
    id: '1_UNF',
    nominalLabel: '1"',
    series: 'UNF',
    actualMajorDiaIn: 1.000,
    actualMajorDiaMm: 25.400,
    defaultTpi: 12,
    commonTpis: [12, 8, 14, 20],
    tapered: false,
    nominalDiffersFromOd: false,
    notes: 'Unified National Fine machine thread (1.000" major OD; 1"-14 UNS also common).'
  },
  {
    id: '1_NPT',
    nominalLabel: '1"',
    series: 'NPT',
    actualMajorDiaIn: 1.315,
    actualMajorDiaMm: 33.401,
    defaultTpi: 11.5,
    commonTpis: [11.5],
    tapered: true,
    nominalDiffersFromOd: true,
    notes: 'Nominal 1" pipe; actual OD is 1.315" (33.40 mm), 1:16 taper.'
  },
  {
    id: '1_NPS',
    nominalLabel: '1"',
    series: 'NPS',
    actualMajorDiaIn: 1.315,
    actualMajorDiaMm: 33.401,
    defaultTpi: 11.5,
    commonTpis: [11.5],
    tapered: false,
    nominalDiffersFromOd: true,
    notes: 'Straight pipe thread; actual OD is 1.315" (33.40 mm).'
  }
];

export const COMMON_INCH_TPIS = [32, 28, 27, 24, 20, 18, 16, 14, 13, 12, 11.5, 11, 10, 9, 8];

/**
 * Standard ISO Metric Thread Dictionary (M6 – M24, Coarse & Fine)
 */
export const METRIC_THREADS = [
  { id: 'M6', designation: 'M6', majorDiaMm: 6.0, coarsePitchMm: 1.0, finePitchesMm: [0.75, 0.5], notes: 'ISO metric M6' },
  { id: 'M8', designation: 'M8', majorDiaMm: 8.0, coarsePitchMm: 1.25, finePitchesMm: [1.0, 0.75], notes: 'ISO metric M8' },
  { id: 'M10', designation: 'M10', majorDiaMm: 10.0, coarsePitchMm: 1.5, finePitchesMm: [1.25, 1.0, 0.75], notes: 'ISO metric M10' },
  { id: 'M12', designation: 'M12', majorDiaMm: 12.0, coarsePitchMm: 1.75, finePitchesMm: [1.5, 1.25, 1.0], notes: 'ISO metric M12' },
  { id: 'M14', designation: 'M14', majorDiaMm: 14.0, coarsePitchMm: 2.0, finePitchesMm: [1.5, 1.25, 1.0], notes: 'ISO metric M14' },
  { id: 'M16', designation: 'M16', majorDiaMm: 16.0, coarsePitchMm: 2.0, finePitchesMm: [1.5, 1.0], notes: 'ISO metric M16' },
  { id: 'M18', designation: 'M18', majorDiaMm: 18.0, coarsePitchMm: 2.5, finePitchesMm: [1.5, 2.0, 1.0], notes: 'ISO metric M18' },
  { id: 'M20', designation: 'M20', majorDiaMm: 20.0, coarsePitchMm: 2.5, finePitchesMm: [1.5, 2.0, 1.0], notes: 'ISO metric M20' },
  { id: 'M22', designation: 'M22', majorDiaMm: 22.0, coarsePitchMm: 2.5, finePitchesMm: [1.5, 2.0, 1.0], notes: 'ISO metric M22' },
  { id: 'M24', designation: 'M24', majorDiaMm: 24.0, coarsePitchMm: 3.0, finePitchesMm: [2.0, 1.5, 1.0], notes: 'ISO metric M24' }
];

export const COMMON_METRIC_PITCHES_MM = [0.5, 0.75, 1.0, 1.25, 1.5, 1.75, 2.0, 2.5, 3.0];

/**
 * Standard Hose Barb Sizes (Inch & Metric nominal Hose Inner Diameter)
 */
export const HOSE_BARB_SIZES = [
  { id: 'barb_in_1_8', system: 'inch', label: '1/8" ID', nominalIdMm: 3.175, nominalIdIn: 0.125, recommendedOversizeMm: 0.45, recommendedRibCount: 3, recommendedBarbLengthMm: 11.0, recommendedNeckLengthMm: 3.0 },
  { id: 'barb_in_3_16', system: 'inch', label: '3/16" ID', nominalIdMm: 4.763, nominalIdIn: 0.1875, recommendedOversizeMm: 0.55, recommendedRibCount: 4, recommendedBarbLengthMm: 14.0, recommendedNeckLengthMm: 3.5 },
  { id: 'barb_in_1_4', system: 'inch', label: '1/4" ID', nominalIdMm: 6.350, nominalIdIn: 0.250, recommendedOversizeMm: 0.65, recommendedRibCount: 4, recommendedBarbLengthMm: 17.0, recommendedNeckLengthMm: 4.0 },
  { id: 'barb_in_5_16', system: 'inch', label: '5/16" ID', nominalIdMm: 7.938, nominalIdIn: 0.3125, recommendedOversizeMm: 0.75, recommendedRibCount: 4, recommendedBarbLengthMm: 19.0, recommendedNeckLengthMm: 4.2 },
  { id: 'barb_in_3_8', system: 'inch', label: '3/8" ID', nominalIdMm: 9.525, nominalIdIn: 0.375, recommendedOversizeMm: 0.85, recommendedRibCount: 4, recommendedBarbLengthMm: 21.0, recommendedNeckLengthMm: 4.5 },
  { id: 'barb_in_1_2', system: 'inch', label: '1/2" ID', nominalIdMm: 12.700, nominalIdIn: 0.500, recommendedOversizeMm: 1.00, recommendedRibCount: 4, recommendedBarbLengthMm: 24.0, recommendedNeckLengthMm: 5.0 },
  { id: 'barb_in_5_8', system: 'inch', label: '5/8" ID', nominalIdMm: 15.875, nominalIdIn: 0.625, recommendedOversizeMm: 1.15, recommendedRibCount: 5, recommendedBarbLengthMm: 27.0, recommendedNeckLengthMm: 5.5 },
  { id: 'barb_in_3_4', system: 'inch', label: '3/4" ID', nominalIdMm: 19.050, nominalIdIn: 0.750, recommendedOversizeMm: 1.25, recommendedRibCount: 5, recommendedBarbLengthMm: 30.0, recommendedNeckLengthMm: 6.0 },
  { id: 'barb_mm_4', system: 'metric', label: '4 mm ID', nominalIdMm: 4.0, nominalIdIn: 4.0 / MM_PER_INCH, recommendedOversizeMm: 0.50, recommendedRibCount: 3, recommendedBarbLengthMm: 12.5, recommendedNeckLengthMm: 3.2 },
  { id: 'barb_mm_6', system: 'metric', label: '6 mm ID', nominalIdMm: 6.0, nominalIdIn: 6.0 / MM_PER_INCH, recommendedOversizeMm: 0.60, recommendedRibCount: 4, recommendedBarbLengthMm: 16.5, recommendedNeckLengthMm: 4.0 },
  { id: 'barb_mm_8', system: 'metric', label: '8 mm ID', nominalIdMm: 8.0, nominalIdIn: 8.0 / MM_PER_INCH, recommendedOversizeMm: 0.75, recommendedRibCount: 4, recommendedBarbLengthMm: 19.0, recommendedNeckLengthMm: 4.2 },
  { id: 'barb_mm_10', system: 'metric', label: '10 mm ID', nominalIdMm: 10.0, nominalIdIn: 10.0 / MM_PER_INCH, recommendedOversizeMm: 0.85, recommendedRibCount: 4, recommendedBarbLengthMm: 21.5, recommendedNeckLengthMm: 4.5 },
  { id: 'barb_mm_12', system: 'metric', label: '12 mm ID', nominalIdMm: 12.0, nominalIdIn: 12.0 / MM_PER_INCH, recommendedOversizeMm: 0.95, recommendedRibCount: 4, recommendedBarbLengthMm: 23.5, recommendedNeckLengthMm: 5.0 },
  { id: 'barb_mm_16', system: 'metric', label: '16 mm ID', nominalIdMm: 16.0, nominalIdIn: 16.0 / MM_PER_INCH, recommendedOversizeMm: 1.15, recommendedRibCount: 5, recommendedBarbLengthMm: 27.0, recommendedNeckLengthMm: 5.5 },
  { id: 'barb_mm_19', system: 'metric', label: '19 mm ID', nominalIdMm: 19.0, nominalIdIn: 19.0 / MM_PER_INCH, recommendedOversizeMm: 1.25, recommendedRibCount: 5, recommendedBarbLengthMm: 30.0, recommendedNeckLengthMm: 6.0 }
];

export const STANDARD_HEX_WRENCH_MM = [
  10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 24, 27, 30, 32, 34, 36, 41, 46
];

export const STANDARD_HEX_WRENCH_IN = [
  0.375, 0.4375, 0.500, 0.5625, 0.625, 0.6875, 0.750, 0.8125, 0.875, 0.9375, 1.000, 1.0625, 1.125, 1.250, 1.375, 1.500, 1.625
];

export const CLEARANCE_PRESETS = {
  machined_brass: {
    id: 'machined_brass',
    label: 'Machined Brass / Metal',
    shortLabel: 'Machined',
    threadOdOffsetMm: -0.04,
    boreOffsetMm: 0.0,
    barbOversizeAdjustMm: 0.0,
    hexAfOffsetMm: 0.0,
    description: 'Class 2A / 6g external thread allowance (-0.04 mm OD) for CNC turning or lathe cutting.'
  },
  fdm_print: {
    id: 'fdm_print',
    label: 'FDM 3D Print (+0.22 mm)',
    shortLabel: 'FDM Print',
    threadOdOffsetMm: -0.22,
    boreOffsetMm: 0.15,
    barbOversizeAdjustMm: -0.06,
    hexAfOffsetMm: -0.12,
    description: 'Compensates for FDM horizontal expansion (+0.22 mm) so external threads spin cleanly into metal nuts.'
  },
  sla_print: {
    id: 'sla_print',
    label: 'SLA / Resin Print (+0.08 mm)',
    shortLabel: 'SLA Resin',
    threadOdOffsetMm: -0.08,
    boreOffsetMm: 0.05,
    barbOversizeAdjustMm: 0.0,
    hexAfOffsetMm: 0.0,
    description: 'Light resin cure compensation for high-resolution SLA/DLP functional prototypes.'
  },
  nominal_cad: {
    id: 'nominal_cad',
    label: 'Zero Nominal CAD',
    shortLabel: 'Nominal',
    threadOdOffsetMm: 0.0,
    boreOffsetMm: 0.0,
    barbOversizeAdjustMm: 0.0,
    hexAfOffsetMm: 0.0,
    description: 'Exact theoretical ISO / ASME basic major and pitch dimensions with zero clearance offset.'
  },
  custom: {
    id: 'custom',
    label: 'Custom Tolerance',
    shortLabel: 'Custom',
    ...deriveCustomToleranceOffsets(DEFAULT_CUSTOM_TOLERANCE_MM),
    description: 'Single custom tolerance value proportionally adjusting thread fit, hex flats, bore ID, and barb grip.'
  }
};

export function resolveClearancePreset(presetId, customOffsetMm) {
  if (presetId !== 'custom') {
    return CLEARANCE_PRESETS[presetId] ?? CLEARANCE_PRESETS.machined_brass;
  }
  const base = CLEARANCE_PRESETS.custom;
  const derived = deriveCustomToleranceOffsets(customOffsetMm ?? DEFAULT_CUSTOM_TOLERANCE_MM);
  return {
    ...base,
    ...derived
  };
}

/**
 * Standard SAE AS5202 / JIC 37-Degree AN Flare Sizing Dictionary (-3 AN through -16 AN)
 */
export const AN_FLARE_SIZES = [
  {
    id: 'AN_3',
    dashLabel: '-3 AN',
    tubeOdLabel: '3/16"',
    threadLabel: '3/8"-24 UNF',
    majorDiaIn: 0.375,
    majorDiaMm: 9.525,
    tpi: 24,
    hexAcrossFlatsIn: 0.5,
    hexAcrossFlatsMm: 12.7,
    recommendedThreadDepthMm: 11.1,
    notes: 'Brake lines & clutch hydraulics (3/16" tube, 37° JIC cone).'
  },
  {
    id: 'AN_4',
    dashLabel: '-4 AN',
    tubeOdLabel: '1/4"',
    threadLabel: '7/16"-20 UNF',
    majorDiaIn: 0.4375,
    majorDiaMm: 11.113,
    tpi: 20,
    hexAcrossFlatsIn: 0.5625,
    hexAcrossFlatsMm: 14.288,
    recommendedThreadDepthMm: 12.2,
    notes: 'Turbo oil feed, nitrous, and gauge pressure lines (1/4" tube).'
  },
  {
    id: 'AN_6',
    dashLabel: '-6 AN',
    tubeOdLabel: '3/8"',
    threadLabel: '9/16"-18 UNF',
    majorDiaIn: 0.5625,
    majorDiaMm: 14.288,
    tpi: 18,
    hexAcrossFlatsIn: 0.6875,
    hexAcrossFlatsMm: 17.463,
    recommendedThreadDepthMm: 14.0,
    notes: 'Most common EFI fuel supply/return & transmission cooler size (3/8" tube).'
  },
  {
    id: 'AN_8',
    dashLabel: '-8 AN',
    tubeOdLabel: '1/2"',
    threadLabel: '3/4"-16 UNF',
    majorDiaIn: 0.75,
    majorDiaMm: 19.05,
    tpi: 16,
    hexAcrossFlatsIn: 0.875,
    hexAcrossFlatsMm: 22.225,
    recommendedThreadDepthMm: 16.3,
    notes: 'High-flow fuel systems & oil coolers (1/2" tube).'
  },
  {
    id: 'AN_10',
    dashLabel: '-10 AN',
    tubeOdLabel: '5/8"',
    threadLabel: '7/8"-14 UNF',
    majorDiaIn: 0.875,
    majorDiaMm: 22.225,
    tpi: 14,
    hexAcrossFlatsIn: 1.0,
    hexAcrossFlatsMm: 25.4,
    recommendedThreadDepthMm: 18.5,
    notes: 'Dry-sump oil scavenge, remote oil filter, & catch cans (5/8" tube).'
  },
  {
    id: 'AN_12',
    dashLabel: '-12 AN',
    tubeOdLabel: '3/4"',
    threadLabel: '1-1/16"-12 UN',
    majorDiaIn: 1.0625,
    majorDiaMm: 26.988,
    tpi: 12,
    hexAcrossFlatsIn: 1.25,
    hexAcrossFlatsMm: 31.75,
    recommendedThreadDepthMm: 21.3,
    notes: 'Dry-sump tank feed & large fluid transfer lines (3/4" tube).'
  },
  {
    id: 'AN_16',
    dashLabel: '-16 AN',
    tubeOdLabel: '1"',
    threadLabel: '1-5/16"-12 UN',
    majorDiaIn: 1.3125,
    majorDiaMm: 33.338,
    tpi: 12,
    hexAcrossFlatsIn: 1.5,
    hexAcrossFlatsMm: 38.1,
    recommendedThreadDepthMm: 22.9,
    notes: 'Coolant hoses & high-volume pump inlets (1" tube).'
  }
];

/**
 * Standard SAE J512 45-Degree Inverted Flare Thread Sizing Dictionary
 */
export const INVERTED_FLARE_SIZES = [
  {
    id: 'INV_3_8_24',
    tubeOdLabel: '3/16"',
    threadLabel: '3/8"-24 UNF',
    majorDiaIn: 0.375,
    majorDiaMm: 9.525,
    tpi: 24,
    recommendedEngagementIn: 0.34,
    recommendedEngagementMm: 8.64,
    recommendedHexAfIn: 0.5,
    recommendedHexAfMm: 12.7,
    notes: 'SAE J512 3/16" tube inverted flare (master cylinder & brake lines).'
  },
  {
    id: 'INV_7_16_24',
    tubeOdLabel: '1/4"',
    threadLabel: '7/16"-24 UNS',
    majorDiaIn: 0.4375,
    majorDiaMm: 11.113,
    tpi: 24,
    recommendedEngagementIn: 0.36,
    recommendedEngagementMm: 9.14,
    recommendedHexAfIn: 0.5625,
    recommendedHexAfMm: 14.288,
    notes: 'SAE J512 1/4" tube inverted flare (brake & fuel return ports).'
  },
  {
    id: 'INV_1_2_20',
    tubeOdLabel: '5/16"',
    threadLabel: '1/2"-20 UNF',
    majorDiaIn: 0.5,
    majorDiaMm: 12.7,
    tpi: 20,
    recommendedEngagementIn: 0.38,
    recommendedEngagementMm: 9.65,
    recommendedHexAfIn: 0.625,
    recommendedHexAfMm: 15.875,
    notes: 'SAE J512 5/16" tube inverted flare (transmission cooler & fuel ports).'
  },
  {
    id: 'INV_5_8_18',
    tubeOdLabel: '3/8"',
    threadLabel: '5/8"-18 UNF',
    majorDiaIn: 0.625,
    majorDiaMm: 15.875,
    tpi: 18,
    recommendedEngagementIn: 0.4,
    recommendedEngagementMm: 10.16,
    recommendedHexAfIn: 0.75,
    recommendedHexAfMm: 19.05,
    notes: 'SAE J512 3/8" tube inverted flare (classic 5/8"-18 steering, fuel & cooler ports).'
  },
  {
    id: 'INV_11_16_18',
    tubeOdLabel: '7/16"',
    threadLabel: '11/16"-18 UNS',
    majorDiaIn: 0.6875,
    majorDiaMm: 17.463,
    tpi: 18,
    recommendedEngagementIn: 0.42,
    recommendedEngagementMm: 10.67,
    recommendedHexAfIn: 0.8125,
    recommendedHexAfMm: 20.638,
    notes: 'SAE J512 7/16" tube / Saginaw power steering pressure port (11/16"-18).'
  },
  {
    id: 'INV_3_4_18',
    tubeOdLabel: '1/2"',
    threadLabel: '3/4"-18 UNS',
    majorDiaIn: 0.75,
    majorDiaMm: 19.05,
    tpi: 18,
    recommendedEngagementIn: 0.45,
    recommendedEngagementMm: 11.43,
    recommendedHexAfIn: 0.875,
    recommendedHexAfMm: 22.225,
    notes: 'SAE J512 1/2" tube inverted flare high-flow port.'
  },
  {
    id: 'INV_7_8_18',
    tubeOdLabel: '5/8"',
    threadLabel: '7/8"-18 UNS',
    majorDiaIn: 0.875,
    majorDiaMm: 22.225,
    tpi: 18,
    recommendedEngagementIn: 0.5,
    recommendedEngagementMm: 12.7,
    recommendedHexAfIn: 1.0,
    recommendedHexAfMm: 25.4,
    notes: 'SAE J512 5/8" tube inverted flare large carburetor / pump port.'
  }
];
