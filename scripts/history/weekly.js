'use strict';
// A deterministic proposal, never an approval. Only normalized evidence leaves the runner.
const assert = require('node:assert/strict');
const {day, source, validate} = require('./eia');
const {replay, gaps, example} = require('./ledger');
const first = '2026-12-22';
const shift = (date, days) => new Date(Date.parse(date) + days*86400000).toISOString().slice(0,10);
const dateOf = r => r.capturedAt.slice(0,10);
const basePath = 'history/eia/checks/';
const file = r => basePath+r.id+'.json';
const encode = r => JSON.stringify(r,null,2)+'\n';

function windowFor(records, end) {
  assert(day(end), 'expected last complete UTC day');
  const last = records.filter(r=>r.adapter==='html-v1' && dateOf(r)<=end).map(dateOf).sort().at(-1);
  // Include the last stored day so a second check that day cannot fall between batches.
  const start = [first, [shift(end,-6), last || first].sort()[0]].sort().at(-1);
  assert(start >= shift(end,-54), 'more than 55 days to reconcile, recover older evidence manually');
  return start;
}

function proposal(records, end, candidates, missingAttempts=[]) {
  const start = windowFor(records,end);
  const stored = new Map(records.map(r=>[r.id,r]));
  const additions = [];
  for (const {record,run,attempt,artifact} of candidates) {
    validate(record);
    assert(record.adapter==='html-v1');
    assert([run,attempt,artifact].every(n=>Number.isSafeInteger(n) && n>0));
    assert(dateOf(record)>=start && dateOf(record)<=end, 'check outside review window');
    if (stored.has(record.id)) {
      assert.deepEqual(record,stored.get(record.id),'conflicting event');
      continue;
    }
    stored.set(record.id,record);
    additions.push({record,run,attempt,artifact});
  }
  additions.sort((a,b)=>a.record.id.localeCompare(b.record.id));
  const all = [...stored.values()];
  const before = replay(records,'seen',end);
  const view = replay(all,'seen',end);
  const missing = start>end ? [] : gaps(all,start,end);
  const flags = new Set();
  if (missing.length) flags.add('missing days');
  if (missingAttempts.length) flags.add('missing run artifacts');
  if (view.overdue) flags.add('release overdue');
  const previous = new Map(before.checks.map(e=>[e.id,e]));
  const byId = id => stored.get(id);
  const decision = p => example(p)?.coversPremium;
  const money = p => {
    if (!p) return 'unknown';
    const n=example(p).monthlySavingsUSD;
    return (n<0?'−$':'$')+Math.abs(n).toFixed(2);
  };
  const describe = p => p ? p.period+' at $'+example(p).premiumLimitUSDPerKWMonth.toFixed(2)+
    '/kW-month, '+money(p)+'/month after rent' : 'unknown';
  const rows = [];
  let leading = null, issue = null;
  // Inspect each transition. A reversal followed by a recovery can net to zero.
  const added = new Map(additions.map(x=>[x.record.id,x]));
  for (const event of view.checks) {
    const r = byId(event.id);
    const changed = event.status==='changed';
    const accepted = changed || event.status==='unchanged';
    const calendar = accepted && issue && r.publishedOn===issue.publishedOn &&
      r.nextReleaseOn!==issue.nextReleaseOn ? 'Calendar '+issue.nextReleaseOn+' → '+r.nextReleaseOn : '';
    const incoming=added.get(event.id);
    // A previously unchanged stored check may now reverse a late addition.
    const active = incoming || JSON.stringify(previous.get(event.id))!==JSON.stringify(event) ||
      (calendar && dateOf(r)>=start && added.has(issue.id));
    if (active && !accepted) flags.add(event.status);
    if (active && calendar) flags.add('calendar shift');
    if (active && changed) {
      if (!leading || r.values[0].period!==leading.period) flags.add('new period');
      if (leading && decision(leading)!==decision(r.values[0])) flags.add('decision reversal');
      for (const p of event.changes) {
        if (p.revisionOf) {
          flags.add('revision');
          const old=byId(p.revisionOf).values.find(v=>v.period===p.period);
          if (decision(old)!==decision(p)) flags.add('decision reversal');
        }
      }
    }
    if (accepted) {
      leading=r.values[0];
      issue=r;
    }
    if (!active) continue;
    const movement = event.changes.map(p=>{
      const prior = p.revisionOf && byId(p.revisionOf).values.find(v=>v.period===p.period);
      return p.period+' '+p.quality+' NV '+p.nv.toFixed(2)+' / TX '+p.tx.toFixed(2)+'¢'+
        (prior?' revised from '+money(prior)+' to ':' ')+money(p);
    });
    if (calendar) movement.push(calendar);
    const {run,attempt,artifact}=incoming || {};
    const origin=incoming ? '[run '+run+'.'+attempt+'](https://github.com/afewell-hh/neocloud-economics/actions/runs/'+run+
      '/attempts/'+attempt+') · '+artifact : 'Already stored';
    rows.push('| '+r.capturedAt+' | '+origin+' | '+event.status+' | '+(movement.join('<br>') || event.reason || '—')+' |');
  }
  const summary = [
    '## EIA evidence through '+end+' UTC',
    '',
    flags.size ? '**Needs attention** — '+[...flags].join(', ') : '**Routine evidence review**',
    '',
    'Window '+start+' through '+end+'. New checks '+additions.length+'. Missing days '+(missing.join(', ')||'none')+
      '. Missing attempts '+(missingAttempts.join(', ')||'none')+'.',
    '',
    'Before this batch — '+describe(before.latest)+'.',
    '',
    'After replay — '+describe(view.latest)+'. Next release expected '+(view.expectedOn||'unknown')+'.',
    '',
    'One [EIA industrial series pair]('+source.live+'), in cents/kWh. Monthly example only. '+
      source.example.meterKW+' kW × '+source.example.hours+' h, '+source.example.reservedITKW+
      ' reserved IT kW at $'+source.example.premiumUSDPerKWMonth.toFixed(2)+'/kW-month extra rent. '+
      'A failed or rejected check leaves the last valid price in place. Repeats add no monthly samples.',
    '',
    '| Captured UTC | Run and artifact | Result | Changed months and monthly savings after rent |',
    '|---|---|---|---|', ...rows,
    '',
    'For #8. Owner decision required. No change to the site, model assumptions or prior evidence.'
  ].join('\n');
  return {start,end,flags:[...flags],missing,missingAttempts,summary,
    files:additions.map(({record,run,attempt,artifact})=>({
      path:file(record),content:encode(record),run,attempt,artifact
    }))};
}

// Compare complete path sets and bytes. Reproduction must not depend on the proposal text.
function verify(packet, diff) {
  assert(packet.files.length>0, 'no new checks to review');
  assert.deepEqual(diff.map(x=>x.path).sort(), packet.files.map(x=>x.path).sort(), 'different file set');
  for (const x of diff) {
    assert.equal(x.status,'A','expected an addition');
    assert.equal(x.mode,'100644','expected a regular data file');
    assert.equal(x.content,packet.files.find(y=>y.path===x.path).content,'artifact mismatch');
  }
}

module.exports={windowFor, shift, proposal, verify, basePath};
