// #245 funding245c · detached A1.boundary (#252 8214674427) and U1 T10c.2
// (#255 8215809929). Preserve the legacy flags. The red comparison at
// f5d9006 identified two differences. Check that exact set explicitly below,
// without treating the legacy engine as an implementation of pilot policy.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../economy/model');
const book = require('../economy/releases/2026-12-21.1.json');

// Integer micro-USD for this reference case only. No new user budget input.
const USD = 1_000_000n;
const dollars = value => Number(value) / Number(USD);
const capital = (32n * (600000n + 2500n) + 12n * 96000n +
  440000n + 360000n + 240000n + 480000n) * USD;
const repairs = 32n * 600000n * USD * 15n / 1000n / 12n;
const fixed = (1000n * 200n + 75000n + 45000n + 12000n) * USD + repairs;

function expense(fillPercent) {
  // 480 kW servers at 35% idle plus 60 kW. PUE 1.25 and $0.1007/kWh.
  const hundredthsKW = 480n * 35n + 6000n + 312n * fillPercent;
  const numerator = hundredthsKW * 730n * 125n * 100700n;
  assert.equal(numerator % 10000n, 0n);
  return fixed + numerator / 10000n;
}

function exactLedger(budget) {
  const cash = [budget - capital];
  const receipts = [];
  for (let m = 1; m <= 36; m++) {
    const fill = m <= 2 ? 0n : 85n;
    const billed = 32n * 8n * 730n * fill / 100n;
    // $7 gross, 10% concession, 10% decline after each 12 selling months.
    const netRate = m <= 14 ? 6300000n : m <= 26 ? 5670000n : 5103000n;
    const receipt = billed * netRate;
    receipts.push(receipt);
    cash.push(cash.at(-1) + receipt - expense(fill));
  }
  return { cash, receipts };
}

function legacy(budget) {
  return E.project(E.params(book, {
    budget: dollars(budget), reserved: 7, fill: 85, server: 600000, debt: 0, resale: 0
  }), 'sx', 'wholesale');
}

function near(actual, expected, label) {
  assert.ok(Number.isFinite(actual) && Math.abs(actual - dollars(expected)) <= 1e-6,
    label + ': expected ' + dollars(expected) + ' USD, got ' + actual);
}

const cover = 22705901270000n;
test('A1.boundary · order and two commissioning closes before first rent', () => {
  assert.equal(capital, 21952000n * USD);
  assert.equal(expense(0n), 376950635000n);
  assert.equal(capital + 2n * expense(0n), cover);
  const { cash, receipts } = exactLedger(cover);
  assert.deepEqual(receipts.slice(0, 3), [0n, 0n, 1000742400000n]);
  assert.equal(cash[3], 599422868500n);
});

// Test oracle only, independent of the legacy tolerance. Require sign
// agreement on every event including order. Zero clears only with zero.
function clearsSignCheck(raw, exact) {
  assert.equal(raw.length, 37);
  assert.equal(exact.length, 37);
  return exact.every((amount, m) => {
    const value = raw[m];
    return Number.isFinite(value) && ((amount === 0n && value === 0) ||
      (amount > 0n && value > 0));
  });
}

function verifyLedger({ budget, minimum, firstExact, firstRaw, rawSign, enough, feasible, clear }) {
  const expected = exactLedger(budget);
  const r = legacy(budget);
  assert.equal(r.q.enough, enough);
  assert.equal(r.feasible, feasible);
  assert.equal(r.rows.length, 36);
  const raw = [r.q.cash, ...r.rows.map(row => row.cash)];
  const lowest = expected.cash.reduce((a, b) => a < b ? a : b);
  assert.equal(lowest, minimum);
  assert.equal(expected.cash.indexOf(lowest), 2);
  assert.equal(expected.cash.findIndex(x => x < 0n), firstExact ?? -1);
  assert.equal(Math.min(...raw), r.lowest);
  assert.equal(raw.indexOf(r.lowest), 2);
  assert.equal(raw.findIndex(x => x < 0), firstRaw ?? -1);
  assert.equal(Math.sign(r.lowest), rawSign);
  for (const [m, amount] of expected.cash.entries()) {
    near(raw[m], amount, 'cash event ' + m);
    // No tolerance on the sign. Exact cover is the one known discrepancy.
    const sign = budget === cover && m === 2 ? -1 : Math.sign(Number(amount));
    assert.equal(Math.sign(raw[m]), sign, 'raw sign event ' + m);
    if (m > 0) {
      assert.equal(r.rows[m - 1].m, m);
      near(r.rows[m - 1].sales, expected.receipts[m - 1], 'rent close ' + m);
    }
  }
  assert.equal(clearsSignCheck(raw, expected.cash), clear);
}

const cases = [
  { offset: -10000n, rawSign: -1, firstRaw: 2, feasible: false, clear: false },
  { offset: -1n, rawSign: -1, firstRaw: 2, feasible: true, clear: false },
  { offset: 0n, rawSign: -1, firstRaw: 2, feasible: true, clear: false },
  { offset: 1n, rawSign: 1, firstRaw: null, feasible: true, clear: true },
  { offset: 10000n, rawSign: 1, firstRaw: null, feasible: true, clear: true }
];

for (const item of cases) {
  test('A1.boundary · legacy and exact cash at offset ' + item.offset + ' micro-USD', () => {
    verifyLedger({ ...item, budget: cover + item.offset, minimum: item.offset,
      firstExact: item.offset < 0n ? 2 : null, enough: true });
  });
}

test('U1.view.T10c.2 · only the micro-shortfall and exact cover disagree with legacy', () => {
  const disagreements = [];
  for (const { offset } of cases) {
    const budget = cover + offset;
    const r = legacy(budget);
    const raw = [r.q.cash, ...r.rows.map(row => row.cash)];
    if (r.feasible !== clearsSignCheck(raw, exactLedger(budget).cash)) disagreements.push(offset);
  }
  assert.deepEqual(disagreements, [-1n, 0n]);
});

test('A1.boundary · opening deficit precedes the lowest close', () => {
  const budget = 21951999n * USD;
  assert.equal(budget - capital, -USD);
  verifyLedger({ budget, minimum: -USD - 2n * expense(0n), firstExact: 0, firstRaw: 0,
    rawSign: -1, enough: false, feasible: false, clear: false });
});

test('A1.boundary · distinguish injected true zero from the observed residue', () => {
  // Detached sign control only. No pilot gate or display is under test.
  const r = legacy(cover);
  const observed = [r.q.cash, ...r.rows.map(row => row.cash)];
  assert.ok(observed[2] < 0 && Math.abs(observed[2]) < 1e-9);
  const exact = exactLedger(cover).cash;
  assert.equal(exact[2], 0n);
  const injected = observed.slice();
  injected[2] = 0;
  assert.equal(Math.min(...injected), 0);
  assert.equal(injected.findIndex(value => value < 0), -1);
  assert.equal(clearsSignCheck(observed, exact), false);
  assert.equal(clearsSignCheck(injected, exact), true);
  const positive = observed.slice();
  positive[2] = 0.000001;
  assert.equal(clearsSignCheck(positive, exact), false, 'positive raw, exact zero');
  assert.equal(clearsSignCheck(injected, exactLedger(cover + 1n).cash), false,
    'raw zero, positive exact');
});
