'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const example = {hosts: 256, groupsA: 2, groupsB: 4, singles: 99, singleHours: 365,
  multi: 1, width: 128, multiHours: 365};

function compare(changes = {}) {
  const {compareMix} = require('../lib/explorer/mix');
  const input = {...example, ...changes};
  const result = compareMix(input);
  const swapped = compareMix({...input, groupsA: input.groupsB, groupsB: input.groupsA});
  assert.deepEqual(swapped, {...result, layouts: result.layouts.slice().reverse()});
  return result;
}

test('M1: four fabrics admit 99 of 100 orders but under half the requested GPU-hours', () => {
  assert.deepEqual(compare(), {
    orders: 100, requested: 662840, horizon: 365, installed: 747520,
    layouts: [
      {groups: 2, capacity: 128, singles: 99, multi: 1, served: 662840, denied: 0, idle: 84680},
      {groups: 4, capacity: 64, singles: 99, multi: 0, served: 289080, denied: 373760, idle: 458440}
    ]
  });
});

test('M2: a short priority order displaces long singles at the common start', () => {
  assert.deepEqual(compare({singles: 256, singleHours: 730, multiHours: 1}), {
    orders: 257, requested: 1496064, horizon: 730, installed: 1495040,
    layouts: [
      {groups: 2, capacity: 128, singles: 128, multi: 1, served: 748544, denied: 747520, idle: 746496},
      {groups: 4, capacity: 64, singles: 256, multi: 0, served: 1495040, denied: 1024, idle: 0}
    ]
  });
});

test('M3: two gaps of 48 hosts admit 96 singles but no third 80-host order', () => {
  const {layouts} = compare({groupsB: 1, multi: 3, width: 80, singles: 97, singleHours: 1, multiHours: 1});
  assert.deepEqual(layouts, [
    {groups: 2, capacity: 128, singles: 96, multi: 2, served: 2048, denied: 648, idle: 0},
    {groups: 1, capacity: 256, singles: 16, multi: 3, served: 2048, denied: 648, idle: 0}
  ]);
});

test('M4: only requested orders set the horizon, even if declined', () => {
  assert.deepEqual(compare({singles: 0, multi: 0}), {
    orders: 0, requested: 0, horizon: 0, installed: 0,
    layouts: [2, 4].map(groups => ({groups, capacity: 256 / groups,
      singles: 0, multi: 0, served: 0, denied: 0, idle: 0}))
  });
  assert.equal(compare({multi: 0, singleHours: 2}).horizon, 2);
  assert.equal(compare({singles: 0, multiHours: 3}).horizon, 3);
  const declined = compare({width: 257, multiHours: 730});
  assert.equal(declined.horizon, 730);
  assert.equal(declined.layouts[0].idle, 1495040 - 289080);
});

test('M5: reject missing, extra or invalid fields even with no demand', () => {
  const {compareMix} = require('../lib/explorer/mix');
  const empty = {...example, singles: 0, multi: 0};
  const bounds = {hosts: [128, 768, 8192], groupsA: [0, 3, 32], groupsB: [0, 3, 32],
    singles: [-1, 10001], multi: [-1, 10001], width: [1, 4097], singleHours: [0, 731], multiHours: [0, 731]};
  for (const input of [undefined, null, {...empty, extra: 0}]) assert.throws(() => compareMix(input), RangeError);
  for (const [key, invalid] of Object.entries(bounds)) {
    const missing = {...empty};
    delete missing[key];
    assert.throws(() => compareMix(missing), RangeError, key);
    for (const value of [...invalid, String(empty[key]), empty[key] + 0.5, NaN, Infinity, null]) {
      assert.throws(() => compareMix({...empty, [key]: value}), RangeError, key + '=' + value);
    }
  }
});

test('M6: identical layouts conserve integer GPU-hours through both width limits', () => {
  for (const groups of [1, 2, 4, 8, 16]) {
    const hosts = 256 * groups;
    for (const width of [2, 256, 257, 4096]) {
      const result = compare({hosts, groupsA: groups, groupsB: groups, width,
        singles: 10000, multi: 10000, singleHours: 730, multiHours: 730});
      const requested = 10000 * (1 + width) * 8 * 730;
      const installed = hosts * 8 * 730;
      const layout = {groups, capacity: 256, singles: width > 256 ? hosts : 0,
        multi: width > 256 ? 0 : hosts / width, served: installed, denied: requested - installed, idle: 0};
      assert.deepEqual(result, {orders: 20000, requested, installed, horizon: 730, layouts: [layout, layout]});
    }
  }
});

function policies(changes = {}) {
  const {comparePolicies, compareMix} = require('../lib/explorer/mix');
  const input = {...example, ...changes};
  const result = comparePolicies(input);
  const {base, packed, spread} = result;
  assert.deepEqual(base, compareMix(input));
  const reverse = rows => rows.slice().reverse();
  assert.deepEqual(comparePolicies({...input, groupsA: input.groupsB, groupsB: input.groupsA}),
    {base: {...base, layouts: reverse(base.layouts)}, packed: reverse(packed), spread: reverse(spread)});
  for (const row of [...base.layouts, ...packed, ...spread]) {
    assert.equal(row.served + row.denied, base.requested);
    assert.equal(row.served + row.idle, base.installed);
  }
  return [base.layouts, packed, spread];
}

for (const [name, changes, packedFree, spreadFree, served, multi, smallServed] of [
  ['P1: spreading blocks a full-fabric order', {}, [29, 128], [78, 79],
    [662840, 662840, 289080], [1, 1, 0], 289080],
  ['P2: long singles displace a short order', {singles: 256, singleHours: 730, multiHours: 1},
    [0, 0], [0, 0], [748544, 1495040, 1495040], [1, 0, 0], 1495040],
  ['P3: equal order counts hide rejected long demand', {singles: 129, singleHours: 1},
    [0, 127], [63, 64], [374784, 1032, 1032], [1, 0, 0], 1032],
  ['P4: spreading leaves room for both orders', {singles: 96, multi: 2, width: 80},
    [32, 128], [80, 80], [747520, 513920, 747520], [2, 1, 2], 280320]
]) {
  test(name, () => {
    const rows = policies(changes);
    assert.deepEqual(rows[1][0].free, packedFree);
    assert.deepEqual(rows[2][0].free, spreadFree);
    assert.deepEqual(rows.map(([a]) => a.served), served);
    assert.deepEqual(rows.map(([a]) => a.multi), multi);
    const singles = changes.singles ?? example.singles;
    assert.deepEqual(rows.map(([a]) => a.singles), [Math.min(128, singles), singles, singles]);
    for (const [, b] of rows) {
      assert.equal(b.singles, singles);
      assert.equal(b.multi, 0);
      assert.equal(b.served, smallServed);
    }
  });
}

test('P5: identical layouts, no demand, bounds and invalid requests', () => {
  const {comparePolicies} = require('../lib/explorer/mix');
  const empty = {...example, singles: 0, multi: 0, groupsB: 2};
  for (const changes of [empty, {...empty, width: 4096, multi: 10000},
    {...empty, hosts: 4096, singles: 10000, singleHours: 730, multi: 10000, width: 4096, multiHours: 730}]) {
    const [base, packed, spread] = policies(changes);
    assert.deepEqual(base[0], base[1]);
    const free = changes.singles ? [0, 0] : [128, 128];
    for (const rows of [packed, spread]) assert.deepEqual(rows, base.map(row => ({...row, free})));
  }
  for (const input of [null, {}, {...empty, extra: 1}, {...empty, hosts: 768}, {...empty, groupsA: 3},
    {...empty, width: 1}, {...empty, width: 4097}, {...empty, singles: -1}, {...empty, multi: 10001},
    {...empty, singleHours: 0}, {...empty, multiHours: 731}, {...empty, singles: '0'}, {...empty, multi: 0.5}]) {
    assert.throws(() => comparePolicies(input), RangeError);
  }
});

test('P6: assign individual hosts in fabric order or round robin before fitting whole orders', () => {
  for (const singles of [0, 1, 47, 128, 253, 257]) {
    for (const width of [2, 15, 16, 17, 60, 256]) {
      const [, packed, spread] = policies({groupsA: 1, groupsB: 16, singles, width,
        multi: 21, singleHours: 3, multiHours: 7});
      for (const rows of [packed, spread]) {
        for (const [i, groups] of [1, 16].entries()) {
          const capacity = 256 / groups;
          const fabrics = Array.from({length: groups}, () => Array(capacity).fill(0));
          let small = 0;
          while (small < singles && small < 256) {
            const fabric = rows === packed ? fabrics.find(f => f.includes(0)) : fabrics[small % groups];
            fabric[fabric.indexOf(0)] = 3;
            small++;
          }
          const free = fabrics.map(f => f.filter(hours => !hours).length);
          let large = 0;
          while (large < 21) {
            const fabric = fabrics.find(f => f.filter(hours => !hours).length >= width);
            if (!fabric) break;
            for (let host = 0; host < width; host++) fabric[fabric.indexOf(0)] = 7;
            large++;
          }
          const served = fabrics.flat().reduce((sum, hours) => sum + 8 * hours, 0);
          assert.deepEqual(rows[i], {groups, capacity, free, singles: small, multi: large, served,
            denied: 8 * (3 * singles + 7 * width * 21) - served, idle: 8 * 256 * 7 - served});
        }
      }
    }
  }
});

const {compareArrival} = require('../lib/explorer/mix');
const batch = {...example, singles: 96, singleHours: 12, multi: 2, width: 80, multiHours: 48};
const later = {at: 12, width: 128, hours: 48};

for (const [name, at, priority, packed] of [
  ['T1: no early release', 11, [[0, 0], null, 70656], [[32, 48], null, 39936]],
  ['T2: singles expire before admission', 12, [[48, 48], null, 70656], [[128, 48], 1, 89088]],
  ['T3: all expire without retrying declined orders', 48, [[128, 128], 1, 119808], [[128, 128], 1, 89088]]
]) {
  test(name, () => {
    const row = (free, fabric, served) => ({free, fabric, served, denied: 119808 - served});
    const small = row(at === 11 ? [0, 32, 64, 64] : [64, 64, 64, 64], null, 9216);
    assert.deepEqual(compareArrival(batch, {...later, at}), {
      requested: 119808,
      multiFirst: [row(...priority), small],
      packed: [row(...packed), small],
      spread: [row(...priority), at === 11 ? row([40, 40, 40, 40], null, 9216) : small]
    });
  });
}

test('T4: packing recovers the lost 80-host booking after 30 hours of service', () => {
  for (const hours of [29, 30]) {
    const {multiFirst, packed, spread} = compareArrival(batch, {...later, hours});
    assert.equal(packed[0].fabric, 1);
    assert.deepEqual([multiFirst[0].served, packed[0].served, spread[0].served],
      [70656, hours === 29 ? 69632 : 70656, 70656]);
  }
});

test('T5: empty batch, full duration at the hour limit, oversize, swaps and validation', () => {
  const empty = {...batch, singles: 0, multi: 0};
  assert.deepEqual(compareArrival(empty, {at: 1, width: 1, hours: 1}).packed[0],
    {free: [128, 128], fabric: 1, served: 8, denied: 0});
  const full = {...batch, hosts: 4096, groupsA: 1, singles: 4096, singleHours: 730, multi: 0};
  const result = compareArrival(full, {at: 730, width: 4096, hours: 730});
  const demand = 4096 * 8 * 730;
  assert.equal(result.requested, 2 * demand);
  const swapped = compareArrival({...batch, groupsA: 4, groupsB: 2}, later);
  const original = compareArrival(batch, later);
  for (const key of ['multiFirst', 'packed', 'spread']) {
    assert.deepEqual(result[key], [
      {free: [4096], fabric: 1, served: 2 * demand, denied: 0},
      {free: [1024, 1024, 1024, 1024], fabric: null, served: demand, denied: demand}
    ]);
    assert.deepEqual(swapped[key], original[key].slice().reverse());
  }
  for (const input of [null, {}, {...batch, groupsB: 3}, {...batch, width: 1}, {...batch, extra: 1}]) {
    assert.throws(() => compareArrival(input, later), RangeError);
  }
  for (const order of [undefined, null, {}, {...later, extra: 0}]) {
    assert.throws(() => compareArrival(empty, order), RangeError);
  }
  for (const key of Object.keys(later)) {
    const missing = {...later};
    delete missing[key];
    assert.throws(() => compareArrival(empty, missing), RangeError);
    for (const value of [0, key === 'width' ? 4097 : 731, '1', 1.5, NaN, Infinity, null]) {
      assert.throws(() => compareArrival(empty, {...later, [key]: value}), RangeError);
    }
  }
});

test('T6: replay host expiry times for each priority and conserve requested GPU-hours', () => {
  for (const [singleHours, multiHours] of [[3, 7], [7, 3]]) {
    for (const [singles, width, at, nextWidth] of [[33, 15, 2, 2], [129, 80, 2, 40], [97, 40, 3, 32], [257, 17, 6, 1]]) {
      const input = {...batch, singles, singleHours, multi: 5, width, multiHours};
      const result = compareArrival(input, {at, width: nextWidth, hours: 9});
      assert.equal(result.requested, 8 * (singles * singleHours + 5 * width * multiHours + nextWidth * 9));
      for (const key of ['multiFirst', 'packed', 'spread']) {
        for (const [i, groups] of [2, 4].entries()) {
          const hosts = Array.from({length: groups}, () => []);
          function reserve(count, size, hours) {
            for (let n = 0; n < count; n++) {
              const index = key === 'spread' && size === 1 ? n % groups
                : hosts.findIndex(f => f.length + size <= 256 / groups);
              if (index < 0 || hosts[index].length === 256 / groups) break;
              hosts[index].push(...Array(size).fill(hours));
            }
          }
          if (key === 'multiFirst') reserve(5, width, multiHours);
          reserve(singles, 1, singleHours);
          if (key !== 'multiFirst') reserve(5, width, multiHours);
          const free = hosts.map(f => 256 / groups - f.filter(end => end > at).length);
          const fabric = free.findIndex(count => count >= nextWidth) + 1 || null;
          const served = 8 * hosts.flat().reduce((sum, end) => sum + end, fabric ? nextWidth * 9 : 0);
          assert.deepEqual(result[key][i], {free, fabric, served, denied: result.requested - served});
        }
      }
    }
  }
});

const {compareArrivals} = require('../lib/explorer/mix');
const sequence = [later, ...[48, 49, 60].map(at => ({at, width: 128, hours: 24}))];

test('Q1: successive orders change the lead twice as earlier bookings expire', () => {
  const expected = [
    [119808, [[48, 48], null, 70656], [[128, 48], 1, 89088]],
    [144384, [[128, 128], 1, 95232], [[0, 128], 2, 113664]],
    [168960, [[0, 128], 2, 119808], [[0, 0], null, 113664]],
    [193536, [[0, 0], null, 119808], [[128, 0], 1, 138240]]
  ].map(([requested, priority, packed]) => {
    const row = (free, fabric, served) => ({free, fabric, served, denied: requested - served});
    const small = row([64, 64, 64, 64], null, 9216);
    return {requested, multiFirst: [row(...priority), small], packed: [row(...packed), small],
      spread: [row(...priority), small]};
  });
  assert.deepEqual(compareArrivals(batch, sequence), expected);
});

test('Q2: replaying a prefix or editing future demand preserves earlier decisions', () => {
  const steps = compareArrivals(batch, sequence);
  assert.deepEqual(steps[0], compareArrival(batch, later));
  for (let n = 1; n < sequence.length; n++) {
    const prefix = sequence.slice(0, n);
    assert.deepEqual(compareArrivals(batch, prefix), steps.slice(0, n));
    const edited = compareArrivals(batch, [...prefix, {...sequence[n], width: 1, hours: 730}]);
    assert.deepEqual(edited.slice(0, n), steps.slice(0, n));
  }
  const early = compareArrivals(batch, [...sequence.slice(0, 3), {...sequence[3], at: 59}]);
  assert.deepEqual(early.slice(0, 3), steps.slice(0, 3));
  for (const key of ['multiFirst', 'packed', 'spread']) {
    const served = key === 'packed' ? 113664 : 119808;
    assert.deepEqual(early[3][key][0], {free: [0, 0], fabric: null, served, denied: 193536 - served});
  }
});

test('Q3: tied orders run in list order, declines occupy nothing and exact expiry frees hosts', () => {
  const orders = [[1, 100], [1, 129], [1, 28], [2, 128], [3, 128]]
    .map(([at, width]) => ({at, width, hours: 2}));
  const steps = compareArrivals({...batch, singles: 0, multi: 0}, orders);
  assert.deepEqual(steps.map(step => step.spread[0]), [
    {free: [128, 128], fabric: 1, served: 1600, denied: 0},
    {free: [28, 128], fabric: null, served: 1600, denied: 2064},
    {free: [28, 128], fabric: 1, served: 2048, denied: 2064},
    {free: [0, 128], fabric: 2, served: 4096, denied: 2064},
    {free: [128, 0], fabric: 1, served: 6144, denied: 2064}
  ]);
  assert.notEqual(steps[1].spread[0].free, steps[2].spread[0].free);
  assert.notEqual(steps[0].spread[0].free, steps[0].packed[0].free);
});

test('Q4: validate dense ordered lists and conserve full durations through eight steps', () => {
  const orders = Array(8).fill({at: 730, width: 64, hours: 730});
  for (const invalid of [null, later, [], [later, , later], [later, null], [later, {...later, extra: 1}],
    [later, {...later, hours: 0}], [sequence[1], later], [...orders, orders[0]]]) {
    assert.throws(() => compareArrivals(batch, invalid), RangeError);
  }
  assert.throws(() => compareArrivals({...batch, groupsA: 3}, orders), RangeError);
  const steps = compareArrivals(batch, orders);
  const swapped = compareArrivals({...batch, groupsA: 4, groupsB: 2}, orders);
  assert.equal(steps.length, 8);
  for (const [i, step] of steps.entries()) {
    assert.equal(step.requested, 70656 + (i + 1) * 64 * 8 * 730);
    for (const key of ['multiFirst', 'packed', 'spread']) {
      assert.deepEqual(swapped[i][key], step[key].slice().reverse());
      for (const row of step[key]) assert.equal(row.served + row.denied, step.requested);
    }
  }
  assert.equal(steps[7].multiFirst[0].served, 70656 + 256 * 8 * 730);
});

test('Q5: replay individual host expiry times across overlapping orders', () => {
  const orders = [[1, 7, 60], [12, 40, 4], [13, 9, 35], [16, 48, 2], [48, 64, 12],
    [48, 1, 1], [49, 32, 3], [61, 128, 6]].map(([at, width, hours]) => ({at, width, hours}));
  const steps = compareArrivals(batch, orders);
  // Initial occupied hosts by fabric, split by expiry at hours 12 and 48.
  for (const [key, singles, multi] of [
    ['multiFirst', [48, 48], [80, 80]], ['packed', [96, 0], [0, 80]], ['spread', [48, 48], [80, 80]],
    ['multiFirst', [64, 32, 0, 0], [0, 0, 0, 0]], ['packed', [64, 32, 0, 0], [0, 0, 0, 0]],
    ['spread', [24, 24, 24, 24], [0, 0, 0, 0]]
  ]) {
    const hosts = singles.map((count, i) => Array(256 / singles.length).fill(0)
      .fill(12, 0, count).fill(48, count, count + multi[i]));
    let served = hosts.flat().reduce((sum, end) => sum + 8 * end, 0);
    let requested = 70656;
    for (const [i, {at, width, hours}] of orders.entries()) {
      const free = hosts.map(group => group.filter(end => end <= at).length);
      const fabric = free.findIndex(count => count >= width) + 1 || null;
      if (fabric) {
        const group = hosts[fabric - 1];
        for (let n = 0; n < width; n++) group[group.findIndex(end => end <= at)] = at + hours;
        served += 8 * width * hours;
      }
      requested += 8 * width * hours;
      assert.deepEqual(steps[i][key][singles.length === 2 ? 0 : 1],
        {free, fabric, served, denied: requested - served});
    }
  }
});

const {compareFits} = require('../lib/explorer/mix');
const initial = {...example, singles: 0, width: 80, multiHours: 3};
const bookings = [[1, 96, 4], [3, 32, 12], [4, 128, 24], [5, 128, 12]]
  .map(([at, width, hours]) => ({at, width, hours}));

test('F1: best fit preserves a whole fabric for the longer booking', () => {
  const {first, best} = compareFits(initial, bookings);
  assert.deepEqual(first, compareArrivals(initial, bookings));
  for (const steps of [first, best]) {
    assert.deepEqual(steps.map(step => step.requested), [4992, 8064, 32640, 44928]);
    for (const key of ['multiFirst', 'packed', 'spread']) {
      const rows = steps.map(step => step[key][0]);
      assert.deepEqual(rows.map(r => [r.free, r.fabric, r.served]), [
        [[48, 128], 2, 4992], [[128, 32], steps === best ? 2 : 1, 8064],
        ...(steps === best ? [[[128, 0], 1, 32640], [[0, 96], null, 32640]]
          : [[[96, 32], null, 8064], [[96, 128], 2, 20352]])
      ]);
      assert.deepEqual(steps.map(step => step[key][1].served), [0, 3072, 3072, 3072]);
    }
  }
});

test('F2: reducing order three to 96 hosts reverses the advantage', () => {
  const orders = bookings.with(2, {...bookings[2], width: 96});
  const {first, best} = compareFits(initial, orders);
  assert.deepEqual(first, compareArrivals(initial, orders));
  assert.deepEqual(first[3].multiFirst[0], {free: [0, 128], fabric: 2, served: 38784, denied: 0});
  assert.deepEqual(best[3].multiFirst[0], {free: [32, 96], fabric: null, served: 26496, denied: 12288});
  for (const steps of [first, best]) assert.equal(steps[3].multiFirst[1].served, 3072);
});

test('F3: release before ties, take the lowest index and leave declines unallocated', () => {
  const orders = [[1, 128], [1, 128], [3, 129], [3, 128], [3, 128]]
    .map(([at, width]) => ({at, width, hours: 2}));
  const fits = compareFits({...initial, multi: 0}, orders);
  for (const steps of [fits.first, fits.best]) {
    assert.deepEqual(steps.map(step => step.packed[0].fabric), [1, 2, null, 1, 2]);
    assert.deepEqual(steps[4].packed[0], {free: [0, 128], fabric: 2, served: 8192, denied: 2064});
  }
});

test('F4: validate both replays and keep independent snapshots across prefixes and layout swaps', () => {
  const fits = compareFits(initial, bookings);
  const prefix = compareFits(initial, bookings.slice(0, 2));
  const swapped = compareFits({...initial, groupsA: 4, groupsB: 2}, bookings);
  const seen = new Set();
  for (const rule of ['first', 'best']) {
    assert.deepEqual(fits[rule].slice(0, 2), prefix[rule]);
    for (const [i, step] of fits[rule].entries()) {
      for (const key of ['multiFirst', 'packed', 'spread']) {
        assert.deepEqual(swapped[rule][i][key], step[key].slice().reverse());
        for (const row of step[key]) {
          assert.equal(row.served + row.denied, step.requested);
          assert.ok(!seen.has(row.free));
          seen.add(row.free);
        }
      }
    }
  }
  assert.throws(() => compareFits({...initial, groupsA: 3}, bookings), RangeError);
  for (const invalid of [null, [], [later, , later], [later, bookings[0]], Array(9).fill(later),
    [null], [{...later, extra: 1}]]) assert.throws(() => compareFits(initial, invalid), RangeError);
  for (const [key, max] of [['at', 730], ['width', 4096], ['hours', 730]]) {
    for (const value of [0, 1.5, '1', max + 1]) {
      assert.throws(() => compareFits(initial, [{...later, [key]: value}]), RangeError);
    }
  }
});

test('F5: best fit matches individual host expiry times across eight arrivals', () => {
  const orders = [[1, 7, 60], [12, 40, 4], [13, 9, 35], [16, 48, 2], [48, 64, 12],
    [48, 1, 1], [49, 32, 3], [730, 4096, 730]].map(([at, width, hours]) => ({at, width, hours}));
  const {first, best} = compareFits(batch, orders);
  assert.deepEqual(first, compareArrivals(batch, orders));
  // Q5's initial single and wide host counts expire at hours 12 and 48.
  for (const [key, singles, multi] of [
    ['multiFirst', [48, 48], [80, 80]], ['packed', [96, 0], [0, 80]], ['spread', [48, 48], [80, 80]],
    ['multiFirst', [64, 32, 0, 0], [0, 0, 0, 0]], ['packed', [64, 32, 0, 0], [0, 0, 0, 0]],
    ['spread', [24, 24, 24, 24], [0, 0, 0, 0]]
  ]) {
    const hosts = singles.map((count, i) => Array(256 / singles.length).fill(0)
      .fill(12, 0, count).fill(48, count, count + multi[i]));
    let served = hosts.flat().reduce((sum, end) => sum + 8 * end, 0);
    let requested = 70656;
    for (const [i, {at, width, hours}] of orders.entries()) {
      const free = hosts.map(group => group.filter(end => end <= at).length);
      const tightest = Math.min(...free.filter(count => count >= width));
      const fabric = free.indexOf(tightest) + 1 || null;
      if (fabric) {
        const group = hosts[fabric - 1];
        for (let n = 0; n < width; n++) group[group.findIndex(end => end <= at)] = at + hours;
        served += width * 8 * hours;
      }
      requested += width * 8 * hours;
      assert.equal(best[i].requested, requested);
      assert.deepEqual(best[i][key][singles.length === 2 ? 0 : 1],
        {free, fabric, served, denied: requested - served});
    }
  }
});

const {compareExpiry} = require('../lib/explorer/mix');
const opening = {...initial, singleHours: 730};
const reservations = [[1, 64, 11], [2, 32, 10], [3, 128, 24], [4, 64, 24]]
  .map(([at, width, hours]) => ({at, width, hours}));

test('E1: adding no time to fabric two leaves fabric one clear at hour three', () => {
  const {best, expiry} = compareExpiry(opening, reservations);
  for (const steps of [best, expiry]) {
    assert.deepEqual(steps.map(step => step.requested), [7552, 10112, 34688, 46976]);
    for (const key of ['multiFirst', 'packed', 'spread']) {
      assert.deepEqual(steps.map(step => step[key][1].served), [5632, 8192, 8192, 20480]);
      const rows = steps.map(step => step[key][0]);
      assert.deepEqual(rows.map(r => [r.free, r.clearAt, r.added, r.fabric, r.served]), [
        [[48, 128], [3, 1], [null, 11], 2, 7552],
        [[48, 64], [3, 12], [9, 0], steps === best ? 1 : 2, 10112],
        ...(steps === best ? [
          [[96, 64], [12, 12], [null, null], null, 10112],
          [[96, 64], [12, 12], [16, 16], 2, 22400]
        ] : [
          [[128, 32], [3, 12], [24, null], 1, 34688],
          [[0, 32], [27, 12], [null, null], null, 34688]
        ])
      ]);
    }
  }
});

test('E2: editing only the third width reverses the result without changing the prefix', () => {
  const original = compareExpiry(opening, reservations);
  const prefix = compareExpiry(opening, reservations.slice(0, 2));
  const edited = compareExpiry(opening, reservations.with(2, {...reservations[2], width: 96}));
  for (const rule of ['best', 'expiry']) {
    assert.deepEqual(original[rule].slice(0, 2), prefix[rule]);
    assert.deepEqual(edited[rule].slice(0, 2), prefix[rule]);
    assert.equal(edited[rule][3].requested, 40832);
    assert.equal(edited[rule][3].multiFirst[1].served, 20480);
  }
  assert.deepEqual(edited.best[3].multiFirst[0], {free: [0, 64], clearAt: [27, 12],
    added: [null, 16], fabric: 2, served: 40832, denied: 0});
  assert.deepEqual(edited.expiry[3].multiFirst[0], {free: [32, 32], clearAt: [27, 12],
    added: [null, null], fabric: null, served: 28544, denied: 12288});
});

test('E3: break equal extensions by free space then index, releasing before same-hour admissions', () => {
  const orders = [[1, 48, 19], [1, 96, 9], [1, 16, 1], [1, 129, 730], [10, 128, 2], [21, 1, 1]]
    .map(([at, width, hours]) => ({at, width, hours}));
  const {expiry} = compareExpiry({...opening, multi: 0}, orders);
  const rows = expiry.map(step => step.packed[0]);
  assert.deepEqual(rows.map(r => r.fabric), [1, 2, 2, null, 2, 1]);
  assert.deepEqual(rows[2].clearAt, [20, 10]);
  assert.deepEqual(rows[2].added, [0, 0]);
  assert.deepEqual(rows[4].free, [80, 128]);
  assert.deepEqual(rows[4].clearAt, [20, 10]);
  assert.deepEqual(rows[5].clearAt, [21, 21]);
});

test('E4: preserve bounds, independent arrays, layout swaps, best fit and GPU-hour totals', () => {
  for (const invalid of [null, [], [later, , later], [later, bookings[0]], Array(9).fill(later),
    [null], [{...later, extra: 1}]]) assert.throws(() => compareExpiry(opening, invalid), RangeError);
  for (const input of [{...opening, groupsA: 3}, {...opening, extra: 1}]) {
    assert.throws(() => compareExpiry(input, reservations), RangeError);
  }
  for (const [key, max] of [['at', 730], ['width', 4096], ['hours', 730]]) {
    for (const value of [0, 1.5, '1', max + 1]) {
      assert.throws(() => compareExpiry(opening, [{...later, [key]: value}]), RangeError);
    }
  }
  const result = compareExpiry(opening, reservations);
  const swapped = compareExpiry({...opening, groupsA: 4, groupsB: 2}, reservations);
  const {best} = compareFits(opening, reservations);
  const seen = new Set();
  for (const rule of ['best', 'expiry']) {
    for (const [i, step] of result[rule].entries()) {
      for (const key of ['multiFirst', 'packed', 'spread']) {
        assert.deepEqual(swapped[rule][i][key], step[key].slice().reverse());
        for (const [j, {clearAt, added, ...row}] of step[key].entries()) {
          if (rule === 'best') assert.deepEqual(row, best[i][key][j]);
          assert.equal(row.served + row.denied, step.requested);
          for (const vector of [row.free, clearAt, added]) {
            assert.ok(!seen.has(vector));
            seen.add(vector);
          }
        }
      }
    }
  }
});

test('E5: check release timing against individual host end times through eight orders', () => {
  const orders = [[1, 7, 60], [12, 40, 4], [13, 9, 35], [16, 48, 2], [48, 64, 12],
    [48, 1, 1], [49, 32, 3], [730, 4096, 730]].map(([at, width, hours]) => ({at, width, hours}));
  const {expiry} = compareExpiry(batch, orders);
  // Initial hosts by fabric with end times 12 and 48 respectively, as in Q5.
  for (const [key, singles, multi] of [
    ['multiFirst', [48, 48], [80, 80]], ['packed', [96, 0], [0, 80]], ['spread', [48, 48], [80, 80]],
    ['multiFirst', [64, 32, 0, 0], [0, 0, 0, 0]], ['packed', [64, 32, 0, 0], [0, 0, 0, 0]],
    ['spread', [24, 24, 24, 24], [0, 0, 0, 0]]
  ]) {
    const hosts = singles.map((count, i) => Array(256 / singles.length).fill(0)
      .fill(12, 0, count).fill(48, count, count + multi[i]));
    let served = hosts.flat().reduce((sum, end) => sum + 8 * end, 0);
    let requested = 70656;
    for (const [i, {at, width, hours}] of orders.entries()) {
      const free = hosts.map(group => group.filter(end => end <= at).length);
      const clearAt = hosts.map(group => Math.max(at, ...group));
      const added = clearAt.map((end, j) => free[j] < width ? null : Math.max(end, at + hours) - end);
      const [choice] = hosts.map((_, j) => j).filter(j => added[j] !== null)
        .sort((a, b) => added[a] - added[b] || free[a] - free[b] || a - b);
      const fabric = choice === undefined ? null : choice + 1;
      if (fabric) {
        hosts[choice].sort((a, b) => a - b).fill(at + hours, 0, width);
        served += width * 8 * hours;
      }
      requested += width * 8 * hours;
      assert.equal(expiry[i].requested, requested);
      assert.deepEqual(expiry[i][key][singles.length === 2 ? 0 : 1],
        {free, clearAt, added, fabric, served, denied: requested - served});
    }
  }
});

const {compareTurnaround} = require('../lib/explorer/mix');

test('T1: turnaround changes fixed-start admissions at the exact host thresholds', () => {
  for (const width of [96, 128]) {
    for (let held = 0; held <= 80; held++) {
      const {best, expiry} = compareTurnaround(width, held);
      for (const steps of [best, expiry]) {
        const timing = steps === expiry;
        const first = timing ? 128 : 96;
        const second = timing ? 32 : 64;
        const accepted = first - held >= width;
        const booked = 10112 + (accepted ? width * 24 * 8 : 0);
        const final = timing && accepted ? null : timing ? 1 : 2;
        for (const key of ['multiFirst', 'packed', 'spread']) {
          const third = steps[2][key][0];
          const fourth = steps[3][key][0];
          assert.deepEqual(third.free, [first - held, second]);
          assert.equal(third.fabric, accepted ? 1 : null);
          assert.equal(third.served, booked);
          assert.deepEqual(fourth.free, [first - (accepted ? width : 0), second]);
          assert.equal(fourth.fabric, final);
          assert.equal(fourth.served, booked + (final ? 64 * 24 * 8 : 0));
        }
      }
    }
  }
});

test('T2: reveal holds at hour three only on accepted openings and never bill them', () => {
  for (const width of [96, 128]) {
    const control = compareExpiry(initial, reservations.with(2, {...reservations[2], width}));
    assert.deepEqual(compareTurnaround(width, 0), {...control, unavailable: [0, 0]});
    for (let held = 1; held <= 80; held++) {
      const result = compareTurnaround(width, held);
      assert.deepEqual(result.unavailable, [8 * held, 0]);
      for (const rule of ['best', 'expiry']) {
        const steps = result[rule];
        assert.deepEqual(steps.slice(0, 2), control[rule].slice(0, 2));
        assert.deepEqual(steps.map(step => step.requested), control[rule].map(step => step.requested));
        for (const key of ['multiFirst', 'packed', 'spread']) {
          assert.deepEqual(steps.map(step => step[key][1]), control[rule].map(step => step[key][1]));
          for (const step of steps) {
            const {served, denied} = step[key][0];
            assert.equal(served + denied, step.requested);
          }
          const timing = rule === 'expiry';
          const fits = timing && width === 96 && held <= 32;
          assert.deepEqual(steps[2][key][0].clearAt, [timing ? 4 : 12, 12]);
          assert.deepEqual(steps[2][key][0].added, [fits ? 23 : null, null]);
          assert.deepEqual(steps[3][key][0].clearAt, [fits ? 27 : timing ? 4 : 12, 12]);
          assert.deepEqual(steps[3][key][0].added, timing ? [fits ? null : 24, null] : [16, 16]);
        }
      }
    }
  }
});

test('T3: validate turnaround inputs and isolate repeated runs', () => {
  for (const width of [undefined, null, '96', 95, 96.5, 127, 129, NaN]) {
    assert.throws(() => compareTurnaround(width, 0), RangeError);
  }
  for (const held of [undefined, null, false, '1', -1, 0.5, 81, NaN, Infinity]) {
    assert.throws(() => compareTurnaround(96, held), RangeError);
  }
  const run = compareTurnaround(96, 1);
  const expected = structuredClone(run);
  run.unavailable[0] = 0;
  run.best[2].packed[0].free[0] = 0;
  run.expiry[2].spread[0].added[0] = null;
  assert.deepEqual(compareTurnaround(96, 1), expected);
});

const {compareWindow} = require('../lib/explorer/mix');

test('Q1: a one-hour retry can recover a booking, replace the new arrival or fail', () => {
  for (const width of [96, 128]) {
    for (let held = 0; held <= 80; held++) {
      for (const priority of ['fixed', 'waiting', 'new']) {
        const {best, expiry} = compareWindow(width, held, priority);
        for (const rows of [best, expiry]) {
          const timing = rows === expiry;
          const immediate = width <= (timing ? 128 : 96) - held;
          const wait = !immediate && priority !== 'fixed' ? 1 : 0;
          // After release, best fit leaves 96 and 64 free. Timing leaves 128 and 32.
          const retryWins = wait && (timing ? priority === 'waiting' : width === 96);
          const start = immediate ? 3 : retryWins ? 4 : null;
          assert.deepEqual(rows[0].wide, {start, fabric: start ? 1 : null, wait});
          const fabric = timing ? (start ? null : 1) : 2;
          assert.deepEqual(rows[0].next, {start: fabric ? 4 : null, fabric, wait: 0});
        }
      }
    }
  }
});

test('Q2: count each order once, preserve fixed starts and never queue across 64-host fabrics', () => {
  for (const width of [96, 128]) {
    const requested = 10112 + (width + 64) * 24 * 8;
    for (let held = 0; held <= 80; held++) {
      const control = compareTurnaround(width, held);
      for (const priority of ['fixed', 'waiting', 'new']) {
        const result = compareWindow(width, held, priority);
        for (const rule of ['best', 'expiry']) {
          const [large, small] = result[rule];
          const {wide, next} = large;
          const served = 10112 + ((wide.start ? width : 0) + (next.start ? 64 : 0)) * 24 * 8;
          assert.deepEqual(large, {wide, next, accepted: 3 + Boolean(wide.start) + Boolean(next.start),
            requested, served, denied: requested - served});
          assert.deepEqual(small, {
            wide: {start: null, fabric: null, wait: 0}, next: {start: 4, fabric: 3, wait: 0},
            accepted: 3, requested, served: 20480, denied: requested - 20480
          });
          if (priority === 'fixed') {
            for (const [i, row] of result[rule].entries()) {
              assert.equal(row.wide.fabric, control[rule][2].multiFirst[i].fabric);
              const final = control[rule][3].multiFirst[i];
              assert.equal(row.next.fabric, final.fabric);
              assert.equal(row.served, final.served);
              assert.equal(row.denied, final.denied);
            }
          }
        }
      }
    }
  }
});

test('Q3: require an explicit queue policy and valid turnaround inputs, isolate runs', () => {
  for (const width of [undefined, null, '96', 95, 96.5, 127, 129, NaN]) {
    assert.throws(() => compareWindow(width, 0, 'fixed'), RangeError);
  }
  for (const held of [undefined, null, false, '1', -1, 0.5, 81, NaN, Infinity]) {
    assert.throws(() => compareWindow(96, held, 'waiting'), RangeError);
  }
  for (const priority of [undefined, null, false, 0, '', 'Fixed', 'new ', ['waiting'], 'unknown']) {
    assert.throws(() => compareWindow(96, 1, priority), RangeError);
  }
  const run = compareWindow(96, 33, 'new');
  const expected = structuredClone(run);
  run.best[0].wide.start = null;
  run.expiry[1].next.fabric = null;
  assert.deepEqual(compareWindow(96, 33, 'new'), expected);
});

const {comparePods} = require('../lib/explorer/mix');

test('P1: filling B first starts the wide job earlier, filling A first needs two concurrent splits', () => {
  const run = comparePods('best', true, false);
  assert.deepEqual(run, {
    held: 1, free3: [95, 64],
    local: {
      free4: [96, 64], wide: {start: 4, hosts: [96, 0], wait: 1},
      next: {start: 4, hosts: [0, 64], wait: 0}, remaining: [0, 0],
      accepted: 5, served: 40832, denied: 0
    },
    aFirst: {
      free4: [1, 63], wide: {start: 3, hosts: [95, 1], wait: 0},
      next: {start: null, hosts: [0, 0], wait: 0}, remaining: [1, 63],
      accepted: 4, served: 28544, denied: 12288
    },
    bFirst: {
      free4: [64, 0], wide: {start: 3, hosts: [32, 64], wait: 0},
      next: {start: 4, hosts: [64, 0], wait: 0}, remaining: [0, 0],
      accepted: 5, served: 40832, denied: 0
    }
  });
  assert.deepEqual(comparePods('best', true, true), {...run, aFirst: {
    ...run.aFirst, next: {start: 4, hosts: [1, 63], wait: 0}, remaining: [0, 0],
    accepted: 5, served: 40832, denied: 0
  }});
});

test('P2: timing can substitute one booking, while 95 total hosts cannot start 96', () => {
  for (const retry of [false, true]) {
    const {local, aFirst, bFirst} = comparePods('timing', retry, false);
    assert.deepEqual(local, {
      free4: [128, 32], wide: {start: null, hosts: [0, 0], wait: Number(retry)},
      next: {start: 4, hosts: [64, 0], wait: 0}, remaining: [64, 32],
      accepted: 4, served: 22400, denied: 18432
    });
    assert.deepEqual(aFirst.wide.hosts, [95, 1]);
    assert.deepEqual(aFirst.remaining, [33, 31]);
    assert.equal(aFirst.accepted, local.accepted);
    assert.equal(aFirst.served - local.served, 6144);
    assert.deepEqual(bFirst.wide.hosts, [64, 32]);
    assert.equal(bFirst.accepted, 5);
    const shortage = comparePods('shortage', retry, true);
    assert.deepEqual(shortage.free3, [31, 64]);
    assert.deepEqual(shortage.aFirst, shortage.local);
    assert.deepEqual(shortage.bFirst, shortage.local);
    assert.equal(shortage.local.wide.start, retry ? 4 : null);
  }
});

test('P3: conserve hosts and GPU-hours across all pod policies, isolate runs and reject coercion', () => {
  const seen = new Set();
  function checkFresh(value) {
    if (!value || typeof value !== 'object') return;
    assert.ok(!seen.has(value));
    seen.add(value);
    Object.values(value).forEach(checkFresh);
  }
  for (const [scenario, held, rule] of [['best', 1, 'best'], ['timing', 33, 'expiry'], ['shortage', 65, 'best']]) {
    for (const retry of [false, true]) {
      const control = compareWindow(96, held, retry ? 'new' : 'fixed')[rule][0];
      for (const splitNext of [false, true]) {
        const run = comparePods(scenario, retry, splitNext);
        checkFresh(run);
        checkFresh(comparePods(scenario, retry, splitNext));
        assert.equal(run.held, held);
        assert.deepEqual(run.free3, compareTurnaround(96, held)[rule][2].multiFirst[0].free);
        for (const [key, width] of [['wide', 96], ['next', 64]]) {
          const {start, wait, fabric} = control[key];
          assert.deepEqual(run.local[key], {start, wait, hosts: [1, 2].map(i => fabric === i ? width : 0)});
        }
        if (scenario === 'shortage') {
          assert.deepEqual(run.aFirst, run.local);
          assert.deepEqual(run.bFirst, run.local);
        } else {
          assert.deepEqual(run.aFirst.wide, {start: 3, hosts: [95, 1], wait: 0});
          assert.deepEqual(run.bFirst.wide, {start: 3, hosts: [96 - run.free3[1], run.free3[1]], wait: 0});
          assert.equal(run.aFirst.next.start, splitNext ? 4 : null);
          assert.equal(run.bFirst.next.start, 4);
        }
        for (const row of [run.local, run.aFirst, run.bFirst]) {
          const {wide, next, free4, remaining} = row;
          assert.equal(wide.hosts[0] + wide.hosts[1], wide.start ? 96 : 0);
          assert.equal(next.hosts[0] + next.hosts[1], next.start ? 64 : 0);
          assert.equal(next.wait, 0);
          assert.equal(next.start, next.hosts.some(Boolean) ? 4 : null);
          assert.deepEqual(free4, run.free3.map((n, i) =>
            n + (i === 0 ? held : 0) - (wide.start === 3 ? wide.hosts[i] : 0)));
          assert.deepEqual(remaining, free4.map((n, i) =>
            n - next.hosts[i] - (wide.start === 4 ? wide.hosts[i] : 0)));
          assert.ok([...remaining, ...wide.hosts, ...next.hosts].every(n => Number.isInteger(n) && n >= 0));
          assert.equal(row.accepted, 3 + Boolean(wide.start) + Boolean(next.start));
          assert.equal(row.served, 10112 + ((wide.start ? 96 : 0) + (next.start ? 64 : 0)) * 24 * 8);
          assert.equal(row.denied, 40832 - row.served);
        }
      }
    }
  }
  for (const bad of [undefined, null, 0, 1, 'true', 'false', [], {}]) {
    assert.throws(() => comparePods('best', bad, false), RangeError);
    assert.throws(() => comparePods('best', true, bad), RangeError);
  }
  for (const bad of [undefined, null, false, 1, 'Best', 'best ', ['best'], 'expiry', 'unknown']) {
    assert.throws(() => comparePods(bad, true, false), RangeError);
  }
});

const {compareTraffic} = require('../lib/explorer/mix');
const rankOrders = {
  local: ['0'.repeat(96), '1'.repeat(64)],
  aFirst: ['0'.repeat(95) + '1', '0' + '1'.repeat(63)],
  bFirst: ['0'.repeat(32) + '1'.repeat(64), '0'.repeat(64)]
};

test('R1: each rank sends 5985 KiB to its successor, including last to first', () => {
  for (const pattern of ['grouped', 'alternating']) {
    const run = compareTraffic(pattern, true);
    for (const [key, [wide, next]] of Object.entries(rankOrders)) {
      const first = pattern === 'alternating' && key !== 'local'
        ? key === 'aFirst' ? '01' + '0'.repeat(94) : '01'.repeat(32) + '1'.repeat(32)
        : wide;
      for (const [customer, order] of [[run[key].wide, first], [run[key].next, next]]) {
        const pods = Array.from(order, Number);
        const cross = [0, 0];
        pods.forEach((pod, i) => {
          if (pod !== pods[(i + 1) % pods.length]) cross[pod] += 5985;
        });
        assert.deepEqual(customer, {pods, cross, maxSend: cross[0] ? 5985 : 0});
      }
    }
    assert.equal(run.bFirst.total[0], pattern === 'grouped' ? 5985 : 191520);
  }
});

test('R2: equal exchange can concentrate more remote send on one endpoint despite less total traffic', () => {
  const run = compareTraffic('equal', true);
  for (const [key, [wide, next]] of Object.entries(rankOrders)) {
    for (const [customer, order] of [[run[key].wide, wide], [run[key].next, next]]) {
      const pods = Array.from(order, Number);
      const share = 5985 / (pods.length - 1);
      const sends = pods.map(pod => share * pods.filter(peer => peer !== pod).length);
      const cross = [0, 0];
      pods.forEach((pod, i) => { cross[pod] += sends[i]; });
      assert.deepEqual(customer, {pods, cross, maxSend: Math.max(...sends)});
    }
  }
  assert.deepEqual(run.aFirst.total, [11970, 11970]);
  assert.deepEqual(run.bFirst.total, [129024, 129024]);
  assert.equal(run.aFirst.maxSend, 5985);
  assert.equal(run.bFirst.maxSend, 4032);
});

test('R3: overlapping one-second sends change peak KiB/s independently of payload and booked hours', () => {
  const placements = comparePods('best', true, true);
  const seen = new Set();
  function fresh(value) {
    if (!value || typeof value !== 'object') return;
    assert.ok(!seen.has(value));
    seen.add(value);
    Object.values(value).forEach(fresh);
  }
  for (const pattern of ['grouped', 'alternating', 'equal']) {
    const control = compareTraffic(pattern, true);
    fresh(control);
    for (const together of [false, true]) {
      const run = compareTraffic(pattern, together);
      fresh(run);
      assert.deepEqual(Object.keys(run).sort(), ['aFirst', 'bFirst', 'local']);
      for (const key of Object.keys(rankOrders)) {
        const {wide, next} = control[key];
        const {accepted, served} = placements[key];
        assert.deepEqual([accepted, served], [5, 40832]);
        for (const booking of ['wide', 'next']) {
          assert.deepEqual([0, 1].map(p => control[key][booking].pods.filter(x => x === p).length),
            placements[key][booking].hosts);
        }
        const total = wide.cross.map((n, d) => n + next.cross[d]);
        const peak = together ? total : wide.cross.map((n, d) => Math.max(n, next.cross[d]));
        assert.deepEqual(run[key], {wide, next, total, peak, maxSend: Math.max(wide.maxSend, next.maxSend)});
      }
    }
  }
  for (const bad of [undefined, null, false, 0, 'Grouped', 'equal ', ['alternating'], 'unknown']) {
    assert.throws(() => compareTraffic(bad, true), RangeError);
  }
  for (const bad of [undefined, null, 0, 1, 'true', 'false', [], {}]) {
    assert.throws(() => compareTraffic('grouped', bad), RangeError);
  }
});
