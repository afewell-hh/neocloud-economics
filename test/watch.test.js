const assert = require('node:assert/strict');
const test = require('node:test');
const { compareRelease, summaryLine } = require('../scripts/watch');

function event(status, value, baseline, changeBps) {
  return { source: 'treasury_3year_par_yield', status, comparison: 'previous_published_observation',
    current: { date: '2026-12-22', value }, baseline: { date: '2026-12-19', value: baseline }, changeBps };
}
test('daily move and release comparison are separate in both directions', () => {
  // Daily +4 bp while equal to the release: daily proposed, release unchanged.
  let e = compareRelease(event('proposed', 3.6, 3.56, 4), 3.6);
  assert.equal(e.daily.status, 'proposed');
  assert.equal(e.daily.changeBps, 4);
  assert.equal(e.release.status, 'unchanged');
  assert.equal(e.release.changeBps, 0);
  assert.equal(e.release.basis, 'released_yield');
  assert.equal(e.daily.basis, 'previous_published_observation');
  assert.equal(e.status, 'unchanged');
  assert.equal(e.pinned, 3.6);
  // Daily unchanged while differing from the release.
  e = compareRelease(event('unchanged', 3.7, 3.7, 0), 3.6);
  assert.equal(e.daily.status, 'unchanged');
  assert.equal(e.release.status, 'proposed');
  assert.equal(e.release.changeBps, 10);
  assert.equal(e.status, 'proposed');
});
test('review flags from either basis, including 50 bp against the release', () => {
  let e = compareRelease(event('unchanged', 4.1, 4.1, 0), 3.6);
  assert.equal(e.release.status, 'review');
  assert.equal(e.release.changeBps, 50);
  assert.equal(e.status, 'review');
  e = compareRelease(event('unchanged', 3.1, 3.1, 0), 3.6);
  assert.equal(e.release.changeBps, -50);
  assert.equal(e.status, 'review');
  e = compareRelease(event('review', 3.6, 3.0, 60), 3.6);
  assert.equal(e.daily.status, 'review');
  assert.equal(e.release.status, 'unchanged');
  assert.equal(e.status, 'review');
  assert.equal(e.current.date, '2026-12-22');
  assert.equal(e.baseline.date, '2026-12-19');
});
test('unavailable events are left untouched', () => {
  const e = { source: 'treasury_3year_par_yield', status: 'unavailable', reason: 'stale_data' };
  const before = JSON.stringify(e);
  assert.equal(compareRelease(e, 3.6), e);
  assert.equal(JSON.stringify(e), before);
  assert.equal(summaryLine(e), '- treasury_3year_par_yield · unavailable');
});
test('summary labels overall status and shows both named moves', () => {
  const e = compareRelease(event('proposed', 3.6, 3.56, 4), 3.6);
  assert.match(e.statusBasis, /^overall: release comparison/);
  assert.equal(summaryLine(e), '- treasury_3year_par_yield · overall status unchanged · ' +
    'vs previous publication proposed 4 bp · vs release unchanged 0 bp');
});
