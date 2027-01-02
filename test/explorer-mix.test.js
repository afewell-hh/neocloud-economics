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
