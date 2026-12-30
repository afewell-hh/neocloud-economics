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
  test('T01.pin.' + target, () => {
    assert.equal(hash(JSON.stringify(capabilities)), capabilityHash);
    assert.equal(components.length, 20);
    assert.equal(Buffer.byteLength(JSON.stringify(components)), 1775);
    assert.equal(hash(JSON.stringify(components)), digest);
  });
  return freeze({ digest, contract: 'P1', components, book: JSON.parse(bytes), capabilities });
}

const isolated = control('test',
  '9c523d2cdfe4b9ff2e604a162f91b6f7289fb2eca6a6c12f08038ae2134ebb89',
  'e4010dbca7d1ef4495822be9e5fafd34b1f2d1035621f6642c5520392af66731');
const release = control('release',
  '6dbc3ae40cc866ecdc6a05c939d8743a6e946ccb534ea28550efff983187923b',
  'f4ebf503a8327f3075d311edade4c3333d9e7f68ad3dcf5d2745ce6a2cd149ac');

// #255 8215751012 and 8230664520. Baseline measures only the existing rental argument parser.
// Supply its native flag spelling for the same gross rate. Literal aliases remain
// literal. No invented identity, proof checks, defaults or diagnostics for legacy.
// Once receive exists, load errors and unexpected responses must fail the suite.
const entry = join(__dirname, '../scripts/pilot-intake.js');
const pilot = existsSync(entry);
const subject = pilot ? 'pilot receive' : 'legacy probe';
// Guard before loading either subject, including destructured CommonJS imports.
// No inert control may reach the engine, even on a successful intake.
const engine = require('../economy/model');
const guards = ['params', 'project'].map(name => test.mock.method(engine, name, () => {
  assert.fail('Intake called engine.' + name);
}));
test.after(() => {
  test.mock.restoreAll();
  for (const guard of guards) assert.equal(guard.mock.callCount(), 0);
});
const intake = pilot ? require(entry).receive : require('../scripts/rental-cost').parse;
const names = ['reserved', 'fill', 'server'];
const selection = edition => ({
  contract: 'P1', edition: edition.digest, profile: 'b300-32x8', fabric: 'sx', policy: 'wholesale-36'
});
const edits = tuple => Object.fromEntries(names.map((name, i) => [name, tuple[i]]));
const flag = key => '--' + (key === 'reserved' ? 'rate' : key);

const metadata = ['contract', 'edition', 'profile', 'policy'];
function submit(edition, pairs, generation = 1, literalKey = null) {
  if (pilot) return intake(edition, freeze(structuredClone(pairs)), generation);
  // Only forward metadata under test. An unknown metadata/server flag is
  // an interface limitation, never evidence for the expected failure class.
  const argv = pairs.filter(([key]) => key === literalKey || !metadata.includes(key))
    .flatMap(([key, value]) => [flag(key), value]);
  try {
    return intake(argv);
  } catch (error) {
    if (['server', ...metadata].some(key => error.message === 'Unknown option --' + key)) {
      throw new Error('[interface-absent] ' + error.message, { cause: error });
    }
    throw error;
  }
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

// U1.intake.<rule>.<field or all> is stable across fixtures and adapters.
// The complete unproved tuple has no single offending field or occurrence.
// A missing field has a name but no submitted occurrence.
function expectedRejection(rule, field = null, occurrenceIndex = null, more = []) {
  const kind = rule === 'edition' ? 'untrusted'
    : ['unsupportedSelection', 'unsupportedTuple'].includes(rule) ? 'unsupported' : 'malformed';
  const defects = [[rule, field, occurrenceIndex], ...more];
  return {
    tag: 'error', generation: 1, knownQuantities: [],
    reasons: defects.map(([code, key]) => [
      kind, code === 'edition' ? 254 : 255, key, null, 'U1.intake.' + code + '.' + (key ?? 'all')
    ]),
    occurrences: defects.map(([, field, occurrenceIndex]) => ({ field, occurrenceIndex }))
  };
}

function reject(edition, pairs, rule, field = null, occurrenceIndex = null, more = []) {
  const expected = expectedRejection(rule, field, occurrenceIndex, more);
  if (!pilot) {
    let result;
    try {
      result = submit(edition, pairs, 1, field);
    } catch (error) {
      // Only these exact legacy diagnostics demonstrate comparable rejection.
      if (error.constructor !== Error) throw error;
      if (rule === 'unknown' && error.message === 'Unknown option --' + field) return;
      if (rule === 'decimal' && error.message === 'Check ' + flag(field) + ': not a number') return;
      throw error;
    }
    if (rule === 'requiredOmit' && metadata.includes(field)) {
      assert.fail('[adapter-only] Legacy arguments omit ' + field + ' even on valid requests');
    }
    assert.fail('Expected ' + expected.reasons[0][0] + ', rental parser accepted ' + JSON.stringify(result));
  }
  assert.deepEqual(submit(edition, pairs), expected);
}

const base = Object.entries(selection(isolated));
const check = (variant, run) => test(subject + ' · U1.input.api.' + variant, run);
for (const [i, tuple] of tuples.entries()) {
  const explicit = Object.entries(edits(tuple));
  // Exercise the full triple and, where equivalent, the native rate/fill pair.
  const forms = { explicit };
  if (tuple[2] === '600000') forms.omittedServer = explicit.slice(0, 2);
  for (const [form, changes] of Object.entries(forms)) {
    const label = 'canonical.all.' + (i + 1) + '.' + form;
    check(label + '.test', () => accept(isolated, changes, tuple));
    check(label + '.release', () => {
      if (i === 0) accept(release, changes, tuple);
      else reject(release, [...Object.entries(selection(release)), ...changes], 'unsupportedTuple');
    });
  }
}

const decimals = ['', ' ', ' 1', '1 ', '+1', '-1', '01', '.5', '1.', '1e0', '1,0',
  'NaN', 'Infinity', '１', '1\n', '1\r', '1\t', '1%'];
for (const [key, value] of Object.entries(edits(tuples[0]))) {
  check('explicitDefault.' + key + '.1', () => {
    const omitted = accept(isolated, [], tuples[0]);
    const explicit = accept(isolated, [[key, value]], tuples[0]);
    assert.notDeepEqual(explicit, omitted);
  });
  for (const [variant, values] of [
    ['optionalDuplicate', [value, value]], ['optionalZeroFirst', ['0', value]],
    ['optionalZeroLast', [value, '0']]
  ]) {
    check(variant + '.' + key + '.1', () => reject(isolated,
      [...base, ...values.map(v => [key, v])], 'duplicate', key, 6));
  }
  for (const [i, token] of decimals.entries()) {
    check('decimal.' + key + '.' + (i + 1), () => reject(isolated,
      [...base, [key, token]], 'decimal', key, 5));
  }
  check('canonical.' + key + '.1', () => {
    const exact = accept(isolated, [[key, value]], tuples[0]);
    const spelling = { reserved: '7.0000000', fill: '85.0', server: '600000.00' };
    const padded = accept(isolated, [[key, spelling[key]]], tuples[0]);
    assert.notDeepEqual(padded, exact, 'Retain spelling even when economics and presence agree');
  });
  check('canonical.' + key + '.1.canonicalZero', () => {
    if (key === 'server') return reject(isolated, [...base, [key, '0.0']], 'unsupportedTuple');
    accept(isolated, [[key, '0.0']], key === 'reserved' ? tuples[4] : tuples[3]);
  });
  for (const [suffix, token] of [['canonicalHundred', '100.00'],
    ['precisionNeighbor', value + '.0000001'], ['belowDoubleResolution', value + '.00000000000000001']]) {
    check('unsupported.' + key + '.1.' + suffix, () =>
      reject(isolated, [...base, [key, token]], 'unsupportedTuple'));
  }
}
check('unsupported.server.1', () => reject(isolated, [...base, ['server', '0']], 'unsupportedTuple'));
check('unsupported.server.2', () => reject(isolated, [...base, ['server', '1000000001']], 'unsupportedTuple'));
check('unsupported.server.3', () => reject(isolated, [...base, ['server', '610000']], 'unsupportedTuple'));
check('unsupported.fill.1', () => reject(isolated, [...base, ['fill', '101']], 'unsupportedTuple'));
check('unsupported.all.1', () =>
  reject(isolated, [...base, ['reserved', '8.26'], ['fill', '0']], 'unsupportedTuple'));
check('reverse.all.1', () => {
  const changes = [['reserved', '8.2600'], ['fill', '85.0']];
  const forward = accept(isolated, changes, tuples[1], false, 17);
  const reversed = accept(isolated, changes, tuples[1], true, 17);
  assert.notDeepEqual(reversed, forward, 'Retain original pair order');
});

const replacements = {
  contract: 'P2', edition: '0' + isolated.digest.slice(1), profile: 'b300-64x8',
  fabric: 'ib', policy: 'wholesale-48'
};
for (const [i, [key, value]] of base.entries()) {
  const changed = replacements[key];
  check('requiredOmit.' + key + '.1', () =>
    reject(isolated, base.filter(([name]) => name !== key), 'requiredOmit', key));
  check('requiredDuplicate.' + key + '.1', () =>
    reject(isolated, [...base, [key, value]], 'duplicate', key, 5));
  check('requiredDuplicateChanged.' + key + '.1', () =>
    reject(isolated, [...base, [key, changed]], 'duplicate', key, 5));
  check('requiredReplace.' + key + '.1', () =>
    reject(isolated, Object.entries({ ...selection(isolated), [key]: changed }),
      key === 'edition' ? 'edition' : 'unsupportedSelection', key, i));
}

// Two present failures in arrival order, then omissions in selection order.
const orderedFailures = ['decimal', 'reserved', 1, [
  ['duplicate', 'fill', 3], ['requiredOmit', 'contract', null],
  ['requiredOmit', 'edition', null], ['requiredOmit', 'profile', null], ['requiredOmit', 'policy', null]
]];
test('U1.intake expectation control · ordered reasons and raw occurrences', () => {
  assert.deepEqual(expectedRejection(...orderedFailures), {
    tag: 'error', generation: 1, knownQuantities: [],
    reasons: [
      ['malformed', 255, 'reserved', null, 'U1.intake.decimal.reserved'],
      ['malformed', 255, 'fill', null, 'U1.intake.duplicate.fill'],
      ['malformed', 255, 'contract', null, 'U1.intake.requiredOmit.contract'],
      ['malformed', 255, 'edition', null, 'U1.intake.requiredOmit.edition'],
      ['malformed', 255, 'profile', null, 'U1.intake.requiredOmit.profile'],
      ['malformed', 255, 'policy', null, 'U1.intake.requiredOmit.policy']
    ],
    occurrences: [
      { field: 'reserved', occurrenceIndex: 1 },
      { field: 'fill', occurrenceIndex: 3 },
      { field: 'contract', occurrenceIndex: null },
      { field: 'edition', occurrenceIndex: null },
      { field: 'profile', occurrenceIndex: null },
      { field: 'policy', occurrenceIndex: null }
    ]
  });
});
check('requiredOmit.all.1', () => reject(isolated, [
  ['fill', '85'], ['reserved', '+7'], ['fabric', 'sx'], ['fill', '0']
], ...orderedFailures));

const wrongEdition = { ...selection(isolated), edition: replacements.edition };
check('identityMix.all.1', () => reject(isolated,
  [...Object.entries(wrongEdition), ['fill', '+1']], 'decimal', 'fill', 5));
check('identityMix.all.2', () => reject(isolated,
  Object.entries({ ...wrongEdition, profile: replacements.profile }), 'edition', 'edition', 1));

for (const key of ['rate', 'price', 'Fill', 'nodes', 'perNode', 'months', 'resale', 'delay',
  'budget', 'netRate', 'launcher', 'expectedDigest']) {
  const unknown = [key, '1'];
  const request = [...base, ['reserved', '8.26']];
  check('unknownFirst.' + key + '.1', () =>
    reject(isolated, [unknown, ...request], 'unknown', key, 0));
  check('unknownLast.' + key + '.1', () =>
    reject(isolated, [...request, unknown], 'unknown', key, 6));
}

for (const [active, other] of [[isolated, release], [release, isolated]]) {
  check('identityMix.edition.1.otherDigest.' + active.capabilities.target, () =>
    reject(active, Object.entries(selection(other)), 'edition', 'edition', 1));
}
