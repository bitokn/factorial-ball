/**
 * Safe preset damage functions and arbitrary-precision health formatting.
 * No eval() or dynamic code execution is used anywhere in this module.
 */

/**
 * 1-indexed Fibonacci sequence matching Python's fib(n):
 * fib(1) = 1, fib(2) = 1, fib(3) = 2, fib(4) = 3, ...
 * @param {number} n
 * @returns {bigint}
 */
export function fib(n) {
  const steps = Math.max(1, Math.floor(n));
  let a = 1n;
  let b = 1n;
  for (let i = 1; i < steps; i++) {
    const next = a + b;
    a = b;
    b = next;
  }
  return a;
}

/**
 * Factorial n! for positive integers n >= 1.
 * @param {number} n
 * @returns {bigint}
 */
export function factorial(n) {
  const limit = Math.max(0, Math.floor(n));
  let acc = 1n;
  for (let i = 2n; i <= BigInt(limit); i++) {
    acc *= i;
  }
  return acc;
}

/**
 * Exponential 2^n.
 * @param {number} n
 * @returns {bigint}
 */
export function exp2(n) {
  const k = BigInt(Math.max(0, Math.floor(n)));
  return 2n ** k;
}

/**
 * Exponential 10^n.
 * @param {number} n
 * @returns {bigint}
 */
export function exp10(n) {
  const k = BigInt(Math.max(0, Math.floor(n)));
  return 10n ** k;
}

/**
 * Polynomial n^k.
 * @param {number} n
 * @param {bigint} power
 * @returns {bigint}
 */
export function polynomial(n, power) {
  const base = BigInt(Math.max(0, Math.floor(n)));
  return base ** power;
}

/**
 * Linear k * n.
 * @param {number} n
 * @param {bigint} slope
 * @returns {bigint}
 */
export function linear(n, slope = 1n) {
  return slope * BigInt(Math.max(0, Math.floor(n)));
}

/**
 * Safe catalog of damage growth presets.
 */
export const DAMAGE_PRESETS = Object.freeze([
  {
    id: "fib",
    category: "fib",
    label: "fib(n)",
    formula: "F(n)",
    description: "Fibonacci sequence (golden-ratio exponential ~1.618^n)",
    fn: (n) => fib(n),
  },
  {
    id: "factorial",
    category: "factorial",
    label: "n!",
    formula: "n!",
    description: "Factorial growth (super-exponential)",
    fn: (n) => factorial(n),
  },
  {
    id: "exp2",
    category: "exponential",
    label: "2^n",
    formula: "2^n",
    description: "Exponential base 2 (doubles every bounce)",
    fn: (n) => exp2(n),
  },
  {
    id: "exp10",
    category: "exponential",
    label: "10^n",
    formula: "10^n",
    description: "Exponential base 10 (order of magnitude per bounce)",
    fn: (n) => exp10(n),
  },
  {
    id: "poly2",
    category: "polynomial",
    label: "n^2",
    formula: "n²",
    description: "Quadratic polynomial growth",
    fn: (n) => polynomial(n, 2n),
  },
  {
    id: "poly3",
    category: "polynomial",
    label: "n^3",
    formula: "n³",
    description: "Cubic polynomial growth",
    fn: (n) => polynomial(n, 3n),
  },
  {
    id: "poly4",
    category: "polynomial",
    label: "n^4",
    formula: "n⁴",
    description: "Quartic polynomial growth",
    fn: (n) => polynomial(n, 4n),
  },
  {
    id: "linear",
    category: "linear",
    label: "n",
    formula: "n",
    description: "Linear growth (+1 damage per bounce)",
    fn: (n) => linear(n, 1n),
  },
  {
    id: "linear1000",
    category: "linear",
    label: "1000n",
    formula: "1000·n",
    description: "Scaled linear growth (+1,000 damage per bounce)",
    fn: (n) => linear(n, 1000n),
  },
]);

const PRESET_MAP = new Map(DAMAGE_PRESETS.map((p) => [p.id, p]));

/**
 * Resolve a safe preset by id. Never evaluates arbitrary strings.
 * @param {string} id
 */
export function getPreset(id) {
  const preset = PRESET_MAP.get(id);
  if (!preset) {
    throw new Error(`Unknown damage preset: "${id}"`);
  }
  return preset;
}

/**
 * Parse a health specification (number, bigint, or decimal/scientific string like "1e15")
 * into a positive BigInt without precision loss.
 * @param {string | number | bigint} value
 * @returns {bigint}
 */
export function parseHealth(value) {
  if (typeof value === "bigint") {
    if (value <= 0n) {
      throw new Error("Health must be a positive integer");
    }
    return value;
  }

  const raw = String(value).trim().replace(/[,_\s]/g, "");
  if (!raw) {
    throw new Error("Health value is empty");
  }

  const match = raw.match(/^(\+?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/);
  if (!match) {
    throw new Error(`Invalid health value: "${value}"`);
  }

  const intPart = match[2];
  const fracPart = match[3] || "";
  const exp = match[4] ? Number.parseInt(match[4], 10) : 0;

  if (!Number.isFinite(exp) || exp > 1000 || exp < -1000) {
    throw new Error(`Health exponent out of supported range: "${value}"`);
  }

  const digits = intPart + fracPart;
  const shift = exp - fracPart.length;

  let result;
  if (shift >= 0) {
    result = BigInt(digits) * (10n ** BigInt(shift));
  } else {
    const cut = digits.length + shift;
    if (cut <= 0) {
      result = 0n;
    } else {
      result = BigInt(digits.slice(0, cut));
    }
  }

  if (result <= 0n) {
    throw new Error(`Health must be >= 1: "${value}"`);
  }
  return result;
}

/**
 * Format a BigInt (or number) health/damage value identically to Python's fmt_health:
 * - <= 0 -> "0"
 * - < 1000 -> plain integer
 * - >= 1000 -> "{mantissa:.1f}e{exp}"
 * @param {bigint | number} h
 * @returns {string}
 */
export function fmtHealth(h) {
  const val = typeof h === "bigint" ? h : BigInt(Math.trunc(h));
  if (val <= 0n) {
    return "0";
  }
  if (val < 1000n) {
    return val.toString();
  }
  const s = val.toString();
  const exp = s.length - 1;
  const sigDigits = Math.min(15, s.length);
  const mantissa = Number(s.slice(0, sigDigits)) / (10 ** (sigDigits - 1));
  return `${mantissa.toFixed(1)}e${exp}`;
}
