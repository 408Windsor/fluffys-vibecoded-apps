// Pure static port of src/utils/calculations.ts
(function (global) {
  'use strict';

  const INCH_TO_MM = 25.4;
  const CID_TO_CC = 16.387064;
  const CID_PER_LITER = 1000 / CID_TO_CC;
  const LB_FT_TO_NM = 1.35581795;
  const PSI_PER_BAR = 14.5038;
  const HP_TO_KW = 0.74569987;

  const OVERBORE_PRESETS_IN = [0, 0.01, 0.02, 0.03, 0.04, 0.05, 0.06, 0.08];

  const POWER_BUILD_TIERS = [
    {
      id: 'stock-vintage',
      name: 'Stock Vintage / Smog Era',
      label: 'Stock Vintage / Smog Era (~110 BMEP / ~0.65 HP per CID)',
      baseBmepPsi: 110,
      approxHpPerCid: 0.65,
      tqRpmRange: [2400, 3200],
      hpRpmRange: [3900, 4600],
    },
    {
      id: 'stock-efi-2v',
      name: 'Stock 80s–90s EFI / Mild 2V',
      label: 'Stock 80s–90s EFI / Mild 2V (~138 BMEP / ~0.85 HP per CID)',
      baseBmepPsi: 138,
      approxHpPerCid: 0.85,
      tqRpmRange: [3000, 3700],
      hpRpmRange: [4500, 5200],
    },
    {
      id: 'stock-modern',
      name: 'Stock Modern / Performance NA',
      label: 'Stock Modern / Performance NA (~165 BMEP / ~1.15 HP per CID)',
      baseBmepPsi: 165,
      approxHpPerCid: 1.15,
      tqRpmRange: [3900, 4600],
      hpRpmRange: [5700, 6500],
    },
    {
      id: 'mild-street',
      name: 'Mild Street (Heads / Cam / Intake)',
      label: 'Mild Street (Heads / Cam / Intake) (~185 BMEP / ~1.30 HP per CID)',
      baseBmepPsi: 185,
      approxHpPerCid: 1.3,
      tqRpmRange: [4000, 4800],
      hpRpmRange: [5800, 6600],
    },
    {
      id: 'hot-street',
      name: 'Hot Street / Strip NA',
      label: 'Hot Street / Strip NA (~205 BMEP / ~1.50 HP per CID)',
      baseBmepPsi: 205,
      approxHpPerCid: 1.5,
      tqRpmRange: [4700, 5500],
      hpRpmRange: [6500, 7400],
    },
    {
      id: 'race-na',
      name: 'All-Out Race NA',
      label: 'All-Out Race NA (~230 BMEP / ~1.85 HP per CID)',
      baseBmepPsi: 230,
      approxHpPerCid: 1.85,
      tqRpmRange: [5500, 6400],
      hpRpmRange: [7400, 8400],
    },
  ];

  const HEAD_TIERS = [
    {
      id: 'vintage-smog',
      name: 'Vintage / Smog Era',
      label: 'Vintage / Smog Era (~110 BMEP)',
      baseBmepPsi: 110,
      tqRpmRange: [2400, 3200],
      hpRpmRange: [3900, 4600],
    },
    {
      id: 'mild-2v',
      name: 'Mild / Early Performance 2V',
      label: 'Mild / Early Performance 2V (~136 BMEP)',
      baseBmepPsi: 136,
      tqRpmRange: [3000, 3700],
      hpRpmRange: [4500, 5200],
    },
    {
      id: 'modern-street',
      name: 'Modern Street / High-Flow',
      label: 'Modern Street / High-Flow (~162 BMEP)',
      baseBmepPsi: 162,
      tqRpmRange: [3800, 4500],
      hpRpmRange: [5600, 6400],
    },
    {
      id: 'ported-perf',
      name: 'Ported / Performance Heads',
      label: 'Ported / Performance Heads (~185 BMEP)',
      baseBmepPsi: 185,
      tqRpmRange: [4200, 5000],
      hpRpmRange: [6100, 7000],
    },
    {
      id: 'race-all-out',
      name: 'Race / All-Out',
      label: 'Race / All-Out (~210 BMEP)',
      baseBmepPsi: 210,
      tqRpmRange: [5000, 5900],
      hpRpmRange: [7000, 8000],
    },
  ];

  const CAM_PROFILES = [
    {
      id: 'stock-mild',
      name: 'Stock / Mild',
      label: 'Stock / Mild',
      bmepDelta: 0,
      tqRpmShift: 0,
      hpRpmShift: 0,
    },
    {
      id: 'street-tow',
      name: 'Street / Tow',
      label: 'Street / Tow (+10 BMEP)',
      bmepDelta: 10,
      tqRpmShift: 150,
      hpRpmShift: 250,
    },
    {
      id: 'strip-high-rpm',
      name: 'Strip / High-RPM',
      label: 'Strip / High-RPM (+18 BMEP)',
      bmepDelta: 18,
      tqRpmShift: 650,
      hpRpmShift: 850,
    },
    {
      id: 'race-cam',
      name: 'All-Out Race',
      label: 'All-Out Race (+24 BMEP)',
      bmepDelta: 24,
      tqRpmShift: 1000,
      hpRpmShift: 1300,
    },
  ];

  const DIESEL_BUILD_TIERS = [
    {
      id: 'diesel-stock',
      name: 'Stock / Factory Emissions',
      label: 'Stock / Factory Emissions (~135 BMEP)',
      baseBmepPsi: 135,
      approxHpPerCid: 0.72,
      tqRpmRange: [1600, 2200],
      hpRpmRange: [2800, 3300],
    },
    {
      id: 'diesel-tow',
      name: 'Tow / Economy Tune',
      label: 'Tow / Economy Tune (~162 BMEP)',
      baseBmepPsi: 162,
      approxHpPerCid: 0.90,
      tqRpmRange: [1700, 2350],
      hpRpmRange: [2900, 3400],
    },
    {
      id: 'diesel-street',
      name: 'Street / Performance Tune',
      label: 'Street / Performance Tune (~192 BMEP)',
      baseBmepPsi: 192,
      approxHpPerCid: 1.15,
      tqRpmRange: [1850, 2500],
      hpRpmRange: [3050, 3600],
    },
    {
      id: 'diesel-upgraded',
      name: 'Upgraded Injectors / Turbo',
      label: 'Upgraded Injectors / Turbo (~235 BMEP)',
      baseBmepPsi: 235,
      approxHpPerCid: 1.55,
      tqRpmRange: [2100, 2800],
      hpRpmRange: [3300, 3900],
    },
    {
      id: 'diesel-comp',
      name: 'Competition / Sled / Drag',
      label: 'Competition / Sled / Drag (~295 BMEP)',
      baseBmepPsi: 295,
      approxHpPerCid: 2.15,
      tqRpmRange: [2400, 3200],
      hpRpmRange: [3600, 4400],
    },
  ];

  const LEGACY_TIER_MAP = {
    'stock-vintage': { headTierId: 'vintage-smog', camProfileId: 'stock-mild', dieselTierId: 'diesel-stock' },
    'stock-efi-2v':  { headTierId: 'mild-2v',      camProfileId: 'stock-mild', dieselTierId: 'diesel-stock' },
    'stock-modern':  { headTierId: 'modern-street', camProfileId: 'stock-mild', dieselTierId: 'diesel-tow' },
    'mild-street':   { headTierId: 'ported-perf',  camProfileId: 'street-tow', dieselTierId: 'diesel-street' },
    'hot-street':    { headTierId: 'ported-perf',  camProfileId: 'strip-high-rpm', dieselTierId: 'diesel-upgraded' },
    'race-na':       { headTierId: 'race-all-out', camProfileId: 'race-cam',   dieselTierId: 'diesel-comp' },
  };

  const HEAD_MATERIALS = [
    {
      id: 'aluminum',
      label: 'Aluminum',
      shortLabel: 'Aluminum',
      octaneModifier: 0.0,
      note: 'Better heat dissipation provides baseline knock resistance.',
    },
    {
      id: 'cast-iron',
      label: 'Cast Iron',
      shortLabel: 'Cast Iron',
      octaneModifier: 2.0,
      note: 'Retains more combustion heat (~+2.0 AKI requirement).',
    },
  ];

  const FUEL_DELIVERY_OPTIONS = [
    {
      id: 'port-efi',
      label: 'Port EFI (Multi-Port Fuel Injection)',
      shortLabel: 'Port EFI',
      octaneModifier: 0.0,
      flowNote: 'Balanced cylinder distribution',
    },
    {
      id: 'mfi',
      label: 'Mechanical Fuel Injection (MFI)',
      shortLabel: 'MFI',
      octaneModifier: -0.2,
      flowNote: 'Strong WOT cooling; tune idle/cruise carefully',
    },
    {
      id: 'carb',
      label: 'Carburetion (Carburetor)',
      shortLabel: 'Carb',
      octaneModifier: 1.0,
      flowNote: 'Higher cylinder-to-cylinder variance (+1.0 AKI req.)',
    },
    {
      id: 'di',
      label: 'Direct Injection (DI / Common-Rail)',
      shortLabel: 'Direct Inj.',
      octaneModifier: -3.0,
      flowNote: 'In-cylinder cooling adds strong knock & boost headroom (-3.0 AKI req.)',
    },
  ];

  const ASPIRATION_OPTIONS = [
    {
      id: 'na',
      label: 'Naturally Aspirated',
      shortLabel: 'NA',
      usesBoost: false,
      boostFactor: 0,
      defaultIntercooled: false,
      tqRpmShift: 0,
      hpRpmShift: 0,
    },
    {
      id: 'turbo',
      label: 'Turbocharged',
      shortLabel: 'Turbo',
      usesBoost: true,
      boostFactor: 0.85,
      defaultIntercooled: true,
      tqRpmShift: 200,
      hpRpmShift: 350,
    },
    {
      id: 'supercharged',
      label: 'Supercharged',
      shortLabel: 'Supercharged',
      usesBoost: true,
      boostFactor: 0.78,
      defaultIntercooled: false,
      tqRpmShift: -300,
      hpRpmShift: -100,
    },
  ];

  const METH_NITRO_BLEND_PRESETS = [
    { pctNitro: 0, label: '100% Meth' },
    { pctNitro: 50, label: '50 / 50' },
    { pctNitro: 70, label: '70 / 30' },
    { pctNitro: 80, label: '80 / 20' },
    { pctNitro: 90, label: '90% Nitro' },
    { pctNitro: 100, label: '100% Nitro' },
  ];

  const FUEL_TYPES = [
    { id: '87', label: '87 AKI Regular Unleaded', shortLabel: '87 AKI', octane: 87, isPumpGas: true, flowFactor: 1.0 },
    { id: '89', label: '89 AKI Mid-Grade Unleaded', shortLabel: '89 AKI', octane: 89, isPumpGas: true, flowFactor: 1.0 },
    { id: '91', label: '91 AKI Premium Unleaded', shortLabel: '91 AKI', octane: 91, isPumpGas: true, flowFactor: 1.0 },
    { id: '93', label: '93 AKI Premium Unleaded', shortLabel: '93 AKI', octane: 93, isPumpGas: true, flowFactor: 1.0 },
    { id: '100', label: '100 Octane Unleaded Race Fuel', shortLabel: '100 Oct', octane: 100, isPumpGas: false, flowFactor: 1.0 },
    { id: 'e85', label: 'E85 Ethanol Blend (~105 Oct)', shortLabel: 'E85', octane: 105, isPumpGas: false, flowFactor: 1.32 },
    { id: 'e98', label: 'E90 / E98 Race Ethanol (~108 Oct)', shortLabel: 'E90/E98', octane: 108, isPumpGas: false, flowFactor: 1.4 },
    { id: '110', label: '110 Octane Leaded Race Fuel', shortLabel: '110 Oct', octane: 110, isPumpGas: false, flowFactor: 1.02 },
    { id: 'meth', label: 'Methanol (M1) / Nitro Blend', shortLabel: 'Methanol', octane: 112, isPumpGas: false, isMethNitro: true, flowFactor: 2.1 },
    { id: 'nitro', label: 'Nitromethane / Meth Blend', shortLabel: 'Nitromethane', octane: 118, isPumpGas: false, isMethNitro: true, flowFactor: 3.8 },
    { id: 'ulsd', label: '#2 Ultra-Low Sulfur Diesel (ULSD, ~42 Cetane)', shortLabel: '#2 ULSD', isDiesel: true, cetane: 42, isPumpGas: false, flowFactor: 0.85 },
    { id: 'prem-diesel', label: 'Premium Diesel (~48 Cetane)', shortLabel: 'Prem. Diesel', isDiesel: true, cetane: 48, isPumpGas: false, flowFactor: 0.85 },
    { id: 'b20', label: 'B20 Biodiesel Blend (~50 Cetane)', shortLabel: 'B20 Diesel', isDiesel: true, cetane: 50, isPumpGas: false, flowFactor: 0.88 },
    { id: 'b100', label: 'B100 Biodiesel (~54 Cetane)', shortLabel: 'B100 Biodiesel', isDiesel: true, cetane: 54, isPumpGas: false, flowFactor: 0.94 },
    {
      id: 'leaded-reg',
      label: 'Pre-1975 Leaded Regular (~94 RON / ~90 AKI)',
      shortLabel: 'Leaded Reg (~90 AKI)',
      octane: 90,
      isPumpGas: false,
      historical: true,
      flowFactor: 1.0,
    },
    {
      id: 'leaded-prem',
      label: 'Pre-1975 Leaded Premium / Ethyl (~100 RON / ~96 AKI)',
      shortLabel: 'Leaded Prem (~96 AKI)',
      octane: 96,
      isPumpGas: false,
      historical: true,
      flowFactor: 1.0,
    },
    {
      id: 'leaded-super',
      label: 'Pre-1975 Leaded Super-Premium (~104 RON / ~100 AKI)',
      shortLabel: 'Leaded Super (~100 AKI)',
      octane: 100,
      isPumpGas: false,
      historical: true,
      flowFactor: 1.0,
    },
    {
      id: 'lpg',
      label: 'LPG / Autogas Propane (~106 Oct)',
      shortLabel: 'LPG / Propane',
      octane: 106,
      isPumpGas: false,
      isLpg: true,
      flowFactor: 1.25,
    },
  ];

  const PUMP_ADDITIVE_MODES = [
    {
      id: 'none',
      label: 'None (Straight Pump Gas)',
      shortLabel: 'None',
      unit: '',
      min: 0,
      max: 0,
      step: 1,
      presets: [],
      hint: '',
    },
    {
      id: 'ethanol-blend',
      label: 'Ethanol Blend',
      shortLabel: 'Ethanol Blend',
      unit: '%',
      min: 0,
      max: 85,
      step: 1,
      presets: [10, 20, 30, 50],
      presetPrefix: 'E',
      hint: 'Blends base pump gas with E85 (~105 oct). Increases injector demand up to +32%.',
    },
    {
      id: 'octane-booster',
      label: 'Octane Booster',
      shortLabel: 'Octane Booster',
      unit: 'pts',
      min: 0,
      max: 8,
      step: 0.5,
      presets: [1, 2, 4, 6],
      presetPrefix: '+',
      hint: 'Typical concentrated MMT/additive treats add ~1–6 AKI points.',
    },
    {
      id: 'water-meth',
      label: 'Water / Meth Injection',
      shortLabel: 'Water/Meth',
      unit: '%',
      min: 0,
      max: 100,
      step: 5,
      presets: [25, 50, 75, 100],
      presetPrefix: '',
      hint: '100% flow rate adds ~+5.5 pts effective knock resistance & charge cooling.',
    },
  ];

  const FPM_TO_MPS = 0.00508;

  const DRIVETRAIN_OPTIONS = [
    {
      id: 'flywheel',
      label: 'Flywheel / Engine Dyno (0% Loss)',
      shortLabel: 'Flywheel (0%)',
      lossPercent: 0,
    },
    {
      id: 'fwd-manual',
      label: 'FWD Manual / Transaxle (~12% Loss)',
      shortLabel: 'FWD Manual (12%)',
      lossPercent: 0.12,
    },
    {
      id: 'fwd-auto-dct',
      label: 'FWD Modern Automatic / DCT (1990s–Present) (~14% Loss)',
      shortLabel: 'FWD Auto/DCT (14%)',
      lossPercent: 0.14,
    },
    {
      id: 'manual-rwd',
      label: 'RWD Manual Transmission (~15% Loss)',
      shortLabel: 'RWD Manual (15%)',
      lossPercent: 0.15,
    },
    {
      id: 'auto-dct-rwd',
      label: 'RWD Modern Lockup Automatic / DCT (1990s–Present) (~17% Loss)',
      shortLabel: 'RWD Lockup Auto/DCT (17%)',
      lossPercent: 0.17,
    },
    {
      id: 'auto-nonlock-rwd',
      label: 'RWD Classic Non-Lockup Automatic (1950s–1980s) (~20% Loss)',
      shortLabel: 'RWD Non-Lockup Auto (20%)',
      lossPercent: 0.2,
    },
    {
      id: 'awd-manual',
      label: '4WD / AWD Manual Transmission (~20% Loss)',
      shortLabel: '4WD/AWD Manual (20%)',
      lossPercent: 0.2,
    },
    {
      id: 'awd-4wd',
      label: '4WD / AWD Modern Lockup Automatic (1990s–Present) (~22% Loss)',
      shortLabel: '4WD/AWD Lockup Auto (22%)',
      lossPercent: 0.22,
    },
    {
      id: 'awd-nonlock',
      label: '4WD / AWD Classic Non-Lockup Automatic (1950s–1980s) (~25% Loss)',
      shortLabel: '4WD/AWD Non-Lockup Auto (25%)',
      lossPercent: 0.25,
    },
    {
      id: 'custom',
      label: 'Custom Drivetrain Loss (%)',
      shortLabel: 'Custom',
      lossPercent: 0.15,
    },
  ];

  function psiToBar(psi) {
    return psi / PSI_PER_BAR;
  }

  function barToPsi(bar) {
    return bar * PSI_PER_BAR;
  }

  function inToMm(inches) {
    return inches * INCH_TO_MM;
  }

  function mmToIn(mm) {
    return mm / INCH_TO_MM;
  }

  function isRwdDrivetrain(drivetrainId) {
    return (
      drivetrainId === 'manual-rwd' ||
      drivetrainId === 'auto-dct-rwd' ||
      drivetrainId === 'auto-nonlock-rwd'
    );
  }

  function formatPowerTierLabel(tier, unit) {
    if (unit === 'imperial') return tier.label;
    const barBmep = psiToBar(tier.baseBmepPsi).toFixed(1);
    const hpPerLiter = Math.round(tier.approxHpPerCid * CID_PER_LITER);
    return `${tier.name} (~${barBmep} bar BMEP / ~${hpPerLiter} HP per L)`;
  }

  function isDieselFuelId(fuelTypeId) {
    const f = FUEL_TYPES.find((x) => x.id === fuelTypeId);
    return Boolean(f && f.isDiesel);
  }

  function isMethNitroFuelId(fuelTypeId) {
    const f = FUEL_TYPES.find((x) => x.id === fuelTypeId);
    return Boolean(f && f.isMethNitro);
  }

  function mapLegacyTierId(legacyTierId) {
    return LEGACY_TIER_MAP[legacyTierId] || LEGACY_TIER_MAP['stock-modern'];
  }

  function resolveEffectiveBuildTier({ isDiesel, headTierId, camProfileId, dieselTierId }) {
    if (isDiesel) {
      return DIESEL_BUILD_TIERS.find((t) => t.id === dieselTierId) || DIESEL_BUILD_TIERS[0];
    }
    const head = HEAD_TIERS.find((h) => h.id === headTierId) || HEAD_TIERS[2];
    const cam = CAM_PROFILES.find((c) => c.id === camProfileId) || CAM_PROFILES[0];
    const baseBmepPsi = head.baseBmepPsi + cam.bmepDelta;
    return {
      id: `${head.id}+${cam.id}`,
      name: `${head.name} / ${cam.name}`,
      label: `${head.name} + ${cam.name} (~${baseBmepPsi} BMEP)`,
      baseBmepPsi,
      approxHpPerCid: baseBmepPsi / 145,
      tqRpmRange: [head.tqRpmRange[0] + cam.tqRpmShift, head.tqRpmRange[1] + cam.tqRpmShift],
      hpRpmRange: [head.hpRpmRange[0] + cam.hpRpmShift, head.hpRpmRange[1] + cam.hpRpmShift],
      headTier: head,
      camProfile: cam,
    };
  }

  function calculatePowerEstimate(
    cid,
    liters,
    baseBmepPsi,
    peakRpm,
    boostPsi,
    compressionRatio,
    drivetrainLossPct = 0,
    options = {}
  ) {
    const safeCid = Math.max(0, Number.isFinite(cid) ? cid : 0);
    const safeLiters = Math.max(0.001, Number.isFinite(liters) ? liters : 0.001);
    const safeBmep = Math.max(40, Number.isFinite(baseBmepPsi) ? baseBmepPsi : 162);
    const safeRpm = Math.max(1000, Number.isFinite(peakRpm) ? peakRpm : 6000);
    const aspId = options.aspirationId || (boostPsi > 0.05 ? 'turbo' : 'na');
    const asp = ASPIRATION_OPTIONS.find((a) => a.id === aspId) || ASPIRATION_OPTIONS[0];
    const safeBoost = asp.usesBoost ? Math.max(0, Number.isFinite(boostPsi) ? boostPsi : 0) : 0;
    const safeNitrousHp = options.nitrousEnabled
      ? Math.max(0, Number.isFinite(options.nitrousShotHp) ? options.nitrousShotHp : 0)
      : 0;
    const safeCr = Math.max(5.0, Math.min(22.0, Number.isFinite(compressionRatio) ? compressionRatio : 10.0));
    const safeLoss = Math.max(0, Math.min(0.6, Number.isFinite(drivetrainLossPct) ? drivetrainLossPct : 0));
    const isDiesel = Boolean(options.isDiesel);

    const refCr = isDiesel ? 16.5 : 10.0;
    const crSlope = isDiesel ? 0.015 : 0.03;
    const compressionFactor = 1 + (safeCr - refCr) * crSlope;
    const naTorqueLbFt = (safeCid * safeBmep * compressionFactor) / 150.8;
    const boostCoeff = asp.usesBoost && asp.boostFactor > 0 ? asp.boostFactor : 0.82;
    const boostMultiplier = safeBoost > 0 ? 1 + (safeBoost / 14.7) * (isDiesel ? boostCoeff * 0.42 : boostCoeff) : 1;
    const basePeakTorqueLbFt = naTorqueLbFt * boostMultiplier;
    const basePeakHp = (basePeakTorqueLbFt * (isDiesel ? 0.90 : 0.88) * safeRpm) / 5252;
    const nitrousTorqueLbFt = safeNitrousHp > 0 ? (safeNitrousHp * 5252) / safeRpm : 0;
    const peakTorqueLbFt = basePeakTorqueLbFt + nitrousTorqueLbFt;
    const peakTorqueNm = peakTorqueLbFt * LB_FT_TO_NM;
    const peakHp = basePeakHp + safeNitrousHp;
    const hpPerCid = safeCid > 0 ? peakHp / safeCid : 0;
    const hpPerLiter = safeLiters > 0 ? peakHp / safeLiters : 0;
    const effectiveBmepPsi = safeBmep * compressionFactor * boostMultiplier;

    const wheelMultiplier = 1 - safeLoss;
    const wheelTorqueLbFt = peakTorqueLbFt * wheelMultiplier;
    const wheelTorqueNm = peakTorqueNm * wheelMultiplier;
    const wheelHp = peakHp * wheelMultiplier;
    const wheelHpPerCid = safeCid > 0 ? wheelHp / safeCid : 0;
    const wheelHpPerLiter = safeLiters > 0 ? wheelHp / safeLiters : 0;

    return {
      naTorqueLbFt,
      peakTorqueLbFt,
      peakTorqueNm,
      peakHp,
      hpPerCid,
      hpPerLiter,
      wheelTorqueLbFt,
      wheelTorqueNm,
      wheelHp,
      wheelHpPerCid,
      wheelHpPerLiter,
      drivetrainLossPct: safeLoss,
      compressionFactor,
      boostMultiplier,
      effectiveBmepPsi,
      effectiveBoostPsi: safeBoost,
      nitrousShotHp: safeNitrousHp,
      isDiesel,
    };
  }

  function evaluateFuelAndKnock(params) {
    const cr = Math.max(5.0, Math.min(22.0, Number.isFinite(params.compressionRatio) ? params.compressionRatio : 10.0));
    const delivery = FUEL_DELIVERY_OPTIONS.find((d) => d.id === params.fuelDeliveryId) || FUEL_DELIVERY_OPTIONS[0];
    const headMat = HEAD_MATERIALS.find((h) => h.id === params.headMaterialId) || HEAD_MATERIALS[0];
    const asp = ASPIRATION_OPTIONS.find((a) => a.id === params.aspirationId) || ASPIRATION_OPTIONS[0];
    const fuel = FUEL_TYPES.find((f) => f.id === params.fuelTypeId) || FUEL_TYPES[2];
    const boostPsi = asp.usesBoost ? Math.max(0, Number.isFinite(params.boostPsi) ? params.boostPsi : 0) : 0;
    const isIntercooled = Boolean(params.isIntercooled);
    const nitrousHp = params.nitrousEnabled ? Math.max(0, Number.isFinite(params.nitrousShotHp) ? params.nitrousShotHp : 0) : 0;

    // Compression-ignition Diesel branch (skip gasoline AKI knock-risk math)
    if (fuel.isDiesel) {
      const warnings = [];
      if (cr < 14.0) {
        warnings.push('Low compression ratio for compression ignition — cold starts may be difficult.');
      }
      if (boostPsi >= 45) {
        warnings.push('High diesel boost: verify head studs, gaskets, and exhaust gas temperatures (EGT).');
      }
      if (nitrousHp > 0) {
        warnings.push('Nitrous on diesel requires adequate fueling and EGT/cylinder-pressure monitoring.');
      }
      return {
        isDiesel: true,
        cetane: fuel.cetane,
        status: 'diesel',
        statusLabel: 'Compression Ignition',
        margin: null,
        requiredOctane: null,
        effectiveOctane: null,
        flowFactor: fuel.flowFactor,
        fuelLabel: fuel.shortLabel,
        minSafeFuel: null,
        minRecommendedText: `Cetane ${fuel.cetane}+ (CI — N/A)`,
        warnings,
        delivery,
        headMaterial: headMat,
        aspiration: asp,
        fuel,
        isIntercooled,
        nitrousShotHp: nitrousHp,
      };
    }

    const addMode = fuel.isPumpGas ? (params.additiveMode || 'none') : 'none';
    const addVal = Math.max(0, Number.isFinite(params.additiveValue) ? params.additiveValue : 0);

    // Calibrated required AKI octane estimate
    const baseNaOctane = 87.0 + (cr - 9.5) * 2.2;
    const boostRate = isIntercooled ? 0.35 : 0.85;
    const boostPenalty = boostPsi > 0 ? boostPsi * boostRate : 0;
    const nitrousReq = nitrousHp > 0 ? nitrousHp * 0.045 : 0;
    const requiredOctane = Math.max(
      80,
      baseNaOctane + boostPenalty + headMat.octaneModifier + delivery.octaneModifier + nitrousReq
    );

    // Effective octane & fuel-flow factor with optional pump-gas additive or meth/nitro blend
    let effectiveOctane = fuel.octane;
    let flowFactor = fuel.flowFactor;
    let additiveLabel = '';

    if (fuel.isMethNitro) {
      const pctNitro = Math.max(0, Math.min(100, Number.isFinite(params.methNitroPct) ? params.methNitroPct : (fuel.id === 'nitro' ? 100 : 0)));
      const frac = pctNitro / 100;
      effectiveOctane = 112 + (118 - 112) * frac;
      flowFactor = 2.1 + (3.8 - 2.1) * frac;
      additiveLabel = pctNitro === 0 ? 'M100' : pctNitro === 100 ? '100% Nitro' : `${Math.round(100 - pctNitro)}/${Math.round(pctNitro)} M/N`;
    } else if (addMode === 'ethanol-blend' && addVal > 0) {
      const pct = Math.min(85, addVal);
      const frac = Math.min(1, pct / 85);
      effectiveOctane = fuel.octane + (105 - fuel.octane) * frac;
      flowFactor = 1.0 + 0.32 * frac;
      additiveLabel = `E${Math.round(pct)}`;
    } else if (addMode === 'octane-booster' && addVal > 0) {
      const pts = Math.min(8, addVal);
      effectiveOctane = fuel.octane + pts;
      additiveLabel = `+${pts.toFixed(pts % 1 === 0 ? 0 : 1)} pt booster`;
    } else if (addMode === 'water-meth' && addVal > 0) {
      const pct = Math.min(100, addVal);
      effectiveOctane = fuel.octane + (pct / 100) * 5.5;
      additiveLabel = `${Math.round(pct)}% W/M`;
    }

    const margin = effectiveOctane - requiredOctane;
    let status = 'safe';
    let statusLabel = 'Safe';
    if (margin < -2.0) {
      status = 'risk';
      statusLabel = 'Knock Risk';
    } else if (margin < 0.0) {
      status = 'borderline';
      statusLabel = 'Borderline';
    }

    // Minimum recommended straight fuel (modern gasoline/alcohol fuels only, margin >= 0.0)
    const minSafeFuel = FUEL_TYPES
      .filter((f) => !f.historical && !f.isDiesel && (!f.isLpg || fuel.isLpg))
      .sort((a, b) => a.octane - b.octane)
      .find((f) => f.octane - requiredOctane >= 0.0) || null;
    const minRecommendedText = minSafeFuel
      ? minSafeFuel.shortLabel
      : 'Exceeds rated fuels — reduce CR, boost, or shot';

    const warnings = [];
    if (cr >= 10.5 && boostPsi >= 10) {
      warnings.push('High compression + high boost combo increases cylinder pressure rapidly.');
    }
    if (cr >= 11.5 && nitrousHp >= 150) {
      warnings.push('High CR + large nitrous shot requires conservative timing & cold plugs.');
    }
    if (flowFactor >= 2.5) {
      warnings.push(`Extreme fuel volume demand (~${flowFactor.toFixed(1)}× gasoline flow — oversized pump & injectors required).`);
    } else if (flowFactor >= 1.25) {
      warnings.push(`Elevated fuel-system demand (~+${Math.round((flowFactor - 1) * 100)}% volume vs. gasoline).`);
    } else if (boostPsi >= 15 || nitrousHp >= 150) {
      warnings.push('Ensure high-flow pump, injectors/jets, and AFR monitoring headroom.');
    }
    if (delivery.id === 'carb' && boostPsi > 0) {
      warnings.push('Blow-through carb setups run hotter cylinder variance; verify jetting & timing.');
    }
    if (!isIntercooled && boostPsi >= 8) {
      warnings.push('Non-intercooled boost raises intake air temps significantly — adding an intercooler saves ~0.50 AKI/psi.');
    }

    return {
      isDiesel: false,
      cetane: null,
      status,
      statusLabel,
      margin,
      requiredOctane,
      effectiveOctane,
      flowFactor,
      fuelLabel: fuel.isMethNitro ? additiveLabel : (additiveLabel ? `${fuel.shortLabel} + ${additiveLabel}` : fuel.shortLabel),
      minSafeFuel,
      minRecommendedText,
      warnings,
      delivery,
      headMaterial: headMat,
      aspiration: asp,
      fuel,
      isIntercooled,
      nitrousShotHp: nitrousHp,
    };
  }

  function estimateRpmWindows(tier, rodStrokeRatio, aspirationId, options = {}) {
    const t = tier || resolveEffectiveBuildTier({ isDiesel: false });
    const asp = ASPIRATION_OPTIONS.find((a) => a.id === aspirationId) || ASPIRATION_OPTIONS[0];
    const safeRs = Number.isFinite(rodStrokeRatio) ? rodStrokeRatio : 1.65;
    const isDiesel = Boolean(options.isDiesel);
    const rsShift = isDiesel ? 0 : Math.max(-450, Math.min(450, Math.round(((safeRs - 1.65) * 900) / 50) * 50));

    const round50 = (v) => Math.max(1000, Math.min(9500, Math.round(v / 50) * 50));
    const tqShift = isDiesel ? Math.round(asp.tqRpmShift * 0.4) : asp.tqRpmShift;
    const hpShift = isDiesel ? Math.round(asp.hpRpmShift * 0.3) : asp.hpRpmShift;
    const tqLow = round50(t.tqRpmRange[0] + rsShift * 0.7 + tqShift);
    const tqHigh = round50(t.tqRpmRange[1] + rsShift * 0.7 + tqShift);
    const hpLow = round50(t.hpRpmRange[0] + rsShift + hpShift);
    const hpHigh = round50(t.hpRpmRange[1] + rsShift + hpShift);

    let shape = 'Balanced street curve with strong mid-range pull';
    if (isDiesel) {
      shape = 'Massive low-to-mid-range diesel torque curve governed before high RPM';
    } else if (options.nitrousEnabled && (options.nitrousShotHp || 0) > 0) {
      shape = 'Strong mid-range torque spike on spray; taper timing carefully past peak';
    } else if (hpHigh <= 5200) {
      shape = 'Broad low-end torque curve with early fall-off above peak';
    } else if (asp.id === 'turbo') {
      shape = 'Soft off-boost entry building to a surging mid-to-top-end plateau';
    } else if (asp.id === 'supercharged') {
      shape = 'Flat, instant low-to-mid-range torque curve carrying cleanly to peak HP';
    } else if (hpLow >= 6800) {
      shape = 'Peaky high-RPM race curve trading low-end grunt for top-end carry';
    } else if (safeRs < 1.52) {
      shape = 'Short-rod low-to-mid-range bias with quicker piston acceleration near TDC';
    } else if (safeRs > 1.78) {
      shape = 'Long-rod smooth upper-RPM breathing with lower cylinder wall side load';
    }

    return {
      tqLow,
      tqHigh,
      hpLow,
      hpHigh,
      shape,
    };
  }

  function calculatePistonSpeedFpm(strokeIn, rpm) {
    const safeStroke = Math.max(0.1, Number.isFinite(strokeIn) ? strokeIn : 0);
    const safeRpm = Math.max(0, Number.isFinite(rpm) ? rpm : 0);
    return (2 * safeStroke * safeRpm) / 12;
  }

  function getMaxRodAngleClass(angleDeg) {
    if (angleDeg < 19.0) return 'text-emerald';
    if (angleDeg <= 21.5) return 'text-yellow';
    return 'text-red';
  }

  function getPistonSpeedStatus(fpm) {
    if (fpm < 3500) return { cls: 'text-emerald', label: 'Street safe' };
    if (fpm < 4200) return { cls: 'text-yellow', label: 'High-RPM / forged' };
    return { cls: 'text-red', label: 'Extreme race speed' };
  }

  function calculateDisplacement(
    baseBoreIn,
    overboreIn,
    strokeIn,
    cylinders,
    stockEngine,
    deckHeightIn,
    rodLengthIn
  ) {
    const safeBaseBore = Math.max(0.5, Number.isFinite(baseBoreIn) ? baseBoreIn : 0.5);
    const safeOverbore = Math.max(0, Number.isFinite(overboreIn) ? overboreIn : 0);
    const safeStroke = Math.max(0.5, Number.isFinite(strokeIn) ? strokeIn : 0.5);
    const safeCylinders = Math.max(1, Math.round(Number.isFinite(cylinders) ? cylinders : 8));
    const safeDeckHeight = Math.max(
      4,
      Number.isFinite(deckHeightIn) ? deckHeightIn : (stockEngine ? stockEngine.deckHeightIn : 8.206)
    );
    const safeRodLength = Math.max(
      2,
      Number.isFinite(rodLengthIn) ? rodLengthIn : (stockEngine ? stockEngine.rodLengthIn : 5.09)
    );

    const effectiveBoreIn = safeBaseBore + safeOverbore;
    const radiusIn = effectiveBoreIn / 2;
    const singleCylinderCid = Math.PI * radiusIn * radiusIn * safeStroke;
    const cid = singleCylinderCid * safeCylinders;
    const cc = cid * CID_TO_CC;
    const liters = cc / 1000;
    const singleCylinderCc = singleCylinderCid * CID_TO_CC;

    const boreStrokeRatio = effectiveBoreIn / safeStroke;
    let geometryType = 'Square';
    if (boreStrokeRatio > 1.015) geometryType = 'Oversquare';
    else if (boreStrokeRatio < 0.985) geometryType = 'Undersquare';

    const rodStrokeRatio = safeRodLength / safeStroke;
    const maxRodAngleDeg = Math.asin(Math.min(1, (safeStroke / 2) / safeRodLength)) * (180 / Math.PI);
    const compressionHeightIn = safeDeckHeight - safeStroke / 2 - safeRodLength;

    let stockCid = cid;
    if (stockEngine) {
      const stockRadius = stockEngine.boreIn / 2;
      stockCid = Math.PI * stockRadius * stockRadius * stockEngine.strokeIn * stockEngine.cylinders;
    }

    const deltaCid = cid - stockCid;
    const deltaPercent = stockCid > 0 ? (deltaCid / stockCid) * 100 : 0;

    return {
      effectiveBoreIn,
      strokeIn: safeStroke,
      overboreIn: safeOverbore,
      deckHeightIn: safeDeckHeight,
      rodLengthIn: safeRodLength,
      rodStrokeRatio,
      maxRodAngleDeg,
      compressionHeightIn,
      cid,
      cc,
      liters,
      singleCylinderCid,
      singleCylinderCc,
      boreStrokeRatio,
      geometryType,
      stockCid,
      deltaCid,
      deltaPercent,
    };
  }

  function formatLength(inches, unit, decimals) {
    if (unit === 'imperial') {
      return `${inches.toFixed(decimals !== undefined ? decimals : 3)}"`;
    }
    return `${inToMm(inches).toFixed(decimals !== undefined ? decimals : 2)} mm`;
  }

  function getRodStrokeRatioClass(ratio) {
    if (ratio >= 1.55) return 'text-emerald';
    if (ratio >= 1.5) return 'text-yellow';
    return 'text-red';
  }

  function formatOverbore(inches, unit) {
    if (inches === 0) {
      return unit === 'imperial' ? 'Stock (.000")' : 'Stock (0.00 mm)';
    }
    if (unit === 'imperial') {
      const formatted = inches.toFixed(3).replace(/^0/, '');
      return `+${formatted}"`;
    }
    return `+${inToMm(inches).toFixed(2)} mm`;
  }

  function formatSwapText(text, unit) {
    if (unit === 'imperial') return text;
    let out = String(text ?? '');
    // Collapse explicit inch/mm pairs first
    out = out.replace(/(\d*\.\d+)"\s*\/\s*(\d+(?:\.\d+)?\s*mm)/g, '$2');
    out = out.replace(/(\d*\.\d+)"\s*\((\d+(?:\.\d+)?\s*mm)\)/g, '$2');
    // Collapse redundant fraction + decimal inch pairs before converting
    out = out.replace(/(\d+-\d+\/\d+)"\s*\(\d*\.\d+"\)/g, '$1"');
    out = out.replace(/(\d*\.\d+)"\s*\(\d+-\d+\/\d+"\)/g, '$1"');
    out = out.replace(/\d+-\d+\/\d+"\s*\/\s*(\d*\.\d+")/g, '$1');
    // Convert mixed fractions (3-5/16"), simple fractions (5/16"), decimals (4.000", +.060"), and integer inches (4")
    out = out.replace(
      /(\+?)(?:(\d+)-(\d+)\/(\d+)|(\d+)\/(\d+)|(\d*\.\d+)|(\d+))"/g,
      (full, plus, mixWhole, mixNum, mixDen, fracNum, fracDen, decStr, intStr) => {
        let val = NaN;
        if (mixWhole !== undefined) {
          const den = parseFloat(mixDen);
          if (den > 0) val = parseFloat(mixWhole) + parseFloat(mixNum) / den;
        } else if (fracNum !== undefined) {
          const den = parseFloat(fracDen);
          if (den > 0) val = parseFloat(fracNum) / den;
        } else if (decStr !== undefined) {
          val = parseFloat(decStr);
        } else if (intStr !== undefined) {
          val = parseFloat(intStr);
        }
        if (Number.isNaN(val)) return full;
        return `${plus}${inToMm(val).toFixed(2)} mm`;
      }
    );
    out = out.replace(
      /(\d+(?:\.\d+)?)\s*mm\b([^()]*)\((\d+(?:\.\d+)?)\s*mm\)/g,
      (full, mm1, middle, mm2) => {
        const diff = Math.abs(parseFloat(mm1) - parseFloat(mm2));
        if (diff <= 0.15) return `${mm1} mm${middle.trimEnd()}`;
        return full;
      }
    );
    out = out.replace(/(\d+(?:\.\d+)?)\s*CID\b/g, (_, numStr) => {
      const val = parseFloat(numStr);
      if (Number.isNaN(val)) return `${numStr} CID`;
      return `${Math.round(val * CID_TO_CC).toLocaleString()} cc`;
    });
    return out;
  }

  function formatComparisonClipboardText(builds, unit) {
    if (builds.length === 0) return '';
    const baselineCid = builds[0].cid;
    const lines = [
      `FORD ENGINE DISPLACEMENT COMPARISON (${unit === 'imperial' ? 'IMPERIAL' : 'METRIC'})`,
      `Generated: ${new Date().toLocaleString()}`,
      '='.repeat(78),
    ];

    builds.forEach((build, index) => {
      const deltaBase = build.cid - baselineCid;
      const deltaSign = deltaBase >= 0 ? '+' : '';
      const baseBoreStr = formatLength(build.baseBoreIn, unit);
      const overboreStr = formatOverbore(build.overboreIn, unit);
      const effBoreStr = formatLength(build.effectiveBoreIn, unit);
      const strokeStr = formatLength(build.strokeIn, unit);
      const swapLabelStr = formatSwapText(build.swapLabel, unit);
      const deckStr =
        build.deckHeightIn !== undefined ? ` | Deck: ${formatLength(build.deckHeightIn, unit)}` : '';
      const pinStr =
        build.pinHeightIn !== undefined ? ` | Pin Height: ${formatLength(build.pinHeightIn, unit)}` : '';
      const rodRatioStr =
        build.rodStrokeRatio !== undefined ? ` | Rod/Stroke: ${build.rodStrokeRatio.toFixed(3)}` : '';
      const rodAngleStr =
        build.maxRodAngleDeg !== undefined ? ` | Max Rod Angle: ${build.maxRodAngleDeg.toFixed(1)}°` : '';
      const pistonSpeedStr =
        build.avgPistonSpeedFpm !== undefined
          ? unit === 'imperial'
            ? ` | Avg Piston Speed: ${Math.round(build.avgPistonSpeedFpm).toLocaleString()} ft/min`
            : ` | Avg Piston Speed: ${(build.avgPistonSpeedFpm * FPM_TO_MPS).toFixed(1)} m/s`
          : '';

      lines.push(
        `${index + 1}. ${build.engineName} [${build.family}] — ${swapLabelStr}`,
        `   Cylinders: ${build.cylinders} | Base Bore: ${baseBoreStr} | Overbore: ${overboreStr} | Eff. Bore: ${effBoreStr} | Stroke: ${strokeStr}${deckStr}${pinStr}`,
        `   Displacement: ${build.cid.toFixed(2)} CID (${build.liters.toFixed(2)} L / ${Math.round(build.cc).toLocaleString()} cc) | B/S Ratio: ${build.boreStrokeRatio.toFixed(3)}${rodRatioStr}${rodAngleStr}${pistonSpeedStr}`
      );

      if (build.flywheelHp !== undefined && build.flywheelTorqueLbFt !== undefined) {
        const lossPct = build.drivetrainLossPct ?? 0;
        const wheelHp = build.wheelHp ?? build.flywheelHp * (1 - lossPct);
        const wheelTqLbFt = build.wheelTorqueLbFt ?? build.flywheelTorqueLbFt * (1 - lossPct);
        const hm = HEAD_MATERIALS.find((m) => m.id === build.headMaterialId);
        const hmStr = hm ? ` | Heads: ${hm.shortLabel}` : '';
        const fuelObj = FUEL_TYPES.find((f) => f.id === build.fuelTypeId);
        const fuelStr = fuelObj ? ` | Fuel: ${fuelObj.shortLabel}` : '';
        const icStr = build.boostPsi !== undefined && build.boostPsi > 0.05
          ? (build.isIntercooled ? ' IC' : ' Non-IC')
          : '';
        const nosStr = (build.nitrousEnabled || build.aspirationId === 'nitrous') && (build.nitrousShotHp ?? 0) > 0
          ? ` + ${Math.round(build.nitrousShotHp)} HP N2O`
          : '';
        const boostStr =
          build.boostPsi !== undefined && build.boostPsi > 0.05
            ? unit === 'imperial'
              ? `${build.boostPsi.toFixed(1).replace(/\.0$/, '')} PSI${icStr}${nosStr}`
              : `${psiToBar(build.boostPsi).toFixed(2)} bar${icStr}${nosStr}`
            : nosStr
              ? `NA${nosStr}`
              : 'NA';
        const rpmStr = build.peakRpm !== undefined ? `@ ${build.peakRpm.toLocaleString()} RPM` : '';
        const crStr = build.compressionRatio !== undefined ? ` | CR: ${build.compressionRatio.toFixed(1)}:1` : '';
        const drivetrainStr = build.drivetrainLabel ?? 'Flywheel / Engine Dyno (0% Loss)';
        const wheelUnitLabel = isRwdDrivetrain(build.drivetrainId) ? 'RWHP' : 'WHP';

        if (unit === 'imperial') {
          const crankSummary = `${Math.round(build.flywheelHp)} HP / ${Math.round(build.flywheelTorqueLbFt)} lb-ft`;
          const wheelSummary =
            lossPct > 0
              ? ` | Wheel: ${Math.round(wheelHp)} ${wheelUnitLabel} / ${Math.round(wheelTqLbFt)} lb-ft`
              : '';
          lines.push(
            `   Est. Power (${build.powerTierName ?? 'Estimator'}, ${boostStr}${crStr}${hmStr}${fuelStr} ${rpmStr}): Flywheel ${crankSummary}${wheelSummary} | Drivetrain: ${drivetrainStr}`
          );
        } else {
          const crankKw = Math.round(build.flywheelHp * HP_TO_KW);
          const crankNm = Math.round(build.flywheelTorqueLbFt * LB_FT_TO_NM);
          const wheelKw = Math.round(wheelHp * HP_TO_KW);
          const wheelNm = Math.round(wheelTqLbFt * LB_FT_TO_NM);
          const wheelSummary =
            lossPct > 0
              ? ` | Wheel: ${wheelKw} kW (${Math.round(wheelHp)} ${wheelUnitLabel}) / ${wheelNm} Nm`
              : '';
          lines.push(
            `   Est. Power (${build.powerTierName ?? 'Estimator'}, ${boostStr}${crStr}${hmStr}${fuelStr} ${rpmStr}): Flywheel ${crankKw} kW (${Math.round(build.flywheelHp)} HP) / ${crankNm} Nm${wheelSummary} | Drivetrain: ${drivetrainStr}`
          );
        }
      }

      lines.push(
        index === 0
          ? '   Baseline Build'
          : `   vs #1 Baseline: ${deltaSign}${deltaBase.toFixed(2)} CID (${deltaSign}${((deltaBase / baselineCid) * 100).toFixed(1)}%)`,
        '-'.repeat(78)
      );
    });

    return lines.join('\n');
  }

  function replaceBuildInComparison(builds, targetId, replacement) {
    return builds.map((existing) =>
      existing.id === targetId
        ? { ...replacement, id: existing.id, createdAt: Date.now() }
        : existing
    );
  }

  function getEngineStockCid(engine) {
    const radius = engine.boreIn / 2;
    return Math.PI * radius * radius * engine.strokeIn * engine.cylinders;
  }

  const naturalCompare = (a, b) =>
    a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' });

  function sortEngines(engines, sortMode) {
    const copy = [...engines];
    switch (sortMode) {
      case 'cid-asc':
        return copy.sort((a, b) => getEngineStockCid(a) - getEngineStockCid(b) || naturalCompare(a.name, b.name));
      case 'cid-desc':
        return copy.sort((a, b) => getEngineStockCid(b) - getEngineStockCid(a) || naturalCompare(a.name, b.name));
      case 'year-asc':
        return copy.sort((a, b) => a.introYear - b.introYear || getEngineStockCid(a) - getEngineStockCid(b) || naturalCompare(a.name, b.name));
      case 'year-desc':
        return copy.sort((a, b) => b.introYear - a.introYear || getEngineStockCid(a) - getEngineStockCid(b) || naturalCompare(a.name, b.name));
      case 'name-asc':
        return copy.sort((a, b) => naturalCompare(a.name, b.name));
      case 'name-desc':
        return copy.sort((a, b) => naturalCompare(b.name, a.name));
      case 'default':
      default:
        return copy.sort((a, b) => getEngineStockCid(a) - getEngineStockCid(b));
    }
  }

  function sortEngineFamilies(families, sortMode, familyIntroYears, engines = []) {
    const copy = [...families];
    switch (sortMode) {
      case 'cid-asc': {
        const minCidByFamily = new Map();
        for (const eng of engines) {
          const cid = getEngineStockCid(eng);
          const prev = minCidByFamily.get(eng.family);
          if (prev === undefined || cid < prev) minCidByFamily.set(eng.family, cid);
        }
        return copy.sort(
          (a, b) =>
            (minCidByFamily.get(a) ?? Number.POSITIVE_INFINITY) -
              (minCidByFamily.get(b) ?? Number.POSITIVE_INFINITY) ||
            naturalCompare(a, b)
        );
      }
      case 'cid-desc': {
        const maxCidByFamily = new Map();
        for (const eng of engines) {
          const cid = getEngineStockCid(eng);
          const prev = maxCidByFamily.get(eng.family);
          if (prev === undefined || cid > prev) maxCidByFamily.set(eng.family, cid);
        }
        return copy.sort(
          (a, b) => (maxCidByFamily.get(b) ?? 0) - (maxCidByFamily.get(a) ?? 0) || naturalCompare(a, b)
        );
      }
      case 'year-asc':
        return copy.sort((a, b) => (familyIntroYears[a] ?? 9999) - (familyIntroYears[b] ?? 9999) || naturalCompare(a, b));
      case 'year-desc':
        return copy.sort((a, b) => (familyIntroYears[b] ?? 0) - (familyIntroYears[a] ?? 0) || naturalCompare(a, b));
      case 'name-asc':
        return copy.sort((a, b) => naturalCompare(a, b));
      case 'name-desc':
        return copy.sort((a, b) => naturalCompare(b, a));
      case 'default':
      default:
        return copy;
    }
  }

  function roundToPrecision(value, decimals) {
    const factor = 10 ** decimals;
    return Math.round(value * factor) / factor;
  }

  function roundLengthForUnit(inches, unit) {
    return unit === 'imperial'
      ? roundToPrecision(inches, 3)
      : roundToPrecision(inToMm(inches), 2);
  }

  function computeMetricExtremums(values, epsilon = 1e-6) {
    const result = values.map(() => 'neutral');
    const valid = [];
    for (let i = 0; i < values.length; i += 1) {
      const val = values[i];
      if (val !== undefined && Number.isFinite(val)) valid.push({ index: i, value: val });
    }
    if (valid.length < 2) return result;
    let min = valid[0].value;
    let max = valid[0].value;
    for (let i = 1; i < valid.length; i += 1) {
      if (valid[i].value < min) min = valid[i].value;
      if (valid[i].value > max) max = valid[i].value;
    }
    if (max - min <= epsilon) return result;
    for (const entry of valid) {
      if (Math.abs(entry.value - max) <= epsilon) result[entry.index] = 'highest';
      else if (Math.abs(entry.value - min) <= epsilon) result[entry.index] = 'lowest';
    }
    return result;
  }

  function getComparisonMetricHighlights(builds, unit) {
    const baselineCid = builds.length > 0 ? builds[0].cid : 0;
    return {
      baseBore: computeMetricExtremums(builds.map((b) => roundLengthForUnit(b.baseBoreIn, unit))),
      overbore: computeMetricExtremums(builds.map((b) => roundLengthForUnit(b.overboreIn, unit))),
      effectiveBore: computeMetricExtremums(builds.map((b) => roundLengthForUnit(b.effectiveBoreIn, unit))),
      stroke: computeMetricExtremums(builds.map((b) => roundLengthForUnit(b.strokeIn, unit))),
      deckHeight: computeMetricExtremums(
        builds.map((b) => (b.deckHeightIn !== undefined ? roundLengthForUnit(b.deckHeightIn, unit) : undefined))
      ),
      cid: computeMetricExtremums(builds.map((b) => roundToPrecision(b.cid, 2))),
      cc: computeMetricExtremums(builds.map((b) => Math.round(b.cc))),
      boreStrokeRatio: computeMetricExtremums(builds.map((b) => roundToPrecision(b.boreStrokeRatio, 3))),
      rodStrokeRatio: computeMetricExtremums(
        builds.map((b) => (b.rodStrokeRatio !== undefined ? roundToPrecision(b.rodStrokeRatio, 3) : undefined))
      ),
      maxRodAngle: computeMetricExtremums(
        builds.map((b) => (b.maxRodAngleDeg !== undefined ? roundToPrecision(b.maxRodAngleDeg, 1) : undefined))
      ),
      avgPistonSpeed: computeMetricExtremums(
        builds.map((b) => {
          if (b.avgPistonSpeedFpm === undefined) return undefined;
          return unit === 'imperial' ? Math.round(b.avgPistonSpeedFpm) : roundToPrecision(b.avgPistonSpeedFpm * FPM_TO_MPS, 1);
        })
      ),
      boostPsi: computeMetricExtremums(
        builds.map((b) => {
          if (!b.drivetrainLabel || b.boostPsi === undefined) return undefined;
          if (b.boostPsi <= 0.05) return 0;
          return unit === 'imperial'
            ? roundToPrecision(b.boostPsi, 1)
            : roundToPrecision(psiToBar(b.boostPsi), 2);
        })
      ),
      peakRpm: computeMetricExtremums(
        builds.map((b) => (b.drivetrainLabel && b.peakRpm !== undefined ? Math.round(b.peakRpm) : undefined))
      ),
      outputPower: computeMetricExtremums(
        builds.map((b) => {
          if (b.flywheelHp === undefined || b.flywheelTorqueLbFt === undefined) return undefined;
          const lossPct = b.drivetrainLossPct ?? 0;
          const hasLoss = lossPct > 0.0001;
          const rawHp = hasLoss ? (b.wheelHp ?? b.flywheelHp * (1 - lossPct)) : b.flywheelHp;
          return unit === 'imperial' ? Math.round(rawHp) : Math.round(rawHp * HP_TO_KW);
        })
      ),
      outputTorque: computeMetricExtremums(
        builds.map((b) => {
          if (b.flywheelHp === undefined || b.flywheelTorqueLbFt === undefined) return undefined;
          const lossPct = b.drivetrainLossPct ?? 0;
          const hasLoss = lossPct > 0.0001;
          const rawTq = hasLoss ? (b.wheelTorqueLbFt ?? b.flywheelTorqueLbFt * (1 - lossPct)) : b.flywheelTorqueLbFt;
          return unit === 'imperial' ? Math.round(rawTq) : Math.round(rawTq * LB_FT_TO_NM);
        })
      ),
      baselineDelta: computeMetricExtremums(
        builds.map((b, idx) => {
          if (idx === 0) return undefined;
          const deltaCid = b.cid - baselineCid;
          return unit === 'imperial' ? roundToPrecision(deltaCid, 2) : Math.round(deltaCid * CID_TO_CC);
        })
      ),
    };
  }

  global.CIDCalc = {
    INCH_TO_MM,
    CID_TO_CC,
    CID_PER_LITER,
    LB_FT_TO_NM,
    PSI_PER_BAR,
    HP_TO_KW,
    FPM_TO_MPS,
    OVERBORE_PRESETS_IN,
    POWER_BUILD_TIERS,
    HEAD_TIERS,
    CAM_PROFILES,
    DIESEL_BUILD_TIERS,
    HEAD_MATERIALS,
    METH_NITRO_BLEND_PRESETS,
    FUEL_DELIVERY_OPTIONS,
    ASPIRATION_OPTIONS,
    FUEL_TYPES,
    PUMP_ADDITIVE_MODES,
    DRIVETRAIN_OPTIONS,
    isDieselFuelId,
    isMethNitroFuelId,
    mapLegacyTierId,
    resolveEffectiveBuildTier,
    psiToBar,
    barToPsi,
    inToMm,
    mmToIn,
    isRwdDrivetrain,
    formatPowerTierLabel,
    calculatePowerEstimate,
    evaluateFuelAndKnock,
    estimateRpmWindows,
    calculatePistonSpeedFpm,
    getMaxRodAngleClass,
    getPistonSpeedStatus,
    calculateDisplacement,
    formatLength,
    getRodStrokeRatioClass,
    formatOverbore,
    formatSwapText,
    formatComparisonClipboardText,
    replaceBuildInComparison,
    getEngineStockCid,
    sortEngines,
    sortEngineFamilies,
    computeMetricExtremums,
    getComparisonMetricHighlights,
  };
})(window);
