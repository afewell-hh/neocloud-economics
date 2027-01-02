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
