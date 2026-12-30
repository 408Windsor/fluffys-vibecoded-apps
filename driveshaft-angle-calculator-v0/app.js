(function () {
  'use strict';

  /* --------------------------------------------------------------------
     1. STATE, UNITS & CONSTANTS
     -------------------------------------------------------------------- */
  const STORAGE_KEY = 'driveshaft_calc_v0_state_v1';
  const SLOTS_STORAGE_KEY = 'driveshaft_calc_v0_slots_v1';
  const MAX_SAVED_SLOTS = 12;
  const IN_TO_MM = 25.4;
  const MPH_TO_KMH = 1.60934;

  const DEFAULT_STATE = {
    unit: 'imperial',       // 'imperial' (in, MPH) | 'metric' (mm, km/h)
    activePreset: 'sn95_stock',
    arch: 'single',         // 'single' | 'hybrid_cv' | 'twopiece'
    phase2Piece: 'inphase', // 'inphase' | '90deg'
    susp: '4link',          // '4link' | '3link' | 'torquearm' | 'leaf' | 'irs'
    bushing: 'rubber',      // 'rubber' | 'poly' | 'solid'

    plane: 'side',          // 'side' | 'top'
    exag: 1,                // 1 | 3 | 5
    scenario: 'static',     // 'static' | 'cruise' | 'launch' | 'decel'
    showGhost: true,

    // Unambiguous static angles
    transMag: 3.0,
    transDir: 'down',       // 'down' (Tail Down) | 'up' (Tail Up)

    shaft1Mag: 1.5,
    shaft1Dir: 'down',      // 'down' (Slopes Down to Rear) | 'up' (Slopes Up - Lowered)

    shaft2Mag: 0.5,
    shaft2Dir: 'down',

    pinionMag: 2.5,
    pinionDir: 'up',        // 'up' (Nose Up) | 'down' (Nose Down)

    // 3D Lateral Offset
    enable3D: false,
    horizFront: 1.2,
    horizRear: 1.2,

    // Dynamic Load (canonical inches)
    pinionClimb: 0.0,       // degrees (+nose up)
    squat: 0.0,             // inches (+squat compression, -lift)
    mountSpan: 26.0,        // inches (Engine-to-Trans mount span)

    // Gearing & Critical Speed (canonical inches / MPH)
    rpmMode: 'speed',       // 'speed' | 'engine'
    axleRatio: 3.27,
    tireDia: 25.7,          // 245/45R17 stock SN95 GT (~25.68")
    targetMph: 70,
    engineRpm: 6000,
    transGear: 1.00,

    material: 'steel',      // 'aluminum' | 'steel' | 'chromoly' | 'carbon'
    tubeOd: 3.0,            // SN95 OEM steel 3.0" OD
    tubeWall: 0.065,        // SN95 OEM steel 0.065" wall
    shaftLength: 45.5       // SN95/Foxbody manual T5/T45 C-to-C
  };

  const state = Object.assign({}, DEFAULT_STATE);

  const MATERIAL_K = {
    steel: 4.705e6,
    aluminum: 4.677e6,
    chromoly: 4.743e6,
    carbon: 6.500e6
  };

  const MATERIAL_LABELS = {
    steel: 'DOM / OEM Steel',
    aluminum: '6061-T6 Aluminum',
    chromoly: '4130 Chromoly',
    carbon: 'Carbon Fiber'
  };

  const ARCH_LABELS = {
    single: '1-Piece Classic (2 U-Joints)',
    hybrid_cv: '1-Piece Hybrid (Front U-Joint + Rear CV)',
    twopiece: '2-Piece OEM (Center Support Bearing)'
  };

  const SCENARIO_LABELS = {
    static: 'Static (Ride Height)',
    cruise: 'Highway Cruise',
    launch: 'Hard Launch / WOT',
    decel: 'Engine Braking / Decel'
  };

  const BUSHING_LABELS = {
    rubber: 'Rubber (OEM)',
    poly: 'Polyurethane (Street/Strip)',
    solid: 'Spherical / Solid (Race)'
  };

  const PRESET_LABELS = {
    sn95_stock: 'Stock SN95/Foxbody (4-Link OEM)',
    sn95: 'Lowered 4-Link Street/Strip (SN95/Foxbody)',
    classic_leaf_stock: 'Classic Leaf-Sprung Street (OEM)',
    muscle_leaf: 'Classic Muscle Car (Leaf-Spring Drag)',
    irs_cv: 'Modern IRS Sports Car (1-Piece CV Swap)',
    drone_bad: 'Lowered Car Highway Drone (Mismatch)',
    oem_2pc: '2-Piece OEM Sports Coupe / Sedan'
  };

  // Factory-researched baseline presets (canonical inches & MPH)
  const CAR_PRESETS = {
    sn95_stock: {
      // 1994–1998 Mustang GT / Foxbody 8.8" manual OEM specs:
      // 2–3.5° trans down, 1–3° shaft down, 1–2.5° pinion up (Z-config parallel),
      // 3.0" OD x 0.065" welded steel, 45.5" C-to-C, 3.27 gear, 245/45R17 (25.68"), rubber bushings.
      arch: 'single', phase2Piece: 'inphase', susp: '4link', bushing: 'rubber',
      transMag: 3.0, transDir: 'down', shaft1Mag: 1.5, shaft1Dir: 'down', shaft2Mag: 0.5, shaft2Dir: 'down',
      pinionMag: 2.5, pinionDir: 'up', mountSpan: 26.0,
      material: 'steel', tubeOd: 3.0, tubeWall: 0.065, shaftLength: 45.5,
      axleRatio: 3.27, tireDia: 25.7, targetMph: 70, engineRpm: 6000, transGear: 1.00
    },
    sn95: {
      arch: 'single', phase2Piece: 'inphase', susp: '4link', bushing: 'poly',
      transMag: 2.5, transDir: 'down', shaft1Mag: 0.5, shaft1Dir: 'down', shaft2Mag: 0.5, shaft2Dir: 'down',
      pinionMag: 1.0, pinionDir: 'up', mountSpan: 26.0,
      material: 'aluminum', tubeOd: 3.5, tubeWall: 0.125, shaftLength: 45.5,
      axleRatio: 3.73, tireDia: 26.0, targetMph: 70, engineRpm: 6500, transGear: 1.00
    },
    classic_leaf_stock: {
      // Classic 1967 Mustang / 1969 Camaro stock V8 leaf-spring cruiser:
      // 2–4° trans down, 1–3° shaft down, 2–4° pinion up (parallel street spec),
      // 2.75" OD x 0.065" OEM steel, ~50.5" C-to-C (49.56" Camaro / 50.75–51" Mustang), 3.08 gear, 26" tire.
      arch: 'single', phase2Piece: 'inphase', susp: 'leaf', bushing: 'rubber',
      transMag: 3.0, transDir: 'down', shaft1Mag: 1.5, shaft1Dir: 'down', shaft2Mag: 0.5, shaft2Dir: 'down',
      pinionMag: 3.0, pinionDir: 'up', mountSpan: 26.0,
      material: 'steel', tubeOd: 2.75, tubeWall: 0.065, shaftLength: 50.5,
      axleRatio: 3.08, tireDia: 26.0, targetMph: 65, engineRpm: 5500, transGear: 1.00
    },
    muscle_leaf: {
      arch: 'single', phase2Piece: 'inphase', susp: 'leaf', bushing: 'rubber',
      transMag: 3.0, transDir: 'down', shaft1Mag: 1.5, shaft1Dir: 'down', shaft2Mag: 0.5, shaft2Dir: 'down',
      pinionMag: 1.0, pinionDir: 'down', mountSpan: 26.0,
      material: 'steel', tubeOd: 3.0, tubeWall: 0.083, shaftLength: 52.0,
      axleRatio: 4.10, tireDia: 28.0, targetMph: 70, engineRpm: 6500, transGear: 1.00
    },
    irs_cv: {
      arch: 'hybrid_cv', phase2Piece: 'inphase', susp: 'irs', bushing: 'poly',
      transMag: 1.5, transDir: 'down', shaft1Mag: 0.5, shaft1Dir: 'up', shaft2Mag: 0.5, shaft2Dir: 'down',
      pinionMag: 1.5, pinionDir: 'up', mountSpan: 26.0,
      material: 'aluminum', tubeOd: 3.5, tubeWall: 0.125, shaftLength: 50.0,
      axleRatio: 3.55, tireDia: 27.0, targetMph: 75, engineRpm: 7000, transGear: 1.00
    },
    drone_bad: {
      arch: 'single', phase2Piece: 'inphase', susp: '4link', bushing: 'poly',
      transMag: 3.0, transDir: 'down', shaft1Mag: 1.0, shaft1Dir: 'up', shaft2Mag: 0.5, shaft2Dir: 'down',
      pinionMag: 2.5, pinionDir: 'up', mountSpan: 26.0,
      material: 'steel', tubeOd: 3.0, tubeWall: 0.083, shaftLength: 48.0,
      axleRatio: 3.73, tireDia: 26.0, targetMph: 75, engineRpm: 6500, transGear: 1.00
    },
    oem_2pc: {
      arch: 'twopiece', phase2Piece: 'inphase', susp: 'irs', bushing: 'rubber',
      transMag: 2.0, transDir: 'down', shaft1Mag: 1.5, shaft1Dir: 'down', shaft2Mag: 0.5, shaft2Dir: 'down',
      pinionMag: 1.5, pinionDir: 'up', mountSpan: 26.0,
      material: 'steel', tubeOd: 2.75, tubeWall: 0.083, shaftLength: 32.0,
      axleRatio: 3.27, tireDia: 26.5, targetMph: 70, engineRpm: 6500, transGear: 1.00
    }
  };

  const SPICER_RPM_TABLE = [
    [1500, 11.5], [2000, 8.6], [2500, 7.0], [3000, 5.8],
    [3500, 5.0],  [4000, 4.2], [4500, 3.7], [5000, 3.2],
    [5500, 2.8],  [6000, 2.5], [7000, 2.0], [8500, 1.5]
  ];

  // Estimated WOT pinion climb (degrees) by suspension & bushing stiffness
  const WOT_WRAP_MAP = {
    '4link':     { rubber: 2.5, poly: 1.5, solid: 0.5 },
    '3link':     { rubber: 2.2, poly: 1.2, solid: 0.4 },
    'torquearm': { rubber: 2.0, poly: 1.0, solid: 0.4 },
    'leaf':      { rubber: 4.0, poly: 3.0, solid: 2.0 },
    'irs':       { rubber: 0.8, poly: 0.3, solid: 0.1 }
  };

  const SUSP_LABELS = {
    '4link': '4-Link Solid Axle',
    '3link': '3-Link + Panhard/Watts',
    'torquearm': 'Torque Arm',
    'leaf': 'Leaf Springs',
    'irs': 'IRS (Independent Rear)'
  };

  const $ = (id) => document.getElementById(id);
  const canvas = $('chassisCanvas');
  const ctx = canvas.getContext('2d');
  let toastTimer = null;
  let lastRender = null;
  let jointHitTargets = [];
  let hoveredJointId = null;
  let pinnedJointId = null;
  let savedSlots = loadSavedSlots();
  let selectedSlotIds = [];
  let lastBasePresetKey = 'sn95_stock';
  let activeSliderCount = 0;
  let canvasRafId = null;
  let pendingCanvasArgs = null;

  function scheduleSliderCanvasDraw(loadRes, staticRes, spicerLimit, diag) {
    pendingCanvasArgs = [loadRes, staticRes, spicerLimit, diag];
    if (canvasRafId !== null) return;
    canvasRafId = requestAnimationFrame(() => {
      canvasRafId = null;
      if (pendingCanvasArgs) {
        const args = pendingCanvasArgs;
        pendingCanvasArgs = null;
        drawCanvas(args[0], args[1], args[2], args[3]);
      }
    });
  }

  function isLightTheme() {
    return document.documentElement.getAttribute('data-theme') === 'light';
  }

  function isMetric() {
    return state.unit === 'metric';
  }

  function fmtLen(inches, decIn, decMm) {
    if (isMetric()) return `${(inches * IN_TO_MM).toFixed(decMm !== undefined ? decMm : 1)} mm`;
    return `${inches.toFixed(decIn !== undefined ? decIn : 2)}"`;
  }

  function fmtLenBoth(inches) {
    const inStr = `${inches.toFixed(2)}"`;
    const mmStr = `${(inches * IN_TO_MM).toFixed(1)} mm`;
    return isMetric() ? `${mmStr} (${inStr})` : `${inStr} (${mmStr})`;
  }

  function fmtSpeed(mph) {
    if (isMetric()) return `${Math.round(mph * MPH_TO_KMH)} km/h`;
    return `${Math.round(mph)} MPH`;
  }

  function toDispLen(inches, decMm) {
    return isMetric() ? +(inches * IN_TO_MM).toFixed(decMm !== undefined ? decMm : 1) : inches;
  }

  function fromDispLen(val) {
    return isMetric() ? val / IN_TO_MM : val;
  }

  function toDispSpeed(mph) {
    return isMetric() ? Math.round(mph * MPH_TO_KMH) : Math.round(mph);
  }

  function fromDispSpeed(val) {
    return isMetric() ? val / MPH_TO_KMH : val;
  }

  function esc(val) {
    return String(val == null ? '' : val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(msg, durationMs) {
    const el = $('toastBanner');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, durationMs || 2600);
  }

  function flashButton(btn, tempLabel) {
    if (!btn) return;
    const span = btn.querySelector('span');
    if (!span) return;
    const orig = span.dataset.origLabel || span.textContent;
    span.dataset.origLabel = orig;
    span.textContent = tempLabel;
    btn.classList.add('btn-success');
    clearTimeout(btn._flashTimer);
    btn._flashTimer = setTimeout(() => {
      span.textContent = orig;
      btn.classList.remove('btn-success');
    }, 1800);
  }

  function copyTextToClipboard(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise((resolve, reject) => {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        if (ok) resolve();
        else reject(new Error('execCommand failed'));
      } catch (err) {
        reject(err);
      }
    });
  }

  /* --------------------------------------------------------------------
     2. PERSISTENCE (localStorage), SAVED SLOTS & URL HASH
     -------------------------------------------------------------------- */
  const VALID_ENUMS = {
    unit: ['imperial', 'metric'],
    arch: ['single', 'hybrid_cv', 'twopiece'],
    phase2Piece: ['inphase', '90deg'],
    susp: ['4link', '3link', 'torquearm', 'leaf', 'irs'],
    bushing: ['rubber', 'poly', 'solid'],
    plane: ['side', 'top'],
    exag: [1, 3, 5],
    scenario: ['static', 'cruise', 'launch', 'decel'],
    transDir: ['down', 'up'],
    shaft1Dir: ['down', 'up'],
    shaft2Dir: ['down', 'up'],
    pinionDir: ['up', 'down'],
    rpmMode: ['speed', 'engine'],
    material: ['aluminum', 'steel', 'chromoly', 'carbon']
  };

  function clampNum(val, min, max, fallback) {
    const n = parseFloat(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  function sanitizePatch(raw) {
    if (!raw || typeof raw !== 'object') return {};
    const out = {};

    if (raw.activePreset === null || (typeof raw.activePreset === 'string' && CAR_PRESETS[raw.activePreset])) {
      out.activePreset = raw.activePreset;
    }

    Object.keys(VALID_ENUMS).forEach((k) => {
      if (raw[k] === undefined) return;
      const candidate = k === 'exag' ? parseInt(raw[k], 10) : String(raw[k]);
      if (VALID_ENUMS[k].includes(candidate)) out[k] = candidate;
    });

    if (raw.showGhost !== undefined) out.showGhost = raw.showGhost === true || raw.showGhost === '1' || raw.showGhost === 'true';
    if (raw.enable3D !== undefined) out.enable3D = raw.enable3D === true || raw.enable3D === '1' || raw.enable3D === 'true';

    const ranges = {
      transMag: [0, 10],
      shaft1Mag: [0, 12],
      shaft2Mag: [0, 12],
      pinionMag: [0, 10],
      horizFront: [0, 10],
      horizRear: [0, 10],
      pinionClimb: [-2, 7],
      squat: [-2, 3],
      mountSpan: [12, 42],
      axleRatio: [2.2, 6.0],
      tireDia: [20, 34],
      targetMph: [10, 240],
      engineRpm: [1000, 10000],
      transGear: [0.5, 4.0],
      tubeOd: [2.5, 4.5],
      tubeWall: [0.065, 0.134],
      shaftLength: [20, 72]
    };

    Object.keys(ranges).forEach((k) => {
      if (raw[k] !== undefined) {
        const [min, max] = ranges[k];
        out[k] = clampNum(raw[k], min, max, DEFAULT_STATE[k]);
      }
    });

    return out;
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {}
  }

  function loadStateFromStorage() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      const patch = sanitizePatch(parsed);
      if (Object.keys(patch).length === 0) return false;
      Object.assign(state, patch);
      if (state.activePreset && CAR_PRESETS[state.activePreset]) {
        lastBasePresetKey = state.activePreset;
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  function loadSavedSlots() {
    try {
      const raw = localStorage.getItem(SLOTS_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((s) => s && typeof s.id === 'string' && typeof s.name === 'string' && s.state).slice(0, MAX_SAVED_SLOTS);
    } catch (e) {
      return [];
    }
  }

  function persistSavedSlots() {
    try {
      localStorage.setItem(SLOTS_STORAGE_KEY, JSON.stringify(savedSlots));
    } catch (e) {}
  }

  function encodeStateToHash() {
    const p = new URLSearchParams();
    p.set('v', '2');
    p.set('un', isMetric() ? 'm' : 'i');
    if (state.activePreset) p.set('pr', state.activePreset);
    p.set('a', state.arch);
    p.set('ph', state.phase2Piece);
    p.set('su', state.susp);
    p.set('bu', state.bushing);
    p.set('pl', state.plane);
    p.set('ex', String(state.exag));
    p.set('sc', state.scenario);
    p.set('gh', state.showGhost ? '1' : '0');
    p.set('tm', state.transMag.toFixed(1));
    p.set('td', state.transDir);
    p.set('s1m', state.shaft1Mag.toFixed(1));
    p.set('s1d', state.shaft1Dir);
    p.set('s2m', state.shaft2Mag.toFixed(1));
    p.set('s2d', state.shaft2Dir);
    p.set('pm', state.pinionMag.toFixed(1));
    p.set('pd', state.pinionDir);
    p.set('d3', state.enable3D ? '1' : '0');
    p.set('hf', state.horizFront.toFixed(1));
    p.set('hr', state.horizRear.toFixed(1));
    p.set('pc', state.pinionClimb.toFixed(1));
    p.set('sq', state.squat.toFixed(2));
    p.set('ms', state.mountSpan.toFixed(2));
    p.set('rm', state.rpmMode);
    p.set('ar', String(state.axleRatio));
    p.set('ti', state.tireDia.toFixed(2));
    p.set('mp', state.targetMph.toFixed(1));
    p.set('er', String(state.engineRpm));
    p.set('tg', String(state.transGear));
    p.set('mt', state.material);
    p.set('od', state.tubeOd.toFixed(3));
    p.set('wl', state.tubeWall.toFixed(3));
    p.set('sl', state.shaftLength.toFixed(2));
    return p.toString();
  }

  function loadStateFromHash() {
    const rawHash = window.location.hash ? window.location.hash.replace(/^#/, '') : '';
    if (!rawHash || rawHash.indexOf('=') === -1) return false;
    const p = new URLSearchParams(rawHash);
    if (!p.has('a') && !p.has('tm') && !p.has('pm')) return false;

    const raw = {};
    const map = {
      pr: 'activePreset',
      a: 'arch',
      ph: 'phase2Piece',
      su: 'susp',
      bu: 'bushing',
      pl: 'plane',
      ex: 'exag',
      sc: 'scenario',
      gh: 'showGhost',
      tm: 'transMag',
      td: 'transDir',
      s1m: 'shaft1Mag',
      s1d: 'shaft1Dir',
      s2m: 'shaft2Mag',
      s2d: 'shaft2Dir',
      pm: 'pinionMag',
      pd: 'pinionDir',
      d3: 'enable3D',
      hf: 'horizFront',
      hr: 'horizRear',
      pc: 'pinionClimb',
      sq: 'squat',
      ms: 'mountSpan',
      rm: 'rpmMode',
      ar: 'axleRatio',
      ti: 'tireDia',
      mp: 'targetMph',
      er: 'engineRpm',
      tg: 'transGear',
      mt: 'material',
      od: 'tubeOd',
      wl: 'tubeWall',
      sl: 'shaftLength'
    };

    if (p.has('un')) raw.unit = p.get('un') === 'm' ? 'metric' : 'imperial';
    Object.keys(map).forEach((shortKey) => {
      if (p.has(shortKey)) raw[map[shortKey]] = p.get(shortKey);
    });
    if (!p.has('pr')) raw.activePreset = null;

    const patch = sanitizePatch(raw);
    if (Object.keys(patch).length === 0) return false;
    Object.assign(state, patch);
    if (state.activePreset && CAR_PRESETS[state.activePreset]) {
      lastBasePresetKey = state.activePreset;
    }
    return true;
  }

  /* --------------------------------------------------------------------
     3. CORE ENGINEERING PHYSICS (parameterized for saved-slot comparison)
     -------------------------------------------------------------------- */
  function getSpicerMaxAngle(rpm) {
    if (rpm <= SPICER_RPM_TABLE[0][0]) return SPICER_RPM_TABLE[0][1];
    const last = SPICER_RPM_TABLE[SPICER_RPM_TABLE.length - 1];
    if (rpm >= last[0]) return last[1];
    for (let i = 0; i < SPICER_RPM_TABLE.length - 1; i++) {
      const [r1, a1] = SPICER_RPM_TABLE[i];
      const [r2, a2] = SPICER_RPM_TABLE[i + 1];
      if (rpm >= r1 && rpm <= r2) {
        return a1 + ((rpm - r1) / (r2 - r1)) * (a2 - a1);
      }
    }
    return 3.0;
  }

  function computeDriveshaftRpmFor(s) {
    if (s.rpmMode === 'speed') {
      return (s.targetMph * 336 * s.axleRatio) / Math.max(15, s.tireDia);
    }
    return s.engineRpm / Math.max(0.3, s.transGear);
  }

  function computeCriticalSpeedFor(s) {
    const L = Math.max(20, s.shaftLength);
    const OD = Math.max(1.5, s.tubeOd);
    const ID = Math.max(0.2, OD - 2 * s.tubeWall);
    const K = MATERIAL_K[s.material] || 4.705e6;
    const Nc = (K * Math.sqrt(OD * OD + ID * ID)) / (L * L);
    const safeMax = Nc * 0.80;
    const safeMph = (safeMax * Math.max(15, s.tireDia)) / (336 * Math.max(1.0, s.axleRatio));
    return { Nc, safeMax, safeMph, ID };
  }

  function computeAnglesFor(s, applyLoad) {
    const phiT = s.transDir === 'down' ? -s.transMag : s.transMag;
    const phiD1Static = s.shaft1Dir === 'down' ? -s.shaft1Mag : s.shaft1Mag;
    const phiD2Static = s.shaft2Dir === 'down' ? -s.shaft2Mag : s.shaft2Mag;
    const phiPStatic = s.pinionDir === 'up' ? -s.pinionMag : s.pinionMag;

    const effectiveSquat = (applyLoad && s.susp !== 'irs') ? s.squat : 0;
    const squatDeg = Math.atan2(effectiveSquat, Math.max(20, s.shaftLength)) * (180 / Math.PI);
    const climbDeg = applyLoad ? s.pinionClimb : 0;

    const phiD1 = s.arch === 'twopiece' ? phiD1Static : (phiD1Static + squatDeg);
    const phiD2 = phiD2Static + squatDeg;
    const phiP = phiPStatic - climbDeg;
    const preload = phiT - phiP;

    const h1 = s.enable3D ? s.horizFront : 0;
    const h2 = s.enable3D ? s.horizRear : 0;

    if (s.arch === 'twopiece') {
      const d1 = phiD1 - phiT;
      const d2 = phiD2 - phiD1;
      const d3 = phiP - phiD2;

      const b1 = Math.hypot(Math.abs(d1), h1);
      const b2 = Math.hypot(Math.abs(d2), (h1 + h2) * 0.5);
      const b3 = Math.hypot(Math.abs(d3), h2);

      const thetaEq = s.phase2Piece === 'inphase'
        ? Math.sqrt(Math.abs(b1 * b1 - b2 * b2 + b3 * b3))
        : Math.sqrt(Math.abs(b1 * b1 + b2 * b2 - b3 * b3));

      return {
        phiT, phiD1, phiD2, phiP, squatDeg, climbDeg, preload,
        d1, d2, d3, b1, b2, b3,
        cancelErr: thetaEq,
        thetaEq,
        maxUJoint: Math.max(b1, b2, b3),
        layoutBadge: s.phase2Piece === 'inphase' ? '2-Piece (In-Phase)' : '2-Piece (90° Phased)'
      };
    }

    const d1 = phiD1 - phiT;
    const d2 = phiP - phiD1;
    const b1 = Math.hypot(Math.abs(d1), h1);
    const b2 = Math.hypot(Math.abs(d2), h2);

    let layoutBadge = 'Inline / Straight';
    if (s.arch === 'hybrid_cv') {
      layoutBadge = '1-Piece Hybrid (Front U-Joint + Rear CV)';
    } else if (Math.min(b1, b2) < 0.5) {
      layoutBadge = 'Zero-Angle Warning (< 0.5° Brinelling Risk)';
    } else if (d1 * d2 < -0.005) {
      layoutBadge = 'Z-Config / Parallel [Preferred]';
    } else if (d1 * d2 > 0.005) {
      layoutBadge = 'W-Config / Broken-Back [Caution]';
    }

    const cancelErr = s.arch === 'hybrid_cv' ? b1 : Math.abs(b1 - b2);
    const thetaEq = s.arch === 'hybrid_cv' ? b1 : Math.sqrt(Math.abs(b1 * b1 - b2 * b2));
    const maxUJoint = s.arch === 'hybrid_cv' ? b1 : Math.max(b1, b2);

    return {
      phiT, phiD1, phiD2: phiD1, phiP, squatDeg, climbDeg, preload,
      d1, d2, d3: 0, b1, b2, b3: 0,
      cancelErr, thetaEq, maxUJoint, layoutBadge
    };
  }

  function getRearSuspActionText(s, dirPinion, absDiff) {
    if (s.susp === '4link') {
      return `Adjust upper control arms (UCA) — <strong>${dirPinion === 'UP' ? 'lengthen UCA (or shorten LCA)' : 'shorten UCA (or lengthen LCA)'}</strong> to rotate pinion nose <strong>${dirPinion} by ${absDiff.toFixed(1)}°</strong>.`;
    }
    if (s.susp === '3link') {
      return `Turn the adjustable upper 3rd-link turnbuckle to rotate pinion nose <strong>${dirPinion} by ${absDiff.toFixed(1)}°</strong>.`;
    }
    if (s.susp === 'torquearm') {
      return `Adjust the Torque Arm pinion adjuster / rod-end to rotate pinion nose <strong>${dirPinion} by ${absDiff.toFixed(1)}°</strong>.`;
    }
    if (s.susp === 'leaf') {
      return `Install <strong>${absDiff.toFixed(1)}° steel tapered axle wedge shims</strong> between the leaf springs and spring perches (thick end toward ${dirPinion === 'UP' ? 'rear' : 'front'}) to rotate pinion nose <strong>${dirPinion}</strong>.`;
    }
    return `IRS diff is chassis-mounted; inspect rear diff bushings/mounts for sag or install offset diff bushings to tilt pinion <strong>${dirPinion} by ${absDiff.toFixed(1)}°</strong>.`;
  }

  function evaluateDiagnosticsFor(s, res, rpm, spicerLimit, crit) {
    const checks = [];
    const advice = [];
    let worst = 'pass';

    const elevate = (st) => {
      if (st === 'fail') worst = 'fail';
      else if (st === 'warn' && worst === 'pass') worst = 'warn';
    };

    if (s.arch === 'single') {
      const cSt = res.cancelErr > 1.0 ? 'fail' : (res.cancelErr > 0.5 ? 'warn' : 'pass');
      elevate(cSt);
      checks.push({
        title: 'U-Joint Torsional Cancellation |β₁ - β₂|',
        desc: `${res.cancelErr.toFixed(2)}° difference (Ideal ≤ 0.5°, Max 1.0° for vibration-free highway cruise).`,
        status: cSt
      });

      const isW = res.layoutBadge.includes('W-Config');
      const isZero = Math.min(res.b1, res.b2) < 0.5;
      const gSt = isW ? 'warn' : (isZero ? 'warn' : 'pass');
      elevate(gSt);
      checks.push({
        title: 'Driveline Geometry & Bearing Lubrication',
        desc: isW
          ? 'W-Config (Broken-Back) detected. Even if angles match, Z-Config (parallel axes) is preferred.'
          : isZero
            ? `Min U-joint angle is ${Math.min(res.b1, res.b2).toFixed(2)}° (< 0.5°). Needle bearings may brinell.`
            : `Healthy Z-Config with both joints ≥ 0.5° (min ${Math.min(res.b1, res.b2).toFixed(2)}°).`,
        status: gSt
      });

      const rSt = res.maxUJoint > spicerLimit ? 'fail' : (res.maxUJoint > spicerLimit * 0.85 ? 'warn' : 'pass');
      elevate(rSt);
      checks.push({
        title: `Spicer RPM Operating Limit (${Math.round(rpm)} RPM)`,
        desc: `Max U-joint angle ${res.maxUJoint.toFixed(2)}° vs ${spicerLimit.toFixed(1)}° continuous limit.`,
        status: rSt
      });
    } else if (s.arch === 'hybrid_cv') {
      const fSt = res.b1 > 3.0 ? 'fail' : (res.b1 > 1.5 ? 'warn' : 'pass');
      elevate(fSt);
      checks.push({
        title: 'Front U-Joint Working Angle (β₁)',
        desc: `β₁ = ${res.b1.toFixed(2)}° (Rear CV cancels rear fluctuation; keep front U-joint ≤ 1.5°–2.0° for smooth high-RPM operation).`,
        status: fSt
      });

      const cvSt = res.b2 > 8.0 ? 'fail' : (res.b2 > 6.0 ? 'warn' : 'pass');
      elevate(cvSt);
      checks.push({
        title: 'Rear Plunging CV Joint Limit (β₂)',
        desc: `β₂ = ${res.b2.toFixed(2)}° (Typical aftermarket high-speed plunging CV continuous limit ≤ 6°–8°).`,
        status: cvSt
      });

      const rSt = res.b1 > spicerLimit ? 'fail' : 'pass';
      elevate(rSt);
      checks.push({
        title: `Front U-Joint RPM Limit (${Math.round(rpm)} RPM)`,
        desc: `Front angle ${res.b1.toFixed(2)}° vs ${spicerLimit.toFixed(1)}° Spicer limit.`,
        status: rSt
      });
    } else {
      const eqSt = res.thetaEq > 3.0 ? 'fail' : (res.thetaEq > 1.5 ? 'warn' : 'pass');
      elevate(eqSt);
      checks.push({
        title: '2-Piece Spicer Equivalent Angle (θ_eq)',
        desc: `θ_eq = ${res.thetaEq.toFixed(2)}° (Target ≤ 1.5°, Max ≤ 3.0°).`,
        status: eqSt
      });

      const rSt = res.maxUJoint > spicerLimit ? 'fail' : 'pass';
      elevate(rSt);
      checks.push({
        title: `Max Joint Angle vs RPM (${Math.round(rpm)} RPM)`,
        desc: `Max working angle ${res.maxUJoint.toFixed(2)}° vs ${spicerLimit.toFixed(1)}° Spicer limit.`,
        status: rSt
      });
    }

    const wSt = rpm >= crit.Nc ? 'fail' : (rpm > crit.safeMax ? 'warn' : 'pass');
    elevate(wSt);
    checks.push({
      title: 'Driveshaft Critical Speed (Whip)',
      desc: `${Math.round(rpm)} RPM vs ${Math.round(crit.safeMax)} RPM (80% Safe Limit) — Max Safe Speed: ${fmtSpeed(crit.safeMph)}.`,
      status: wSt
    });

    const diffParallel = res.phiP - res.phiT;
    const absDiff = Math.abs(diffParallel);
    const dirPinion = diffParallel > 0 ? 'UP' : 'DOWN';
    const dirTrans = diffParallel > 0 ? 'UP' : 'DOWN';
    const shimIn = Math.tan((absDiff * Math.PI) / 180) * Math.max(10, s.mountSpan);
    const shimText = fmtLenBoth(shimIn);
    const spanText = fmtLen(s.mountSpan, 1, 0);

    if (s.arch === 'hybrid_cv') {
      if (res.b1 <= 1.5 && res.b2 <= 6.0) {
        advice.push(`1-Piece Hybrid CV setup is dialed in (Front U-Joint ${res.b1.toFixed(2)}°, Rear CV ${res.b2.toFixed(2)}°).`);
      } else {
        if (res.b1 > 1.5) {
          const transAdj = Math.abs(res.d1);
          const tDir = res.d1 > 0 ? 'UP' : 'DOWN';
          const tShimIn = Math.tan((transAdj * Math.PI) / 180) * s.mountSpan;
          advice.push(`<strong>Transmission Crossmember Fix:</strong> Shim transmission tail <strong>${tDir} by ${transAdj.toFixed(1)}°</strong> (~${fmtLenBoth(tShimIn)} at ${spanText} mount span) to minimize front U-joint angle.`);
        }
        if (res.b2 > 6.0) {
          advice.push(`<strong>Rear CV Angle Warning:</strong> Rear plunging CV is at ${res.b2.toFixed(2)}° (continuous limit ≤ 6°–8°). Raise/lower diff height or tilt pinion closer to the driveshaft line.`);
        }
      }
    } else if (s.arch === 'twopiece') {
      if (res.thetaEq <= 1.5) {
        advice.push(`2-Piece driveline is well-balanced (θ_eq = ${res.thetaEq.toFixed(2)}°).`);
      } else {
        advice.push(`<strong>Center Support Bearing Fix:</strong> Shim the carrier bearing mount up/down in ${isMetric() ? '3 mm (1/8")' : '1/8" (3 mm)'} increments to balance β₁, β₂, and β₃, or toggle 90° Front Phasing to reduce θ_eq.`);
      }
    } else {
      if (absDiff <= 0.5 && res.cancelErr <= 0.5) {
        advice.push(`Driveline is parallel and well-cancelled (${res.cancelErr.toFixed(2)}° error). Ready for street/strip.`);
      } else {
        advice.push(`<strong>Rear Suspension Fix (${SUSP_LABELS[s.susp]}):</strong> ${getRearSuspActionText(s, dirPinion, absDiff)}`);
        advice.push(`<strong>Transmission Crossmember Fix:</strong> Shim trans mount <strong>${dirTrans} by ${absDiff.toFixed(1)}°</strong> — requires <strong>${shimText}</strong> spacer at your ${spanText} engine-to-trans mount span.`);
      }
    }

    return { checks, advice, worst, diffParallel, absDiff, dirPinion, dirTrans, shimIn };
  }

  function buildJointTooltipInfo(jointKey, res, diag, spicerLimit, isCv) {
    const labelMap = {
      j1: 'Front U-Joint (β₁)',
      j2: state.arch === 'twopiece' ? 'Center Carrier U-Joint (β₂)' : (isCv ? 'Rear Plunging CV (β₂)' : 'Rear U-Joint (β₂)'),
      j3: 'Rear U-Joint (β₃)'
    };
    const angle = jointKey === 'j1' ? res.b1 : (jointKey === 'j2' ? res.b2 : res.b3);
    const reasons = [];
    const actions = [];
    let status = 'pass';
    const bump = (st) => {
      if (st === 'fail') status = 'fail';
      else if (st === 'warn' && status === 'pass') status = 'warn';
    };

    if (isCv) {
      if (angle > 8) {
        bump('fail');
        reasons.push(`CV angle ${angle.toFixed(2)}° exceeds 8.0° continuous limit.`);
        actions.push('Reduce rear driveshaft slope or tilt pinion nose toward the driveshaft line.');
      } else if (angle > 6) {
        bump('warn');
        reasons.push(`CV angle ${angle.toFixed(2)}° is in the marginal 6°–8° zone.`);
        actions.push('Consider tilting the pinion slightly toward the shaft for longer CV boot/race life.');
      } else {
        reasons.push(`Plunging CV operating at ${angle.toFixed(2)}° (within ≤ 6.0° continuous spec).`);
      }
    } else if (state.arch === 'hybrid_cv' && jointKey === 'j1') {
      if (angle > spicerLimit || angle > 3.0) {
        bump('fail');
        reasons.push(`Front U-joint ${angle.toFixed(2)}° exceeds recommended max (${Math.min(3.0, spicerLimit).toFixed(1)}°).`);
        const tDir = res.d1 > 0 ? 'UP' : 'DOWN';
        const tShimIn = Math.tan((Math.abs(res.d1) * Math.PI) / 180) * state.mountSpan;
        actions.push(`Shim trans tail <strong>${tDir} by ${Math.abs(res.d1).toFixed(1)}°</strong> (~${fmtLenBoth(tShimIn)} at ${fmtLen(state.mountSpan, 1, 0)} span).`);
      } else if (angle > 1.5) {
        bump('warn');
        reasons.push(`Front U-joint ${angle.toFixed(2)}° is above ideal 1.5° for hybrid CV swap.`);
        const tDir = res.d1 > 0 ? 'UP' : 'DOWN';
        actions.push(`Shim trans tail ${tDir} by ${Math.abs(res.d1).toFixed(1)}° to bring β₁ closer to 0.5°–1.5°.`);
      } else {
        reasons.push(`Front U-joint operating smoothly at ${angle.toFixed(2)}°.`);
      }
    } else {
      // Standard U-joint (1-piece or 2-piece)
      if (angle > spicerLimit) {
        bump('fail');
        reasons.push(`Working angle ${angle.toFixed(2)}° exceeds Spicer ${spicerLimit.toFixed(1)}° limit at current RPM.`);
      }
      if (state.arch === 'single') {
        if (res.cancelErr > 1.0) {
          bump('fail');
          reasons.push(`U-joint cancellation mismatch |β₁ - β₂| = ${res.cancelErr.toFixed(2)}° (max 1.0°).`);
        } else if (res.cancelErr > 0.5) {
          bump('warn');
          reasons.push(`Cancellation mismatch |β₁ - β₂| = ${res.cancelErr.toFixed(2)}° (ideal ≤ 0.5°).`);
        }
        if (angle < 0.5) {
          bump('warn');
          reasons.push(`Angle ${angle.toFixed(2)}° is below 0.5° — risk of needle bearing brinelling.`);
          actions.push('Increase angle slightly (0.5°–3.0°) so needle rollers rotate and lubricate.');
        }
        if (res.layoutBadge.includes('W-Config')) {
          bump('warn');
          reasons.push('W-Config (broken-back) geometry detected.');
        }
        if (diag.absDiff > 0.5 || res.cancelErr > 0.5) {
          if (jointKey === 'j1') {
            actions.push(`Shim trans mount <strong>${diag.dirTrans} by ${diag.absDiff.toFixed(1)}°</strong> (${fmtLenBoth(diag.shimIn)} at ${fmtLen(state.mountSpan, 1, 0)} span), or adjust the rear pinion.`);
          } else {
            actions.push(getRearSuspActionText(state, diag.dirPinion, diag.absDiff));
          }
        }
      } else {
        // 2-piece
        if (res.thetaEq > 3.0) {
          bump('fail');
          reasons.push(`2-piece equivalent angle θ_eq = ${res.thetaEq.toFixed(2)}° (max 3.0°).`);
          actions.push('Shim the center carrier bearing mount or test 90° Front Phasing.');
        } else if (res.thetaEq > 1.5) {
          bump('warn');
          reasons.push(`2-piece equivalent angle θ_eq = ${res.thetaEq.toFixed(2)}° (target ≤ 1.5°).`);
          actions.push('Fine-tune carrier bearing height in 1/8" (3 mm) shims.');
        }
      }

      if (reasons.length === 0) {
        reasons.push(`Working angle ${angle.toFixed(2)}° is optimal and properly cancelled.`);
      }
    }

    return {
      jointId: jointKey,
      title: labelMap[jointKey] || jointKey,
      angle,
      status,
      reason: reasons.join(' '),
      action: actions.length > 0 ? actions.join(' ') : 'No adjustment needed.'
    };
  }

  /* --------------------------------------------------------------------
     4. INTERACTIVE CAR CHASSIS CAD CANVAS (DARK/LIGHT + HOVER + PRINT-SAFE)
     -------------------------------------------------------------------- */
  function resizeCanvasAndMeasure() {
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(280, Math.round(rect.width));
    const h = Math.max(180, Math.round(rect.height));
    const targetW = Math.round(w * dpr);
    const targetH = Math.round(h * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { w, h };
  }

  function getCanvasPalette() {
    if (isLightTheme()) {
      return {
        grid: 'rgba(100, 116, 139, 0.18)',
        bodyStroke: 'rgba(71, 85, 105, 0.30)',
        floorLine: 'rgba(2, 132, 199, 0.28)',
        wheelStroke: 'rgba(71, 85, 105, 0.32)',
        datum: 'rgba(71, 85, 105, 0.35)',
        badgeBg: 'rgba(255, 255, 255, 0.94)',
        badgeBorder: 'rgba(2, 132, 199, 0.45)',
        cyan: '#0284c7',
        emerald: '#059669',
        amber: '#d97706',
        rose: '#e11d48',
        violet: '#7c3aed',
        violetFill: 'rgba(124, 58, 237, 0.14)',
        housingFill: '#e2e8f0',
        housingStroke: '#475569',
        ghostStroke: '#475569',
        mountFill: '#94a3b8',
        stubStroke: '#334155',
        shaftMain: '#0284c7',
        shaftHighlight: 'rgba(255, 255, 255, 0.55)',
        nodeBg: '#ffffff',
        labelText: '#1e293b',
        partText: '#334155',
        linkStroke: 'rgba(2, 132, 199, 0.6)'
      };
    }
    return {
      grid: 'rgba(33, 47, 70, 0.42)',
      bodyStroke: 'rgba(148, 163, 184, 0.14)',
      floorLine: 'rgba(34, 211, 238, 0.14)',
      wheelStroke: 'rgba(148, 163, 184, 0.22)',
      datum: 'rgba(148, 163, 184, 0.22)',
      badgeBg: 'rgba(8, 12, 19, 0.92)',
      badgeBorder: 'rgba(34, 211, 238, 0.38)',
      cyan: '#22d3ee',
      emerald: '#10b981',
      amber: '#f59e0b',
      rose: '#f43f5e',
      violet: '#a78bfa',
      violetFill: 'rgba(167, 139, 250, 0.18)',
      housingFill: '#1b2638',
      housingStroke: '#64748b',
      ghostStroke: '#94a3b8',
      mountFill: '#334155',
      stubStroke: '#cbd5e1',
      shaftMain: '#38bdf8',
      shaftHighlight: 'rgba(255, 255, 255, 0.28)',
      nodeBg: '#080c13',
      labelText: '#cbd5e1',
      partText: '#94a3b8',
      linkStroke: 'rgba(34, 211, 238, 0.5)'
    };
  }

  function getJointColor(angle, cancelErr, limit, isCv, pal) {
    if (isCv) {
      if (angle > 8) return pal.rose;
      if (angle > 6) return pal.amber;
      return pal.cyan;
    }
    if (angle > limit || cancelErr > 1.0) return pal.rose;
    if (cancelErr > 0.5 || angle < 0.5) return pal.amber;
    return pal.emerald;
  }

  function drawCanvas(activeRes, staticRes, spicerLimit, diag) {
    const { w, h } = resizeCanvasAndMeasure();
    const pal = getCanvasPalette();
    jointHitTargets = [];
    ctx.clearRect(0, 0, w, h);

    // CAD Grid
    ctx.strokeStyle = pal.grid;
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 0; y < h; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }

    if (state.plane === 'top') {
      drawTopDownView(w, h, activeRes, diag, spicerLimit, pal);
      return;
    }

    // Low-slung car silhouette wireframe
    ctx.save();
    ctx.strokeStyle = pal.bodyStroke;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    const groundY = h * 0.84;
    ctx.moveTo(w * 0.04, groundY);
    ctx.lineTo(w * 0.96, groundY);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(w * 0.06, groundY - 24);
    ctx.lineTo(w * 0.08, groundY - 62);
    ctx.lineTo(w * 0.30, groundY - 76);
    ctx.lineTo(w * 0.48, groundY - 126);
    ctx.lineTo(w * 0.68, groundY - 122);
    ctx.lineTo(w * 0.88, groundY - 76);
    ctx.lineTo(w * 0.94, groundY - 64);
    ctx.lineTo(w * 0.93, groundY - 24);
    ctx.stroke();

    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = pal.floorLine;
    ctx.beginPath();
    ctx.moveTo(w * 0.16, h * 0.36);
    ctx.lineTo(w * 0.78, h * 0.36);
    ctx.stroke();
    ctx.setLineDash([]);

    const rearWheelX = w * 0.78;
    const rearWheelY = groundY - 46;
    ctx.strokeStyle = pal.wheelStroke;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(rearWheelX, rearWheelY, 44, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(rearWheelX, rearWheelY, 26, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();

    const s = Math.min(1, w / 640);
    const j1x = w * (w < 460 ? 0.30 : 0.28);
    const j1y = h * 0.52;
    const shaftSpanPx = w * (w < 460 ? 0.40 : 0.44);

    // Scale badge
    ctx.fillStyle = pal.badgeBg;
    ctx.strokeStyle = pal.badgeBorder;
    ctx.lineWidth = 1;
    const badgeFont = w < 440 ? '600 9.5px ui-monospace, monospace' : '600 11px ui-monospace, monospace';
    ctx.font = badgeFont;
    const badgeText = `SCALE: ${state.exag}x  |  SCENARIO: ${state.scenario.toUpperCase()}`;
    const badgeW = Math.min(w - 20, ctx.measureText(badgeText).width + 18);
    roundRect(ctx, 10, 10, badgeW, 24, 6);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = pal.cyan;
    ctx.fillText(badgeText, 19, 26);

    const toRad = (phiDeg) => {
      const clamped = Math.max(-52, Math.min(52, phiDeg * state.exag));
      return (-clamped * Math.PI) / 180;
    };

    const hasDynamic = Math.abs(state.pinionClimb) > 0.05 || (state.susp !== 'irs' && Math.abs(state.squat) > 0.05);
    if (state.showGhost && hasDynamic) {
      drawDriveline(staticRes, j1x, j1y, shaftSpanPx, toRad, spicerLimit, diag, true, pal, s, w);
    }

    drawDriveline(activeRes, j1x, j1y, shaftSpanPx, toRad, spicerLimit, diag, false, pal, s, w);
  }

  function drawDriveline(res, j1x, j1y, shaftSpanPx, toRad, spicerLimit, diag, isGhost, pal, scale, canvasW) {
    const s = scale || 1;
    const cw = canvasW || canvas.getBoundingClientRect().width || 640;
    ctx.save();
    if (isGhost) {
      ctx.globalAlpha = 0.45;
      ctx.setLineDash([6, 5]);
    }

    const rT = toRad(res.phiT);
    const rD1 = toRad(res.phiD1);
    const rD2 = toRad(res.phiD2);
    const rP = toRad(res.phiP);

    let j2x, j2y, j3x, j3y;
    if (state.arch === 'twopiece') {
      const half = shaftSpanPx * 0.5;
      j2x = j1x + Math.cos(rD1) * half;
      j2y = j1y + Math.sin(rD1) * half;
      j3x = j2x + Math.cos(rD2) * half;
      j3y = j2y + Math.sin(rD2) * half;
    } else {
      j2x = j1x + Math.cos(rD1) * shaftSpanPx;
      j2y = j1y + Math.sin(rD1) * shaftSpanPx;
      j3x = j2x;
      j3y = j2y;
    }

    const rearJx = state.arch === 'twopiece' ? j3x : j2x;
    const rearJy = state.arch === 'twopiece' ? j3y : j2y;

    if (!isGhost) {
      ctx.save();
      ctx.strokeStyle = pal.datum;
      ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(Math.max(8, j1x - 120 * s), j1y); ctx.lineTo(j1x + 65 * s, j1y); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(rearJx - 65 * s, rearJy); ctx.lineTo(Math.min(cw - 8, rearJx + 100 * s), rearJy); ctx.stroke();
      ctx.restore();
    }

    // Engine + Transmission + Crossmember (scales proportionally on narrow phones)
    ctx.save();
    ctx.translate(j1x, j1y);
    ctx.rotate(rT);
    ctx.scale(s, s);
    ctx.fillStyle = isGhost ? 'transparent' : pal.housingFill;
    ctx.strokeStyle = isGhost ? pal.ghostStroke : pal.housingStroke;
    ctx.lineWidth = (isGhost ? 1.5 : 2) / s;
    ctx.beginPath();
    ctx.moveTo(-125, -34);
    ctx.lineTo(-55, -28);
    ctx.lineTo(-14, -12);
    ctx.lineTo(-14, 12);
    ctx.lineTo(-55, 28);
    ctx.lineTo(-125, 34);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    if (!isGhost) {
      ctx.fillStyle = pal.mountFill;
      roundRect(ctx, -46, 20, 26, 9, 3);
      ctx.fill();
      ctx.fillStyle = pal.partText;
      ctx.font = '700 10px sans-serif';
      ctx.fillText('TRANS', -100, 4);
    }

    ctx.strokeStyle = isGhost ? pal.ghostStroke : pal.stubStroke;
    ctx.lineWidth = isGhost ? 3 : 5;
    ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(0, 0); ctx.stroke();
    ctx.restore();

    // Driveshaft Tube(s)
    const tubeW = Math.max(5, 9 * s);
    const drawTube = (x1, y1, x2, y2) => {
      ctx.save();
      ctx.strokeStyle = isGhost ? pal.ghostStroke : pal.shaftMain;
      ctx.lineWidth = isGhost ? Math.max(3, 5 * s) : tubeW;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      if (!isGhost) {
        ctx.strokeStyle = pal.shaftHighlight;
        ctx.lineWidth = Math.max(1.2, 2 * s);
        ctx.beginPath(); ctx.moveTo(x1, y1 - 2 * s); ctx.lineTo(x2, y2 - 2 * s); ctx.stroke();
      }
      ctx.restore();
    };

    if (state.arch === 'twopiece') {
      drawTube(j1x, j1y, j2x, j2y);
      drawTube(j2x, j2y, j3x, j3y);
      if (!isGhost) {
        ctx.save();
        ctx.strokeStyle = pal.violet;
        ctx.fillStyle = pal.violetFill;
        ctx.lineWidth = 1.5;
        roundRect(ctx, j2x - 10 * s, j2y - 25 * s, 20 * s, 50 * s, 4);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = pal.violet;
        ctx.font = '600 9.5px ui-monospace, monospace';
        ctx.fillText('CARRIER', j2x - 20, j2y - 31 * s - 4);
        ctx.restore();
      }
    } else {
      drawTube(j1x, j1y, j2x, j2y);
    }

    // Rear End + Differential (scales proportionally on narrow phones)
    ctx.save();
    ctx.translate(rearJx, rearJy);
    ctx.rotate(rP);
    ctx.scale(s, s);
    ctx.strokeStyle = isGhost ? pal.ghostStroke : pal.stubStroke;
    ctx.lineWidth = isGhost ? 3 : 5;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(22, 0); ctx.stroke();

    ctx.fillStyle = isGhost ? 'transparent' : pal.housingFill;
    ctx.strokeStyle = isGhost ? pal.ghostStroke : pal.housingStroke;
    ctx.lineWidth = (isGhost ? 1.5 : 2) / s;
    if (state.susp === 'irs') {
      roundRect(ctx, 22, -24, 52, 48, 10);
      ctx.fill(); ctx.stroke();
      if (!isGhost) {
        ctx.fillStyle = pal.cyan;
        ctx.font = '700 9px ui-monospace, monospace';
        ctx.fillText('IRS DIFF', 27, 4);
      }
    } else {
      ctx.beginPath(); ctx.arc(52, 0, 28, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(52, 0, 8, 0, Math.PI * 2); ctx.stroke();
      if (!isGhost) {
        ctx.fillStyle = pal.partText;
        ctx.font = '700 9px ui-monospace, monospace';
        ctx.fillText('AXLE', 40, -34);
      }
    }

    if (isGhost) {
      ctx.setLineDash([]);
      ctx.fillStyle = pal.ghostStroke;
      ctx.font = '700 9px ui-monospace, monospace';
      ctx.fillText('STATIC', 32, -38);
    }

    if (!isGhost) {
      ctx.strokeStyle = pal.linkStroke;
      ctx.lineWidth = 2;
      if (state.susp === 'leaf') {
        ctx.beginPath();
        ctx.moveTo(-22, 24);
        ctx.quadraticCurveTo(52, 34, 108, 22);
        ctx.stroke();
      } else if (state.susp === '4link' || state.susp === '3link') {
        ctx.beginPath();
        ctx.moveTo(46, -24); ctx.lineTo(-16, -28);
        ctx.moveTo(48, 24);  ctx.lineTo(-26, 26);
        ctx.stroke();
      } else if (state.susp === 'torquearm') {
        ctx.beginPath();
        ctx.moveTo(34, -14); ctx.lineTo(-80, -10);
        ctx.stroke();
      }
    }
    ctx.restore();

    // Joint Nodes, Badges & Interactive Hit Targets
    if (!isGhost) {
      const c1 = getJointColor(res.b1, res.cancelErr, spicerLimit, false, pal);
      const isRearCv = state.arch === 'hybrid_cv';
      const c2 = getJointColor(res.b2, res.cancelErr, spicerLimit, isRearCv, pal);
      const badgeOffY = s < 0.8 ? 32 : 40;

      drawJointNode(j1x, j1y, c1, false, pal, hoveredJointId === 'j1');
      const b1Rect = drawJointBadge(j1x, j1y + badgeOffY, `β₁ ${res.b1.toFixed(1)}°`, c1, pal, hoveredJointId === 'j1');
      jointHitTargets.push(Object.assign(
        { x: j1x, y: j1y, r: 22, badgeRect: b1Rect },
        buildJointTooltipInfo('j1', res, diag, spicerLimit, false)
      ));

      if (state.arch === 'twopiece') {
        const c3 = getJointColor(res.b3, res.cancelErr, spicerLimit, false, pal);
        drawJointNode(j2x, j2y, c2, false, pal, hoveredJointId === 'j2');
        const b2Rect = drawJointBadge(j2x, j2y + badgeOffY + 4, `β₂ ${res.b2.toFixed(1)}°`, c2, pal, hoveredJointId === 'j2');
        jointHitTargets.push(Object.assign(
          { x: j2x, y: j2y, r: 22, badgeRect: b2Rect },
          buildJointTooltipInfo('j2', res, diag, spicerLimit, false)
        ));

        drawJointNode(j3x, j3y, c3, false, pal, hoveredJointId === 'j3');
        const b3Rect = drawJointBadge(j3x, j3y + badgeOffY, `β₃ ${res.b3.toFixed(1)}°`, c3, pal, hoveredJointId === 'j3');
        jointHitTargets.push(Object.assign(
          { x: j3x, y: j3y, r: 22, badgeRect: b3Rect },
          buildJointTooltipInfo('j3', res, diag, spicerLimit, false)
        ));
      } else {
        drawJointNode(j2x, j2y, c2, isRearCv, pal, hoveredJointId === 'j2');
        const b2Rect = drawJointBadge(j2x, j2y + badgeOffY, `${isRearCv ? 'CV' : 'β₂'} ${res.b2.toFixed(1)}°`, c2, pal, hoveredJointId === 'j2');
        jointHitTargets.push(Object.assign(
          { x: j2x, y: j2y, r: 22, badgeRect: b2Rect },
          buildJointTooltipInfo('j2', res, diag, spicerLimit, isRearCv)
        ));
      }

      ctx.fillStyle = pal.labelText;
      ctx.font = s < 0.8 ? '600 9.5px ui-monospace, monospace' : '600 11px ui-monospace, monospace';
      const tTxt = res.phiT <= 0 ? `${Math.abs(res.phiT).toFixed(1)}° Tail ↓` : `${Math.abs(res.phiT).toFixed(1)}° Tail ↑`;
      const pTxt = res.phiP <= 0 ? `${Math.abs(res.phiP).toFixed(1)}° Nose ↑` : `${Math.abs(res.phiP).toFixed(1)}° Nose ↓`;
      const tW = ctx.measureText(tTxt).width;
      const pW = ctx.measureText(pTxt).width;
      const tx = Math.max(8, Math.min(cw - tW - 8, j1x - 115 * s));
      const px = Math.max(8, Math.min(cw - pW - 8, rearJx + 14 * s));
      ctx.fillText(tTxt, tx, j1y - Math.max(30, 44 * s));
      ctx.fillText(pTxt, px, rearJy + Math.max(44, 56 * s));
    }

    ctx.restore();
  }

  function drawJointNode(x, y, color, isCv, pal, isHovered) {
    ctx.save();
    if (isHovered) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      ctx.arc(x, y, 16, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = pal.nodeBg;
    ctx.strokeStyle = color;
    ctx.lineWidth = isHovered ? 3 : 2.5;
    if (isCv) {
      roundRect(ctx, x - 11, y - 9, 22, 18, 5);
      ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - 4, y - 9); ctx.lineTo(x - 4, y + 9); ctx.moveTo(x + 4, y - 9); ctx.lineTo(x + 4, y + 9); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.arc(x, y, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - 4, y - 4); ctx.lineTo(x + 4, y + 4);
      ctx.moveTo(x + 4, y - 4); ctx.lineTo(x - 4, y + 4);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawJointBadge(x, y, text, color, pal, isHovered) {
    ctx.save();
    ctx.font = '700 11px ui-monospace, monospace';
    const tw = ctx.measureText(text).width;
    const rx = x - tw / 2 - 7;
    const ry = y - 11;
    const rw = tw + 14;
    const rh = 19;
    ctx.fillStyle = pal.badgeBg;
    ctx.strokeStyle = color;
    ctx.lineWidth = isHovered ? 2 : 1;
    roundRect(ctx, rx, ry, rw, rh, 5);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = color;
    ctx.fillText(text, x - tw / 2, y + 2);
    ctx.restore();
    return { x: rx, y: ry, w: rw, h: rh };
  }

  function drawTopDownView(w, h, res, diag, spicerLimit, pal) {
    ctx.fillStyle = pal.cyan;
    ctx.font = '700 12px ui-monospace, monospace';
    ctx.fillText(`TOP-DOWN PLAN VIEW  |  3D LATERAL OFFSET: ${state.enable3D ? 'ENABLED' : 'OFF (0.0°)'}`, 16, 26);

    const j1x = w * 0.26;
    const j1y = h * 0.52;
    const j2x = w * 0.74;
    const offsetPx = state.enable3D ? Math.min(h * 0.25, state.horizFront * 14 * (state.exag === 1 ? 0.5 : 1)) : 0;
    const j2y = j1y + offsetPx;

    ctx.strokeStyle = pal.datum;
    ctx.setLineDash([5, 5]);
    ctx.beginPath(); ctx.moveTo(j1x - 80, j1y); ctx.lineTo(j2x + 80, j1y); ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = pal.housingFill;
    ctx.strokeStyle = pal.housingStroke;
    ctx.lineWidth = 2;
    roundRect(ctx, j1x - 95, j1y - 22, 85, 44, 6); ctx.fill(); ctx.stroke();
    roundRect(ctx, j2x + 12, j2y - 24, 64, 48, 8); ctx.fill(); ctx.stroke();

    ctx.strokeStyle = pal.shaftMain;
    ctx.lineWidth = 9;
    ctx.beginPath(); ctx.moveTo(j1x, j1y); ctx.lineTo(j2x, j2y); ctx.stroke();

    const c1 = getJointColor(res.b1, res.cancelErr, spicerLimit, false, pal);
    const isRearCv = state.arch === 'hybrid_cv';
    const c2 = getJointColor(res.b2, res.cancelErr, spicerLimit, isRearCv, pal);

    drawJointNode(j1x, j1y, c1, false, pal, hoveredJointId === 'j1');
    drawJointNode(j2x, j2y, c2, isRearCv, pal, hoveredJointId === 'j2');

    let b1Rect = null;
    let b2Rect = null;
    if (state.enable3D) {
      b1Rect = drawJointBadge(j1x, j1y + 38, `Horiz ${state.horizFront.toFixed(1)}°`, c1, pal, hoveredJointId === 'j1');
      b2Rect = drawJointBadge(j2x, j2y + 38, `Horiz ${state.horizRear.toFixed(1)}°`, c2, pal, hoveredJointId === 'j2');
    }

    jointHitTargets.push(Object.assign(
      { x: j1x, y: j1y, r: 22, badgeRect: b1Rect },
      buildJointTooltipInfo('j1', res, diag, spicerLimit, false)
    ));
    jointHitTargets.push(Object.assign(
      { x: j2x, y: j2y, r: 22, badgeRect: b2Rect },
      buildJointTooltipInfo('j2', res, diag, spicerLimit, isRearCv)
    ));
  }

  function roundRect(c, x, y, width, height, radius) {
    c.beginPath();
    c.moveTo(x + radius, y);
    c.lineTo(x + width - radius, y);
    c.quadraticCurveTo(x + width, y, x + width, y + radius);
    c.lineTo(x + width, y + height - radius);
    c.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
    c.lineTo(x + radius, y + height);
    c.quadraticCurveTo(x, y + height, x, y + height - radius);
    c.lineTo(x, y + radius);
    c.quadraticCurveTo(x, y, x + radius, y);
    c.closePath();
  }

  function findHitJoint(px, py) {
    for (let i = 0; i < jointHitTargets.length; i++) {
      const t = jointHitTargets[i];
      if (Math.hypot(px - t.x, py - t.y) <= Math.max(t.r, 30)) return t;
      if (t.badgeRect) {
        const b = t.badgeRect;
        if (px >= b.x - 8 && px <= b.x + b.w + 8 && py >= b.y - 8 && py <= b.y + b.h + 8) return t;
      }
    }
    return null;
  }

  function showCanvasTooltip(hit, clientX, clientY, isPinned) {
    const tip = $('canvasTooltip');
    const wrap = $('canvasWrap');
    if (!tip || !wrap) return;

    const statusLabel = hit.status === 'fail' ? 'ACTION NEEDED' : (hit.status === 'warn' ? 'CAUTION' : 'OPTIMAL');
    tip.className = `canvas-tooltip no-print status-${hit.status}${isPinned ? ' is-pinned' : ''}`;
    tip.innerHTML = `
      <div class="canvas-tooltip-head">
        <span>${esc(hit.title)} — ${hit.angle.toFixed(1)}°</span>
        <span class="canvas-tooltip-head-right">
          <span class="badge badge-${hit.status}">${statusLabel}</span>
          ${isPinned ? '<button type="button" class="canvas-tooltip-close" id="btnCloseCanvasTip" aria-label="Close details">&times;</button>' : ''}
        </span>
      </div>
      <div class="canvas-tooltip-reason">${esc(hit.reason)}</div>
      <div class="canvas-tooltip-action"><strong>Action:</strong> ${hit.action}</div>
    `;
    tip.hidden = false;

    const closeBtn = $('btnCloseCanvasTip');
    if (closeBtn) {
      closeBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        pinnedJointId = null;
        hideCanvasTooltip(true);
      });
    }

    const wrapRect = wrap.getBoundingClientRect();
    const tipW = tip.offsetWidth || 280;
    const tipH = tip.offsetHeight || 110;
    const anchorX = clientX != null ? clientX : wrapRect.left + hit.x;
    const anchorY = clientY != null ? clientY : wrapRect.top + hit.y;
    let left = anchorX - wrapRect.left + 16;
    let top = anchorY - wrapRect.top - tipH - 12;

    if (left + tipW > wrapRect.width - 10) left = wrapRect.width - tipW - 10;
    if (left < 10) left = 10;
    if (top < 10) top = anchorY - wrapRect.top + 18;
    if (top + tipH > wrapRect.height - 10) top = Math.max(10, wrapRect.height - tipH - 10);

    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
  }

  function hideCanvasTooltip(force) {
    if (pinnedJointId !== null && !force) return;
    if (force) pinnedJointId = null;
    const tip = $('canvasTooltip');
    if (tip) tip.hidden = true;
    if (hoveredJointId !== null) {
      hoveredJointId = null;
      canvas.style.cursor = 'default';
      if (lastRender) drawCanvas(lastRender.loadRes, lastRender.staticRes, lastRender.spicerLimit, lastRender.diag);
    }
  }

  function refreshPinnedTooltip() {
    if (!pinnedJointId) return;
    const hit = jointHitTargets.find((t) => t.jointId === pinnedJointId);
    if (!hit) {
      hideCanvasTooltip(true);
      return;
    }
    showCanvasTooltip(hit, null, null, true);
  }

  function scheduleCanvasRedraw() {
    const run = () => {
      if (lastRender) drawCanvas(lastRender.loadRes, lastRender.staticRes, lastRender.spicerLimit, lastRender.diag);
    };
    run();
    requestAnimationFrame(run);
    setTimeout(run, 120);
    setTimeout(run, 350);
  }

  /* --------------------------------------------------------------------
     5. PER-GROUP DEFAULTS & RESET BUTTONS
     -------------------------------------------------------------------- */
  function getScenarioDefaults(s) {
    const wotWrap = WOT_WRAP_MAP[s.susp][s.bushing];
    if (s.scenario === 'cruise') return { pinionClimb: +(wotWrap * 0.25).toFixed(1), squat: 0.2 };
    if (s.scenario === 'launch') return { pinionClimb: wotWrap, squat: s.susp === 'irs' ? 0.0 : 1.5 };
    if (s.scenario === 'decel') return { pinionClimb: -+(wotWrap * 0.5).toFixed(1), squat: s.susp === 'irs' ? 0.0 : -0.5 };
    return { pinionClimb: 0.0, squat: 0.0 };
  }

  function getBasePreset() {
    return CAR_PRESETS[state.activePreset || lastBasePresetKey] || CAR_PRESETS.sn95_stock;
  }

  function isGroupModified(group) {
    const base = getBasePreset();
    const scDef = getScenarioDefaults(state);
    const eps = 0.02;
    switch (group) {
      case 'arch': return state.arch !== base.arch || state.phase2Piece !== base.phase2Piece;
      case 'susp': return state.susp !== base.susp || state.bushing !== base.bushing;
      case 'trans': return Math.abs(state.transMag - base.transMag) > eps || state.transDir !== base.transDir;
      case 'shaft1': return Math.abs(state.shaft1Mag - base.shaft1Mag) > eps || state.shaft1Dir !== base.shaft1Dir;
      case 'shaft2': return Math.abs(state.shaft2Mag - base.shaft2Mag) > eps || state.shaft2Dir !== base.shaft2Dir;
      case 'pinion': return Math.abs(state.pinionMag - base.pinionMag) > eps || state.pinionDir !== base.pinionDir;
      case 'lat3d': return state.enable3D !== false || Math.abs(state.horizFront - DEFAULT_STATE.horizFront) > eps || Math.abs(state.horizRear - DEFAULT_STATE.horizRear) > eps;
      case 'wrap': return Math.abs(state.pinionClimb - scDef.pinionClimb) > eps;
      case 'squat': return Math.abs(state.squat - scDef.squat) > eps;
      case 'spans': return Math.abs(state.mountSpan - base.mountSpan) > 0.05 || Math.abs(state.shaftLength - base.shaftLength) > 0.05;
      case 'gearing': return (
        Math.abs(state.axleRatio - base.axleRatio) > 0.005 ||
        Math.abs(state.tireDia - base.tireDia) > 0.05 ||
        Math.abs(state.targetMph - base.targetMph) > 0.5 ||
        Math.abs(state.engineRpm - base.engineRpm) > 10 ||
        Math.abs(state.transGear - base.transGear) > 0.005
      );
      case 'tube': return (
        state.material !== base.material ||
        Math.abs(state.tubeOd - base.tubeOd) > 0.005 ||
        Math.abs(state.tubeWall - base.tubeWall) > 0.001 ||
        Math.abs(state.shaftLength - base.shaftLength) > 0.05
      );
      default: return false;
    }
  }

  function resetGroup(group) {
    const base = getBasePreset();
    const scDef = getScenarioDefaults(state);
    switch (group) {
      case 'arch': state.arch = base.arch; state.phase2Piece = base.phase2Piece; break;
      case 'susp': state.susp = base.susp; state.bushing = base.bushing; break;
      case 'trans': state.transMag = base.transMag; state.transDir = base.transDir; break;
      case 'shaft1': state.shaft1Mag = base.shaft1Mag; state.shaft1Dir = base.shaft1Dir; break;
      case 'shaft2': state.shaft2Mag = base.shaft2Mag; state.shaft2Dir = base.shaft2Dir; break;
      case 'pinion': state.pinionMag = base.pinionMag; state.pinionDir = base.pinionDir; break;
      case 'lat3d': state.enable3D = false; state.horizFront = DEFAULT_STATE.horizFront; state.horizRear = DEFAULT_STATE.horizRear; break;
      case 'wrap': state.pinionClimb = scDef.pinionClimb; break;
      case 'squat': state.squat = scDef.squat; break;
      case 'spans': state.mountSpan = base.mountSpan; state.shaftLength = base.shaftLength; break;
      case 'gearing':
        state.axleRatio = base.axleRatio;
        state.tireDia = base.tireDia;
        state.targetMph = base.targetMph;
        state.engineRpm = base.engineRpm;
        state.transGear = base.transGear;
        break;
      case 'tube':
        state.material = base.material;
        state.tubeOd = base.tubeOd;
        state.tubeWall = base.tubeWall;
        state.shaftLength = base.shaftLength;
        break;
      default: return;
    }
    syncAllControlsFromState();
    renderAll();
  }

  function isAtDefaultState() {
    const def = Object.assign({}, DEFAULT_STATE, CAR_PRESETS.sn95_stock);
    for (const k of Object.keys(def)) {
      if (k === 'unit') continue;
      const a = state[k];
      const b = def[k];
      if (typeof b === 'number') {
        if (Math.abs((Number(a) || 0) - b) > 0.001) return false;
      } else if (a !== b) {
        return false;
      }
    }
    return true;
  }

  function updateResetButtons() {
    document.querySelectorAll('[data-reset-group]').forEach((btn) => {
      btn.disabled = !isGroupModified(btn.dataset.resetGroup);
    });
    const globalResetBtn = $('btnResetState');
    if (globalResetBtn) {
      globalResetBtn.disabled = isAtDefaultState();
    }
  }

  /* --------------------------------------------------------------------
     6. SAVED BUILD SLOTS & SIDE-BY-SIDE COMPARISON
     -------------------------------------------------------------------- */
  function renderSavedSlots() {
    const countBadge = $('slotCountBadge');
    const listEl = $('savedSlotsList');
    const compareWrap = $('slotCompareWrap');
    if (!countBadge || !listEl || !compareWrap) return;

    countBadge.textContent = `${savedSlots.length} / ${MAX_SAVED_SLOTS}`;
    if ($('btnClearSlots')) $('btnClearSlots').disabled = savedSlots.length === 0;
    if ($('btnExportSlotsCsv')) $('btnExportSlotsCsv').disabled = savedSlots.length === 0;
    if ($('btnExportSlotsJson')) $('btnExportSlotsJson').disabled = savedSlots.length === 0;

    if (savedSlots.length === 0) {
      listEl.innerHTML = '<div class="slots-empty">No saved builds yet. Name your current setup above and click <strong>Save Current</strong> to compare multiple configs side by side.</div>';
      compareWrap.hidden = true;
      compareWrap.innerHTML = '';
      return;
    }

    selectedSlotIds = selectedSlotIds.filter((id) => savedSlots.some((sl) => sl.id === id));

    listEl.innerHTML = savedSlots.map((slot) => {
      const s = Object.assign({}, DEFAULT_STATE, sanitizePatch(slot.state));
      const res = computeAnglesFor(s, true);
      const rpm = computeDriveshaftRpmFor(s);
      const spicer = getSpicerMaxAngle(rpm);
      const crit = computeCriticalSpeedFor(s);
      const diag = evaluateDiagnosticsFor(s, res, rpm, spicer, crit);
      const statusText = diag.worst === 'fail' ? 'ACTION' : (diag.worst === 'warn' ? 'CAUTION' : 'OPTIMAL');
      const checked = selectedSlotIds.includes(slot.id) ? 'checked' : '';
      return `
        <div class="slot-item">
          <div class="slot-item-left">
            <input type="checkbox" data-slot-cmp="${esc(slot.id)}" ${checked} title="Select to compare side by side" aria-label="Compare ${esc(slot.name)}" />
            <div class="slot-meta">
              <div class="slot-meta-title">
                <span>${esc(slot.name)}</span>
                <span class="badge badge-${diag.worst}">${statusText}</span>
              </div>
              <div class="slot-meta-sub">
                ${esc(SUSP_LABELS[s.susp])} &bull; ${s.transMag.toFixed(1)}&deg; ${s.transDir === 'down' ? '↓' : '↑'} / ${s.pinionMag.toFixed(1)}&deg; ${s.pinionDir === 'up' ? '↑' : '↓'} &bull; |β₁-β₂| ${res.cancelErr.toFixed(2)}&deg; &bull; ${fmtSpeed(crit.safeMph)} max
              </div>
            </div>
          </div>
          <div class="slot-item-actions">
            <button type="button" class="btn btn-sm" data-slot-load="${esc(slot.id)}">Load</button>
            <button type="button" class="btn btn-sm" data-slot-overwrite="${esc(slot.id)}">Update</button>
            <button type="button" class="btn btn-sm btn-danger" data-slot-del="${esc(slot.id)}">Delete</button>
          </div>
        </div>
      `;
    }).join('');

    if (selectedSlotIds.length < 2) {
      compareWrap.hidden = true;
      compareWrap.innerHTML = '';
      return;
    }

    const items = selectedSlotIds.map((id) => {
      const slot = savedSlots.find((sl) => sl.id === id);
      const s = Object.assign({}, DEFAULT_STATE, sanitizePatch(slot.state));
      const staticRes = computeAnglesFor(s, false);
      const activeRes = computeAnglesFor(s, true);
      const rpm = computeDriveshaftRpmFor(s);
      const spicer = getSpicerMaxAngle(rpm);
      const crit = computeCriticalSpeedFor(s);
      const diag = evaluateDiagnosticsFor(s, activeRes, rpm, spicer, crit);
      return { slot, s, staticRes, activeRes, rpm, spicer, crit, diag };
    });

    const minCancel = Math.min.apply(null, items.map((x) => x.activeRes.cancelErr));
    const maxSafeMph = Math.max.apply(null, items.map((x) => x.crit.safeMph));

    const headerCells = items.map((x) => `<th>${esc(x.slot.name)}</th>`).join('');
    const rows = [
      ['Status', items.map((x) => `<span class="badge badge-${x.diag.worst}">${x.diag.worst === 'fail' ? 'ACTION NEEDED' : x.diag.worst === 'warn' ? 'CAUTION' : 'OPTIMAL'}</span>`)],
      ['Layout', items.map((x) => esc(x.activeRes.layoutBadge))],
      ['Suspension / Bushings', items.map((x) => `${esc(SUSP_LABELS[x.s.susp])} / ${x.s.bushing.toUpperCase()}`)],
      ['Scenario', items.map((x) => `${esc(SCENARIO_LABELS[x.s.scenario])} (${x.s.pinionClimb >= 0 ? '+' : ''}${x.s.pinionClimb.toFixed(1)}° / ${fmtLen(x.s.squat, 1, 0)})`)],
      ['Static Angles (T / D1 / P)', items.map((x) => `${x.s.transMag.toFixed(1)}°${x.s.transDir === 'down' ? '↓' : '↑'} / ${x.s.shaft1Mag.toFixed(1)}°${x.s.shaft1Dir === 'down' ? '↓' : '↑'} / ${x.s.pinionMag.toFixed(1)}°${x.s.pinionDir === 'up' ? '↑' : '↓'}`)],
      ['Preload (Static / Active)', items.map((x) => `${x.staticRes.preload >= 0 ? '+' : ''}${x.staticRes.preload.toFixed(2)}° / ${x.activeRes.preload >= 0 ? '+' : ''}${x.activeRes.preload.toFixed(2)}°`)],
      ['Working Angles (β₁ / β₂)', items.map((x) => `${x.activeRes.b1.toFixed(2)}° / ${x.activeRes.b2.toFixed(2)}°${x.s.arch === 'twopiece' ? ` / ${x.activeRes.b3.toFixed(2)}°` : ''}`)],
      ['Cancel Error / θ_eq', items.map((x) => {
        const cls = Math.abs(x.activeRes.cancelErr - minCancel) < 0.005 ? 'slot-best' : '';
        return `<span class="${cls}">${x.activeRes.cancelErr.toFixed(2)}°</span>`;
      })],
      ['Tube & Length', items.map((x) => `${esc(MATERIAL_LABELS[x.s.material])} · ${fmtLen(x.s.tubeOd, 2, 1)} OD × ${fmtLen(x.s.shaftLength, 1, 0)}`)],
      ['Gearing / RPM', items.map((x) => `${x.s.axleRatio.toFixed(2)}:1 · ${Math.round(x.rpm)} RPM`)],
      ['80% Safe Whip Speed', items.map((x) => {
        const cls = Math.abs(x.crit.safeMph - maxSafeMph) < 0.5 ? 'slot-best' : '';
        return `<span class="${cls}">${Math.round(x.crit.safeMax)} RPM (${fmtSpeed(x.crit.safeMph)})</span>`;
      })]
    ];

    compareWrap.hidden = false;
    compareWrap.innerHTML = `
      <table class="slot-compare-table">
        <thead><tr><th>Metric</th>${headerCells}</tr></thead>
        <tbody>
          ${rows.map(([label, cells]) => `<tr><th>${label}</th>${cells.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}
        </tbody>
      </table>
    `;
  }

  /* --------------------------------------------------------------------
     7. SUMMARY TEXT FORMATTER (CLIPBOARD & PRINT)
     -------------------------------------------------------------------- */
  function stripHtml(str) {
    const tmp = document.createElement('div');
    tmp.innerHTML = String(str || '');
    return (tmp.textContent || tmp.innerText || '').trim();
  }

  function buildSummaryText() {
    const ctxData = lastRender || {
      staticRes: computeAnglesFor(state, false),
      loadRes: computeAnglesFor(state, true),
      rpm: computeDriveshaftRpmFor(state),
      spicerLimit: getSpicerMaxAngle(computeDriveshaftRpmFor(state)),
      crit: computeCriticalSpeedFor(state),
      diag: null
    };
    const { staticRes, loadRes, rpm, spicerLimit, crit } = ctxData;
    const diag = ctxData.diag || evaluateDiagnosticsFor(state, loadRes, rpm, spicerLimit, crit);

    const lines = [
      'Driveshaft Angle Calculator — Setup Summary',
      '===========================================',
      `Units:        ${isMetric() ? 'Metric (mm, km/h)' : 'Imperial (in, MPH)'}`,
      `Preset:       ${state.activePreset && PRESET_LABELS[state.activePreset] ? PRESET_LABELS[state.activePreset] : 'Custom'}`,
      `Architecture: ${ARCH_LABELS[state.arch]}${state.arch === 'twopiece' ? ` (${state.phase2Piece === 'inphase' ? 'In-Phase' : '90° Phased'})` : ''}`,
      `Suspension:   ${SUSP_LABELS[state.susp]} | Bushings: ${BUSHING_LABELS[state.bushing]}`,
      `Scenario:     ${SCENARIO_LABELS[state.scenario]} (Pinion Climb: ${state.pinionClimb >= 0 ? '+' : ''}${state.pinionClimb.toFixed(1)}°, Rear Squat: ${state.squat >= 0 ? '+' : ''}${fmtLen(state.squat, 1, 1)})`,
      `Overall:      ${diag.worst === 'fail' ? 'ACTION NEEDED' : diag.worst === 'warn' ? 'CAUTION' : 'OPTIMAL'}`,
      '',
      'Measured Static Angles:',
      `  Transmission: ${state.transMag.toFixed(1)}° Tail ${state.transDir === 'down' ? 'Down' : 'Up'}`,
      `  ${state.arch === 'twopiece' ? 'Front Shaft' : 'Driveshaft'}:  ${state.shaft1Mag.toFixed(1)}° Slopes ${state.shaft1Dir === 'down' ? 'Down' : 'Up'}`
    ];

    if (state.arch === 'twopiece') {
      lines.push(`  Rear Shaft:   ${state.shaft2Mag.toFixed(1)}° Slopes ${state.shaft2Dir === 'down' ? 'Down' : 'Up'}`);
    }
    lines.push(`  Pinion:       ${state.pinionMag.toFixed(1)}° Nose ${state.pinionDir === 'up' ? 'Up' : 'Down'}`);
    if (state.enable3D) {
      lines.push(`  3D Lateral:   Front ${state.horizFront.toFixed(1)}° | Rear ${state.horizRear.toFixed(1)}°`);
    }

    lines.push('');
    lines.push('Calculated Angles (Active Scenario):');
    lines.push(`  Trans-to-Pinion Parallelism: ${loadRes.preload >= 0 ? '+' : ''}${loadRes.preload.toFixed(2)}° (Static: ${staticRes.preload >= 0 ? '+' : ''}${staticRes.preload.toFixed(2)}°)`);
    lines.push(`  Front Working Angle (β₁):    ${loadRes.b1.toFixed(2)}° (Static: ${staticRes.b1.toFixed(2)}°)`);
    if (state.arch === 'twopiece') {
      lines.push(`  Center Working Angle (β₂):   ${loadRes.b2.toFixed(2)}° (Static: ${staticRes.b2.toFixed(2)}°)`);
      lines.push(`  Rear Working Angle (β₃):     ${loadRes.b3.toFixed(2)}° (Static: ${staticRes.b3.toFixed(2)}°)`);
      lines.push(`  Spicer Equivalent (θ_eq):    ${loadRes.thetaEq.toFixed(2)}°`);
    } else {
      lines.push(`  Rear Working Angle (${state.arch === 'hybrid_cv' ? 'CV' : 'β₂'}):     ${loadRes.b2.toFixed(2)}° (Static: ${staticRes.b2.toFixed(2)}°)`);
      lines.push(`  Cancellation |β₁ - β₂|:      ${loadRes.cancelErr.toFixed(2)}°`);
    }

    lines.push('');
    lines.push('Driveshaft Spec & Critical Speed:');
    lines.push(`  Tube: ${MATERIAL_LABELS[state.material]} | ${fmtLen(state.tubeOd, 2, 1)} OD x ${fmtLen(state.tubeWall, 3, 2)} wall | ${fmtLen(state.shaftLength, 1, 0)} C-to-C`);
    lines.push(`  Gearing: ${state.axleRatio}:1 Axle | ${fmtLen(state.tireDia, 1, 0)} Tire | Mount Span: ${fmtLen(state.mountSpan, 1, 0)}`);
    lines.push(`  Operating RPM: ${Math.round(rpm)} RPM (Spicer Limit: ${spicerLimit.toFixed(1)}°)`);
    lines.push(`  Critical Speed (Nc): ${Math.round(crit.Nc)} RPM | 80% Safe Max: ${Math.round(crit.safeMax)} RPM (${fmtSpeed(crit.safeMph)})`);

    lines.push('');
    lines.push('Fix Advisor Recommendations:');
    diag.advice.forEach((a) => lines.push(`  - ${stripHtml(a)}`));

    lines.push('');
    lines.push('Diagnostics:');
    diag.checks.forEach((c) => lines.push(`  [${c.status.toUpperCase()}] ${c.title}: ${c.desc}`));

    return lines.join('\n');
  }

  /* --------------------------------------------------------------------
     8. SYNC CONTROLS, UNIT LABELS & RENDER ALL
     -------------------------------------------------------------------- */
  function setDir(downBtn, upBtn, dir) {
    downBtn.classList.toggle('active', dir === 'down');
    upBtn.classList.toggle('active', dir === 'up');
  }

  function syncUnitLabelsAndInputs() {
    const met = isMetric();
    $('unitImperialBtn').classList.toggle('active', !met);
    $('unitMetricBtn').classList.toggle('active', met);

    // Squat slider & bounds
    const rSquat = $('rangeSquat');
    const nSquat = $('numSquat');
    rSquat.min = nSquat.min = met ? '-50' : '-2.0';
    rSquat.max = nSquat.max = met ? '76' : '3.0';
    rSquat.step = nSquat.step = met ? '1' : '0.1';
    rSquat.value = nSquat.value = met ? String(Math.round(state.squat * IN_TO_MM)) : state.squat.toFixed(1);
    $('lblSquatUnit').textContent = met ? 'mm' : 'in';
    $('lblSquatMin').textContent = met ? '← -50 mm Lift / Extension' : '← -2.0" Lift / Extension';
    $('lblSquatMax').textContent = met ? '+76 mm Launch Squat →' : '+3.0" Launch Squat →';

    // Mount span
    const iSpan = $('inputMountSpan');
    iSpan.min = met ? '300' : '12';
    iSpan.max = met ? '1070' : '42';
    iSpan.step = met ? '5' : '0.5';
    iSpan.value = met ? String(Math.round(state.mountSpan * IN_TO_MM)) : state.mountSpan.toFixed(1);
    $('lblMountSpan').textContent = met ? 'Engine-to-Trans Mount Span (mm)' : 'Engine-to-Trans Mount Span (in)';

    // Shaft length (both inputs)
    const lenMin = met ? '500' : '20';
    const lenMax = met ? '1830' : '72';
    const lenStep = met ? '5' : '0.5';
    const lenVal = met ? String(Math.round(state.shaftLength * IN_TO_MM)) : state.shaftLength.toFixed(1);
    ['inputShaftLength', 'inputShaftLenMirror'].forEach((id) => {
      const el = $(id);
      el.min = lenMin; el.max = lenMax; el.step = lenStep; el.value = lenVal;
    });
    $('lblShaftLenMirror').textContent = met ? 'Driveshaft Length (mm)' : 'Driveshaft Length (in)';
    $('lblShaftLength').textContent = met ? 'Center-to-Center Length (mm)' : 'Center-to-Center Length (in)';

    // Tire dia
    const iTire = $('inputTireDia');
    iTire.min = met ? '508' : '20';
    iTire.max = met ? '864' : '34';
    iTire.step = met ? '1' : '0.1';
    iTire.value = met ? String(Math.round(state.tireDia * IN_TO_MM)) : state.tireDia.toFixed(1);
    $('lblTireDia').textContent = met ? 'Rear Tire Diameter (mm)' : 'Rear Tire Diameter (in)';

    // Target speed
    const iSpd = $('inputTargetMph');
    iSpd.min = met ? '15' : '10';
    iSpd.max = met ? '390' : '240';
    iSpd.step = met ? '5' : '5';
    iSpd.value = String(toDispSpeed(state.targetMph));
    $('lblTargetMph').textContent = met ? 'Target Vehicle Speed (km/h)' : 'Target Vehicle Speed (MPH)';

    // Tube OD & Wall
    const iOd = $('inputTubeOd');
    iOd.min = met ? '63' : '2.5';
    iOd.max = met ? '115' : '4.5';
    iOd.step = met ? '1' : '0.125';
    iOd.value = met ? toDispLen(state.tubeOd, 1).toFixed(1) : state.tubeOd.toFixed(3).replace(/0+$/, '').replace(/\.$/, '.0');
    $('lblTubeOd').textContent = met ? 'Tube OD (mm)' : 'Tube OD (in)';

    const iWall = $('inputTubeWall');
    iWall.min = met ? '1.6' : '0.065';
    iWall.max = met ? '3.5' : '0.134';
    iWall.step = met ? '0.1' : '0.005';
    iWall.value = met ? toDispLen(state.tubeWall, 2).toFixed(2) : state.tubeWall.toFixed(3);
    $('lblTubeWall').textContent = met ? 'Wall Thickness (mm)' : 'Wall Thickness (in)';
  }

  function syncAllControlsFromState() {
    document.querySelectorAll('.preset-chip').forEach((b) => {
      b.classList.toggle('active', state.activePreset !== null && b.dataset.preset === state.activePreset);
    });

    $('selectArch').value = state.arch;
    $('selectSusp').value = state.susp;
    $('selectBushing').value = state.bushing;
    $('groupShaft2').classList.toggle('hidden', state.arch !== 'twopiece');
    $('group2PiecePhase').classList.toggle('hidden', state.arch !== 'twopiece');
    $('labelShaft1').textContent = state.arch === 'twopiece' ? 'Front Driveshaft (Before Carrier)' : 'Driveshaft Tube';

    $('btnPhaseIn').classList.toggle('active', state.phase2Piece === 'inphase');
    $('btnPhase90').classList.toggle('active', state.phase2Piece === '90deg');

    $('rangeTrans').value = $('numTrans').value = state.transMag.toFixed(1);
    setDir($('btnTransDown'), $('btnTransUp'), state.transDir);

    $('rangeShaft1').value = $('numShaft1').value = state.shaft1Mag.toFixed(1);
    setDir($('btnShaft1Down'), $('btnShaft1Up'), state.shaft1Dir);

    $('rangeShaft2').value = $('numShaft2').value = state.shaft2Mag.toFixed(1);
    setDir($('btnShaft2Down'), $('btnShaft2Up'), state.shaft2Dir);

    $('rangePinion').value = $('numPinion').value = state.pinionMag.toFixed(1);
    $('btnPinionUp').classList.toggle('active', state.pinionDir === 'up');
    $('btnPinionDown').classList.toggle('active', state.pinionDir === 'down');

    $('chk3D').checked = state.enable3D;
    $('group3DFields').classList.toggle('hidden', !state.enable3D);
    $('inputHorizFront').value = state.horizFront.toFixed(1);
    $('inputHorizRear').value = state.horizRear.toFixed(1);

    $('rangeWrap').value = $('numWrap').value = state.pinionClimb.toFixed(1);
    $('chkGhost').checked = state.showGhost;

    $('btnPlaneSide').classList.toggle('active', state.plane === 'side');
    $('btnPlaneTop').classList.toggle('active', state.plane === 'top');

    document.querySelectorAll('[data-exag]').forEach((b) => {
      b.classList.toggle('active', parseInt(b.dataset.exag, 10) === state.exag);
    });

    document.querySelectorAll('[data-scenario]').forEach((b) => {
      b.classList.toggle('active', b.dataset.scenario === state.scenario);
    });

    document.querySelectorAll('[data-rpmmode]').forEach((b) => {
      b.classList.toggle('active', b.dataset.rpmmode === state.rpmMode);
    });
    $('rpmModeSpeed').classList.toggle('hidden', state.rpmMode !== 'speed');
    $('rpmModeEngine').classList.toggle('hidden', state.rpmMode !== 'engine');

    $('selectMaterial').value = state.material;
    $('inputAxleRatio').value = state.axleRatio;
    $('inputEngineRpm').value = state.engineRpm;
    $('inputTransGear').value = state.transGear;

    syncUnitLabelsAndInputs();
  }

  function renderAll(skipSave, isLiveDrag) {
    const staticRes = computeAnglesFor(state, false);
    const loadRes = computeAnglesFor(state, true);
    const rpm = computeDriveshaftRpmFor(state);
    const spicerLimit = getSpicerMaxAngle(rpm);
    const crit = computeCriticalSpeedFor(state);
    const diag = evaluateDiagnosticsFor(state, loadRes, rpm, spicerLimit, crit);
    lastRender = { staticRes, loadRes, rpm, spicerLimit, crit, diag };

    if (!skipSave && !isLiveDrag) saveState();

    const estWrap = WOT_WRAP_MAP[state.susp][state.bushing];
    $('bushingWrapHint').textContent = `Est. WOT Pinion Climb (${SUSP_LABELS[state.susp]}): +${estWrap.toFixed(1)}°`;
    $('readoutTrans').textContent = `${state.transMag.toFixed(1)}° Tail ${state.transDir === 'down' ? 'Down' : 'Up'}`;
    $('readoutShaft1').textContent = `${state.shaft1Mag.toFixed(1)}° Slopes ${state.shaft1Dir === 'down' ? 'Down' : 'Up'}`;
    $('readoutShaft2').textContent = `${state.shaft2Mag.toFixed(1)}° Slopes ${state.shaft2Dir === 'down' ? 'Down' : 'Up'}`;
    $('readoutPinion').textContent = `${state.pinionMag.toFixed(1)}° Nose ${state.pinionDir === 'up' ? 'Up' : 'Down'}`;
    $('wrapReadout').textContent = `${state.pinionClimb >= 0 ? '+' : ''}${state.pinionClimb.toFixed(1)}°`;
    $('squatDeltaReadout').textContent = `ΔShaft = ${loadRes.squatDeg >= 0 ? '+' : ''}${loadRes.squatDeg.toFixed(2)}°`;

    $('badgeLayout').textContent = loadRes.layoutBadge;
    $('canvasTitle').textContent = state.plane === 'side' ? 'Car Chassis Side-Elevation CAD' : 'Car Chassis Top-Down Plan View';
    $('staticVsLoadBadge').textContent = `Static Preload: ${staticRes.preload >= 0 ? '+' : ''}${staticRes.preload.toFixed(1)}°  |  Active Preload: ${loadRes.preload >= 0 ? '+' : ''}${loadRes.preload.toFixed(1)}°`;
    $('suspReadoutFooter').textContent = `${SUSP_LABELS[state.susp]} • ${state.bushing.toUpperCase()} Bushings`;

    // Skip heavy DOM rebuilds & localStorage writes during active slider drag to prevent mobile layout jumping/flicker
    if (isLiveDrag) {
      updateResetButtons();
      scheduleSliderCanvasDraw(loadRes, staticRes, spicerLimit, diag);
      refreshPinnedTooltip();
      return;
    }

    document.querySelectorAll('.preset-chip').forEach((b) => {
      b.classList.toggle('active', state.activePreset !== null && b.dataset.preset === state.activePreset);
    });

    const hasDynamic = Math.abs(state.pinionClimb) > 0.05 || (state.susp !== 'irs' && Math.abs(state.squat) > 0.05);
    const ghostHint = $('ghostStatusHint');
    if (ghostHint) {
      if (!state.showGhost) {
        ghostHint.textContent = 'Ghost overlay disabled.';
      } else if (hasDynamic) {
        const sqTxt = state.susp === 'irs' ? 'IRS (diff fixed)' : `${state.squat >= 0 ? '+' : ''}${fmtLen(state.squat, 1, 0)} squat`;
        ghostHint.textContent = `Ghost active — comparing dashed STATIC ride height vs. ${state.pinionClimb >= 0 ? '+' : ''}${state.pinionClimb.toFixed(1)}° pinion climb, ${sqTxt}.`;
      } else {
        ghostHint.textContent = 'Currently at Static Ride Height (ghost matches active) — click Launch / Cruise / Decel or adjust wrap/squat above to see the dashed ghost.';
      }
    }

    $('rpmReadoutBadge').textContent = `${Math.round(rpm)} RPM`;
    $('spicerRpmHint').innerHTML = `Spicer Max Operating Angle at ${Math.round(rpm)} RPM: <strong>${spicerLimit.toFixed(1)}°</strong>`;
    $('whipCurRpm').textContent = Math.round(rpm);
    $('whipSafeRpm').textContent = Math.round(crit.safeMax);
    $('whipCritRpm').textContent = `${Math.round(crit.Nc)} RPM (Nc)`;
    $('whipMphCeiling').innerHTML = `Max Safe Vehicle Speed: <strong style="color:${rpm > crit.safeMax ? 'var(--amber)' : 'var(--emerald)'};">${fmtSpeed(crit.safeMph)}</strong>`;

    const whipPct = Math.min(100, (rpm / crit.Nc) * 100);
    const whipFill = $('whipGaugeFill');
    whipFill.style.width = `${whipPct.toFixed(1)}%`;
    const whipBadge = $('whipStatusBadge');
    if (rpm >= crit.Nc) {
      whipFill.style.background = 'var(--rose)';
      whipBadge.className = 'badge badge-fail';
      whipBadge.textContent = 'CRITICAL WHIP';
    } else if (rpm > crit.safeMax) {
      whipFill.style.background = 'var(--amber)';
      whipBadge.className = 'badge badge-warn';
      whipBadge.textContent = 'ABOVE 80% SAFE';
    } else {
      whipFill.style.background = 'var(--emerald)';
      whipBadge.className = 'badge badge-pass';
      whipBadge.textContent = 'SAFE';
    }

    const preloadLabel = loadRes.preload < -0.1 ? 'Nose-Down Preload' : (loadRes.preload > 0.1 ? 'Nose-Up Over-Parallel' : 'Dead Parallel (0.0°)');
    const preloadSt = Math.abs(loadRes.preload) <= 0.5 ? 'pass' : (Math.abs(loadRes.preload) <= 1.5 ? 'warn' : 'fail');

    const cards = [
      {
        label: 'Trans-to-Pinion Parallelism',
        val: `${loadRes.preload >= 0 ? '+' : ''}${loadRes.preload.toFixed(2)}°`,
        sub: preloadLabel,
        st: state.arch === 'hybrid_cv' ? 'pass' : preloadSt
      },
      {
        label: 'Front Working Angle (β₁)',
        val: `${loadRes.b1.toFixed(2)}°`,
        sub: `Static: ${staticRes.b1.toFixed(2)}°`,
        st: loadRes.b1 > spicerLimit ? 'fail' : (loadRes.b1 < 0.5 && state.arch === 'single' ? 'warn' : 'pass')
      },
      {
        label: state.arch === 'hybrid_cv' ? 'Rear Plunging CV (β₂)' : 'Pinion-to-Shaft (β₂)',
        val: `${loadRes.b2.toFixed(2)}°`,
        sub: `Static: ${staticRes.b2.toFixed(2)}°`,
        st: state.arch === 'hybrid_cv'
          ? (loadRes.b2 > 8 ? 'fail' : loadRes.b2 > 6 ? 'warn' : 'pass')
          : (loadRes.b2 > spicerLimit ? 'fail' : loadRes.b2 < 0.5 ? 'warn' : 'pass')
      },
      {
        label: state.arch === 'twopiece' ? '2-Piece Spicer θ_eq' : 'Cancellation |β₁ - β₂|',
        val: `${loadRes.cancelErr.toFixed(2)}°`,
        sub: state.arch === 'hybrid_cv' ? 'Rear CV Cancels Rear' : 'Target ≤ 0.5° (Max 1.0°)',
        st: loadRes.cancelErr > 1.0 ? 'fail' : (loadRes.cancelErr > 0.5 ? 'warn' : 'pass')
      }
    ];

    $('telemetryGrid').innerHTML = cards.map((c) => `
      <div class="stat-card status-${c.st}">
        <span class="stat-label">${c.label}</span>
        <span class="stat-value">${c.val}</span>
        <span class="stat-sub">${c.sub}</span>
      </div>
    `).join('');

    const overallBadge = $('overallStatusBadge');
    const advisorBox = $('advisorBox');
    $('advisorSuspBadge').textContent = SUSP_LABELS[state.susp];

    if (diag.worst === 'fail') {
      overallBadge.className = 'badge badge-fail';
      overallBadge.textContent = 'ACTION NEEDED';
      advisorBox.className = 'advisor-box advisor-fail';
    } else if (diag.worst === 'warn') {
      overallBadge.className = 'badge badge-warn';
      overallBadge.textContent = 'CAUTION';
      advisorBox.className = 'advisor-box advisor-warn';
    } else {
      overallBadge.className = 'badge badge-pass';
      overallBadge.textContent = 'OPTIMAL';
      advisorBox.className = 'advisor-box';
    }

    $('advisorList').innerHTML = diag.advice.map((a) => `<li>${a}</li>`).join('');
    $('diagList').innerHTML = diag.checks.map((ch) => `
      <div class="diag-item">
        <div class="diag-text">
          <strong>${ch.title}</strong>
          <span>${ch.desc}</span>
        </div>
        <span class="badge badge-${ch.status}">${ch.status}</span>
      </div>
    `).join('');

    const printPre = $('printSpecPre');
    if (printPre) printPre.textContent = buildSummaryText();

    updateResetButtons();
    renderSavedSlots();
    drawCanvas(loadRes, staticRes, spicerLimit, diag);
    refreshPinnedTooltip();
  }

  /* --------------------------------------------------------------------
     9. SCENARIOS & CAR PRESETS
     -------------------------------------------------------------------- */
  function applyScenario(name, skipSave) {
    state.scenario = name;
    document.querySelectorAll('[data-scenario]').forEach((b) => b.classList.toggle('active', b.dataset.scenario === name));
    const defs = getScenarioDefaults(state);
    state.pinionClimb = defs.pinionClimb;
    state.squat = defs.squat;

    $('rangeWrap').value = $('numWrap').value = state.pinionClimb.toFixed(1);
    syncUnitLabelsAndInputs();
    renderAll(skipSave);
  }

  function applyPreset(key, skipSave) {
    const p = CAR_PRESETS[key];
    if (!p) return;
    lastBasePresetKey = key;
    Object.assign(state, p, { activePreset: key, enable3D: false });
    syncAllControlsFromState();
    applyScenario('static', skipSave);
  }

  /* --------------------------------------------------------------------
     10. EVENT LISTENERS
     -------------------------------------------------------------------- */
  function markCustomAndRender() {
    state.activePreset = null;
    renderAll();
  }

  function attachSliderLifecycle(rangeEl) {
    let dragging = false;
    const start = () => {
      if (!dragging) {
        dragging = true;
        activeSliderCount++;
      }
    };
    const end = () => {
      if (dragging) {
        dragging = false;
        activeSliderCount = Math.max(0, activeSliderCount - 1);
        renderAll(false, false);
      }
    };
    rangeEl.addEventListener('pointerdown', start);
    rangeEl.addEventListener('touchstart', start, { passive: true });
    rangeEl.addEventListener('pointerup', end);
    rangeEl.addEventListener('pointercancel', end);
    rangeEl.addEventListener('touchend', end);
    rangeEl.addEventListener('touchcancel', end);
    rangeEl.addEventListener('change', () => renderAll(false, false));
  }

  function bindRangeNum(rId, nId, key, clearPreset) {
    const r = $(rId), n = $(nId);
    attachSliderLifecycle(r);
    r.addEventListener('input', () => {
      state[key] = parseFloat(r.value) || 0;
      n.value = state[key].toFixed(1);
      if (clearPreset) state.activePreset = null;
      renderAll(false, activeSliderCount > 0);
    });
    n.addEventListener('input', () => {
      const v = parseFloat(n.value);
      state[key] = isNaN(v) ? 0 : v;
      r.value = state[key];
      if (clearPreset) state.activePreset = null;
      renderAll();
    });
  }

  bindRangeNum('rangeTrans', 'numTrans', 'transMag', true);
  bindRangeNum('rangeShaft1', 'numShaft1', 'shaft1Mag', true);
  bindRangeNum('rangeShaft2', 'numShaft2', 'shaft2Mag', true);
  bindRangeNum('rangePinion', 'numPinion', 'pinionMag', true);
  bindRangeNum('rangeWrap', 'numWrap', 'pinionClimb', false);

  // Unit-aware squat binding
  attachSliderLifecycle($('rangeSquat'));
  $('rangeSquat').addEventListener('input', () => {
    const raw = parseFloat($('rangeSquat').value) || 0;
    state.squat = fromDispLen(raw);
    $('numSquat').value = isMetric() ? String(Math.round(raw)) : raw.toFixed(1);
    renderAll(false, activeSliderCount > 0);
  });
  $('numSquat').addEventListener('input', () => {
    const raw = parseFloat($('numSquat').value);
    if (!isNaN(raw)) {
      state.squat = fromDispLen(raw);
      $('rangeSquat').value = raw;
      renderAll();
    }
  });

  // Direction toggles
  $('btnTransDown').onclick = () => { state.transDir = 'down'; setDir($('btnTransDown'), $('btnTransUp'), 'down'); markCustomAndRender(); };
  $('btnTransUp').onclick = () => { state.transDir = 'up'; setDir($('btnTransDown'), $('btnTransUp'), 'up'); markCustomAndRender(); };
  $('btnShaft1Down').onclick = () => { state.shaft1Dir = 'down'; setDir($('btnShaft1Down'), $('btnShaft1Up'), 'down'); markCustomAndRender(); };
  $('btnShaft1Up').onclick = () => { state.shaft1Dir = 'up'; setDir($('btnShaft1Down'), $('btnShaft1Up'), 'up'); markCustomAndRender(); };
  $('btnShaft2Down').onclick = () => { state.shaft2Dir = 'down'; setDir($('btnShaft2Down'), $('btnShaft2Up'), 'down'); markCustomAndRender(); };
  $('btnShaft2Up').onclick = () => { state.shaft2Dir = 'up'; setDir($('btnShaft2Down'), $('btnShaft2Up'), 'up'); markCustomAndRender(); };
  $('btnPinionUp').onclick = () => { state.pinionDir = 'up'; $('btnPinionUp').classList.add('active'); $('btnPinionDown').classList.remove('active'); markCustomAndRender(); };
  $('btnPinionDown').onclick = () => { state.pinionDir = 'down'; $('btnPinionDown').classList.add('active'); $('btnPinionUp').classList.remove('active'); markCustomAndRender(); };

  $('btnPhaseIn').onclick = () => { state.phase2Piece = 'inphase'; $('btnPhaseIn').classList.add('active'); $('btnPhase90').classList.remove('active'); markCustomAndRender(); };
  $('btnPhase90').onclick = () => { state.phase2Piece = '90deg'; $('btnPhase90').classList.add('active'); $('btnPhaseIn').classList.remove('active'); markCustomAndRender(); };

  // Units toggle
  $('unitImperialBtn').addEventListener('click', () => {
    if (state.unit === 'imperial') return;
    state.unit = 'imperial';
    syncUnitLabelsAndInputs();
    renderAll();
  });
  $('unitMetricBtn').addEventListener('click', () => {
    if (state.unit === 'metric') return;
    state.unit = 'metric';
    syncUnitLabelsAndInputs();
    renderAll();
  });

  // Per-control reset buttons
  document.querySelectorAll('[data-reset-group]').forEach((btn) => {
    btn.addEventListener('click', () => resetGroup(btn.dataset.resetGroup));
  });

  $('selectArch').addEventListener('change', (e) => {
    state.arch = e.target.value;
    $('groupShaft2').classList.toggle('hidden', state.arch !== 'twopiece');
    $('group2PiecePhase').classList.toggle('hidden', state.arch !== 'twopiece');
    $('labelShaft1').textContent = state.arch === 'twopiece' ? 'Front Driveshaft (Before Carrier)' : 'Driveshaft Tube';
    markCustomAndRender();
  });

  $('selectSusp').addEventListener('change', (e) => {
    state.susp = e.target.value;
    state.activePreset = null;
    if (state.scenario !== 'static') applyScenario(state.scenario);
    else renderAll();
  });

  $('selectBushing').addEventListener('change', (e) => {
    state.bushing = e.target.value;
    state.activePreset = null;
    if (state.scenario !== 'static') applyScenario(state.scenario);
    else renderAll();
  });

  $('btnPlaneSide').onclick = () => { state.plane = 'side'; $('btnPlaneSide').classList.add('active'); $('btnPlaneTop').classList.remove('active'); hideCanvasTooltip(true); renderAll(); };
  $('btnPlaneTop').onclick = () => { state.plane = 'top'; $('btnPlaneTop').classList.add('active'); $('btnPlaneSide').classList.remove('active'); hideCanvasTooltip(true); renderAll(); };

  document.querySelectorAll('[data-exag]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.exag = parseInt(btn.dataset.exag, 10);
      document.querySelectorAll('[data-exag]').forEach((b) => b.classList.toggle('active', b === btn));
      renderAll();
    });
  });

  document.querySelectorAll('[data-scenario]').forEach((btn) => {
    btn.addEventListener('click', () => applyScenario(btn.dataset.scenario));
  });

  document.querySelectorAll('.preset-chip').forEach((btn) => {
    btn.addEventListener('click', () => applyPreset(btn.dataset.preset));
  });

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
      document.querySelectorAll('.tab-pane').forEach((p) => p.classList.toggle('active', p.id === btn.dataset.tab));
    });
  });

  $('chk3D').addEventListener('change', (e) => {
    state.enable3D = e.target.checked;
    $('group3DFields').classList.toggle('hidden', !state.enable3D);
    markCustomAndRender();
  });
  $('chkGhost').addEventListener('change', (e) => { state.showGhost = e.target.checked; renderAll(); });

  document.querySelectorAll('[data-rpmmode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.rpmMode = btn.dataset.rpmmode;
      document.querySelectorAll('[data-rpmmode]').forEach((b) => b.classList.toggle('active', b === btn));
      $('rpmModeSpeed').classList.toggle('hidden', state.rpmMode !== 'speed');
      $('rpmModeEngine').classList.toggle('hidden', state.rpmMode !== 'engine');
      renderAll();
    });
  });

  // Unit-independent numeric bindings
  [
    ['inputHorizFront', 'horizFront'],
    ['inputHorizRear', 'horizRear'],
    ['inputAxleRatio', 'axleRatio'],
    ['inputEngineRpm', 'engineRpm'],
    ['inputTransGear', 'transGear']
  ].forEach(([id, key]) => {
    $(id).addEventListener('input', (e) => {
      const v = parseFloat(e.target.value);
      if (!isNaN(v)) {
        state[key] = v;
        state.activePreset = null;
        renderAll();
      }
    });
  });

  // Unit-converted numeric bindings
  [
    ['inputMountSpan', 'mountSpan', false, 12],
    ['inputTireDia', 'tireDia', true, 15],
    ['inputTubeOd', 'tubeOd', true, 1.5],
    ['inputTubeWall', 'tubeWall', true, 0.04]
  ].forEach(([id, key, clearsPreset, minIn]) => {
    $(id).addEventListener('input', (e) => {
      const raw = parseFloat(e.target.value);
      if (!isNaN(raw)) {
        const inches = fromDispLen(raw);
        if (inches >= minIn) {
          state[key] = inches;
          if (clearsPreset) state.activePreset = null;
          renderAll();
        }
      }
    });
  });

  $('inputTargetMph').addEventListener('input', (e) => {
    const raw = parseFloat(e.target.value);
    if (!isNaN(raw) && raw > 0) {
      state.targetMph = fromDispSpeed(raw);
      state.activePreset = null;
      renderAll();
    }
  });

  const syncLen = (rawVal) => {
    const raw = parseFloat(rawVal);
    if (!isNaN(raw)) {
      const inches = fromDispLen(raw);
      if (inches >= 20) {
        state.shaftLength = inches;
        state.activePreset = null;
        const disp = isMetric() ? String(Math.round(raw)) : inches.toFixed(1);
        $('inputShaftLength').value = disp;
        $('inputShaftLenMirror').value = disp;
        renderAll();
      }
    }
  };
  $('inputShaftLength').addEventListener('input', (e) => syncLen(e.target.value));
  $('inputShaftLenMirror').addEventListener('input', (e) => syncLen(e.target.value));

  $('selectMaterial').addEventListener('change', (e) => { state.material = e.target.value; markCustomAndRender(); });

  // Canvas Hover & Tap Tooltips (touch-friendly pin/dismiss)
  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const hit = findHitJoint(px, py);
    if (hit) {
      canvas.style.cursor = 'pointer';
      if (pinnedJointId !== null) return;
      if (hoveredJointId !== hit.jointId) {
        hoveredJointId = hit.jointId;
        if (lastRender) drawCanvas(lastRender.loadRes, lastRender.staticRes, lastRender.spicerLimit, lastRender.diag);
      }
      showCanvasTooltip(hit, e.clientX, e.clientY, false);
    } else if (pinnedJointId === null) {
      hideCanvasTooltip(false);
    }
  });
  canvas.addEventListener('mouseleave', () => hideCanvasTooltip(false));
  canvas.addEventListener('click', (e) => {
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const hit = findHitJoint(px, py);
    if (hit) {
      if (pinnedJointId === hit.jointId) {
        hideCanvasTooltip(true);
      } else {
        pinnedJointId = hit.jointId;
        hoveredJointId = hit.jointId;
        if (lastRender) drawCanvas(lastRender.loadRes, lastRender.staticRes, lastRender.spicerLimit, lastRender.diag);
        showCanvasTooltip(hit, e.clientX, e.clientY, true);
      }
    } else if (pinnedJointId !== null) {
      hideCanvasTooltip(true);
    }
  });

  // Saved Build Slots events
  $('btnSaveSlot').addEventListener('click', () => {
    if (savedSlots.length >= MAX_SAVED_SLOTS) {
      showToast(`Maximum ${MAX_SAVED_SLOTS} saved slots reached. Delete one first.`);
      return;
    }
    const nameInput = $('slotNameInput');
    const rawName = (nameInput.value || '').trim();
    const fallbackName = state.activePreset && PRESET_LABELS[state.activePreset]
      ? PRESET_LABELS[state.activePreset].split(' (')[0]
      : `Setup ${savedSlots.length + 1}`;
    const slot = {
      id: `slot_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      name: rawName || fallbackName,
      savedAt: new Date().toISOString(),
      state: Object.assign({}, state)
    };
    savedSlots.unshift(slot);
    if (savedSlots.length <= 2 && !selectedSlotIds.includes(slot.id)) {
      selectedSlotIds.push(slot.id);
    }
    nameInput.value = '';
    persistSavedSlots();
    renderSavedSlots();
    showToast(`Saved "${slot.name}".`);
  });

  $('slotNameInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') $('btnSaveSlot').click();
  });

  function downloadTextFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function csvCell(val) {
    const str = String(val == null ? '' : val);
    if (/[",\r\n]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
    return str;
  }

  function getDateStamp() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function exportSlotsToCsv() {
    if (savedSlots.length === 0) return;
    const scope = selectedSlotIds.length >= 2
      ? savedSlots.filter((sl) => selectedSlotIds.includes(sl.id))
      : savedSlots;
    const lenUnit = isMetric() ? 'mm' : 'in';
    const spdUnit = isMetric() ? 'km/h' : 'MPH';
    const headers = [
      'Name', 'Status', 'Layout', 'Architecture', 'Suspension', 'Bushings',
      'Scenario', 'Pinion Climb (deg)', `Rear Squat (${lenUnit})`,
      'Trans Angle (deg)', 'Trans Dir', 'Shaft 1 Angle (deg)', 'Shaft 1 Dir',
      'Shaft 2 Angle (deg)', 'Shaft 2 Dir', 'Pinion Angle (deg)', 'Pinion Dir',
      '3D Offset Enabled', 'Front Horiz (deg)', 'Rear Horiz (deg)',
      'Static Preload (deg)', 'Active Preload (deg)',
      'Front β1 (deg)', 'Center/Rear β2 (deg)', 'Rear β3 (deg)',
      'Cancel Error / θ_eq (deg)', 'Material', `Tube OD (${lenUnit})`,
      `Wall (${lenUnit})`, `Length (${lenUnit})`, `Mount Span (${lenUnit})`,
      'Axle Ratio', `Tire Dia (${lenUnit})`, 'Operating RPM',
      'Spicer Limit (deg)', 'Critical Speed Nc (RPM)', '80% Safe Max (RPM)',
      `Max Safe Speed (${spdUnit})`, 'Primary Fix Action'
    ];

    const lines = [headers.map(csvCell).join(',')];
    scope.forEach((slot) => {
      const s = Object.assign({}, DEFAULT_STATE, sanitizePatch(slot.state));
      const staticRes = computeAnglesFor(s, false);
      const activeRes = computeAnglesFor(s, true);
      const rpm = computeDriveshaftRpmFor(s);
      const spicer = getSpicerMaxAngle(rpm);
      const crit = computeCriticalSpeedFor(s);
      const diag = evaluateDiagnosticsFor(s, activeRes, rpm, spicer, crit);
      const cvLen = (val, dIn, dMm) => isMetric() ? (val * IN_TO_MM).toFixed(dMm) : val.toFixed(dIn);
      const cvSpd = (mph) => isMetric() ? Math.round(mph * MPH_TO_KMH) : Math.round(mph);

      const row = [
        slot.name,
        diag.worst === 'fail' ? 'ACTION NEEDED' : (diag.worst === 'warn' ? 'CAUTION' : 'OPTIMAL'),
        activeRes.layoutBadge,
        ARCH_LABELS[s.arch],
        SUSP_LABELS[s.susp],
        BUSHING_LABELS[s.bushing],
        SCENARIO_LABELS[s.scenario],
        s.pinionClimb.toFixed(1),
        cvLen(s.squat, 2, 1),
        s.transMag.toFixed(1), s.transDir,
        s.shaft1Mag.toFixed(1), s.shaft1Dir,
        s.shaft2Mag.toFixed(1), s.shaft2Dir,
        s.pinionMag.toFixed(1), s.pinionDir,
        s.enable3D ? 'Yes' : 'No',
        s.horizFront.toFixed(1), s.horizRear.toFixed(1),
        staticRes.preload.toFixed(2), activeRes.preload.toFixed(2),
        activeRes.b1.toFixed(2), activeRes.b2.toFixed(2),
        s.arch === 'twopiece' ? activeRes.b3.toFixed(2) : '',
        activeRes.cancelErr.toFixed(2),
        MATERIAL_LABELS[s.material],
        cvLen(s.tubeOd, 3, 1), cvLen(s.tubeWall, 3, 2),
        cvLen(s.shaftLength, 2, 1), cvLen(s.mountSpan, 2, 1),
        s.axleRatio.toFixed(2), cvLen(s.tireDia, 2, 1),
        Math.round(rpm), spicer.toFixed(1),
        Math.round(crit.Nc), Math.round(crit.safeMax),
        cvSpd(crit.safeMph),
        diag.advice.map(stripHtml).join(' | ')
      ];
      lines.push(row.map(csvCell).join(','));
    });

    const filename = selectedSlotIds.length >= 2
      ? `driveshaft-comparison-${getDateStamp()}.csv`
      : `driveshaft-saved-builds-${getDateStamp()}.csv`;
    downloadTextFile(filename, lines.join('\r\n'), 'text/csv;charset=utf-8');
    showToast(`Exported ${scope.length} setup${scope.length === 1 ? '' : 's'} to ${filename}.`);
  }

  function exportSlotsToJson() {
    if (savedSlots.length === 0) return;
    const payload = {
      schema: 'driveshaft-angle-calculator.saved-slots',
      version: 1,
      exportedAt: new Date().toISOString(),
      slots: savedSlots
    };
    const filename = `driveshaft-saved-builds-${getDateStamp()}.json`;
    downloadTextFile(filename, JSON.stringify(payload, null, 2), 'application/json;charset=utf-8');
    showToast(`Backed up ${savedSlots.length} saved slot${savedSlots.length === 1 ? '' : 's'} to JSON.`);
  }

  function importSlotsFromJsonText(text) {
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch (e) {
      showToast('Invalid JSON file.');
      return;
    }
    const rawList = Array.isArray(parsed)
      ? parsed
      : (parsed && Array.isArray(parsed.slots) ? parsed.slots : null);
    if (!rawList || rawList.length === 0) {
      showToast('No valid saved build slots found in file.');
      return;
    }

    let added = 0;
    let skipped = 0;
    for (let i = 0; i < rawList.length; i++) {
      if (savedSlots.length >= MAX_SAVED_SLOTS) {
        skipped += rawList.length - i;
        break;
      }
      const item = rawList[i];
      if (!item || typeof item !== 'object' || !item.state || typeof item.state !== 'object') {
        skipped += 1;
        continue;
      }
      const cleanState = Object.assign({}, DEFAULT_STATE, sanitizePatch(item.state));
      const cleanName = String(item.name || `Imported Setup ${savedSlots.length + 1}`).trim().slice(0, 40) || `Imported Setup ${savedSlots.length + 1}`;
      savedSlots.push({
        id: `slot_${Date.now()}_${Math.floor(Math.random() * 10000)}_${i}`,
        name: cleanName,
        savedAt: typeof item.savedAt === 'string' ? item.savedAt : new Date().toISOString(),
        state: cleanState
      });
      added += 1;
    }

    if (added > 0) {
      persistSavedSlots();
      renderSavedSlots();
      showToast(`Imported ${added} setup${added === 1 ? '' : 's'}${skipped > 0 ? ` (${skipped} skipped)` : ''}.`);
    } else {
      showToast(savedSlots.length >= MAX_SAVED_SLOTS ? `Maximum ${MAX_SAVED_SLOTS} saved slots reached.` : 'No valid setups found to import.');
    }
  }

  $('btnExportSlotsCsv').addEventListener('click', exportSlotsToCsv);
  $('btnExportSlotsJson').addEventListener('click', exportSlotsToJson);
  $('btnImportSlotsJson').addEventListener('click', () => $('importSlotsInput').click());
  $('importSlotsInput').addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => importSlotsFromJsonText(String(reader.result || ''));
    reader.onerror = () => showToast('Could not read JSON file.');
    reader.readAsText(file);
    e.target.value = '';
  });

  $('btnClearSlots').addEventListener('click', () => {
    if (savedSlots.length === 0) return;
    if (!window.confirm(`Delete all ${savedSlots.length} saved build slots?`)) return;
    savedSlots = [];
    selectedSlotIds = [];
    persistSavedSlots();
    renderSavedSlots();
    showToast('Cleared all saved build slots.');
  });

  $('savedSlotsList').addEventListener('change', (e) => {
    const chk = e.target.closest('input[data-slot-cmp]');
    if (!chk) return;
    const id = chk.dataset.slotCmp;
    if (chk.checked) {
      if (!selectedSlotIds.includes(id)) selectedSlotIds.push(id);
    } else {
      selectedSlotIds = selectedSlotIds.filter((x) => x !== id);
    }
    renderSavedSlots();
  });

  $('savedSlotsList').addEventListener('click', (e) => {
    const loadBtn = e.target.closest('button[data-slot-load]');
    if (loadBtn) {
      const slot = savedSlots.find((sl) => sl.id === loadBtn.dataset.slotLoad);
      if (!slot) return;
      const keepUnit = state.unit;
      Object.assign(state, DEFAULT_STATE, sanitizePatch(slot.state), { unit: keepUnit });
      if (state.activePreset && CAR_PRESETS[state.activePreset]) lastBasePresetKey = state.activePreset;
      syncAllControlsFromState();
      renderAll();
      showToast(`Loaded "${slot.name}".`);
      return;
    }

    const updBtn = e.target.closest('button[data-slot-overwrite]');
    if (updBtn) {
      const slot = savedSlots.find((sl) => sl.id === updBtn.dataset.slotOverwrite);
      if (!slot) return;
      slot.state = Object.assign({}, state);
      slot.savedAt = new Date().toISOString();
      persistSavedSlots();
      renderSavedSlots();
      showToast(`Updated "${slot.name}".`);
      return;
    }

    const delBtn = e.target.closest('button[data-slot-del]');
    if (delBtn) {
      const slot = savedSlots.find((sl) => sl.id === delBtn.dataset.slotDel);
      if (!slot) return;
      if (!window.confirm(`Delete saved setup "${slot.name}"?`)) return;
      savedSlots = savedSlots.filter((sl) => sl.id !== slot.id);
      selectedSlotIds = selectedSlotIds.filter((x) => x !== slot.id);
      persistSavedSlots();
      renderSavedSlots();
      showToast(`Deleted "${slot.name}".`);
    }
  });

  // Copy Summary, Share Link, Print, Reset
  $('btnCopySummary').addEventListener('click', () => {
    const text = buildSummaryText();
    copyTextToClipboard(text)
      .then(() => {
        flashButton($('btnCopySummary'), 'Copied!');
        showToast('Setup summary copied to clipboard.');
      })
      .catch(() => showToast('Could not copy summary to clipboard.'));
  });

  $('btnShareLink').addEventListener('click', () => {
    const hash = encodeStateToHash();
    try {
      window.history.replaceState(null, '', `#${hash}`);
    } catch (e) {
      window.location.hash = hash;
    }
    const fullUrl = `${window.location.href.split('#')[0]}#${hash}`;
    copyTextToClipboard(fullUrl)
      .then(() => {
        flashButton($('btnShareLink'), 'Copied!');
        showToast('Shareable setup link copied to clipboard.');
      })
      .catch(() => showToast('URL updated — copy it from your address bar.'));
  });

  $('btnPrintSummary').addEventListener('click', () => {
    window.print();
  });

  $('btnResetState').addEventListener('click', () => {
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
    try {
      if (window.location.hash) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
    } catch (e) {}
    const keepUnit = state.unit;
    Object.assign(state, DEFAULT_STATE, { unit: keepUnit });
    applyPreset('sn95_stock', true);
    showToast('Reset to Stock SN95/Foxbody preset.');
  });

  // Guide Modal
  $('btnOpenGuide').onclick = () => $('guideModal').classList.add('open');
  $('btnCloseGuide').onclick = () => $('guideModal').classList.remove('open');
  $('guideModal').addEventListener('click', (e) => { if (e.target === $('guideModal')) $('guideModal').classList.remove('open'); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if ($('guideModal').classList.contains('open')) {
        $('guideModal').classList.remove('open');
      } else if (pinnedJointId !== null) {
        hideCanvasTooltip(true);
      }
    }
  });

  // Theme redraw observer
  if (typeof MutationObserver === 'function') {
    const themeObserver = new MutationObserver(() => {
      if (lastRender) drawCanvas(lastRender.loadRes, lastRender.staticRes, lastRender.spicerLimit, lastRender.diag);
    });
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  }

  // Print-safe ResizeObserver & media query listeners
  if (typeof ResizeObserver === 'function' && $('canvasWrap')) {
    const ro = new ResizeObserver(() => {
      if (lastRender) drawCanvas(lastRender.loadRes, lastRender.staticRes, lastRender.spicerLimit, lastRender.diag);
    });
    ro.observe($('canvasWrap'));
  }

  if (window.matchMedia) {
    const printMq = window.matchMedia('print');
    const onPrintChange = () => scheduleCanvasRedraw();
    if (typeof printMq.addEventListener === 'function') printMq.addEventListener('change', onPrintChange);
    else if (typeof printMq.addListener === 'function') printMq.addListener(onPrintChange);
  }

  window.addEventListener('resize', scheduleCanvasRedraw);
  window.addEventListener('orientationchange', scheduleCanvasRedraw);
  window.addEventListener('beforeprint', scheduleCanvasRedraw);
  window.addEventListener('afterprint', scheduleCanvasRedraw);

  window.addEventListener('hashchange', () => {
    if (loadStateFromHash()) {
      syncAllControlsFromState();
      renderAll();
      showToast('Loaded setup from shared link.');
    }
  });

  /* --------------------------------------------------------------------
     11. PC DISPLAY SIZE PREVIEW (PORTED FROM ECID V3)
     -------------------------------------------------------------------- */
  let previewConfig = null;
  let activePreviewDevice = null;
  let previewRotated = false;

  const previewEl = {
    wrap: $('devicePreviewWrap'),
    select: $('devicePreviewSelect'),
    overlay: $('devicePreviewOverlay'),
    overlaySelect: $('devicePreviewOverlaySelect'),
    dims: $('devicePreviewDims'),
    rotateBtn: $('devicePreviewRotateBtn'),
    closeBtn: $('devicePreviewCloseBtn'),
    stage: $('devicePreviewStage'),
    frameBox: $('devicePreviewFrameBox'),
    frame: $('devicePreviewFrame')
  };

  function fitDevicePreviewFrame() {
    if (!activePreviewDevice || !previewEl.overlay || previewEl.overlay.hidden) return;
    const w = previewRotated ? activePreviewDevice.height : activePreviewDevice.width;
    const h = previewRotated ? activePreviewDevice.width : activePreviewDevice.height;
    const stageW = Math.max(120, previewEl.stage.clientWidth - 40);
    const stageH = Math.max(120, previewEl.stage.clientHeight - 40);
    const scale = Math.min(1, stageW / w, stageH / h);
    previewEl.frameBox.style.width = `${w}px`;
    previewEl.frameBox.style.height = `${h}px`;
    previewEl.frameBox.style.transform = `scale(${scale.toFixed(4)})`;
    previewEl.dims.textContent = `${w} × ${h} · ${Math.round(scale * 100)}%`;
  }

  function closeDevicePreview() {
    activePreviewDevice = null;
    previewRotated = false;
    if (previewEl.overlay) previewEl.overlay.hidden = true;
    if (previewEl.frame) previewEl.frame.removeAttribute('src');
    if (previewEl.select) previewEl.select.value = 'responsive';
    if (previewEl.overlaySelect) previewEl.overlaySelect.value = 'responsive';
  }

  function selectPreviewDevice(deviceId) {
    if (!previewConfig) return;
    const dev = previewConfig.devices.find((d) => d.id === deviceId);
    if (!dev || dev.mode === 'responsive') {
      closeDevicePreview();
      return;
    }
    activePreviewDevice = dev;
    previewRotated = false;
    if (previewEl.select) previewEl.select.value = dev.id;
    if (previewEl.overlaySelect) previewEl.overlaySelect.value = dev.id;
    if (previewEl.frame && !previewEl.frame.getAttribute('src')) {
      previewEl.frame.setAttribute('src', './?previewFrame=1');
    }
    if (previewEl.overlay) previewEl.overlay.hidden = false;
    requestAnimationFrame(fitDevicePreviewFrame);
  }

  async function initDevicePreview() {
    if (window.location.search.includes('previewFrame=1')) return;
    if (!previewEl.wrap || !previewEl.select || !previewEl.overlay) return;
    try {
      const res = await fetch('./preview-devices.json', { cache: 'no-store' });
      if (!res.ok) return;
      const cfg = await res.json();
      if (!cfg || cfg.enabled !== true || !Array.isArray(cfg.devices) || cfg.devices.length < 2) return;
      previewConfig = cfg;
      const optionsHtml = cfg.devices
        .map((d) => `<option value="${esc(d.id)}">${esc(d.label)}</option>`)
        .join('');
      previewEl.select.innerHTML = optionsHtml;
      previewEl.overlaySelect.innerHTML = optionsHtml;
      previewEl.select.value = cfg.defaultDeviceId || 'responsive';
      previewEl.wrap.hidden = false;

      previewEl.select.addEventListener('change', (ev) => selectPreviewDevice(ev.target.value));
      previewEl.overlaySelect.addEventListener('change', (ev) => selectPreviewDevice(ev.target.value));
      previewEl.closeBtn.addEventListener('click', closeDevicePreview);
      previewEl.rotateBtn.addEventListener('click', () => {
        previewRotated = !previewRotated;
        fitDevicePreviewFrame();
      });
      document.addEventListener('keydown', (ev) => {
        if (ev.key === 'Escape' && previewEl.overlay && !previewEl.overlay.hidden) {
          closeDevicePreview();
        }
      });
      window.addEventListener('resize', fitDevicePreviewFrame);
    } catch (e) {
      // Missing or disabled preview-devices.json leaves dropdown hidden
    }
  }

  /* --------------------------------------------------------------------
     12. BOOT
     -------------------------------------------------------------------- */
  window.addEventListener('load', () => {
    const loadedFromHash = loadStateFromHash();
    if (loadedFromHash) {
      syncAllControlsFromState();
      renderAll(true);
      showToast('Loaded setup from shared link.');
    } else if (loadStateFromStorage()) {
      syncAllControlsFromState();
      renderAll(true);
    } else {
      applyPreset('sn95_stock', true);
    }
    initDevicePreview();
  });
})();
