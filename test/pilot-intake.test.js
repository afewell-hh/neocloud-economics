const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { existsSync, readFileSync } = require('node:fs');
const { join } = require('node:path');

// #245 8215821386. Detached controls only. No launcher or calculation.
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const read = path => readFileSync(join(__dirname, '..', path));
const tuples = [
  ['7', '85', '600000'], ['8.26', '85', '600000'], ['8.26', '85', '610000'],
  ['7', '0', '600000'], ['0', '85', '600000']
];
function freeze(value) {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}

function control(target, digest, capabilityHash) {
  const bytes = read('economy/releases/2026-12-21.1.json');
  const capabilities = {
    target, tools: ['rental', 'monthly'], selection: ['b300-32x8', 'sx', 'wholesale-36'],
    tuples: target === 'test' ? tuples : [tuples[0]]
  };
  const components = [
    ['book', '2026-12-21.1', hash(bytes)], ['contract', 'P1', hash('P1')],
    ['engine', 'f3c1a3d', hash(read('economy/model.js'))],
    ['capabilities', 'control1', hash(JSON.stringify(capabilities))],
    ['proof', 'control1', hash(target === 'test' ? 'inert:test:a,b,c,d,e' : 'inert:release:a')]
  ];
  for (const id of ['adapter-browser', 'adapter-process', 'assembly', 'calendar', 'commercial',
    'evidence', 'facility', 'hardware', 'identity', 'network', 'policy', 'reader', 'resolver',
    'storage', 'views']) components.push([id, 'mock1', hash(id)]);
  components.sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  assert.equal(hash(JSON.stringify(capabilities)), capabilityHash);
  assert.equal(hash(JSON.stringify(components)), digest);
  return freeze({ digest, contract: 'P1', components, book: JSON.parse(bytes), capabilities });
}

const isolated = control('test',
  '9c523d2cdfe4b9ff2e604a162f91b6f7289fb2eca6a6c12f08038ae2134ebb89',
  'e4010dbca7d1ef4495822be9e5fafd34b1f2d1035621f6642c5520392af66731');
const release = control('release',
  '6dbc3ae40cc866ecdc6a05c939d8743a6e946ccb534ea28550efff983187923b',
  'f4ebf503a8327f3075d311edade4c3333d9e7f68ad3dcf5d2745ce6a2cd149ac');

// #255 8215751012. Baseline measures only the existing rental argument parser.
// Supply its native flag spelling for the same gross rate. Literal aliases remain
// literal. No invented identity, proof checks, defaults or diagnostics for legacy.
// Once receive exists, load errors and unexpected responses must fail the suite.
const entry = join(__dirname, '../scripts/pilot-intake.js');
const pilot = existsSync(entry);
const intake = pilot ? require(entry).receive : require('../scripts/rental-cost').parse;
const names = ['reserved', 'fill', 'server'];
const selection = edition => ({
  contract: 'P1', edition: edition.digest, profile: 'b300-32x8', fabric: 'sx', policy: 'wholesale-36'
});
const edits = tuple => Object.fromEntries(names.map((name, i) => [name, tuple[i]]));
const flag = key => '--' + (key === 'reserved' ? 'rate' : key);

function submit(edition, pairs, generation = 1, includeEdition = false) {
  if (pilot) return intake(edition, structuredClone(pairs), generation);
  const metadata = ['contract', 'profile', 'policy'];
  if (!includeEdition) metadata.push('edition');
  const argv = pairs.filter(([key]) => !metadata.includes(key))
    .flatMap(([key, value]) => [flag(key), value]);
  return intake(argv);
}

function accept(edition, changes, expected, reverse = false, generation = 1) {
  const pairs = [...Object.entries(selection(edition)), ...changes];
  if (reverse) pairs.reverse();
  const response = submit(edition, pairs, generation);
  if (!pilot) {
    const native = { fabric: 'sx' };
    for (const [key] of changes) native[flag(key).slice(2)] = Number(edits(expected)[key]);
    assert.deepEqual(response, native);
    return response;
  }
  const presence = Object.fromEntries(names.map(key => [key, changes.some(([k]) => k === key)]));
  assert.deepEqual(response, {
    selection: selection(edition), edits: edits(expected), presence, rawPairs: pairs, generation
  });
  return response;
}

function reject(edition, pairs, kind, nativeMessage) {
  if (!pilot) {
    let result;
    try {
      // In digest probes send --edition literally. Unknown option cannot satisfy untrusted.
      result = submit(edition, pairs, 1, kind === 'untrusted');
    } catch (error) {
      if (!nativeMessage || error.constructor !== Error || error.message !== nativeMessage) throw error;
      return;
    }
    assert.fail('Expected ' + kind + ', rental parser accepted ' + JSON.stringify(result));
  }
  const response = submit(edition, pairs);
  assert.equal(response.tag, 'error');
  assert.equal(response.generation, 1);
  assert.deepEqual(response.knownQuantities, []);
  assert.ok(response.reasons.length > 0);
  for (const reason of response.reasons) assert.equal(reason[0], kind);
}

const base = Object.entries(selection(isolated));
const check = (variant, run) => test('U1.input.api.' + variant, run);
for (const [i, tuple] of tuples.entries()) {
  const changes = Object.entries(edits(tuple));
  if (tuple[2] === '600000') changes.pop(); // Both domains use the same omitted server.
  check('canonical.all.' + (i + 1) + '.test', () => accept(isolated, changes, tuple));
  check('canonical.all.' + (i + 1) + '.release', () => {
    if (i === 0) accept(release, changes, tuple);
    else reject(release, [...Object.entries(selection(release)), ...changes], 'unsupported');
  });
}

const decimals = ['', ' ', ' 1', '1 ', '+1', '-1', '01', '.5', '1.', '1e0', '1,0',
  'NaN', 'Infinity', '１', '1\n', '1\r', '1\t', '1%'];
for (const [key, value] of Object.entries(edits(tuples[0]))) {
  check('explicitDefault.' + key + '.1', () => {
    const omitted = accept(isolated, [], tuples[0]);
    const explicit = accept(isolated, [[key, value]], tuples[0]);
    assert.notDeepEqual(explicit, omitted);
  });
  if (key === 'server') continue; // Legacy has no server flag to duplicate or coerce.
  for (const [variant, values] of [
    ['optionalDuplicate', [value, value]], ['optionalZeroFirst', ['0', value]],
    ['optionalZeroLast', [value, '0']]
  ]) {
    check(variant + '.' + key + '.1', () => reject(isolated,
      [...base, ...values.map(v => [key, v])], 'malformed'));
  }
  for (const [i, token] of decimals.entries()) {
    check('decimal.' + key + '.' + (i + 1), () => reject(isolated,
      [...base, [key, token]], 'malformed', 'Check ' + flag(key) + ': not a number'));
  }
  check('canonical.' + key + '.1', () => {
    const exact = accept(isolated, [[key, value]], tuples[0]);
    const padded = accept(isolated, [[key, key === 'reserved' ? '7.0000000' : '85.0']], tuples[0]);
    assert.notDeepEqual(padded, exact, 'Retain spelling even when economics and presence agree');
  });
  check('canonical.' + key + '.1.canonicalZero', () => {
    accept(isolated, [[key, '0.0']], key === 'reserved' ? tuples[4] : tuples[3]);
  });
  for (const [suffix, token] of [['canonicalHundred', '100.00'],
    ['precisionNeighbor', value + '.0000001'], ['belowDoubleResolution', value + '.00000000000000001']]) {
    check('unsupported.' + key + '.1.' + suffix, () =>
      reject(isolated, [...base, [key, token]], 'unsupported'));
  }
}
check('canonical.server.1', () => accept(isolated, [['server', '600000.00']], tuples[0]));
check('unsupported.server.1', () => reject(isolated, [...base, ['server', '610000']], 'unsupported'));
check('unsupported.fill.1', () => reject(isolated, [...base, ['fill', '101']], 'unsupported'));
check('unsupported.all.1', () =>
  reject(isolated, [...base, ['reserved', '8.26'], ['fill', '0']], 'unsupported'));
check('reverse.all.1', () => {
  const changes = [['reserved', '8.2600'], ['fill', '85.0']];
  const forward = accept(isolated, changes, tuples[1], false, 17);
  const reversed = accept(isolated, changes, tuples[1], true, 17);
  assert.notDeepEqual(reversed, forward, 'Retain original pair order');
});

check('requiredOmit.fabric.1', () =>
  reject(isolated, base.filter(([key]) => key !== 'fabric'), 'malformed'));
check('requiredDuplicate.fabric.1', () => reject(isolated, [...base, ['fabric', 'sx']], 'malformed'));
check('requiredDuplicateChanged.fabric.1', () => reject(isolated, [...base, ['fabric', 'ib']], 'malformed'));
check('requiredReplace.fabric.1', () =>
  reject(isolated, Object.entries({ ...selection(isolated), fabric: 'ib' }), 'unsupported'));

for (const key of ['rate', 'price', 'Fill', 'nodes', 'perNode', 'months', 'resale', 'delay',
  'budget', 'netRate', 'launcher', 'expectedDigest']) {
  const unknown = [key, '1'];
  const request = [...base, ['reserved', '8.26']];
  check('unknownFirst.' + key + '.1', () =>
    reject(isolated, [unknown, ...request], 'malformed', 'Unknown option --' + key));
  check('unknownLast.' + key + '.1', () =>
    reject(isolated, [...request, unknown], 'malformed', 'Unknown option --' + key));
}

for (const [active, other] of [[isolated, release], [release, isolated]]) {
  check('identityMix.edition.1.otherDigest.' + active.capabilities.target, () =>
    reject(active, Object.entries(selection(other)), 'untrusted'));
}
