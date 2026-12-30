// #245 server245b, #255 U1.view (8215696355, 8215751012), #270.
// Frozen b/c scenarios, not market prices. Exercise only the existing JS boundaries.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../economy/model');
const rental = require('../scripts/rental-cost');
const book = require('../economy/releases/2026-12-21.1.json');

const micro = 1_000_000n;
const dollars = amount => Number(amount) / Number(micro);
function check(actual, expected, label) {
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) <= 1e-6,
    label + ': expected ' + expected + ', got ' + actual);
}

// Bound 1.12^(month/12) between adjacent multiples of 2^-100 in [1,2].
// Use integer cross products. Each signed division truncates toward zero,
// so expand both ends by one pico-USD per close.
const scale = 2n ** 100n;
const pico = micro * micro;
function discountBounds(month) {
  const target = 112n ** month * scale ** 12n;
  const denominator = 100n ** month;
  let low = scale, high = 2n * scale;
  while (high - low > 1n) {
    const mid = (low + high) / 2n;
    if (mid ** 12n * denominator <= target) low = mid;
    else high = mid;
  }
  return [low, high];
}

function oracle(server) {
  // Exact micro-USD. Zero purchase discount, financing and residual.
  const servers = 32n * BigInt(server) * micro;
  const capital = servers + (32n * 2500n + 12n * 96000n + 440000n +
    360000n + 240000n + 480000n) * micro;
  const repairs = servers * 15n / 1000n / 12n;
  const fixed = (200000n + 75000n + 45000n + 12000n) * micro + repairs;
  const opening = 25000000n * micro - capital;
  let low = -capital * micro, high = low;
  let cash = opening, receipts = 0n, tco = capital, billed = 0;
  const rows = [];
  for (let month = 1; month <= 36; month++) {
    const fill = month <= 2 ? 0 : 85;
    const hours = 32 * 8 * 730 * fill / 100;
    // $8.26 gross, 10% concession, then 10% off each operating anniversary.
    const rate = 8260000n * (month <= 2 ? 0n : month <= 14 ? 900n : month <= 26 ? 810n : 729n) / 1000n;
    const sales = BigInt(hours) * rate;
    // 480 kW servers at 35% idle plus 60 kW, PUE 1.25 and $0.1007/kWh.
    const kwHundredths = 22800n + 312n * BigInt(fill);
    const energy = kwHundredths * 730n * 125n * 100700n / 10000n;
    const cost = fixed + energy;
    const net = sales - cost;
    billed += hours;
    receipts += sales;
    tco += cost;
    cash += net;
    rows.push({ hours, rate, sales, cost, cash });
    const [a, b] = discountBounds(BigInt(month));
    const numerator = net * micro * scale;
    low += numerator / (net < 0n ? a : b) - 1n;
    high += numerator / (net < 0n ? b : a) + 1n;
  }
  return { servers, capital, repairs, opening, rows, billed, receipts, tco,
    cash, profit: receipts - tco, low, high };
}

function checkNPV(actual, low, high) {
  assert.ok(low <= high && (high - low) * 10000000n < pico);
  check(actual, Number(low) / Number(pico), 'NPV lower bound USD');
  check(actual, Number(high) / Number(pico), 'NPV upper bound USD');
}

const project = server => E.project(E.params(book, {
  server, reserved: 8.26, fill: 85, debt: 0, resale: 0
}), 'sx', 'wholesale');
const options = { fabric: 'sx', rate: 8.26, fill: 85, resale: 0 };

for (const [id, price] of [['b', 600000], ['c', 610000]]) {
  const expected = oracle(price);
  test('U1.view.T09.' + id + ' · monthly wholesale ledger at $' + price + '/server', () => {
    const r = project(price);
    check(r.q.servers, dollars(expected.servers), 'servers USD');
    check(r.q.capex, dollars(expected.capital), 'capital USD');
    check(r.q.repairs, dollars(expected.repairs), 'repairs USD/month');
    check(r.q.cash, dollars(expected.opening), 'order cash USD');
    assert.equal(r.rows.length, 36);
    expected.rows.forEach((row, i) => {
      const actual = r.rows[i];
      const label = 'close ' + (i + 1);
      assert.equal(actual.m, i + 1);
      assert.equal(actual.volume, row.hours, label + ' billed GPU-hours');
      check(actual.rate, dollars(row.rate), label + ' USD/billed GPU-hour');
      for (const [key, amount] of Object.entries({ sales: row.sales, op: row.cost, cash: row.cash })) {
        check(actual[key], dollars(amount), label + ' ' + key + ' USD');
      }
      const depreciation = i < 2 ? 0n : expected.capital;
      check(actual.depreciation, dollars(depreciation) / 34, label + ' depreciation USD');
      check(actual.profit, dollars(34n * (row.sales - row.cost) - depreciation) / 34, label + ' profit USD');
    });
    assert.equal(r.billed, expected.billed);
    for (const key of ['tco', 'cash', 'profit']) check(r[key], dollars(expected[key]), key + ' USD');
    check(r.received, dollars(expected.receipts), 'receipts USD');
    checkNPV(r.npv, expected.low, expected.high);
  });
}

test('U1.view.T09.b-c · isolate capital and all 36 repair payments', () => {
  const b = project(600000), c = project(610000);
  const extra = 32 * 10000;
  const monthly = extra * 0.015 / 12;
  const total = extra + monthly * 36;
  check(c.q.capex - b.q.capex, extra, 'additional capital USD');
  check(c.q.repairs - b.q.repairs, monthly, 'extra repairs USD/month');
  assert.equal(c.billed, b.billed);
  check(c.received - b.received, 0, 'change in receipts USD');
  check(c.tco - b.tco, total, 'additional cost USD');
  check(c.cash - b.cash, -total, 'ending cash change USD');
  check(c.profit - b.profit, -total, 'profit change USD');
  assert.ok(b.profit > 0 && c.profit < 0 && b.npv < 0 && c.npv < 0);
  const x = oracle(600000), y = oracle(610000);
  checkNPV(c.npv - b.npv, y.low - x.high, y.high - x.low);
});

function checkReport(report, expected) {
  const line = name => report.lines.find(item => item.name === name).usd;
  assert.equal(report.version, book.version);
  assert.equal(report.calendar.billed, expected.billed);
  check(report.receipts, dollars(expected.receipts), 'rental receipts USD');
  check(line('Servers (net of discount)'), dollars(expected.servers), 'server spend USD');
  check(line('Repairs'), dollars(expected.repairs * 36n), '36-month repairs USD');
  check(report.tco, dollars(expected.tco), 'rental TCO USD');
  check(report.unitCost, dollars(expected.tco) / expected.billed, 'USD/billed GPU-hour');
  check(report.spreadTotal, dollars(expected.profit), 'pre-financing spread USD');
}

test('U1.view.T08.b · supported rental request matches the default server price', () => {
  checkReport(rental.analyze(options), oracle(600000));
});

test('#270 · legacy CLI parser explicitly rejects the unsupported server flag', () => {
  assert.throws(() => rental.parse(['--fabric', 'sx', '--rate', '8.26', '--fill', '85',
    '--server', '610000']), /^Error: Unknown option --server$/);
});

test('U1.view.T08.c · JS rental report must not silently substitute b for c', () => {
  const base = rental.analyze(options);
  const edited = rental.analyze({ ...options, server: 610000 });
  assert.notDeepEqual(edited, base, 'server=610000 returned the complete unchanged 600000 report');
  checkReport(edited, oracle(610000));
});
