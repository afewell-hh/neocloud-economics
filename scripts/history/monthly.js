'use strict';
// Local evidence review only. Never writes to the ledger or creates a daily check.
const assert = require('node:assert/strict');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {day, validate, source} = require('./eia');
const {load, replay, example} = require('./ledger');

const months = 'January February March April May June July August September October November December'.split(' ');
const base = 'https://www.eia.gov/electricity/monthly/';
const pad = n => String(n).padStart(2,'0');

function urls(date, location) {
  assert(day(date) && ['current_month','archive'].includes(location),
    'Usage: node scripts/history/monthly.js YYYY-MM-DD current_month|archive');
  const issue = months[Number(date.slice(5,7))-1].toLowerCase() + date.slice(0,4);
  return {calendar:base+'update/archive/'+issue+'/', url:base+location+'/'+issue+'.zip'};
}

function readZip(bytes) {
  const out = execFileSync('python3',[path.join(__dirname,'workbook.py')],
    {input:bytes,encoding:'utf8',stdio:'pipe',timeout:15000,maxBuffer:32768});
  return JSON.parse(out);
}

function dateOf(text) {
  const [month,d,y] = text.replace(',','').split(' ');
  const date = y+'-'+pad(months.indexOf(month)+1)+'-'+pad(d);
  assert(day(date),'invalid calendar date');
  return date;
}

function candidate(date, location, html, {cells:c,sha256}, capturedAt) {
  const links = urls(date,location);
  const page = html.replace(/<[^>]+>/g,' ').replaceAll('&nbsp;',' ').replace(/\s+/g,' ');
  const matches = [...page.matchAll(/Data for (\w+) (\d{4}) Release Date: (\w+ \d{1,2}, \d{4}) Next Release Date: (\w+ \d{1,2}, \d{4})/g)];
  assert.equal(matches.length,1,'expected one release calendar');
  const [,month,year,issued,next] = matches[0];
  const prior = String(Number(year)-1);
  assert(months.includes(month) && dateOf(issued) === date,'release mismatch');
  assert.equal(c.A1,'Table 5.6.A. Average Price of Electricity to Ultimate Customers by End-Use Sector,');
  assert.equal(c.A2,'by State, '+month+' '+year+' and '+prior+' (Cents per Kilowatthour)');
  assert.deepEqual([c.F3,c.F4,c.G4,c.A49,c.A55],
    ['Industrial',month+' '+year,month+' '+prior,'Texas','Nevada']);
  const allPreliminary = c.A67.includes('Values are preliminary estimates based on a cutoff model sample.');
  const priorFinal = c.A67.includes('Values for '+prior+' are final. Values for '+year+
    ' are preliminary estimates based on a cutoff model sample.');
  assert(allPreliminary !== priorFinal,'verify quality note');
  const r = {
    id:'archive-'+date, capturedAt, status:'ok', adapter:'xlsx-v1', ...links, sha256,
    publishedOn:date, nextReleaseOn:dateOf(next),
    values:[year,prior].map((y,i)=>({
      period:y+'-'+pad(months.indexOf(month)+1), quality:i && priorFinal ? 'final' : 'preliminary',
      nv:i ? c.G55 : c.F55, tx:i ? c.G49 : c.F49
    }))
  };
  validate(r);
  return r;
}

function review(records, r) {
  validate(r);
  assert.equal(r.adapter,'xlsx-v1');
  const stored = records.find(item=>item.id===r.id);
  if (stored) {
    // When EIA moves the same file from current_month to archive, the digest stays fixed.
    assert.deepEqual({...stored,capturedAt:r.capturedAt,url:r.url},r,'conflicting archive ID');
  }
  const cutoff = r.capturedAt.slice(0,10);
  const original = replay(records,'seen',cutoff);
  const proposed = stored ? records : [...records,r];
  const seen = replay(proposed,'seen',cutoff);
  const printed = replay([r],'issue',r.publishedOn);
  const decision = p => p ? {period:p.period, event:p.eventId, ...example(p)} : null;
  // The archive supplies a date, not an intraday publication timestamp.
  // A check of an older issue on that date may have preceded publication.
  const timingWarnings = records.filter(item=>item.adapter==='html-v1' && item.status==='ok' &&
    item.capturedAt.slice(0,10)===r.publishedOn && item.publishedOn < r.publishedOn)
    .map(item=>({check:item.id, capturedAt:item.capturedAt, observedEdition:item.publishedOn,
      reason:'Same UTC date as release. Publication time unknown. No source regression established.'}));
  const changes = r.values.map(value=>{
    const prior = original.series.get(value.period);
    const after = seen.series.get(value.period);
    const same = prior && prior.nv===value.nv && prior.tx===value.tx && prior.quality===value.quality;
    const status = same ? 'already recorded' : after?.eventId !== r.id ? 'not applied' :
      prior ? 'revision' : 'new period';
    return {period:value.period,status,before:decision(prior),after:decision(after)};
  });
  return {
    reviewOnly:true, scope:source.scope, unit:source.unit, candidate:r, changes, timingWarnings,
    inDatedEdition:decision(printed.latest), existingHistory:decision(original.latest),
    withCandidate:decision(seen.latest), dailyChecksAdded:0
  };
}

async function fetchBytes(url, limit) {
  const response = await fetch(url,{redirect:'error',signal:AbortSignal.timeout(30000)});
  assert(response.ok,'EIA returned HTTP '+response.status);
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    assert(size <= limit,'oversized source');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function main(date, location) {
  const links = urls(date,location);
  const calendar = await fetchBytes(links.calendar,2*1024*1024);
  const packet = await fetchBytes(links.url,64*1024*1024);
  const record = candidate(date,location,calendar.toString('utf8'),readZip(packet),new Date().toISOString());
  console.log(JSON.stringify(review(load(),record),null,2));
}
if (require.main === module) main(...process.argv.slice(2)).catch(error=>{
  console.error(error.message);
  process.exitCode=1;
});
module.exports={candidate,readZip,review};
