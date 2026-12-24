'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { monitor, yields, b300 } = require('./monitor');

const now = new Date('2026-12-02T17:30:00Z');
function feed(...rows) {
  return '<feed>' + rows.map(([date, value]) =>
    '<entry><content><m:properties><d:NEW_DATE m:type="Edm.DateTime">' +
    date + 'T00:00:00</d:NEW_DATE><d:BC_3YEAR m:type="Edm.Double">' +
    value + '</d:BC_3YEAR></m:properties></content></entry>').join('') + '</feed>';
}
function quote(value = 15, item = {}, terms = {}) {
  return JSON.stringify({ items: [{
    partNumber: 'B112237', displayName: 'Oracle Cloud Infrastructure - Compute - GPU - B300',
    metricName: 'GPU Per Hour', prices: [{ currencyCode: 'USD',
      prices: [{ model: 'PAY_AS_YOU_GO', value, ...terms }] }], ...item
  }] });
}
function simulate(xml, price = quote(), previous = '<feed></feed>') {
  return monitor(async (url, options) => {
    assert.equal(options.redirect, 'error');
    assert.ok(options.signal);
    if (url.endsWith('202611')) return new Response(previous);
    if (url.endsWith('202612')) return new Response(xml);
    if (url.endsWith('?partNumber=B112237&currencyCode=USD')) return new Response(price);
    assert.fail('Unexpected request');
  }, now);
}
test('preserves dated raw units and compares independent observations across months', async () => {
  const { events: [rate, price] } = await simulate(feed(['2026-12-01', 3.51]), quote('14.50'),
    feed(['2026-11-30', '3.60'], ['2026-11-27', '3.65']));
  assert.equal(rate.status, 'proposed');
  assert.equal(rate.baseline.date, '2026-11-30');
  assert.equal(rate.current.value, 3.51);
  assert.equal(rate.unit, 'percent_per_year');
  assert.equal(rate.changeBps, -9);
  assert.equal(price.status, 'proposed');
  assert.equal(price.current.value, 14.5);
  assert.equal(price.current.retrievedOn, '2026-12-02');
  assert.equal(price.unit, 'USD_per_GPU_hour');
  assert.equal(price.baseline.date, '2026-03-12');
});
test('no movement and unexpected changes are explicitly distinguished', async () => {
  for (const [yieldValue, price, expected] of [[4, 15, 'unchanged'], [4.5, 19, 'review']]) {
    const { events } = await simulate(feed(['2026-12-02', yieldValue], ['2026-12-01', 4]), quote(price));
    assert.deepEqual(events.map(e => e.status), [expected, expected]);
  }
});
test('Treasury fails closed on malformed, ambiguous or future observations', () => {
  const row = ['2026-12-01', 3];
  for (const xml of [feed(row, row), feed(['2026-12-03', 3]), feed(['2026-12-32', 3]),
    feed(['2026-12-01', '3%']), feed(row).replace('BC_3YEAR', 'BC_2YEAR'),
    feed(row).replace('</entry>', ''), '<html>offline</html>']) {
    assert.throws(() => yields(xml, '202612', '2026-12-02'));
  }
});
test('rejects other SKUs, non-USD prices, GB300, tiered prices and invalid values', () => {
  for (const json of [quote(15, { partNumber: 'B110979' }), quote().replace('USD', 'EUR'),
    quote().replace('GPU - B300', 'GPU - GB300'), quote().replace('GPU Per Hour', 'Node Per Hour'),
    quote(15, {}, { rangeMin: 0 }), quote(15, {}, { model: 'CONTRACT' }),
    quote(0), quote(true), quote('12USD'), quote(-1), '{}', 'bad']) {
    assert.throws(() => b300(json));
  }
});
test('stale data, incomplete history and oversized bodies never yield a proposal', async () => {
  const { events } = await simulate('<feed></feed>', 'x'.repeat(524289),
    feed(['2026-11-19', 4], ['2026-11-20', 4]));
  assert.deepEqual(events.map(e => e.reason), ['stale_data', 'response_too_large']);
  const empty = await simulate('<feed></feed>');
  assert.equal(empty.events[0].reason, 'insufficient_history');
  assert.equal(empty.events[1].status, 'unchanged');
});
test('network and HTTP failures do not expose response bodies or exception text', async () => {
  const result = await monitor(async url => {
    if (url.includes('treasury.gov')) throw new Error('PRIVATE');
    return new Response('PRIVATE', { status: 502 });
  }, now);
  assert.deepEqual(result.events.map(e => e.status), ['unavailable', 'unavailable']);
  assert.doesNotMatch(JSON.stringify(result), /PRIVATE|current/);
});
test('accepts the endpoint form and the old form alone, rejecting ambiguity', () => {
  const real = (value = 15, entries) => JSON.stringify({ items: [{
    partNumber: 'B112237', displayName: 'Oracle Cloud Infrastructure - Compute - GPU - B300',
    metricName: 'GPU Per Hour', currencyCodeLocalizations: entries ?? [{ currencyCode: 'USD',
      prices: [{ model: 'PAY_AS_YOU_GO', value }] }] }] });
  assert.equal(b300(real(12.5)), 12.5);
  assert.equal(b300(real('12.5')), 12.5);
  assert.equal(b300(quote(15)), 15);
  const usd = { currencyCode: 'USD', prices: [{ model: 'PAY_AS_YOU_GO', value: 15 }] };
  const both = JSON.parse(real()); both.items[0].prices = [usd];
  for (const json of [real(15, [usd, usd]), real(15, [usd, { ...usd, currencyCode: 'EUR' }]),
    real(15, [{ ...usd, currencyCode: 'EUR' }]), real(15, []), real(0), real(-1), real(1e999),
    real(15, [{ currencyCode: 'USD', prices: [usd.prices[0], usd.prices[0]] }]),
    real(15, [{ currencyCode: 'USD', prices: [{ model: 'PAY_AS_YOU_GO', value: 15, rangeMin: 1 }] }]),
    JSON.stringify(both), real().replace('GPU Per Hour', 'Node Per Hour'),
    real().replace('B112237', 'B110979'), real().replace('GPU - B300', 'GPU - GB300')]) {
    assert.throws(() => b300(json));
  }
});
test('endpoint-shaped Oracle response flows through monitor', async () => {
  const body = JSON.stringify({ items: [{ partNumber: 'B112237',
    displayName: 'Oracle Cloud Infrastructure - Compute - GPU - B300', metricName: 'GPU Per Hour',
    currencyCodeLocalizations: [{ currencyCode: 'USD', prices: [{ model: 'PAY_AS_YOU_GO', value: 15 }] }] }] });
  const { events: [rate, price] } = await simulate(feed(['2026-12-02', 4], ['2026-12-01', 4]), body);
  assert.equal(rate.status, 'unchanged');
  assert.equal(rate.current.date, '2026-12-02');
  assert.equal(rate.baseline.date, '2026-12-01');
  assert.equal(rate.changeBps, 0);
  assert.equal(price.status, 'unchanged');
  assert.equal(price.current.value, 15);
});
