(function () {
  'use strict';

  const U = window.UnitData;

  function parseNumericInput(raw) {
    const cleaned = String(raw || '').trim().replace(/,/g, '').replace(/\u2212/g, '-');
    if (!cleaned) return null;
    if (cleaned === '-' || cleaned === '+' || cleaned === '.' || cleaned === '-.' || cleaned === '+.') {
      return null;
    }
    if (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(cleaned)) {
      return null;
    }
    const value = Number(cleaned);
    return Number.isFinite(value) ? value : null;
  }

  function convertTemperature(value, fromId, toId) {
    if (fromId === toId) return value;
    let celsius;
    if (fromId === 'c') celsius = value;
    else if (fromId === 'f') celsius = (value - 32) * (5 / 9);
    else if (fromId === 'k') celsius = value - 273.15;
    else celsius = value;

    if (toId === 'c') return celsius;
    if (toId === 'f') return celsius * (9 / 5) + 32;
    if (toId === 'k') return celsius + 273.15;
    return celsius;
  }

  function convertValue(value, categoryId, fromUnitId, toUnitId, dataMode) {
    const mode = dataMode || 'decimal';
    if (!Number.isFinite(value)) return NaN;
    if (fromUnitId === toUnitId) return value;

    const category = U.getCategory(categoryId);
    if (category.isTemperature) {
      return convertTemperature(value, fromUnitId, toUnitId);
    }

    const fromUnit = U.getUnit(category, fromUnitId);
    const toUnit = U.getUnit(category, toUnitId);
    const fromFactor = mode === 'binary' && fromUnit.toBaseBinary !== undefined ? fromUnit.toBaseBinary : (fromUnit.toBase || 1);
    const toFactor = mode === 'binary' && toUnit.toBaseBinary !== undefined ? toUnit.toBaseBinary : (toUnit.toBase || 1);
    return (value * fromFactor) / toFactor;
  }

  function trimTrailingZeros(str) {
    if (str.includes('e') || str.includes('E')) {
      const parts = str.split(/[eE]/);
      const trimmedMantissa = parts[0].includes('.') ? parts[0].replace(/\.?0+$/, '') : parts[0];
      return `${trimmedMantissa}e${parts[1].replace(/^\+/, '')}`;
    }
    if (!str.includes('.')) return str;
    return str.replace(/\.?0+$/, '');
  }

  function normalizeZero(value) {
    if (Object.is(value, -0)) return 0;
    return value === 0 ? 0 : value;
  }

  function formatNumber(rawValue, precision, options) {
    const prec = precision || 'auto';
    const forInput = options && options.forInput;
    if (!Number.isFinite(rawValue)) return '';
    const value = normalizeZero(rawValue);
    if (value === 0) {
      if (!forInput && (prec === '2' || prec === '4' || prec === '6' || prec === '8')) {
        return (0).toFixed(Number(prec));
      }
      return '0';
    }

    const abs = Math.abs(value);
    if (prec === 'full') {
      if (abs < 1e-6 || abs >= 1e12) return trimTrailingZeros(value.toExponential(11));
      return trimTrailingZeros(value.toPrecision(14));
    }

    if (prec !== 'auto') {
      const decimals = Number(prec);
      if (abs < Math.pow(10, -decimals) && abs > 0) {
        return trimTrailingZeros(value.toExponential(Math.max(2, Math.min(decimals, 6))));
      }
      if (abs >= 1e12) {
        return trimTrailingZeros(value.toExponential(Math.max(2, Math.min(decimals, 6))));
      }
      return value.toFixed(decimals);
    }

    if (abs < 1e-5 || abs >= 1e10) return trimTrailingZeros(value.toExponential(6));
    if (abs >= 1000) return trimTrailingZeros(value.toPrecision(10));
    if (abs >= 1) return trimTrailingZeros(value.toPrecision(9));
    return trimTrailingZeros(value.toPrecision(7));
  }

  function formatDisplayNumber(rawValue, precision) {
    const formatted = formatNumber(rawValue, precision || 'auto', { forInput: false });
    if (!formatted || formatted.includes('e') || formatted.includes('E')) return formatted;
    const isNegative = formatted.startsWith('-');
    const unsigned = isNegative ? formatted.slice(1) : formatted;
    const parts = unsigned.split('.');
    const withCommas = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return `${isNegative ? '-' : ''}${withCommas}${parts[1] !== undefined ? `.${parts[1]}` : ''}`;
  }

  function gcd(a, b) {
    let x = Math.abs(a);
    let y = Math.abs(b);
    while (y !== 0) {
      const t = y;
      y = x % y;
      x = t;
    }
    return x || 1;
  }

  function toFractionalInch(inches, denominator) {
    const denIn = denominator || 16;
    const negative = inches < 0;
    const absVal = Math.abs(inches);
    let whole = Math.floor(absVal);
    const remainder = absVal - whole;
    let num = Math.round(remainder * denIn);
    let den = denIn;

    if (num >= den) {
      whole += 1;
      num = 0;
    }
    if (num > 0) {
      const d = gcd(num, den);
      num /= d;
      den /= d;
    } else {
      den = 1;
    }

    const roundedAbs = whole + (num > 0 ? num / den : 0);
    const signedRounded = negative && roundedAbs !== 0 ? -roundedAbs : roundedAbs;
    const signPrefix = negative && roundedAbs !== 0 ? '-' : '';

    let formatted;
    if (num === 0) formatted = `${signPrefix}${whole}"`;
    else if (whole === 0) formatted = `${signPrefix}${num}/${den}"`;
    else formatted = `${signPrefix}${whole} ${num}/${den}"`;

    return {
      formatted,
      whole,
      numerator: num,
      denominator: den,
      negative: negative && roundedAbs !== 0,
      errorInches: signedRounded - inches,
      fractionDecimal: num > 0 ? num / den : 0,
    };
  }

  function buildQuickEquivalents(value, categoryId, fromUnitId, toUnitId, precision, dataMode) {
    const category = U.getCategory(categoryId);
    const candidateIds =
      categoryId === 'length' && category.quickEquivalents.includes(fromUnitId)
        ? category.quickEquivalents.slice()
        : category.quickEquivalents.filter(
            (id) => id !== fromUnitId || (categoryId === 'length' && id === 'in')
          );
    const selectedIds = candidateIds.slice();
    if (selectedIds.length < Math.min(6, category.units.length - 1)) {
      for (let i = 0; i < category.units.length; i += 1) {
        const unit = category.units[i];
        if (unit.id !== fromUnitId && !selectedIds.includes(unit.id)) {
          selectedIds.push(unit.id);
        }
        if (selectedIds.length >= 6) break;
      }
    }

    const prioritized = selectedIds.length > 6
      ? selectedIds.filter((id) => id !== toUnitId).slice(0, 6)
      : selectedIds.slice(0, 6);

    return prioritized.map((unitId) => {
      const unit = U.getUnit(category, unitId);
      const symbol = U.getUnitSymbol(unit, dataMode);
      const rawShort =
        dataMode === 'binary' && unit.binaryShortLabel
          ? unit.binaryShortLabel
          : dataMode === 'binary' && unit.binaryLabel
            ? unit.binaryLabel
            : unit.shortLabel;
      const label =
        rawShort.toLowerCase() === symbol.toLowerCase()
          ? (dataMode === 'binary' && unit.binaryLabel ? unit.binaryLabel : unit.label)
          : rawShort;
      const converted = value !== null ? convertValue(value, categoryId, fromUnitId, unitId, dataMode) : NaN;
      return {
        unitId: unit.id,
        label,
        symbol,
        value: converted,
        formattedValue: Number.isFinite(converted) ? formatDisplayNumber(converted, precision) : '—',
      };
    });
  }

  function getFormulaHint(category, fromUnitId, toUnitId, dataMode) {
    const fromUnit = U.getUnit(category, fromUnitId);
    const toUnit = U.getUnit(category, toUnitId);
    const fromSym = U.getUnitSymbol(fromUnit, dataMode);
    const toSym = U.getUnitSymbol(toUnit, dataMode);

    if (fromUnitId === toUnitId) return `1 ${fromSym} = 1 ${toSym}`;

    if (category.isTemperature) {
      if (fromUnitId === 'c' && toUnitId === 'f') return '°F = (°C × 9/5) + 32';
      if (fromUnitId === 'f' && toUnitId === 'c') return '°C = (°F − 32) × 5/9';
      if (fromUnitId === 'c' && toUnitId === 'k') return 'K = °C + 273.15';
      if (fromUnitId === 'k' && toUnitId === 'c') return '°C = K − 273.15';
      if (fromUnitId === 'f' && toUnitId === 'k') return 'K = (°F − 32) × 5/9 + 273.15';
      if (fromUnitId === 'k' && toUnitId === 'f') return '°F = (K − 273.15) × 9/5 + 32';
    }

    const ratio = convertValue(1, category.id, fromUnitId, toUnitId, dataMode);
    return `1 ${fromSym} = ${formatDisplayNumber(ratio, 'auto')} ${toSym}`;
  }

  function buildInchRulerHref(numericValue, fromUnitId, toUnitId, basePath) {
    const base = basePath || '../interactive-inch-ruler-v1/';
    if (numericValue === null || !Number.isFinite(numericValue)) return base;
    const prefersInches = fromUnitId === 'in' || toUnitId === 'in';
    const targetUnit = prefersInches ? 'in' : 'mm';
    const converted = convertValue(numericValue, 'length', fromUnitId, targetUnit);
    if (!Number.isFinite(converted)) return base;
    const formatted = formatNumber(converted, 'auto', { forInput: true });
    const query = `${formatted}${targetUnit === 'mm' ? 'mm' : ''}`;
    return `${base}?q=${encodeURIComponent(query)}`;
  }

  const UNICODE_FRACTIONS = {
    '\u00bc': '1/4',
    '\u00bd': '1/2',
    '\u00be': '3/4',
    '\u2150': '1/7',
    '\u2151': '1/9',
    '\u2152': '1/10',
    '\u2153': '1/3',
    '\u2154': '2/3',
    '\u2155': '1/5',
    '\u2156': '2/5',
    '\u2157': '3/5',
    '\u2158': '4/5',
    '\u2159': '1/6',
    '\u215a': '5/6',
    '\u215b': '1/8',
    '\u215c': '3/8',
    '\u215d': '5/8',
    '\u215e': '7/8',
  };

  function parseInchInput(raw) {
    const basic = parseNumericInput(raw);
    if (basic !== null) return basic;

    let cleaned = String(raw || '')
      .trim()
      .replace(/,/g, '')
      .replace(/\u2212/g, '-')
      .replace(/\u2044/g, '/');
    if (!cleaned) return null;

    // Expand common Unicode fractions (e.g. 1¼ -> 1 1/4, ½ -> 1/2)
    cleaned = cleaned.replace(/[\u00bc-\u00be\u2150-\u215e]/g, (ch) => ` ${UNICODE_FRACTIONS[ch]} `);

    // Strip optional trailing inch symbol or word
    cleaned = cleaned.replace(/\s*(?:"|\u201d|\u2033|in\.?|inch(?:es)?)\s*$/i, '').trim();
    if (!cleaned) return null;

    // Try plain decimal again after stripping trailing unit/symbol
    const afterStrip = parseNumericInput(cleaned);
    if (afterStrip !== null) return afterStrip;

    // Mixed number: e.g. "1 1/4", "1-1/4", "-1 3/16", "2  5 / 8"
    const mixed = cleaned.match(/^([+-]?)\s*(\d+)\s*(?:\s+|-)\s*(\d+)\s*\/\s*(\d+)$/);
    if (mixed) {
      const sign = mixed[1] === '-' ? -1 : 1;
      const whole = Number(mixed[2]);
      const num = Number(mixed[3]);
      const den = Number(mixed[4]);
      if (!Number.isFinite(whole) || !Number.isFinite(num) || !Number.isFinite(den) || den === 0) {
        return null;
      }
      return sign * (whole + num / den);
    }

    // Simple fraction: e.g. "1/4", "-3/8", "5 / 16"
    const simple = cleaned.match(/^([+-]?)\s*(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/);
    if (simple) {
      const sign = simple[1] === '-' ? -1 : 1;
      const num = Number(simple[2]);
      const den = Number(simple[3]);
      if (!Number.isFinite(num) || !Number.isFinite(den) || den === 0) {
        return null;
      }
      return sign * (num / den);
    }

    return null;
  }

  function parseFeetInput(raw) {
    const basic = parseNumericInput(raw);
    if (basic !== null) return basic;

    let cleaned = String(raw || '')
      .trim()
      .replace(/,/g, '')
      .replace(/\u2212/g, '-')
      .replace(/[\u2018\u2019\u2032]/g, "'")
      .replace(/[\u201c\u201d\u2033]/g, '"')
      .replace(/\u2044/g, '/');
    if (!cleaned) return null;

    // Expand common Unicode fractions (e.g. 5' 6½" -> 5' 6 1/2")
    cleaned = cleaned.replace(/[\u00bc-\u00be\u2150-\u215e]/g, (ch) => ` ${UNICODE_FRACTIONS[ch]} `);

    // Feet + Inches shorthand: e.g. 5' 6", 5' 6 1/2", 5'6-1/2", 5 ft 6 in, 5' 1/2", 5'
    const ftInMatch = cleaned.match(/^([+-]?)\s*(\d+(?:\.\d+)?)\s*(?:'|ft\.?|feet|foot)(?:\s+|-)?(.*)$/i);
    if (ftInMatch) {
      const sign = ftInMatch[1] === '-' ? -1 : 1;
      const feet = Number(ftInMatch[2]);
      if (!Number.isFinite(feet)) return null;
      const rest = ftInMatch[3].trim();
      if (!rest) return sign * feet;
      // Reject negative sign on inches inside a combined feet+inches expression
      if (/^[-+]/.test(rest)) return null;
      const inches = parseInchInput(rest);
      if (inches === null || !Number.isFinite(inches)) return null;
      return sign * (feet + inches / 12);
    }

    // Plain fractional feet (e.g. 5 1/2, 5-1/2, 3/4, 5½)
    return parseInchInput(cleaned);
  }

  function formatLiveNumericInput(raw) {
    const str = String(raw || '');
    if (!str) return '';
    // Leave fractions, feet+inches shorthand, and scientific notation untouched
    if (/[eE\/\u2044'"\u2018\u2019\u201c\u201d\u2032\u2033\u00bc-\u00be\u2150-\u215e]/.test(str)) {
      return str;
    }
    const stripped = str.replace(/,/g, '');
    if (!/^[+-]?\d*(?:\.\d*)?$/.test(stripped)) return str;
    const match = stripped.match(/^([+-]?)(\d*)(\.\d*)?$/);
    if (!match) return str;
    const sign = match[1];
    const intPart = match[2];
    const decPart = match[3] || '';
    if (!intPart) return stripped;
    const withCommas = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return `${sign}${withCommas}${decPart}`;
  }

  function parseValueForUnit(raw, categoryId, unitId) {
    if (categoryId === 'length' && unitId === 'in') {
      return parseInchInput(raw);
    }
    if (categoryId === 'length' && unitId === 'ft') {
      return parseFeetInput(raw);
    }
    return parseNumericInput(raw);
  }

  window.UnitConverter = {
    parseNumericInput,
    parseInchInput,
    parseFeetInput,
    parseValueForUnit,
    formatLiveNumericInput,
    convertValue,
    formatNumber,
    formatDisplayNumber,
    toFractionalInch,
    buildQuickEquivalents,
    buildInchRulerHref,
    getFormulaHint,
  };
})();
