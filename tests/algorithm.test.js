/**
 * Unit tests for algorithm.js. Run with: node tests/algorithm.test.js
 * Uses plain Node assert — no test framework dependency, matching the
 * project's "vanilla, no build tools" approach.
 */
const assert = require('assert');
const { evaluateCase, _internal } = require('../algorithm.js');

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('  ok - ' + name);
  } catch (e) {
    failed++;
    console.log('  FAIL - ' + name);
    console.log('    ' + e.message);
  }
}

const LMP = '2026-01-01';

function addWeeks(dateStr, weeks) {
  const d = new Date(dateStr + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + weeks * 7);
  return d.toISOString().slice(0, 10);
}

function makeTest(dateStr, overrides) {
  return Object.assign({
    date: dateStr,
    igM: 'Negative',
    igG: 'Negative',
    avidity: 'NotDrawn',
    vidasIgM: 'NotDone',
    vidasIgG: 'NotDone'
  }, overrides);
}

// ---------------------------------------------------------------------
// Branch A / B — no prior data, immediate classification
// ---------------------------------------------------------------------
test('Branch A: IgG-/IgM- -> R-A, no cluster', function () {
  const r = evaluateCase({ lmp: LMP, tests: [makeTest(addWeeks(LMP, 8))] });
  assert.strictEqual(r.outputCode, 'R-A');
  assert.strictEqual(r.cluster, null);
});

test('Branch B: IgG-/IgM+ -> R-B, no cluster', function () {
  const r = evaluateCase({ lmp: LMP, tests: [makeTest(addWeeks(LMP, 8), { igM: 'Positive' })] });
  assert.strictEqual(r.outputCode, 'R-B');
  assert.strictEqual(r.cluster, null);
});

test('IgM Borderline is normalized to Positive (routes like branch B) with a warning', function () {
  const r = evaluateCase({ lmp: LMP, tests: [makeTest(addWeeks(LMP, 8), { igM: 'Borderline' })] });
  assert.strictEqual(r.outputCode, 'R-B');
  assert.ok(r.warnings.some(function (w) { return /Borderline/.test(w); }));
});

// ---------------------------------------------------------------------
// Branch C — IgG+/IgM-
// ---------------------------------------------------------------------
test('Branch C1: prior negative IgG in pregnancy -> R-C1, dated with anchor', function () {
  const tests = [
    makeTest(addWeeks(LMP, 2), { igG: 'Negative', igM: 'Negative' }),
    makeTest(addWeeks(LMP, 8), { igG: 'Positive', igM: 'Negative', avidity: 'Low' })
  ];
  const r = evaluateCase({ lmp: LMP, tests: tests });
  assert.strictEqual(r.outputCode, 'R-C1');
  assert.strictEqual(r.cluster.code, 'E');
  assert.ok(r.alternateClusters.some(function (c) { return c.code === 'D'; }));
});

test('Branch C2: pre-pregnancy IgG positive -> R-C2, cluster A', function () {
  const r = evaluateCase({
    lmp: LMP,
    prePregnancy: { igG: 'Positive' },
    tests: [makeTest(addWeeks(LMP, 10), { igG: 'Positive', igM: 'Negative' })]
  });
  assert.strictEqual(r.outputCode, 'R-C2');
  assert.strictEqual(r.cluster.code, 'A');
});

test('Branch C3: pre-pregnancy IgG negative (dated) -> R-C3, dated with anchor', function () {
  const r = evaluateCase({
    lmp: LMP,
    prePregnancy: { igG: 'Negative', date: addWeeks(LMP, -8) },
    tests: [makeTest(addWeeks(LMP, 6), { igG: 'Positive', igM: 'Negative', avidity: 'Low' })]
  });
  assert.strictEqual(r.outputCode, 'R-C3');
  assert.strictEqual(r.cluster.code, 'D');
});

test('Branch C4a: no prior data, Avidity High -> R-C4a, defaults to cluster A', function () {
  const r = evaluateCase({ lmp: LMP, tests: [makeTest(addWeeks(LMP, 10), { igG: 'Positive', igM: 'Negative', avidity: 'High' })] });
  assert.strictEqual(r.outputCode, 'R-C4a');
  assert.strictEqual(r.cluster.code, 'A');
});

test('Branch C4b: no prior data, Avidity Borderline -> R-C4b', function () {
  const r = evaluateCase({ lmp: LMP, tests: [makeTest(addWeeks(LMP, 10), { igG: 'Positive', igM: 'Negative', avidity: 'Borderline' })] });
  assert.strictEqual(r.outputCode, 'R-C4b');
  assert.ok(r.cluster);
});

test('Branch C4c: no prior data, Avidity Low -> R-C4c', function () {
  const r = evaluateCase({ lmp: LMP, tests: [makeTest(addWeeks(LMP, 6), { igG: 'Positive', igM: 'Negative', avidity: 'Low' })] });
  assert.strictEqual(r.outputCode, 'R-C4c');
});

test('Branch C4-pending-avidity: no prior data, Avidity not drawn -> cluster H', function () {
  const r = evaluateCase({ lmp: LMP, tests: [makeTest(addWeeks(LMP, 6), { igG: 'Positive', igM: 'Negative', avidity: 'NotDrawn' })] });
  assert.strictEqual(r.outputCode, 'R-C4-pending-avidity');
  assert.strictEqual(r.cluster.code, 'H');
});

// ---------------------------------------------------------------------
// Branch D — IgG+/IgM+
// ---------------------------------------------------------------------
test('Branch D1: prior negative IgG in pregnancy -> R-D1, dated with anchor', function () {
  const tests = [
    makeTest(addWeeks(LMP, 2), { igG: 'Negative', igM: 'Negative' }),
    makeTest(addWeeks(LMP, 8), { igG: 'Positive', igM: 'Positive', avidity: 'Low' })
  ];
  const r = evaluateCase({ lmp: LMP, tests: tests });
  assert.strictEqual(r.outputCode, 'R-D1');
  assert.ok(r.cluster);
});

test('Branch D2: pre-pregnancy IgG negative (dated) -> R-D2', function () {
  const r = evaluateCase({
    lmp: LMP,
    prePregnancy: { igG: 'Negative', date: addWeeks(LMP, -8) },
    tests: [makeTest(addWeeks(LMP, 6), { igG: 'Positive', igM: 'Positive', avidity: 'Low' })]
  });
  assert.strictEqual(r.outputCode, 'R-D2');
});

test('Branch D3: pre-pregnancy IgG positive -> R-D3, cluster A', function () {
  const r = evaluateCase({
    lmp: LMP,
    prePregnancy: { igG: 'Positive' },
    tests: [makeTest(addWeeks(LMP, 10), { igG: 'Positive', igM: 'Positive' })]
  });
  assert.strictEqual(r.outputCode, 'R-D3');
  assert.strictEqual(r.cluster.code, 'A');
});

test('Branch D4a: no prior data, Avidity Low, VIDAS positive -> R-D4a', function () {
  const r = evaluateCase({ lmp: LMP, tests: [makeTest(addWeeks(LMP, 6), { igG: 'Positive', igM: 'Positive', avidity: 'Low', vidasIgM: 'Positive' })] });
  assert.strictEqual(r.outputCode, 'R-D4a');
});

test('Branch D4a: no prior data, Avidity Low, VIDAS not done -> still R-D4a', function () {
  const r = evaluateCase({ lmp: LMP, tests: [makeTest(addWeeks(LMP, 6), { igG: 'Positive', igM: 'Positive', avidity: 'Low', vidasIgM: 'NotDone' })] });
  assert.strictEqual(r.outputCode, 'R-D4a');
});

test('Branch D4d-avidity-low: Avidity Low + VIDAS Negative -> unusual, repeat testing (not D4a)', function () {
  const r = evaluateCase({ lmp: LMP, tests: [makeTest(addWeeks(LMP, 6), { igG: 'Positive', igM: 'Positive', avidity: 'Low', vidasIgM: 'Negative' })] });
  assert.strictEqual(r.outputCode, 'R-D4d-avidity-low');
  assert.strictEqual(r.cluster.code, 'H');
});

test('Branch D4b: VIDAS IgM+, Avidity Borderline -> R-D4b', function () {
  const r = evaluateCase({ lmp: LMP, tests: [makeTest(addWeeks(LMP, 10), { igG: 'Positive', igM: 'Positive', avidity: 'Borderline', vidasIgM: 'Positive' })] });
  assert.strictEqual(r.outputCode, 'R-D4b');
});

test('Branch D4c: VIDAS IgM+, Avidity High -> R-D4c', function () {
  const r = evaluateCase({ lmp: LMP, tests: [makeTest(addWeeks(LMP, 10), { igG: 'Positive', igM: 'Positive', avidity: 'High', vidasIgM: 'Positive' })] });
  assert.strictEqual(r.outputCode, 'R-D4c');
});

test('Branch D4d: VIDAS IgM- -> R-D4d, cluster A', function () {
  const r = evaluateCase({ lmp: LMP, tests: [makeTest(addWeeks(LMP, 10), { igG: 'Positive', igM: 'Positive', avidity: 'High', vidasIgM: 'Negative' })] });
  assert.strictEqual(r.outputCode, 'R-D4d');
  assert.strictEqual(r.cluster.code, 'A');
});

test('Branch D4e: VIDAS not done -> R-D4e, cluster H', function () {
  const r = evaluateCase({ lmp: LMP, tests: [makeTest(addWeeks(LMP, 10), { igG: 'Positive', igM: 'Positive', avidity: 'Borderline', vidasIgM: 'NotDone' })] });
  assert.strictEqual(r.outputCode, 'R-D4e');
  assert.strictEqual(r.cluster.code, 'H');
});

test('Branch D4-pending-avidity: VIDAS+, Avidity not drawn -> cluster H', function () {
  const r = evaluateCase({ lmp: LMP, tests: [makeTest(addWeeks(LMP, 10), { igG: 'Positive', igM: 'Positive', avidity: 'NotDrawn', vidasIgM: 'Positive' })] });
  assert.strictEqual(r.outputCode, 'R-D4-pending-avidity');
  assert.strictEqual(r.cluster.code, 'H');
});

// ---------------------------------------------------------------------
// Dating model internals
// ---------------------------------------------------------------------
test('estimateWeeksAgo: Low avidity, no anchor -> 0-8 weeks, Low confidence', function () {
  const w = _internal.estimateWeeksAgo('Low', null);
  assert.strictEqual(w.minWeeksAgo, 0);
  assert.strictEqual(w.maxWeeksAgo, 8);
  assert.strictEqual(w.confidence, 'Low');
});

test('estimateWeeksAgo: Low avidity with anchor -> capped at 12 weeks and anchor bound', function () {
  const w = _internal.estimateWeeksAgo('Low', 5);
  assert.strictEqual(w.maxWeeksAgo, 5);
  assert.strictEqual(w.confidence, 'High');
});

test('estimateWeeksAgo: anchor inconsistent with High avidity produces a warning', function () {
  const w = _internal.estimateWeeksAgo('High', 4);
  assert.ok(w.warnings.length > 0);
});

test('estimateWeeksAgo: Avidity not drawn -> null (dating model cannot run)', function () {
  assert.strictEqual(_internal.estimateWeeksAgo('NotDrawn', null), null);
});

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed > 0 ? 1 : 0);
