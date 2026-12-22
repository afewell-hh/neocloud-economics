'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {day, source, validate} = require('./eia');
const root = path.resolve(__dirname, '../../history/eia');
const checks = path.join(root,'checks');
const read = file => JSON.parse(fs.readFileSync(file,'utf8'));

function ordered(records) {
  const ids = new Set();
  for (const r of records) {
    validate(r);
    assert(!ids.has(r.id), 'duplicate event ID');
    ids.add(r.id);
  }
  // Apply archives in publication order even if imported late. Visibility at a
  // given cutoff is a separate decision below. Corrections first seen live
  // never inherit a backdated publication timestamp.
  const effective = r => r.adapter === 'xlsx-v1' ? r.publishedOn : r.capturedAt;
  return [...records].sort((a,b) => effective(a).localeCompare(effective(b)) || a.id.localeCompare(b.id));
}

function load() {
  const seed = read(path.join(root,'backfill.json'));
  assert(seed.every(r => r.adapter === 'xlsx-v1'));
  assert(seed.some(r => r.id === source.reference));
  const daily = fs.existsSync(checks) ? fs.readdirSync(checks).map(name => {
    const file = path.join(checks,name);
    assert(fs.lstatSync(file).isFile());
    const r = read(file);
    assert(r.adapter === 'html-v1' && name === r.id+'.json');
    return r;
  }) : [];
  return ordered([...seed,...daily]);
}

// 'issue' reconstructs archived printings. Live corrections only enter when seen.
function replay(records, clock, cutoff) {
  assert(['issue','seen'].includes(clock) && day(cutoff), 'expected issue|seen and YYYY-MM-DD');
  const series = new Map();
  let lastCheck = null, current = null;
  const checks = [];
  for (const r of ordered(records)) {
    const date = clock === 'issue' && r.adapter === 'xlsx-v1' ? r.publishedOn : r.capturedAt.slice(0,10);
    if (date > cutoff) continue;
    lastCheck = r;
    const event = {id:r.id, status:r.status, changes:[]};
    checks.push(event);
    if (r.status === 'unavailable') {
      event.reason = r.reason;
      continue;
    }
    if (current) {
      const sameIssue = r.publishedOn === current.publishedOn;
      const samePeriod = r.values[0].period === current.values[0].period;
      if (r.publishedOn < current.publishedOn || r.values[0].period < current.values[0].period) {
        event.status = 'regression';
        continue;
      }
      if (sameIssue !== samePeriod) {
        event.status = 'review';
        continue;
      }
    }
    current = r;
    for (const v of r.values) {
      const old = series.get(v.period);
      if (old && old.nv === v.nv && old.tx === v.tx && old.quality === v.quality) continue;
      const point = {...v, eventId:r.id, publishedOn:r.publishedOn, capturedAt:r.capturedAt,
        revisionOf:old?.eventId ?? null};
      series.set(v.period,point);
      event.changes.push(point);
    }
    event.status = event.changes.length ? 'changed' : 'unchanged';
  }
  const latest = current ? series.get(current.values[0].period) : null;
  const reference = records.find(r => r.id === source.reference);
  const eligible = checks.some(e => e.id === source.reference);
  const versusReference = eligible && latest ?
    {id:source.reference, period:reference.values[0].period,
     spreadDeltaCents:round(spread(latest)-spread(reference.values[0]))} : null;
  return {checks, series, latest, versusReference,
    lastCheck:lastCheck?.id ?? null, lastSuccess:current?.id ?? null,
    expectedOn:current?.nextReleaseOn ?? null, overdue:!!current && cutoff >= current.nextReleaseOn};
}

const round = x => Math.round(x*100)/100;
const spread = v => round(v.nv-v.tx);
function example(point) {
  if (!point) return null;
  const p = source.example;
  const avoided = spread(point) * p.meterKW * p.hours / 100;
  const net = avoided - p.premiumUSDPerKWMonth * p.reservedITKW;
  return {spreadCentsPerKWh:spread(point), premiumLimitUSDPerKWMonth:round(avoided/p.reservedITKW),
    monthlySavingsUSD:round(net), coversPremium:net >= 0};
}

// Count UTC days with no archived live check separately from failed attempts.
function gaps(records, start, end) {
  assert(day(start) && day(end) && start <= end);
  const days = new Set(records.filter(r => r.adapter === 'html-v1').map(r => r.capturedAt.slice(0,10)));
  const missing = [];
  for (let t=Date.parse(start); t<=Date.parse(end); t+=86400000) {
    const date = new Date(t).toISOString().slice(0,10);
    if (!days.has(date)) missing.push(date);
  }
  return missing;
}

// Import only the normalized output of the daily collector. Check the entire batch first.
function stage(dir, output = checks) {
  const files = fs.readdirSync(dir,{recursive:true}).filter(name => /^epm-.*\.json$/.test(path.basename(name)));
  assert(files.length, 'no EIA candidates');
  const additions = new Map();
  for (const name of files) {
    const file = path.join(dir,name);
    assert(fs.lstatSync(file).isFile() && fs.statSync(file).size <= 8192);
    const r = read(file);
    validate(r);
    assert(r.adapter === 'html-v1' && r.id+'.json' === path.basename(name));
    assert(r.capturedAt <= new Date().toISOString(), 'future check');
    const dest = path.join(output,r.id+'.json');
    if (fs.existsSync(dest)) assert.deepEqual(read(dest),r,'existing record differs');
    else if (additions.has(dest)) assert.deepEqual(additions.get(dest),r,'conflicting records');
    else additions.set(dest,r);
  }
  fs.mkdirSync(output,{recursive:true});
  for (const [dest,r] of additions) fs.writeFileSync(dest,JSON.stringify(r,null,2)+'\n',{flag:'wx'});
  return additions.size;
}
module.exports = {ordered, load, replay, gaps, example, stage};
