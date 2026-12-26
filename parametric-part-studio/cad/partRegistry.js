import {
  DEFAULT_FITTING_PARAMS,
  computeFittingDimensions,
  formatDim
} from './fittingMath.js';
import { buildFittingGroup } from './fittingGeometry3D.js';
import {
  DEFAULT_AN_CAP_PARAMS,
  computeAnCapDimensions
} from './anCapMath.js';
import { buildAnCapGroup } from './anCapGeometry3D.js';
import {
  DEFAULT_INVERTED_FLARE_AN_PARAMS,
  computeInvertedFlareAnDimensions
} from './invertedFlareAnMath.js';
import { buildInvertedFlareAnGroup } from './invertedFlareAnGeometry3D.js';
import {
  DEFAULT_AN_SWIVEL_PARAMS,
  buildAnSwivelHoseEndGroup,
  computeAnSwivelDimensions
} from './anSwivelHoseEnd.js';
import {
  DEFAULT_AN_CROSS_PARAMS,
  DEFAULT_AN_TEE_PARAMS,
  buildAnCrossGroup,
  buildAnTeeGroup,
  computeAnCrossDimensions,
  computeAnTeeDimensions
} from './anTeeCross.js';
import {
  DEFAULT_AN_DIST_BLOCK_PARAMS,
  buildAnDistBlockGroup,
  computeAnDistBlockDimensions
} from './anDistributionBlock.js';

export const THREAD_BARB_GENERATOR = {
  id: 'thread_barb_adapter',
  name: 'Thread-to-Hose-Barb Adapter',
  shortName: 'Thread-to-Barb',
  category: 'fluid_fittings',
  categoryLabel: 'Fluid Fittings',
  description: 'Male UNC/UNF/NPT/Metric threads with hex wrench body, multi-rib hose barb, and through-bore.',
  defaultParams: DEFAULT_FITTING_PARAMS,
  cameraPresets: [
    { id: 'iso', label: 'Iso', direction: [0.35, 0.38, 0.92] },
    { id: 'side', label: 'Side', direction: [0, 0.08, 1.05] },
    { id: 'barb', label: 'Barb End', direction: [-0.95, 0.25, 0.42] },
    { id: 'thread', label: 'Thread End', direction: [0.95, 0.25, 0.42] }
  ],
  compute: computeFittingDimensions,
  summarize: (dims, unit) => ({
    partTitle: dims.partTitle,
    exportSlug: dims.partTitle.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''),
    boundingRadiusMm: Math.max(dims.hex.circumRadiusMm, dims.thread.effectiveMajorMm * 0.5),
    boundingLengthMm: dims.axialLayout.totalLengthMm,
    telemetry: [
      { label: 'Length', value: formatDim(dims.axialLayout.totalLengthMm, unit) },
      { label: 'Thread OD', value: formatDim(dims.thread.effectiveMajorMm, unit) },
      { label: 'Barb Crest', value: formatDim(dims.barb.crestOdMm, unit) },
      { label: 'Bore', value: formatDim(dims.bore.effectiveDiameterMm, unit) }
    ]
  }),
  build3D: buildFittingGroup
};

export const AN_FLARE_CAP_GENERATOR = {
  id: 'an_flare_cap',
  name: 'AN Hex Flare Cap',
  shortName: 'AN Flare Cap',
  category: 'an_fittings',
  categoryLabel: 'AN & Flare Fittings',
  description: 'Female SAE AS5202 / UNJF hex cap with wrench flats, optional open-end skirt, and internal threads.',
  defaultParams: DEFAULT_AN_CAP_PARAMS,
  cameraPresets: [
    { id: 'iso', label: 'Iso', direction: [0.42, 0.36, 0.88] },
    { id: 'side', label: 'Side', direction: [0, 0.08, 1.05] },
    { id: 'open_end', label: 'Open End', direction: [0.96, 0.22, 0.42] },
    { id: 'cap_head', label: 'Cap Head', direction: [-0.95, 0.25, 0.42] }
  ],
  compute: computeAnCapDimensions,
  summarize: (dims, unit) => ({
    partTitle: dims.partTitle,
    exportSlug: dims.partTitle.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''),
    boundingRadiusMm: dims.hex.circumRadiusMm,
    boundingLengthMm: dims.axialLayout.totalLengthMm,
    telemetry: [
      { label: 'Length', value: formatDim(dims.axialLayout.totalLengthMm, unit) },
      { label: 'Thread ID', value: formatDim(dims.effectiveMinorMm, unit) },
      { label: 'Hex Flats', value: formatDim(dims.hex.acrossFlatsMm, unit) },
      { label: 'End Wall', value: formatDim(dims.cavity.endWallThicknessMm, unit) }
    ]
  }),
  build3D: buildAnCapGroup
};

export const INVERTED_FLARE_AN_GENERATOR = {
  id: 'inverted_flare_an_adapter',
  name: 'Inverted Flare to AN Adapter',
  shortName: 'Inv. Flare → AN',
  category: 'an_fittings',
  categoryLabel: 'AN & Flare Fittings',
  description: 'SAE J512 45° inverted flare to AN 37° flare adapter (0°–180° bends, swivel collar, and mock-up envelope mode).',
  defaultParams: DEFAULT_INVERTED_FLARE_AN_PARAMS,
  cameraPresets: [
    { id: 'iso', label: 'Iso', direction: [0.38, 0.36, 0.90] },
    { id: 'side', label: 'Front / Bend', direction: [0, 0.06, 1.05] },
    { id: 'inv_end', label: 'Inv. Flare End', direction: [-0.96, 0.22, 0.42] },
    { id: 'an_end', label: 'AN 37° End', direction: [0.96, 0.22, 0.42] }
  ],
  compute: computeInvertedFlareAnDimensions,
  summarize: (dims, unit) => ({
    partTitle: dims.partTitle,
    exportSlug: dims.partTitle.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''),
    boundingRadiusMm: dims.routing.boundingRadiusMm,
    boundingLengthMm: dims.routing.boundingLengthMm,
    telemetry: [
      {
        label: dims.angleDeg === 0 ? 'Length' : 'Reach',
        value:
          dims.angleDeg === 0
            ? formatDim(dims.routing.totalCenterlineLengthMm, unit)
            : `${formatDim(dims.routing.centerToInvTipMm, unit)} × ${formatDim(dims.routing.centerToAnTipMm, unit)}`
      },
      { label: 'Inv. Flare', value: formatDim(dims.invEnd.effectiveMajorMm, unit) },
      { label: 'AN 37°', value: formatDim(dims.anEnd.effectiveMajorMm, unit) },
      { label: 'Bore', value: formatDim(dims.bore.effectiveDiameterMm, unit) }
    ]
  }),
  build3D: buildInvertedFlareAnGroup
};

export const AN_SWIVEL_HOSE_END_GENERATOR = {
  id: 'an_swivel_hose_end',
  name: 'Reusable AN Swivel Hose End',
  shortName: 'AN Swivel Hose End',
  category: 'an_fittings',
  categoryLabel: 'AN & Flare Fittings',
  multiBody: true,
  description: 'Multi-body reusable cutter-style AN swivel hose end (3 separate bodies: Hose Socket, Nipple/Cutter/Tube, and Swivel B-Nut) across 0°–180° bend angles.',
  defaultParams: DEFAULT_AN_SWIVEL_PARAMS,
  cameraPresets: [
    { id: 'iso', label: 'Iso', direction: [0.35, 0.36, 0.92] },
    { id: 'side', label: 'Bend View', direction: [0, 0.08, 1.05] },
    { id: 'socket', label: 'Socket End', direction: [-0.96, 0.22, 0.42] },
    { id: 'nut', label: 'Swivel Nut', direction: [0.96, 0.22, 0.42] }
  ],
  compute: computeAnSwivelDimensions,
  summarize: (dims, unit) => ({
    partTitle: dims.partTitle,
    exportSlug: dims.exportSlug,
    boundingRadiusMm: dims.routing.boundingRadiusMm,
    boundingLengthMm: dims.routing.boundingLengthMm,
    telemetry: [
      { label: 'Bodies', value: '3 separate' },
      { label: 'Bend', value: `${dims.angleDeg}°` },
      { label: 'Hose OD', value: formatDim(dims.socket.hoseOdMm, unit) },
      { label: 'Bore', value: formatDim(dims.tube.boreDiaMm, unit) }
    ]
  }),
  build3D: buildAnSwivelHoseEndGroup
};

export const AN_TEE_GENERATOR = {
  id: 'an_tee_fitting',
  name: 'AN Tee Fitting (AN824)',
  shortName: 'AN Tee',
  category: 'an_fittings',
  categoryLabel: 'AN & Flare Fittings',
  description: 'AN824 / AS1035 3-way 37° male flare tee with equal or reducing run/branch sizing in billet block or forged body styles.',
  defaultParams: DEFAULT_AN_TEE_PARAMS,
  cameraPresets: [
    { id: 'iso', label: 'Iso', direction: [0.36, 0.36, 0.92] },
    { id: 'front', label: 'Front', direction: [0, 0, 1.08] },
    { id: 'run', label: 'Run', direction: [0.96, 0.18, 0.4] },
    { id: 'branch', label: 'Branch', direction: [0, 0.96, 0.42] }
  ],
  compute: computeAnTeeDimensions,
  summarize: (dims, unit) => ({
    partTitle: dims.partTitle,
    exportSlug: dims.exportSlug,
    boundingRadiusMm: dims.routing.boundingRadiusMm,
    boundingLengthMm: dims.routing.boundingLengthMm,
    telemetry: [
      { label: 'Run', value: dims.runSpec.dashLabel },
      { label: 'Branch', value: dims.branchSpec.dashLabel },
      { label: 'Run Span', value: formatDim(dims.runCenterToTipMm * 2, unit) },
      { label: 'Branch Leg', value: formatDim(dims.branchCenterToTipMm, unit) }
    ]
  }),
  build3D: buildAnTeeGroup
};

export const AN_CROSS_GENERATOR = {
  id: 'an_cross_fitting',
  name: 'AN Cross Fitting (AN827)',
  shortName: 'AN Cross',
  category: 'an_fittings',
  categoryLabel: 'AN & Flare Fittings',
  description: 'AN827 / AS1036 4-way 37° male flare cross with equal or reducing run/branch sizing in billet block or forged body styles.',
  defaultParams: DEFAULT_AN_CROSS_PARAMS,
  cameraPresets: [
    { id: 'iso', label: 'Iso', direction: [0.36, 0.36, 0.92] },
    { id: 'front', label: 'Front', direction: [0, 0, 1.08] },
    { id: 'run', label: 'Run', direction: [0.96, 0.18, 0.4] },
    { id: 'branch', label: 'Branch', direction: [0, 0.96, 0.42] }
  ],
  compute: computeAnCrossDimensions,
  summarize: (dims, unit) => ({
    partTitle: dims.partTitle,
    exportSlug: dims.exportSlug,
    boundingRadiusMm: dims.routing.boundingRadiusMm,
    boundingLengthMm: dims.routing.boundingLengthMm,
    telemetry: [
      { label: 'Run', value: dims.runSpec.dashLabel },
      { label: 'Branch', value: dims.branchSpec.dashLabel },
      { label: 'Run Span', value: formatDim(dims.runCenterToTipMm * 2, unit) },
      { label: 'Branch Span', value: formatDim(dims.branchCenterToTipMm * 2, unit) }
    ]
  }),
  build3D: buildAnCrossGroup
};

export const AN_DIST_BLOCK_GENERATOR = {
  id: 'an_distribution_block',
  name: 'AN Distribution Block',
  shortName: 'AN Dist. Block',
  category: 'an_fittings',
  categoryLabel: 'AN & Flare Fittings',
  description: 'Billet ORB/NPT fuel or oil log manifold with through-flow or dead-head end, 2–6 ports (single-side or dual-opposing), gauge port, and mounting ears.',
  defaultParams: DEFAULT_AN_DIST_BLOCK_PARAMS,
  cameraPresets: [
    { id: 'iso', label: 'Iso', direction: [0.34, 0.38, 0.92] },
    { id: 'front', label: 'Front', direction: [0, 0, 1.08] },
    { id: 'end', label: 'End Port', direction: [-0.96, 0.2, 0.35] },
    { id: 'top', label: 'Outlets', direction: [0, 0.96, 0.42] }
  ],
  compute: computeAnDistBlockDimensions,
  summarize: (dims, unit) => ({
    partTitle: dims.partTitle,
    exportSlug: dims.exportSlug,
    boundingRadiusMm: dims.routing.boundingRadiusMm,
    boundingLengthMm: dims.routing.boundingLengthMm,
    telemetry: [
      { label: 'Length', value: formatDim(dims.blockLengthMm, unit) },
      { label: 'Main', value: dims.mainSpec.id.replace('_', '-') },
      { label: 'Outlets', value: `${dims.outletCount}× ${dims.outSpec.id.replace('_', '-')}` },
      { label: 'Spacing', value: formatDim(dims.portSpacingMm, unit) }
    ]
  }),
  build3D: buildAnDistBlockGroup
};

export const PART_GENERATORS = [
  THREAD_BARB_GENERATOR,
  AN_FLARE_CAP_GENERATOR,
  INVERTED_FLARE_AN_GENERATOR,
  AN_SWIVEL_HOSE_END_GENERATOR,
  AN_TEE_GENERATOR,
  AN_CROSS_GENERATOR,
  AN_DIST_BLOCK_GENERATOR
];

export const PART_GENERATOR_MAP = Object.fromEntries(PART_GENERATORS.map((g) => [g.id, g]));

export function getPartGenerator(id) {
  return PART_GENERATOR_MAP[id] ?? THREAD_BARB_GENERATOR;
}
