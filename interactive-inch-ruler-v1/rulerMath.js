(function () {
  'use strict';

  const BASE_UNITS_PER_INCH = 64;
  const MM_PER_INCH = 25.4;
  const SUPPORTED_PRECISIONS = [2, 4, 8, 16, 32, 64];

  const METRIC_OPTIONS = [
    { value: 'mm', label: 'mm', fullName: 'Millimeters' },
    { value: 'cm', label: 'cm', fullName: 'Centimeters' },
    { value: 'm', label: 'm', fullName: 'Meters' },
  ];

  const PRECISION_OPTIONS = [
    { value: 2, label: 'Halves (1/2 in)', shortName: 'Halves' },
    { value: 4, label: 'Quarters (1/4 in)', shortName: 'Quarters' },
    { value: 8, label: 'Eighths (1/8 in)', shortName: 'Eighths' },
    { value: 16, label: 'Sixteenths (1/16 in)', shortName: 'Sixteenths' },
    { value: 32, label: 'Thirty-seconds (1/32 in)', shortName: '32nds' },
    { value: 64, label: 'Sixty-fourths (1/64 in)', shortName: '64ths' },
  ];

  const SCALE_OPTIONS = [
    { value: 1, label: '1 in' },
    { value: 2, label: '2 in' },
    { value: 3, label: '3 in' },
    { value: 4, label: '4 in' },
    { value: 5, label: '5 in' },
  ];

  const LABEL_LEVEL_OPTIONS = [
    { value: 1, label: 'Whole only' },
    { value: 2, label: 'Halves (1/2 in)' },
    { value: 4, label: 'Quarters (1/4 in)' },
    { value: 8, label: 'Eighths (1/8 in)' },
    { value: 16, label: 'Sixteenths (1/16 in)' },
    { value: 32, label: 'Thirty-seconds (1/32 in)' },
    { value: 64, label: 'Sixty-fourths (1/64 in)' },
  ];

  const FAMILY_DENOMINATORS = {
    whole: 1,
    half: 2,
    quarter: 4,
    eighth: 8,
    sixteenth: 16,
    thirtySecond: 32,
    sixtyFourth: 64,
  };

  const FAMILY_STYLES = {
    whole: {
      family: 'whole',
      label: 'Whole',
      color: '#e8eaed',
      fillRgba: 'rgba(232, 234, 237, 0.10)',
      borderRgba: 'rgba(232, 234, 237, 0.60)',
      badgeTextColor: '#f8fafc',
      handleTextColor: '#141518',
      minPrecision: 1,
    },
    half: {
      family: 'half',
      label: 'Halves',
      color: '#a8cdfa',
      fillRgba: 'rgba(168, 205, 250, 0.12)',
      borderRgba: 'rgba(168, 205, 250, 0.65)',
      badgeTextColor: '#dbeafe',
      handleTextColor: '#0f172a',
      minPrecision: 2,
    },
    quarter: {
      family: 'quarter',
      label: 'Quarters',
      color: '#66d17a',
      fillRgba: 'rgba(102, 209, 122, 0.12)',
      borderRgba: 'rgba(102, 209, 122, 0.65)',
      badgeTextColor: '#dcfce7',
      handleTextColor: '#052e16',
      minPrecision: 4,
    },
    eighth: {
      family: 'eighth',
      label: 'Eighths',
      color: '#f26d21',
      fillRgba: 'rgba(242, 109, 33, 0.13)',
      borderRgba: 'rgba(242, 109, 33, 0.68)',
      badgeTextColor: '#ffedd5',
      handleTextColor: '#431407',
      minPrecision: 8,
    },
    sixteenth: {
      family: 'sixteenth',
      label: 'Sixteenths',
      color: '#b494e8',
      fillRgba: 'rgba(180, 148, 232, 0.14)',
      borderRgba: 'rgba(180, 148, 232, 0.72)',
      badgeTextColor: '#f3e8ff',
      handleTextColor: '#1e1033',
      minPrecision: 16,
    },
    thirtySecond: {
      family: 'thirtySecond',
      label: '32nds',
      color: '#ffd166',
      fillRgba: 'rgba(255, 209, 102, 0.14)',
      borderRgba: 'rgba(255, 209, 102, 0.72)',
      badgeTextColor: '#fef9c3',
      handleTextColor: '#422006',
      minPrecision: 32,
    },
    sixtyFourth: {
      family: 'sixtyFourth',
      label: '64ths',
      color: '#ff8ec7',
      fillRgba: 'rgba(255, 142, 199, 0.14)',
      borderRgba: 'rgba(255, 142, 199, 0.72)',
      badgeTextColor: '#fce7f3',
      handleTextColor: '#500724',
      minPrecision: 64,
    },
  };

  const LEGEND_ORDER = [
    'whole',
    'half',
    'quarter',
    'eighth',
    'sixteenth',
    'thirtySecond',
    'sixtyFourth',
  ];

  const TICK_HEIGHTS = {
    whole: 122,
    half: 98,
    quarter: 78,
    eighth: 60,
    sixteenth: 44,
    thirtySecond: 30,
    sixtyFourth: 18,
  };

  function gcd(a, b) {
    let x = Math.abs(Math.trunc(a));
    let y = Math.abs(Math.trunc(b));
    while (y !== 0) {
      const temp = y;
      y = x % y;
      x = temp;
    }
    return x || 1;
  }

  function getTickFamily(units) {
    const n = Math.abs(Math.round(units));
    if (n % 64 === 0) return 'whole';
    if (n % 32 === 0) return 'half';
    if (n % 16 === 0) return 'quarter';
    if (n % 8 === 0) return 'eighth';
    if (n % 4 === 0) return 'sixteenth';
    if (n % 2 === 0) return 'thirtySecond';
    return 'sixtyFourth';
  }

  function snapInchesToUnits(inches, scale, precision) {
    const clamped = Math.max(0, Math.min(scale, Number.isFinite(inches) ? inches : 0));
    const steps = Math.round(clamped * precision);
    const stepSize = BASE_UNITS_PER_INCH / precision;
    const maxUnits = scale * BASE_UNITS_PER_INCH;
    return Math.max(0, Math.min(maxUnits, steps * stepSize));
  }

  function formatSimplified(units, unit) {
    const suffix = unit === undefined ? '"' : unit;
    const n = Math.max(0, Math.round(units));
    const whole = Math.floor(n / BASE_UNITS_PER_INCH);
    const rem = n % BASE_UNITS_PER_INCH;

    if (rem === 0) return `${whole}${suffix}`;

    const divisor = gcd(rem, BASE_UNITS_PER_INCH);
    const num = rem / divisor;
    const den = BASE_UNITS_PER_INCH / divisor;

    if (whole === 0) return `${num}/${den}${suffix}`;
    return `${whole} ${num}/${den}${suffix}`;
  }

  function formatAtPrecision(units, precision) {
    const n = Math.max(0, Math.round(units));
    const stepSize = BASE_UNITS_PER_INCH / precision;
    const count = Math.round(n / stepSize);
    return `${count}/${precision} in`;
  }

  function formatDecimal(units) {
    const value = Math.max(0, units) / BASE_UNITS_PER_INCH;
    const rounded = Number(value.toFixed(6));
    return `${rounded} in`;
  }

  function roundDecimal(value, decimals) {
    const factor = 10 ** decimals;
    return Math.round((value + Number.EPSILON) * factor) / factor;
  }

  function formatMetricRounded(units, unit) {
    const mm = (Math.max(0, units) / BASE_UNITS_PER_INCH) * MM_PER_INCH;
    if (unit === 'cm') return `${roundDecimal(mm / 10, 2)} cm`;
    if (unit === 'm') return `${roundDecimal(mm / 1000, 3)} m`;
    return `${roundDecimal(mm, 2)} mm`;
  }

  function formatMetricStep(precision, unit) {
    const mm = MM_PER_INCH / precision;
    if (unit === 'cm') return `${roundDecimal(mm / 10, 4)} cm`;
    if (unit === 'm') return `${roundDecimal(mm / 1000, 5)} m`;
    return `${roundDecimal(mm, 4)} mm`;
  }

  function formatMetricExact(units, unit) {
    const mm = (Math.max(0, units) / BASE_UNITS_PER_INCH) * MM_PER_INCH;
    if (unit === 'cm') return `${roundDecimal(mm / 10, 4)} cm`;
    if (unit === 'm') return `${roundDecimal(mm / 1000, 5)} m`;
    return `${roundDecimal(mm, 4)} mm`;
  }

  function getPrecisionShortName(precision) {
    const found = PRECISION_OPTIONS.find((opt) => opt.value === precision);
    return found ? found.shortName : 'Sixteenths';
  }

  function generateRulerTicks(scale, precision) {
    const totalSteps = scale * precision;
    const stepSize = BASE_UNITS_PER_INCH / precision;
    const maxUnits = scale * BASE_UNITS_PER_INCH;
    const ticks = [];

    for (let i = 0; i <= totalSteps; i += 1) {
      const units = i * stepSize;
      const inches = units / BASE_UNITS_PER_INCH;
      const family = getTickFamily(units);
      const style = FAMILY_STYLES[family];
      const rem = units % BASE_UNITS_PER_INCH;

      let label = null;
      let labelY = 152;
      const denominator = FAMILY_DENOMINATORS[family];

      if (family === 'whole') {
        label = String(units / BASE_UNITS_PER_INCH);
        labelY = 152;
      } else {
        label = formatSimplified(rem, '');
        if (family === 'half') labelY = 112;
        else if (family === 'quarter') labelY = 92;
        else labelY = TICK_HEIGHTS[family] + 10;
      }

      ticks.push({
        units,
        inches,
        ratio: units / maxUnits,
        family,
        denominator,
        height: TICK_HEIGHTS[family],
        color: style.color,
        label,
        labelY,
        tooltip: formatSimplified(units, '"'),
      });
    }

    return ticks;
  }

  function selectScaleForInches(inches) {
    if (inches <= 2) return 2;
    if (inches <= 3) return 3;
    if (inches <= 4) return 4;
    return 5;
  }

  function selectPrecisionForUnits(units, currentPrecision) {
    const n = Math.abs(Math.round(units));
    const rem = n % BASE_UNITS_PER_INCH;
    if (rem === 0) return currentPrecision;

    const divisor = gcd(rem, BASE_UNITS_PER_INCH);
    const den = BASE_UNITS_PER_INCH / divisor;

    for (let i = 0; i < SUPPORTED_PRECISIONS.length; i += 1) {
      if (den <= SUPPORTED_PRECISIONS[i]) return SUPPORTED_PRECISIONS[i];
    }
    return 64;
  }

  function parseMeasurementQuery(rawInput) {
    const trimmed = String(rawInput || '').trim();
    if (!trimmed) {
      return { ok: false, error: 'Enter a measurement to jump to.' };
    }

    const normalized = trimmed
      .toLowerCase()
      .replace(/[”″]/g, '"')
      .replace(/\s+/g, ' ');

    let inches = null;
    let explicitMetricUnit;
    let explicitDenominator = null;

    // 1) Mixed fraction: e.g. "4 21/32", "4-21/32\"", "1 3/8 in"
    const mixedMatch = normalized.match(
      /^(\d+)\s*[-\s]\s*(\d+)\s*\/\s*(\d+)\s*(?:"|in|inch|inches)?$/
    );
    if (mixedMatch) {
      const whole = Number(mixedMatch[1]);
      const num = Number(mixedMatch[2]);
      const den = Number(mixedMatch[3]);
      if (den === 0) {
        return { ok: false, error: 'Fraction denominator cannot be zero.' };
      }
      inches = whole + num / den;
      explicitDenominator = den;
    }

    // 2) Simple or improper fraction: e.g. "21/32\"", "25/16 in", "3/4"
    if (inches === null) {
      const fracMatch = normalized.match(
        /^(\d+)\s*\/\s*(\d+)\s*(?:"|in|inch|inches)?$/
      );
      if (fracMatch) {
        const num = Number(fracMatch[1]);
        const den = Number(fracMatch[2]);
        if (den === 0) {
          return { ok: false, error: 'Fraction denominator cannot be zero.' };
        }
        inches = num / den;
        explicitDenominator = den;
      }
    }

    // 3) Metric value: e.g. "30 mm", "25.4mm", "5 cm", "0.05 m"
    if (inches === null) {
      const metricMatch = normalized.match(
        /^(-?\d+(?:\.\d+)?)\s*(mm|millimeter|millimeters|cm|centimeter|centimeters|m|meter|meters)$/
      );
      if (metricMatch) {
        const val = Number(metricMatch[1]);
        const unitToken = metricMatch[2];
        if (unitToken.startsWith('mm') || unitToken.startsWith('milli')) {
          explicitMetricUnit = 'mm';
          inches = val / MM_PER_INCH;
        } else if (unitToken.startsWith('cm') || unitToken.startsWith('centi')) {
          explicitMetricUnit = 'cm';
          inches = (val * 10) / MM_PER_INCH;
        } else {
          explicitMetricUnit = 'm';
          inches = (val * 1000) / MM_PER_INCH;
        }
      }
    }

    // 4) Decimal or whole inches: e.g. "2", "1.5625\"", "4 in"
    if (inches === null) {
      const decMatch = normalized.match(
        /^(-?\d+(?:\.\d+)?|\.\d+)\s*(?:"|in|inch|inches)?$/
      );
      if (decMatch) {
        inches = Number(decMatch[1]);
      }
    }

    if (inches === null || !Number.isFinite(inches)) {
      return {
        ok: false,
        error: 'Try a fraction (21/32"), mixed number (4 21/32"), decimal (1.5625), or metric (30 mm).',
      };
    }

    if (inches < 0) {
      return { ok: false, error: 'Enter a measurement of 0 or greater.' };
    }

    if (inches > 5 + 1e-9) {
      return { ok: false, error: 'Enter a measurement up to 5 in (127 mm).' };
    }

    const clampedInches = Math.min(5, inches);
    const units = Math.max(
      0,
      Math.min(5 * BASE_UNITS_PER_INCH, Math.round(clampedInches * BASE_UNITS_PER_INCH))
    );

    const simplifiedPrecision = selectPrecisionForUnits(units, 16);
    const rawPrecision =
      explicitDenominator !== null &&
      SUPPORTED_PRECISIONS.includes(explicitDenominator) &&
      explicitDenominator >= simplifiedPrecision
        ? explicitDenominator
        : simplifiedPrecision;
    const precision = rawPrecision < 16 ? 16 : rawPrecision;
    const scale = selectScaleForInches(units / BASE_UNITS_PER_INCH);

    return {
      ok: true,
      units,
      precision,
      scale,
      metricUnit: explicitMetricUnit,
      displayValue: formatSimplified(units, '"'),
    };
  }

  window.RulerMath = {
    BASE_UNITS_PER_INCH,
    MM_PER_INCH,
    METRIC_OPTIONS,
    PRECISION_OPTIONS,
    SCALE_OPTIONS,
    LABEL_LEVEL_OPTIONS,
    FAMILY_DENOMINATORS,
    FAMILY_STYLES,
    LEGEND_ORDER,
    TICK_HEIGHTS,
    getTickFamily,
    snapInchesToUnits,
    formatSimplified,
    formatAtPrecision,
    formatDecimal,
    formatMetricRounded,
    formatMetricStep,
    formatMetricExact,
    getPrecisionShortName,
    generateRulerTicks,
    parseMeasurementQuery,
  };
})();
