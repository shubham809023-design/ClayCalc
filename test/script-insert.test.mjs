// ============================================================================
// ClayCalc real script.js + engine.js harness tests (Node.js node:vm)
//
// IMPORTANT SCOPE / LIMITATIONS:
//   - Loads and executes the REAL ../engine.js and ../script.js source files
//     inside a minimal Node.js `node:vm` DOM harness (NO copied insert() logic,
//     NO external packages such as jsdom).
//   - Drives the real script.js `keydown`, `[data-insert]` click, and
//     `[data-action]` click handlers -> real `insert()` / `deleteLast()` /
//     `equals()` code paths.
//   - This is NOT a real browser or Android WebView UI integration test:
//     CSS layout, touch/scroll, clipboard, vibration, animations, and
//     localStorage persistence across reloads are not exercised.
//
// Run:  node --test test/script-insert.test.mjs
//       node --test test/
// ============================================================================

import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import Engine from '../engine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT_PATH = path.resolve(__dirname, '../script.js');
const scriptSource = fs.readFileSync(SCRIPT_PATH, 'utf8');

const MINUS = '\u2212'; // −
const TIMES = '\u00d7'; // ×
const DIV = '\u00f7';   // ÷
const PI = '\u03c0';    // π
const SQRT = '\u221a';  // √
const OPS = ['+', MINUS, TIMES, DIV, '^'];

function createCalcHarness() {
  const docListeners = {};
  const elementsById = new Map();
  const insertButtons = new Map();
  const actionButtons = new Map();

  function makeElement(id = '', dataset = {}) {
    const classes = new Set();
    const listeners = {};
    return {
      id,
      className: '',
      textContent: '',
      innerHTML: '',
      dataset: { ...dataset },
      scrollLeft: 0,
      scrollWidth: 0,
      offsetWidth: 0,
      classList: {
        add: (...names) => names.forEach((n) => classes.add(n)),
        remove: (...names) => names.forEach((n) => classes.delete(n)),
        toggle: (name, force) => {
          const on = force === undefined ? !classes.has(name) : Boolean(force);
          if (on) classes.add(name);
          else classes.delete(name);
          return on;
        },
        contains: (name) => classes.has(name),
      },
      addEventListener(type, fn) {
        (listeners[type] ||= []).push(fn);
      },
      click() {
        for (const fn of listeners.click || []) {
          fn({ currentTarget: this, target: this, preventDefault() {} });
        }
      },
      setAttribute() {},
      removeAttribute() {},
      blur() {},
      closest() { return null; },
      appendChild() {},
      append() {},
      prepend() {},
      replaceChildren() {},
    };
  }

  function getEl(id) {
    if (!elementsById.has(id)) elementsById.set(id, makeElement(id));
    return elementsById.get(id);
  }

  // Register buttons matching script.js querySelectorAll hooks
  const insertValues = [
    '0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '.',
    '+', MINUS, TIMES, DIV, '^', '^2', '%', '!', '(', ')',
    PI, 'e', '(e)', `${SQRT}(`,
  ];
  for (const val of insertValues) {
    insertButtons.set(val, makeElement('', { insert: val }));
  }
  for (const act of ['equals', 'delete', 'clear', 'sign']) {
    actionButtons.set(act, makeElement('', { action: act }));
  }

  const document = {
    documentElement: makeElement('html'),
    body: makeElement('body'),
    getElementById: getEl,
    createElement: (tag) => makeElement(tag),
    createDocumentFragment: () => makeElement('fragment'),
    querySelector: () => makeElement('selected'),
    querySelectorAll(selector) {
      if (selector === '[data-insert]') return Array.from(insertButtons.values());
      if (selector === '[data-action]') return Array.from(actionButtons.values());
      return [];
    },
    addEventListener(type, fn) {
      (docListeners[type] ||= []).push(fn);
    },
  };

  const window = {
    ClayEngine: Engine,
    document,
    innerWidth: 1024,
    setTimeout: () => 1,
    clearTimeout: () => {},
    addEventListener() {},
  };

  const context = vm.createContext({
    window,
    document,
    navigator: {},
    Math,
    Number,
    String,
    Array,
    Object,
    Set,
    Map,
    RegExp,
    JSON,
    Error,
    Date,
    localStorage: { getItem: () => null, setItem: () => {} },
    console,
  });

  vm.runInContext(scriptSource, context, { filename: SCRIPT_PATH });

  const keyAlias = { [MINUS]: '-', [TIMES]: '*', [DIV]: '/' };

  function pressKey(key) {
    const k = keyAlias[key] ?? key;
    for (const fn of docListeners.keydown || []) {
      fn({
        key: k,
        defaultPrevented: false,
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        target: null,
        preventDefault() { this.defaultPrevented = true; },
      });
    }
  }

  function clickInsert(value) {
    const btn = insertButtons.get(value);
    assert.ok(btn, `Missing mock button for data-insert="${value}"`);
    btn.click();
  }

  function clickAction(action) {
    const btn = actionButtons.get(action);
    assert.ok(btn, `Missing mock button for data-action="${action}"`);
    btn.click();
  }

  return {
    pressKey,
    clickInsert,
    clickAction,
    expr: () => getEl('expression').textContent,
    result: () => getEl('result').textContent,
    raw: () => getEl('result').dataset.raw,
  };
}

function closeTo(actualStr, expected, label) {
  const actual = Number(actualStr);
  const tol = 1e-9 * Math.max(1, Math.abs(expected));
  assert.ok(
    Number.isFinite(actual) && Math.abs(actual - expected) <= tol,
    `${label}: expected ≈ ${expected}, got '${actualStr}'`
  );
}

// ---------------------------------------------------------------------------
// Phase 2 Fix 1: Leading minus, unary minus after '(', and operator chains
// ---------------------------------------------------------------------------

test('leading minus followed by any binary operator stays "−" and evaluates with 3 to -3', () => {
  for (const op of OPS) {
    const c = createCalcHarness();
    c.pressKey(MINUS);
    c.pressKey(op);
    assert.strictEqual(c.expr(), MINUS, `leading − then ${op} must stay −`);
    c.pressKey('3');
    assert.strictEqual(c.expr(), `${MINUS}3`, `after 3 for op ${op}`);
    c.pressKey('=');
    assert.strictEqual(c.raw(), '-3', `equals after leading −, ${op}, 3`);
  }
});

test('unary minus after "(" followed by any binary operator stays "(−"', () => {
  for (const op of OPS) {
    const c = createCalcHarness();
    c.pressKey('(');
    c.pressKey(MINUS);
    c.pressKey(op);
    assert.strictEqual(c.expr(), `(${MINUS}`, `(− then ${op} must stay (−`);
  }
});

test('"5−" followed by any binary operator replaces trailing "−" and evaluates properly', () => {
  const expected = {
    '+': ['5+', 8],
    [MINUS]: [`5${MINUS}`, 2],
    [TIMES]: [`5${TIMES}`, 15],
    [DIV]: [`5${DIV}`, 5 / 3],
    '^': ['5^', 125],
  };
  for (const op of OPS) {
    const c = createCalcHarness();
    c.pressKey('5');
    c.pressKey(MINUS);
    c.pressKey(op);
    assert.strictEqual(c.expr(), expected[op][0], `5− then ${op} must replace`);
    c.pressKey('3');
    c.pressKey('=');
    closeTo(c.raw(), expected[op][1], `5${op}3`);
  }
});

test('"5÷−" followed by "−" preserves division and unary minus (does NOT become "5×−")', () => {
  const c = createCalcHarness();
  c.clickInsert('5');
  c.clickInsert(DIV);
  c.clickInsert(MINUS);
  c.clickInsert(MINUS);
  assert.strictEqual(c.expr(), `5${DIV}${MINUS}`, '5÷− then − must stay 5÷−');
  c.clickInsert('2');
  c.clickAction('equals');
  closeTo(c.raw(), -2.5, '5÷−2');

  const c2 = createCalcHarness();
  c2.pressKey('5');
  c2.pressKey(DIV);
  c2.pressKey(MINUS);
  c2.pressKey('3');
  assert.strictEqual(c2.expr(), `5${DIV}${MINUS}3`);
  c2.pressKey('=');
  closeTo(c2.raw(), -5 / 3, '5÷−3');
});

test('"5^−" followed by "−" preserves power and unary minus (does NOT become "5×−")', () => {
  const c = createCalcHarness();
  c.clickInsert('5');
  c.clickInsert('^');
  c.clickInsert(MINUS);
  c.clickInsert(MINUS);
  assert.strictEqual(c.expr(), `5^${MINUS}`, '5^− then − must stay 5^−');

  const c2 = createCalcHarness();
  c2.pressKey('2');
  c2.pressKey('^');
  c2.pressKey(MINUS);
  c2.pressKey('3');
  c2.pressKey('=');
  closeTo(c2.raw(), 0.125, '2^−3');
});

test('"5×−" followed by "−" stays "5×−", and other operators replace the pair cleanly', () => {
  const c = createCalcHarness();
  c.pressKey('5');
  c.pressKey(TIMES);
  c.pressKey(MINUS);
  c.pressKey(MINUS);
  assert.strictEqual(c.expr(), `5${TIMES}${MINUS}`);
  c.pressKey('3');
  c.pressKey('=');
  assert.strictEqual(c.raw(), '-15');

  for (const lead of [TIMES, DIV, '^']) {
    for (const replacement of ['+', TIMES, DIV, '^']) {
      const h = createCalcHarness();
      h.pressKey('5');
      h.pressKey(lead);
      h.pressKey(MINUS);
      h.pressKey(replacement);
      assert.strictEqual(h.expr(), `5${replacement}`, `5${lead}− then ${replacement}`);
    }
  }
});

test('negative number and subtraction baselines: 5×−3, −3×2, 5−3', () => {
  const a = createCalcHarness();
  a.pressKey('5'); a.pressKey(TIMES); a.pressKey(MINUS); a.pressKey('3'); a.pressKey('=');
  assert.strictEqual(a.expr(), `5${TIMES}${MINUS}3 =`);
  assert.strictEqual(a.raw(), '-15');

  const b = createCalcHarness();
  b.pressKey(MINUS); b.pressKey('3'); b.pressKey(TIMES); b.pressKey('2'); b.pressKey('=');
  assert.strictEqual(b.expr(), `${MINUS}3${TIMES}2 =`);
  assert.strictEqual(b.raw(), '-6');

  const c = createCalcHarness();
  c.pressKey('5'); c.pressKey(MINUS); c.pressKey('3'); c.pressKey('=');
  assert.strictEqual(c.expr(), `5${MINUS}3 =`);
  assert.strictEqual(c.raw(), '2');
});

// ---------------------------------------------------------------------------
// Phase 2 Fixes 2 & 3: Decimal after constants, ')', and factorial '!'
// ---------------------------------------------------------------------------

test('decimal insertion after π, e, (e), ), and ! inserts explicit "×0."', () => {
  const piCase = createCalcHarness();
  piCase.pressKey('p'); piCase.pressKey('.'); piCase.pressKey('5');
  assert.strictEqual(piCase.expr(), `${PI}${TIMES}0.5`);
  piCase.pressKey('=');
  closeTo(piCase.raw(), Math.PI * 0.5, 'π×0.5');

  const eCase = createCalcHarness();
  eCase.pressKey('e'); eCase.pressKey('.'); eCase.pressKey('5');
  assert.strictEqual(eCase.expr(), `e${TIMES}0.5`);
  eCase.pressKey('=');
  closeTo(eCase.raw(), Math.E * 0.5, 'e×0.5');

  const wrappedECase = createCalcHarness();
  wrappedECase.clickInsert('(e)'); wrappedECase.clickInsert('.'); wrappedECase.clickInsert('5');
  assert.strictEqual(wrappedECase.expr(), `(e)${TIMES}0.5`);
  wrappedECase.clickAction('equals');
  closeTo(wrappedECase.raw(), Math.E * 0.5, '(e)×0.5');

  const parenCase = createCalcHarness();
  for (const k of ['(', '2', '+', '3', ')', '.', '5']) parenCase.pressKey(k);
  assert.strictEqual(parenCase.expr(), `(2+3)${TIMES}0.5`);
  parenCase.pressKey('=');
  assert.strictEqual(parenCase.raw(), '2.5');

  const factCase = createCalcHarness();
  factCase.clickInsert('5'); factCase.clickInsert('!'); factCase.clickInsert('.'); factCase.clickInsert('5');
  assert.strictEqual(factCase.expr(), `5!${TIMES}0.5`);
  factCase.clickAction('equals');
  assert.strictEqual(factCase.raw(), '60');
});

test('double decimal inside a number is ignored', () => {
  const c = createCalcHarness();
  for (const k of ['1', '.', '2', '.', '3']) c.pressKey(k);
  assert.strictEqual(c.expr(), '1.23');
});

// ---------------------------------------------------------------------------
// Phase 1 & Phase 2 keyboard / button / delete / percentage checks
// ---------------------------------------------------------------------------

test('keyboard mappings: p/P -> π, e/E -> scientific notation', () => {
  const p = createCalcHarness();
  p.pressKey('p');
  assert.strictEqual(p.expr(), PI);

  const P = createCalcHarness();
  P.pressKey('P');
  assert.strictEqual(P.expr(), PI);

  const sci1 = createCalcHarness();
  for (const k of ['2', 'e', '+', '3']) sci1.pressKey(k);
  sci1.pressKey('=');
  assert.strictEqual(sci1.raw(), '2000');

  const sci2 = createCalcHarness();
  for (const k of ['1', 'E', '-', '7']) sci2.pressKey(k);
  assert.strictEqual(sci2.expr(), '1e−7', 'keyboard - maps to U+2212 in script.js');
});

test('deleteLast removes "(e)" as a single token', () => {
  const a = createCalcHarness();
  a.clickInsert('(e)');
  a.clickAction('delete');
  assert.strictEqual(a.expr(), '');

  const b = createCalcHarness();
  b.clickInsert('2');
  b.clickInsert('(e)');
  b.clickAction('delete');
  assert.strictEqual(b.expr(), '2');
});

test('post-equals x² continues from previous result', () => {
  const c = createCalcHarness();
  c.pressKey('5'); c.pressKey('+'); c.pressKey('3'); c.pressKey('=');
  assert.strictEqual(c.raw(), '8');
  c.clickInsert('^2');
  assert.strictEqual(c.expr(), '8^2');
  c.clickAction('equals');
  assert.strictEqual(c.raw(), '64');
});

test('percentage semantics remain unchanged: 200+10% = 200.1', () => {
  const c = createCalcHarness();
  for (const k of ['2', '0', '0', '+', '1', '0', '%']) c.pressKey(k);
  c.pressKey('=');
  closeTo(c.raw(), 200.1, '200+10%');
});

test('sqrt button inserts √( and evaluates √(9) = 3', () => {
  const c = createCalcHarness();
  c.clickInsert(`${SQRT}(`);
  c.clickInsert('9');
  c.clickAction('equals');
  assert.strictEqual(c.raw(), '3');
});
