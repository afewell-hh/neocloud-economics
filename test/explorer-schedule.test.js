'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// #312 S1, comments 8278961885, 8278986919, 8279016599 and 8278969173.
// Expand fixed rows into the public schema. No placement search or model inputs.
function comparison(caseId, deadlineHours, waitAllowed, releaseHour, offers) {
  return {
    version: 'S1', caseId, horizonHours: 730, deadlineHours, waitAllowed, releaseHour,
    product: 'DGX B200', site: 'hypothetical', GPUsPerHost: 8, offers
  };
}

function served(fabric, startHour, finishHour) {
  return {
    status: 'served', fabric, startHour, finishHour, decisionHour: startHour,
    largestFreeHosts: null, shortfallHosts: null
  };
}

function failed(status, decisionHour, largestFreeHosts, shortfallHosts) {
  return {
    status, decisionHour, largestFreeHosts, shortfallHosts,
    fabric: null, startHour: null, finishHour: null
  };
}

// Each segment gives [hour, occupied A, occupied B, held A]. Keep unchanged splits.
function ledger(fabrics, segments) {
  return segments.map(([startHour, a, b, hold = 0], i) => ({
    startHour, endHour: segments[i + 1]?.[0] ?? 730,
    fabrics: fabrics.map(({id, installedHosts}) => {
      const occupied = id === 'A' ? a : b;
      const held = id === 'A' ? hold : 0;
      return {id, occupied, held, free: installedHosts - occupied - held};
    })
  }));
}

const uneven = [{id: 'A', installedHosts: 95}, {id: 'B', installedHosts: 31}];
const balanced = [{id: 'A', installedHosts: 63}, {id: 'B', installedHosts: 63}];
const a = served('A', 0, 365);
const b = served('B', 0, 365);
const afterHold = served('A', 1, 366);
const oneExpired = [1, 'some', null, 175200, 0, 175200];
const oneDenied = [1, 'some', null, 175200, 175200, 0];
const both = slack => [2, 'all', slack, 350400, 0, 0];

function pair(fabrics, latestStartHour, placements, segments, totals) {
  const [completedCount, fit, slackHours, servedGpuHours, deniedGpuHours, expiredGpuHours] = totals;
  const wide = placements.length === 1;
  return {
    fabrics, orders: placements.map((placement, i) => ({
      id: i + 1, hosts: wide ? 80 : 60, durationHours: 365, latestStartHour, ...placement
    })),
    ledger: ledger(fabrics, segments), completedCount, fit, slackHours,
    installedGpuHours: 735840, requestedGpuHours: wide ? 233600 : 350400,
    servedGpuHours, deniedGpuHours, expiredGpuHours, billedGpuHours: servedGpuHours
  };
}

const pairs = [
  comparison('deadline', 366, true, 1, [
    pair(uneven, 1, [a, failed('expired', 1, 35, 25)],
      [[0,60,0,4], [1,60,0], [365,0,0]], oneExpired),
    pair(balanced, 1, [b, afterHold],
      [[0,0,60,4], [1,60,60], [365,60,0], [366,0,0]], both(0))
  ]),
  comparison('late', 366, true, 2, [
    pair(uneven, 1, [a, failed('expired', 1, 31, 29)],
      [[0,60,0,4], [1,60,0,4], [2,60,0], [365,0,0]], oneExpired),
    pair(balanced, 1, [b, failed('expired', 1, 59, 1)],
      [[0,0,60,4], [1,0,60,4], [2,0,60], [365,0,0]], oneExpired)
  ]),
  comparison('immediate', 366, false, 1, [
    pair(uneven, 0, [a, failed('denied', 0, 31, 29)],
      [[0,60,0,4], [1,60,0], [365,0,0]], oneDenied),
    pair(balanced, 0, [b, failed('denied', 0, 59, 1)],
      [[0,0,60,4], [1,0,60], [365,0,0]], oneDenied)
  ]),
  comparison('clear', 366, false, 0, [
    pair(uneven, 0, [a, failed('denied', 0, 35, 25)],
      [[0,60,0], [365,0,0]], oneDenied),
    pair(balanced, 0, [a, b], [[0,60,60], [365,0,0]], both(1))
  ]),
  comparison('tight', 365, true, 1, [
    pair(uneven, 0, [a, failed('expired', 0, 31, 29)],
      [[0,60,0,4], [1,60,0], [365,0,0]], oneExpired),
    pair(balanced, 0, [b, failed('expired', 0, 59, 1)],
      [[0,0,60,4], [1,0,60], [365,0,0]], oneExpired)
  ]),
  comparison('short', 729, true, 1, [
    pair(uneven, 364, [a, failed('expired', 364, 35, 25)],
      [[0,60,0,4], [1,60,0], [364,60,0], [365,0,0]], oneExpired),
    pair(balanced, 364, [b, afterHold],
      [[0,0,60,4], [1,60,60], [364,60,60], [365,60,0], [366,0,0]], both(363))
  ]),
  comparison('reuse', 730, true, 1, [
    pair(uneven, 365, [a, served('A', 365, 730)],
      [[0,60,0,4], [1,60,0], [365,60,0]], both(0)),
    pair(balanced, 365, [b, afterHold],
      [[0,0,60,4], [1,60,60], [365,60,0], [366,0,0]], both(364))
  ]),
  comparison('wide', 366, true, 1, [
    pair(uneven, 1, [a], [[0,80,0,4], [1,80,0], [365,0,0]],
      [1, 'all', 1, 233600, 0, 0]),
    pair(balanced, 1, [failed('expired', 1, 63, 17)], [[0,0,0,4], [1,0,0]],
      [0, 'none', null, 0, 0, 233600])
  ])
];

function singles(caseId, count, durationHours, rows) {
  return comparison(caseId, 730, false, 0, rows.map(([
    installedHosts, installedGpuHours, completedCount, servedGpuHours, deniedGpuHours, fit, slackHours
  ]) => {
    const fabrics = [{id: 'A', installedHosts}];
    const orders = Array.from({length: count}, (_, i) => ({
      id: i + 1, hosts: 1, durationHours, latestStartHour: 0,
      ...(i < completedCount ? served('A', 0, durationHours) : failed('denied', 0, 0, 1))
    }));
    const segments = caseId === 'burst' ? [[0, completedCount], [365, 0]] : [[0, completedCount]];
    return {
      fabrics, orders, ledger: ledger(fabrics, segments), completedCount, fit, slackHours,
      installedGpuHours, requestedGpuHours: count ? 292000 : 0, servedGpuHours,
      deniedGpuHours, expiredGpuHours: 0, billedGpuHours: servedGpuHours
    };
  }));
}

const steady = singles('steady', 50, 730, [
  [31, 181040, 31, 181040, 110960, 'some', null],
  [63, 367920, 50, 292000, 0, 'all', 0],
  [95, 554800, 50, 292000, 0, 'all', 0],
  [127, 741680, 50, 292000, 0, 'all', 0]
]);
const burst = singles('burst', 100, 365, [
  [31, 181040, 31, 90520, 201480, 'some', null],
  [63, 367920, 63, 183960, 108040, 'some', null],
  [95, 554800, 95, 277400, 14600, 'some', null],
  [127, 741680, 100, 292000, 0, 'all', 365]
]);
const empty = singles('empty', 0, null, [
  [31, 181040, 0, 0, 0, 'no-demand', null],
  [63, 367920, 0, 0, 0, 'no-demand', null],
  [95, 554800, 0, 0, 0, 'no-demand', null],
  [127, 741680, 0, 0, 0, 'no-demand', null]
]);
const fixtures = [...pairs, steady, burst, empty];

// Reconstruct event times from orders, then integrate occupied capacity separately.
function reconcile({offers, releaseHour, waitAllowed, deadlineHours}) {
  for (const offer of offers) {
    const {orders, fabrics, ledger} = offer;
    const events = new Set([0, 730, releaseHour]);
    const volume = {served: 0, denied: 0, expired: 0};
    const servedOrders = orders.filter(job => job.status === 'served');
    let lastFinish = 0;
    for (const job of orders) {
      const latest = waitAllowed ? deadlineHours - job.durationHours : 0;
      assert.equal(job.latestStartHour, latest);
      events.add(latest);
      volume[job.status] += job.hosts * 8 * job.durationHours;
      if (job.status === 'served') {
        assert.ok(fabrics.some(f => f.id === job.fabric));
        assert.ok(job.startHour >= 0 && job.startHour <= latest, 'start window');
        assert.equal(job.decisionHour, job.startHour);
        assert.equal(job.finishHour, job.startHour + job.durationHours);
        assert.ok(job.finishHour <= deadlineHours);
        events.add(job.startHour);
        events.add(job.finishHour);
        lastFinish = Math.max(job.finishHour, lastFinish);
      } else {
        assert.equal(job.status, waitAllowed ? 'expired' : 'denied', 'disposition');
        assert.equal(job.decisionHour, latest);
        const atFailure = ledger.find(row => row.startHour === latest);
        assert.ok(atFailure, 'missing disposition boundary');
        const largest = Math.max(...atFailure.fabrics.map(f => f.free));
        assert.equal(job.largestFreeHosts, largest, 'single fabric residual');
        assert.ok(job.hosts > largest);
        assert.equal(job.shortfallHosts, job.hosts - largest);
      }
    }
    const times = [...events].sort((x, y) => x - y);
    assert.deepEqual(ledger.map(row => row.startHour), times.slice(0, -1), 'event boundaries');
    let occupiedHours = 0;
    for (const [index, row] of ledger.entries()) {
      assert.equal(row.endHour, times[index + 1], 'interval end');
      assert.equal(row.fabrics.length, fabrics.length);
      for (const [i, {id, installedHosts}] of fabrics.entries()) {
        const {startHour: hour} = row;
        const counts = row.fabrics[i];
        assert.equal(counts.id, id);
        const active = servedOrders.filter(job =>
          job.fabric === id && job.startHour <= hour && hour < job.finishHour);
        const occupied = active.reduce((sum, job) => sum + job.hosts, 0);
        assert.equal(counts.occupied, occupied, 'active hosts');
        assert.equal(counts.held, id === 'A' && hour < releaseHour ? 4 : 0, 'held hosts');
        assert.ok(counts.free >= 0, 'overlapping capacity');
        assert.equal(counts.free + counts.held + counts.occupied, installedHosts, 'inventory');
        occupiedHours += counts.occupied * (row.endHour - hour);
      }
    }
    const completed = servedOrders.length;
    const fit = !orders.length ? 'no-demand' : !completed ? 'none' :
      completed === orders.length ? 'all' : 'some';
    assert.equal(offer.completedCount, completed);
    assert.equal(offer.fit, fit);
    assert.equal(offer.slackHours, fit === 'all' ? deadlineHours - lastFinish : null);
    assert.equal(offer.installedGpuHours, fabrics.reduce((n, f) => n + f.installedHosts * 730 * 8, 0));
    assert.equal(offer.requestedGpuHours, volume.served + volume.denied + volume.expired);
    assert.equal(offer.servedGpuHours, volume.served);
    assert.equal(offer.expiredGpuHours, volume.expired);
    assert.equal(offer.deniedGpuHours, volume.denied);
    assert.equal(occupiedHours * 8, volume.served);
    assert.equal(offer.billedGpuHours, occupiedHours * 8, 'billing');
  }
}

function beforeDispatch(offer, hour) {
  return offer.ledger.find(row => row.startHour === hour).fabrics.map(({id, free}) =>
    offer.orders.filter(job => job.fabric === id && job.startHour === hour)
      .reduce((n, job) => n + job.hosts, free));
}

test('S1-01 deadline fixture releases the hold before dispatch', () => {
  const [first, second] = pairs[0].offers;
  assert.deepEqual(beforeDispatch(first, 0), [91, 31]);
  assert.deepEqual(beforeDispatch(second, 0), [59, 63]);
  assert.deepEqual(beforeDispatch(first, 1), [35, 31]);
  assert.deepEqual(beforeDispatch(second, 1), [63, 3]);
});

test('S1-02 through S1-06, S1-10 and S1-11 reconcile all Pair fixtures', () => {
  for (const result of pairs) reconcile(result);
  const reuse = pairs.find(row => row.caseId === 'reuse');
  assert.deepEqual(beforeDispatch(reuse.offers[0], 365), [95, 31]);
  for (const result of pairs.slice(0, 7)) {
    for (const offer of result.offers) assert.equal(share(offer), offer.completedCount === 1 ? 2381 : 4762);
  }
});

// Verify published hundredths of a percent without adding a reader field.
function share({billedGpuHours, installedGpuHours}) {
  return Math.round(10000 * billedGpuHours / installedGpuHours);
}

test('S1-07 and S1-08 Singles fixtures distinguish equal demand and no demand', () => {
  for (const result of [steady, burst, empty]) reconcile(result);
  assert.deepEqual(steady.offers.map(share), [10000, 7937, 5263, 3937]);
  assert.deepEqual(burst.offers.map(share), [5000, 5000, 5000, 3937]);
  assert.deepEqual(empty.offers.map(share), [0, 0, 0, 0]);
  assert.deepEqual([steady, burst, empty].map(result =>
    result.offers.find(o => o.fit === 'all')?.fabrics[0].installedHosts), [63, 127, undefined]);
});

test('S1-10 and S1-11 negative controls detect corrupt fixtures independently of golden equality', () => {
  function detects(caseId, mutate, reason) {
    const sample = structuredClone(fixtures.find(row => row.caseId === caseId));
    mutate(sample.offers[0]);
    assert.throws(() => reconcile(sample), reason);
  }
  detects('deadline', o => o.orders[1].largestFreeHosts += 31, /single fabric residual/);
  detects('late', o => o.ledger[1].fabrics[0].held = 0, /held hosts/);
  detects('tight', o => o.orders[1].status = 'denied', /disposition/);
  detects('short', o => o.ledger.splice(2, 1), /missing disposition boundary/);
  detects('reuse', o => {
    Object.assign(o.orders[1], served('A', 364, 729));
    o.ledger = ledger(uneven, [[0,60,0,4], [1,60,0], [364,120,0], [365,60,0], [729,0,0]]);
  }, /overlapping capacity/);
  detects('burst', o => o.ledger[1].fabrics[0].occupied++, /active hosts/);
  detects('steady', o => o.ledger[0].endHour--, /interval end/);
  detects('empty', o => o.billedGpuHours++, /billing/);
});

// Cloning drops symbol and non-enumerable properties. Check own keys in the
// original realm first, including nested arrays, independent of key order.
function checkKeys(actual, expected) {
  if (expected === null || typeof expected !== 'object') return;
  const keys = Reflect.ownKeys(expected);
  assert.deepEqual(new Set(Reflect.ownKeys(actual)), new Set(keys));
  for (const key of keys) checkKeys(actual[key], expected[key]);
}

function checkResult(actual, expected, message) {
  checkKeys(actual, expected);
  const value = structuredClone(actual);
  assert.deepEqual(value, expected, message);
  if (expected.offers) reconcile(value);
}

// Run the real CommonJS source in a fresh realm. Trap even caught attempts,
// including at module load. No storage, model, timer or network is supplied.
function isolatedReceiver(filename) {
  const source = fs.readFileSync(filename, 'utf8');
  assert.doesNotMatch(source, /\bimport\s*\(/, 'dynamic import');
  const attempts = [];
  const context = vm.createContext({structuredClone}, {codeGeneration: {strings: false, wasm: false}});
  for (const name of ['require', 'process', 'fetch', 'console', 'localStorage', 'sessionStorage',
    'indexedDB', 'WebSocket', 'XMLHttpRequest', 'setTimeout', 'setInterval', 'setImmediate']) {
    const forbidden = () => {
      attempts.push(name);
      throw new Error('S1 forbidden access to ' + name);
    };
    Object.defineProperty(context, name, {get: forbidden, set: forbidden});
  }
  vm.runInContext(`
    const module = { exports: {} };
    (function (exports, module) {
      ${source}
    }).call(module.exports, module.exports, module);
  `, context, {filename});
  assert.deepEqual(attempts, []);
  assert.equal(typeof contextValue('module.exports.compareSchedule'), 'function');

  function contextValue(expression) {
    return vm.runInContext(expression, context);
  }
  return (expression, expected) => {
    const input = contextValue(expression);
    const before = structuredClone(input);
    const result = contextValue('module.exports.compareSchedule')(input);
    assert.deepEqual(attempts, []);
    assert.deepEqual(structuredClone(input), before, 'request changed');
    // Normalize realm prototypes for strict comparison, retaining undefined
    // properties and numeric types. Never stringify receiver output.
    checkResult(result, expected, expression);
    return result;
  };
}

const request = caseId => `({version:"S1", caseId:"${caseId}"})`;

test('S1-01 through S1-12 require the actual isolated schedule receiver', async t => {
  const filename = path.resolve(__dirname, '../lib/explorer/schedule.js');
  assert.ok(fs.existsSync(filename),
    'BLOCKED: lib/explorer/schedule.js absent. No S1 behavior or invalid-schedule fault has been tested.');
  const check = isolatedReceiver(filename);

  await t.test('S1-09 shape and version precede unsupported case IDs, errors contain only code', () => {
    for (const input of [
      'null', 'false', '42', '"deadline"', '[]', '[{version:"S1",caseId:"deadline"}]',
      '({})', '({version:"S1"})', '({caseId:"deadline"})',
      'Object.create({version:"S1",caseId:"deadline"})',
      '({version:["S1"],caseId:"deadline"})', '({version:"S1",caseId:["deadline"]})',
      '({version:1,caseId:"deadline"})', '({version:"S1",caseId:null})',
      '({version:"S1",caseId:0})', '({version:"S2",caseId:"deadline"})',
      '({version:"S2",caseId:"purchase"})', '({version:"S1",caseId:"purchase",hosts:32})',
      '({version:"S1",caseId:"deadline",releaseHour:0})'
    ]) check(input, {error: 'invalid-request'});
    for (const id of ['purchase', 'custom', 'edited-calendar', 'fabricated', 'deadline ', 'DEADLINE',
      '', 'constructor', '__proto__']) check(request(id), {error: 'unsupported-case'});
  });

  for (const fixture of fixtures) {
    await t.test('S1-10 through S1-12 exact results and fresh calls for ' + fixture.caseId, () => {
      const first = check(request(fixture.caseId), fixture);
      const again = check('Object.freeze(' + request(fixture.caseId) + ')', fixture);
      assert.notEqual(first, again);
      for (const [index, offer] of first.offers.entries()) {
        assert.notEqual(offer.orders, again.offers[index].orders);
        assert.notEqual(offer.ledger, again.offers[index].ledger);
        // Frozen results are fine. A successful write must stay local.
        Reflect.set(offer.fabrics[0], 'installedHosts', 0);
        Reflect.set(offer.ledger[0].fabrics[0], 'free', 999);
        if (offer.orders.length) Reflect.set(offer.orders[0], 'status', 'edited');
      }
      checkResult(again, fixture);
      check(request(fixture.caseId), fixture);
    });
  }

  await t.test('S1-08 deadline → late → deadline preserves earlier results', () => {
    const first = check('({caseId:"deadline", version:"S1"})', pairs[0]);
    check(request('late'), pairs[1]);
    checkResult(first, pairs[0]);
    check(request('deadline'), pairs[0]);
    checkResult(first, pairs[0]);
  });
});
