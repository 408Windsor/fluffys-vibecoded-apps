/**
 * Pure numeric input evaluation and clamping logic.
 */

export function formatNumericDisplay(val, precision = 4) {
  if (isNaN(val) || !isFinite(val)) return '0';
  const fixed = val.toFixed(precision);
  return fixed.replace(/(\.\d*?[1-9])0+$/, '$1').replace(/\.0+$/, '');
}

export function isTypingIncomplete(text) {
  const trimmed = text.trim();
  if (trimmed === '' || trimmed === '-' || trimmed === '+' || trimmed === '.') return true;
  if (trimmed.endsWith('.') || /e[-+]?$/i.test(trimmed)) return true;
  return false;
}

export function evaluateLiveNumericInput(text, bounds = {}) {
  if (isTypingIncomplete(text)) {
    return { shouldUpdate: false };
  }

  const num = parseFloat(text);
  if (isNaN(num) || !isFinite(num)) {
    return { shouldUpdate: false };
  }

  const { min, max } = bounds;
  if (min !== undefined && num < min) {
    return { shouldUpdate: false };
  }
  if (max !== undefined && num > max) {
    return { shouldUpdate: false };
  }

  return { shouldUpdate: true, value: num };
}

export function commitNumericInput(text, options) {
  const { min, max, lastCommitted, fallback = 0 } = options;
  const trimmed = text.trim();
  if (trimmed === '') {
    return !isNaN(lastCommitted) && isFinite(lastCommitted) ? lastCommitted : fallback;
  }

  const num = parseFloat(trimmed);
  if (isNaN(num) || !isFinite(num)) {
    return !isNaN(lastCommitted) && isFinite(lastCommitted) ? lastCommitted : fallback;
  }

  let clamped = num;
  if (min !== undefined && clamped < min) clamped = min;
  if (max !== undefined && clamped > max) clamped = max;
  return clamped;
}
