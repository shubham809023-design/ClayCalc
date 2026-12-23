// ============================================================================
// ClayCalc engine regression tests — Phase 1 Fixes
//
// Fixes under test:
//   1. Scientific notation + Euler constant support
//      - Tokenizer recognizes scientific notation (2e+3 = 2000) BEFORE Euler constant
//      - Euler button inserts "(e)" for unambiguous Euler constant
//      - Keyboard 'e' key maps to 'e' for scientific notation input
//      - "(e)" deletion works as single token
//   2. x² after equals continues from previous result
//   3. Sign toggle for decimal values (.5, 0.5, -.5, -0.5)
//   4. Legacy Android launcher icons
//
// Run:  node --test test/engine.test.mjs     (Node.js >= 18)
//       node --test test/
// ============================================================================

import { test } from 'node:test';
import assert from 'node:assert';
import Engine from '../engine.js';

const M = '\u00d7';      // ×  (multiplication sign used by the engine/UI)
const MINUS = '\u2212';  // −  (U+2212 — what script.js inserts for minus)
const E = Math.E;

function evaluate(expr, angle) {
  return Engine.evaluate(Engine.autoClose(expr), { angle: angle || 'DEG' });
}

function closeTo(actual, expected, label) {
  const tolerance = 1e-9 * Math.max(1, Math.abs(expected));
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${label}: expected ≈ ${expected}, got ${actual}`
  );
}

test('engine API shape', () => {
  assert.strictEqual(typeof Engine.evaluate, 'function');
  assert.strictEqual(typeof Engine.format, 'function');
  assert.strictEqual(typeof Engine.autoClose, 'function');
});

// ---------------------------------------------------------------------------
// FIX 1: Scientific notation AND Euler constant support
// ---------------------------------------------------------------------------

test('Scientific notation: 2e+3 = 2000', () => {
  assert.strictEqual(evaluate('2e+3'), 2000, '2e+3');
});

test('Scientific notation: 2e-3 = 0.002', () => {
  assert.strictEqual(evaluate('2e-3'), 0.002, '2e-3');
});

test('Scientific notation: 2.5e+3 = 2500', () => {
  assert.strictEqual(evaluate('2.5e+3'), 2500, '2.5e+3');
});

test('Scientific notation: 1e-7 = 1e-7', () => {
  assert.strictEqual(evaluate('1e-7'), 1e-7, '1e-7');
});

test('Scientific notation: 3.2E+5 = 320000 (uppercase E)', () => {
  assert.strictEqual(evaluate('3.2E+5'), 320000, '3.2E+5');
});

test('Scientific notation: negative values', () => {
  assert.strictEqual(evaluate('-2e+3'), -2000, '-2e+3');
  assert.strictEqual(evaluate('-1.5e-10'), -1.5e-10, '-1.5e-10');
});

test('Scientific notation: edge cases', () => {
  assert.strictEqual(evaluate('.5e+2'), 50, '.5e+2');
  assert.strictEqual(evaluate('1.e+3'), 1000, '1.e+3');
  assert.strictEqual(evaluate('10e5'), 1000000, '10e5');
  assert.strictEqual(evaluate('6.022e23'), 6.022e23, '6.022e23');
});

// Euler constant (via explicit "(e)" or implicit multiplication with explicit ×)
test('Euler constant: (e) = E', () => {
  closeTo(evaluate('(e)'), E, '(e)');
});

test('Euler constant: 2(e) = 2×E', () => {
  closeTo(evaluate('2(e)'), 2 * E, '2(e)');
});

test('Euler constant: 2×e+3 = 2×E+3 (explicit ×)', () => {
  closeTo(evaluate('2\u00d7e+3'), 2 * E + 3, '2×e+3');
});

test('Euler constant: (e)+3 = E+3', () => {
  closeTo(evaluate('(e)+3'), E + 3, '(e)+3');
});

test('Euler constant: 2×(e)+3 = 2×E+3', () => {
  closeTo(evaluate('2\u00d7(e)+3'), 2 * E + 3, '2×(e)+3');
});

test('Euler constant: 5e = 5×E (implicit multiplication)', () => {
  closeTo(evaluate('5e'), 5 * E, '5e');
});

test('Euler constant: e = E', () => {
  closeTo(evaluate('e'), E, 'e');
});

test('Euler constant: e^2 = E^2', () => {
  closeTo(evaluate('e^2'), E * E, 'e^2');
});

test('Euler constant: e^3 = E^3', () => {
  closeTo(evaluate('e^3'), E * E * E, 'e^3');
});

// Mixed expressions: scientific + Euler
test('Mixed: 2e+3+e = 2000+E (scientific + Euler)', () => {
  closeTo(evaluate('2e+3+e'), 2000 + E, '2e+3+e');
});

test('Mixed: 2×e+1e+3 = 2×E+1000 (Euler + scientific)', () => {
  closeTo(evaluate('2\u00d7e+1e+3'), 2 * E + 1000, '2×e+1e+3');
});

test('Mixed: 2.5e-3+e = 0.0025+E', () => {
  closeTo(evaluate('2.5e-3+e'), 0.0025 + E, '2.5e-3+e');
});

test('Mixed: 2e^3 = 2×E^3 (implicit mult with power)', () => {
  closeTo(evaluate('2e^3'), 2 * Math.pow(E, 3), '2e^3');
});

test('Mixed: 2×10^3 = 2000 (explicit ×10^)', () => {
  assert.strictEqual(evaluate('2\u00d710^3'), 2000, '2×10^3');
});

// Scientific notation with U+2212 minus is NOT scientific (that's Euler)
test('U+2212 minus: 2e\u22123 = 2×E−3 (Euler, not scientific)', () => {
  closeTo(evaluate('2e\u22123'), 2 * E - 3, '2e\u22123');
});

// ---------------------------------------------------------------------------
// FIX 2: x² after equals continues from previous result
// Note: This is a script.js behavior, tested via engine only for the math
// ---------------------------------------------------------------------------

test('Post-equals x² math: evaluate("8^2") = 64', () => {
  assert.strictEqual(evaluate('8^2'), 64, '8^2');
});

test('Post-equals x² math: evaluate("5^2") = 25', () => {
  assert.strictEqual(evaluate('5^2'), 25, '5^2');
});

// ---------------------------------------------------------------------------
// FIX 3: Sign toggle for decimal values
// Note: This is a script.js behavior, tested via engine only for the math
// ---------------------------------------------------------------------------

test('Sign toggle math: evaluate("(-0.5)") = -0.5', () => {
  assert.strictEqual(evaluate('(-0.5)'), -0.5, '(-0.5)');
});

test('Sign toggle math: evaluate("(-.5)") = -0.5', () => {
  assert.strictEqual(evaluate('(-.5)'), -0.5, '(-.5)');
});

test('Sign toggle math: evaluate("(-5)") = -5', () => {
  assert.strictEqual(evaluate('(-5)'), -5, '(-5)');
});

test('Sign toggle math: evaluate("(e)×(−1)") = -E', () => {
  closeTo(evaluate('(e)\u00d7(\u22121)'), -E, '(e)×(−1)');
});

// ---------------------------------------------------------------------------
// format(): round-trip-safe ×10^ notation on BOTH exponential paths
// ---------------------------------------------------------------------------

test('format() emits ×10^ notation (exponential path, |x|≥1e12 or <1e-9)', () => {
  assert.strictEqual(Engine.format(1.5e-10, { grouping: false }), `1.5${M}10^-10`);
  assert.strictEqual(Engine.format(1e20, { grouping: false }), `1${M}10^20`);
  assert.strictEqual(Engine.format(1e12, { grouping: false }), `1${M}10^12`);
  assert.strictEqual(Engine.format(-1.5e-10, { grouping: false }), `-1.5${M}10^-10`);
});

test('format() emits ×10^ notation (toPrecision path, 1e-9 ≤ |x| < 1e-6)', () => {
  assert.strictEqual(Engine.format(1e-7, { grouping: false }), `1${M}10^-7`);
  assert.strictEqual(Engine.format(-1e-7, { grouping: false }), `-1${M}10^-7`);
});

test('precision preserved: mantissa digits identical to engine output', () => {
  assert.strictEqual(Engine.format(1.23456789e-10, { grouping: false }), `1.23456789${M}10^-10`);
  assert.strictEqual(Engine.format(9.87654321e15, { grouping: false }), `9.87654321${M}10^15`);
});

test('all 8 extreme-value formatting round trips', () => {
  const extremes = [1e-15, -1.5e-10, 1e-7, 0.123456, 999.5, 1e12, 1e20, -7.7e307];
  for (const value of extremes) {
    const formatted = Engine.format(value, { grouping: false });
    const reparsed = evaluate(formatted);
    const tolerance = 1e-9 * Math.max(1, Math.abs(value));
    assert.ok(
      Math.abs(reparsed - value) <= tolerance,
      `round trip failed for ${value}: format='${formatted}', reparse=${reparsed}`
    );
  }
});

test('continue-after-equals stays parseable (script.js:147 pattern)', () => {
  const expr = Engine.format(1e-15, { grouping: false }) + '+5';
  assert.strictEqual(expr, `1${M}10^-15+5`);
  closeTo(evaluate(expr), 5 + 1e-15, '1×10^-15+5');
});

test('history-reuse value stays parseable (script.js:501 pattern)', () => {
  const expr = Engine.format(-7.7e307, { grouping: false });
  closeTo(evaluate(expr), -7.7e307, 'history reuse');
});

// ---------------------------------------------------------------------------
// Existing behaviour must be untouched
// ---------------------------------------------------------------------------

test('factorial', () => {
  assert.strictEqual(evaluate('5!'), 120);
  assert.strictEqual(evaluate('0!'), 1);
  closeTo(evaluate('(2+3)!'), 120, '(2+3)!');
  assert.throws(() => evaluate('(-3)!'), /Invalid factorial/);
  assert.throws(() => evaluate('171!'), /Invalid factorial/);
  assert.throws(() => evaluate('4.5!'), /Invalid factorial/);
});

test('powers and precedence', () => {
  assert.strictEqual(evaluate('2^3^2'), 512);
  assert.strictEqual(evaluate(`2+3${M}4`), 14);
  assert.strictEqual(evaluate('2^-1'), 0.5);
  assert.strictEqual(evaluate('-5^2'), -25);
  assert.strictEqual(evaluate('(2+3)^2'), 25);
});

test('trigonometry (DEG default, RAD override)', () => {
  closeTo(evaluate('sin(30)'), 0.5, 'sin(30) DEG');
  closeTo(evaluate('cos(60)'), 0.5, 'cos(60) DEG');
  closeTo(evaluate('tan(45)'), 1, 'tan(45) DEG');
  closeTo(evaluate('asin(0.5)'), 30, 'asin(0.5) DEG');
  closeTo(evaluate('sin(30', 'RAD'), Math.sin(30), 'sin(30) RAD (autoClose)');
  closeTo(evaluate('log(100)'), 2, 'log(100)');
  closeTo(evaluate(`ln(${E})`), 1, 'ln(e numeric)');
  closeTo(evaluate('sqrt(16)'), 4, 'sqrt(16)');
  closeTo(evaluate('\u221a(16)'), 4, '√(16)');
});

test('implicit multiplication', () => {
  assert.strictEqual(evaluate('2(3)'), 6);
  assert.strictEqual(evaluate('2(3+4)'), 14);
  closeTo(evaluate(`2${M}e`), 2 * E, '2×e');
  closeTo(evaluate('2\u03c0'), 2 * Math.PI, '2π');
  closeTo(evaluate('sin(2e'), Math.sin((2 * E * Math.PI) / 180), 'sin(2e → sin(2×e)) DEG');
});

test('percent (postfix semantics unchanged)', () => {
  closeTo(evaluate('50%'), 0.5, '50%');
  closeTo(evaluate('200+10%'), 200.1, '200+10%');
});

test('format() non-exponential behaviour unchanged', () => {
  assert.strictEqual(Engine.format(1234.5), '1,234.5');
  assert.strictEqual(Engine.format(1234.5, { grouping: false }), '1234.5');
  assert.strictEqual(Engine.format(-0), '0');
  assert.strictEqual(Engine.format(NaN), 'Error');
  assert.strictEqual(Engine.format(0.123456, { grouping: false }), '0.123456');
});

test('error handling unchanged', () => {
  assert.throws(() => Engine.evaluate(''), /Empty expression/);
  assert.throws(() => Engine.evaluate('2+'), /Incomplete expression/);
  assert.throws(() => Engine.evaluate('(2+3'), /Missing parenthesis/);
  assert.throws(() => Engine.evaluate('@'), /Unexpected character/);
});

// ---------------------------------------------------------------------------
// FIX 4: Legacy Android icons - tested via build system, not unit tests
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// PHASE 2: Calculator Input and Expression Handling Fixes
// ---------------------------------------------------------------------------

// Unary minus engine math verification
test('Unary minus engine math: −3 = -3 and −3×2 = -6', () => {
  assert.strictEqual(evaluate('−3'), -3, '−3');
  assert.strictEqual(evaluate('−3\u00d72'), -6, '−3×2');
});

// Fix: Decimal after constants and closing parentheses (engine math verification)
test('Decimal after π: π×0.5', () => {
  closeTo(evaluate('\u03c0\u00d70.5'), Math.PI * 0.5, 'π×0.5');
});

test('Decimal after e: e×0.5', () => {
  closeTo(evaluate('e\u00d70.5'), Math.E * 0.5, 'e×0.5');
});

test('Decimal after (e): (e)×0.5', () => {
  closeTo(evaluate('(e)\u00d70.5'), Math.E * 0.5, '(e)×0.5');
});

test('Decimal after ): (2+3)×0.5', () => {
  closeTo(evaluate('(2+3)\u00d70.5'), 5 * 0.5, '(2+3)×0.5');
});

// Fix: Decimal after factorial
test('Decimal after factorial: 5!×0.5', () => {
  closeTo(evaluate('5!\u00d70.5'), 120 * 0.5, '5!×0.5');
});

// sqrt requires parentheses - verify current behavior
test('sqrt requires parentheses: √(9) = 3, √9 throws', () => {
  assert.strictEqual(evaluate('\u221a(9)'), 3, '√(9)');
  assert.throws(() => evaluate('\u221a9'), /Missing function argument/, '√9 should throw');
});

// Keyboard mapping for π - tested via engine math
test('Keyboard π math: π = 3.14159...', () => {
  closeTo(evaluate('\u03c0'), Math.PI, 'π');
});

// Percentage behavior (design decision: postfix divide by 100)
test('Percentage semantics: 200+10% = 200.1 (postfix divide by 100)', () => {
  closeTo(evaluate('200+10%'), 200.1, '200+10%');
  assert.strictEqual(evaluate('50%'), 0.5, '50%');
});