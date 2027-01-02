'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {comparePods, compareTraffic, compareLocality} = require('../lib/explorer/mix');

// #359 S1. The checks below reconstruct the fixture before calling the model.
const expected = {
  accepted: 5, bookedGpuHours: 40832, senderKiB: 5985,
  packed: {
    free3: [64,31,0,64], free4: [64,32,0,64], grant: [64,32],
    active64: [64,0], active65: [64,1],
    equal96: {oneWay: 129024, maxSender: 4032}
  },
  spread: {
    free3: [48,47,32,32], free4: [48,48,32,32], grant: [48,48],
    active64: [48,16], active65: [48,17],
    equal96: {oneWay: 145152, maxSender: 3024}
  },
  common: {aligned: 64, renamed: 64, exchanged: 48},
  assigned: [48,16,16,16],
  first: {
    selected: [48,16,0,0], splits: [[64,0],[48,16]],
    replicated: {each: [0,72960], worst: 72960, sum: 291840},
    striped: {each: [0,9120], worst: 9120, sum: 36480}
  },
  balanced: {
    selected: [48,8,8,0], splits: [[56,8],[56,8]],
    replicated: {each: [42560,42560], worst: 42560, sum: 340480},
    striped: {each: [5320,5320], worst: 5320, sum: 42560}
  },
  ring96: {
    alternating: {sends: 32, oneWay: 191520},
    grouped: {sends: 1, oneWay: 5985}
  }
};

const ids = n => Array.from({length:n}, (_, i) => i);
const sum = values => values.reduce((a, b) => a + b, 0);
const split = leaves => [leaves.length - sum(leaves), sum(leaves)];

test('L1: the hour-four grants preserve booked hours and the original local placement', () => {
  const orders = [[80,0,3], [64,1,12], [32,2,12], [64,4,28], [96,4,28]];
  const hours = sum(orders.map(([n,start,end]) => n * (end - start) * 8));
  const {free3, local} = comparePods('best', true, true);
  assert.deepEqual([local.accepted, local.served], [orders.length, hours]);
  assert.deepEqual([expected.accepted, expected.bookedGpuHours], [orders.length, hours]);
  assert.deepEqual([local.wide.start, local.next.start, local.remaining], [4,4,[0,0]]);
  for (const pattern of ['equal', 'alternating', 'grouped']) {
    assert.deepEqual(compareTraffic(pattern, true).local.total, [0,0]);
  }
  for (const [row, occupied] of [[expected.packed,[0,32,64,0]], [expected.spread,[16,16,32,32]]]) {
    const available = occupied.map((n,i) => 64 - n - Number(i === 1));
    assert.deepEqual(row.free3, available);
    const pods = () => [sum(available.slice(0,2)), sum(available.slice(2))];
    assert.deepEqual(pods(), free3);
    available[1]++; // return the held host before either new grant
    assert.deepEqual(row.free4, available);
    assert.deepEqual(pods(), local.free4);
    assert.deepEqual(row.grant, available.slice(0,2));
    assert.deepEqual(local.wide.hosts, [sum(row.grant),0]);
    assert.deepEqual(local.next.hosts, [0,sum(available.slice(2))]);
  }

  const seen = new Set();
  function fresh(value) {
    if (!value || typeof value !== 'object') return;
    assert.ok(!seen.has(value), 'no shared result objects');
    seen.add(value);
    Object.values(value).forEach(fresh);
  }
  const first = compareLocality();
  const second = compareLocality();
  fresh(first);
  fresh(second);
  assert.deepEqual(first, expected);
  first.first.selected[0] = 0;
  assert.deepEqual(second, expected);
  assert.deepEqual(compareLocality(), expected);
});

// A witness uses one physical set across all eight rails. Counts alone cannot
// certify which individual IDs an implementation picked within each class.
const hosts = ids(96);
const rails = ids(8);
function leaf(id, rail, mode) {
  const original = Number(id >= 64);
  if (rail < 4 || mode === 'aligned') return original;
  const moved = (id < 32 && id % 2 === 1) || (id >= 64 && id < 80);
  return mode === 'renamed' || moved ? 1 - original : original;
}
const groups = ['00','01','10','11'].map(key =>
  hosts.filter(id => [0,4].map(r => leaf(id,r,'exchanged')).join('') === key));
const selection = row => groups.flatMap((group,i) => group.slice(0,row.selected[i]));

test('L2: the same job fits every rail only up to the shared membership limit', () => {
  for (const row of [expected.packed,expected.spread]) {
    for (const n of [64,65]) {
      const feasible = ids(row.grant[0]+1).filter(a => n-a >= 0 && n-a <= row.grant[1]);
      const first = Math.max(...feasible);
      assert.deepEqual(row['active'+n], [first,n-first]);
    }
  }
  for (const [mode,limit] of Object.entries(expected.common)) {
    for (const r of rails) {
      assert.deepEqual(split(ids(128).map(id => leaf(id,r,mode))), [64,64]);
      assert.equal(Math.max(...split(hosts.map(id => leaf(id,r,mode)))), 64);
    }
    const signatures = hosts.map(id => rails.map(r => leaf(id,r,mode)).join(''));
    const sizes = Object.values(Object.groupBy(signatures, s => s)).map(group => group.length);
    assert.equal(Math.max(...sizes), limit);
  }
  assert.deepEqual(groups.map(g => g.length), expected.assigned);
  for (const row of [expected.first,expected.balanced]) {
    const chosen = selection(row);
    assert.equal(new Set(chosen).size, 64);
    assert.deepEqual(groups.map(g => g.filter(id => chosen.includes(id)).length), row.selected);
    for (const r of rails) {
      assert.deepEqual(split(chosen.map(id => leaf(id,r,'exchanged'))), row.splits[Number(r>=4)]);
    }
  }
  const actual = compareLocality();
  for (const key of ['common','assigned','packed','spread','first','balanced']) {
    assert.deepEqual(actual[key], expected[key]);
  }
});

// Enumerate directed messages. Local and remote sends exhaust each budget.
function trace(leaves, budget, ring = false) {
  const cross = [0,0];
  let local = 0, maxSender = 0;
  leaves.forEach((source,i) => {
    const peers = ring ? [leaves[(i+1) % leaves.length]] : leaves.filter((_,j) => j !== i);
    let sent = 0;
    for (const dest of peers) {
      if (source === dest) local += budget / peers.length;
      else sent += budget / peers.length;
    }
    cross[source] += sent;
    maxSender = Math.max(maxSender, sent);
  });
  assert.equal(cross[0], cross[1]);
  assert.equal(local + sum(cross), leaves.length * budget);
  return {oneWay:cross[0], maxSender};
}

test('L3: directed peer and ring sends distinguish minimum total from minimum busiest rail', () => {
  const budget = 5985;
  for (const row of [expected.packed,expected.spread]) {
    assert.deepEqual(trace(hosts.map(id => Number(id >= row.grant[0])), budget), row.equal96);
  }
  for (const [order,result] of Object.entries(expected.ring96)) {
    const leaves = hosts.map(i => order === 'grouped' ? Number(i>=64) : i<64 ? i%2 : 0);
    const {oneWay} = trace(leaves, budget, true);
    assert.deepEqual({sends:oneWay/budget, oneWay}, result);
  }
  for (const row of [expected.first,expected.balanced]) {
    for (const [name,k] of [['replicated',budget],['striped',budget/8]]) {
      const payload = rails.map(r => trace(selection(row).map(id => leaf(id,r,'exchanged')), k).oneWay);
      assert.deepEqual(row[name], {each:[payload[0],payload[4]], worst:Math.max(...payload), sum:sum(payload)});
    }
  }

  // Score every feasible class count using directed pairs, independent of KiB scaling.
  const scores = [];
  for (const b of ids(17)) for (const c of ids(17)) for (const d of ids(17)) {
    const a = 64-b-c-d;
    if (a < 0 || a > 48) continue;
    const pairs = [(a+b)*(c+d), (a+c)*(b+d)];
    scores.push({counts:[a,b,c,d], sum:4*sum(pairs), worst:Math.max(...pairs)});
  }
  assert.equal(scores.length, 4097);
  function winners(key) {
    const min = Math.min(...scores.map(s => s[key]));
    return scores.filter(s => s[key] === min).map(s => s.counts);
  }
  assert.deepEqual(winners('sum'), [[48,0,16,0], expected.first.selected]);
  assert.deepEqual(winners('worst'), [expected.balanced.selected]);
  assert.deepEqual(compareLocality(), expected);
});
