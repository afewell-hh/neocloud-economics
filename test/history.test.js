'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {checkId, collect, parse, validate} = require('../scripts/history/eia');
const {load, ordered, replay, gaps, example, stage} = require('../scripts/history/ledger');
const seed = require('../history/eia/backfill.json');
const known = seed.at(-1);
const live = require('../history/eia/checks/epm-20261222T092403362Z.json');
const time = day => '2026-12-' + day + 'T22:00:00.000Z';
function sample(day, price=10.07) {
  const r = structuredClone(live);
  r.id = checkId(time(day));
  r.capturedAt = time(day);
  r.values[0].nv = price;
  return r;
}
function scratch(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'eia-test-'));
  t.after(() => fs.rmSync(dir,{recursive:true,force:true}));
  return dir;
}

test('archive has thirteen dated releases and the live seed independently matches the latest pairs', () => {
  load();
  assert.equal(seed.length,13);
  const baseline = replay(seed,'issue','2026-11-24');
  assert.equal(baseline.series.size,25);
  assert.deepEqual(live.values,known.values);
  assert.equal(live.publishedOn,known.publishedOn);
  assert.equal(live.nextReleaseOn,'2026-12-23');
  assert.equal(example(baseline.latest).monthlySavingsUSD,-638.61);
});

test('original and revised September decisions survive backfill and agree with hand arithmetic', () => {
  const period = '2025-09';
  const lookup = (events,cutoff) => replay(events,'issue',cutoff).series.get(period);
  assert.equal(lookup(seed,'2025-11-24'),undefined);
  const before = lookup(seed,'2025-11-25');
  assert.deepEqual(before, lookup(seed.slice(0,1),'2025-11-25'));
  assert.deepEqual(example(before),{spreadCentsPerKWh:3.09,premiumLimitUSDPerKWMonth:13.91,
    monthlySavingsUSD:-593.61,coversPremium:false});
  const after = lookup(seed,'2026-11-24');
  assert.equal(after.revisionOf,before.eventId);
  assert.deepEqual(example(after),{spreadCentsPerKWh:3.45,premiumLimitUSDPerKWMonth:15.53,
    monthlySavingsUSD:1026.55,coversPremium:true});
  assert.equal(replay(seed,'seen','2026-12-21').series.size,0);
  assert.equal(replay(seed,'issue','2025-11-25').versusReference,null);
  assert.throws(()=>replay(seed,'issue','2026-02-30'));
});

test('a repeated deviation is a single change, separate from the reference delta', () => {
  const first = sample(23,10.22), second = sample(24,10.22);
  const r = replay([known,second,first],'seen','2026-12-24');
  assert.deepEqual(r.checks.map(e=>e.status),['changed','changed','unchanged']);
  assert.equal(r.checks[1].changes.length,1);
  assert.equal(r.latest.eventId,first.id);
  assert.equal(r.lastSuccess,second.id);
  assert.equal(r.versusReference.spreadDeltaCents,.15);
  assert.equal(r.overdue,true);
  assert.deepEqual(replay([known,first,second],'issue','2026-12-22'),replay([known],'issue','2026-12-22'));
});

test('failures, a missed run and a regressed source never refresh evidence', async () => {
  const failure = await collect(async()=>new Response('untrusted response',{status:503}),()=>time(23));
  assert.equal(failure.values,null);
  assert.equal(failure.reason,'http');
  assert(!JSON.stringify(failure).includes('untrusted'));
  const stale = sample(25);
  stale.publishedOn='2026-10-23';
  const records = [known,live,failure,stale];
  const view = replay(records,'seen','2026-12-25');
  assert.deepEqual(view.checks.map(e=>e.status),['changed','unchanged','unavailable','regression']);
  assert.equal(view.lastSuccess,live.id);
  assert.equal(view.latest.eventId,known.id);
  assert.deepEqual(gaps(records,'2026-12-22','2026-12-25'),['2026-12-24']);
  assert.equal(example(null),null);
});

test('a non-OK response reports only its validated status and leaves the failed check unchanged', async () => {
  const body = 'secret-body';
  const make = status => async()=>new Response(body,{status,headers:{'x-secret':'header-value'}});
  const seen = [];
  const baseline = await collect(make(503),()=>time(23),()=>{});
  const failure = await collect(make(503),()=>time(23),s=>seen.push(s));
  assert.deepEqual(seen,[503]);
  assert.deepEqual(failure,baseline);
  assert.deepEqual(Object.keys(failure).sort(),['adapter','capturedAt','id','reason','status','url','values']);
  assert.equal(failure.reason,'http');
  assert.equal(failure.values,null);
  // A throwing reporter cannot change the observed result.
  assert.deepEqual(await collect(make(503),()=>time(23),()=>{throw Error('boom');}),baseline);
  // Default reporter writes one short line to stderr, never body or headers.
  const writes = [];
  const original = process.stderr.write;
  process.stderr.write = chunk => { writes.push(String(chunk)); return true; };
  try { await collect(make(429),()=>time(23)); } finally { process.stderr.write = original; }
  assert.deepEqual(writes,['EIA collection HTTP status 429\n']);
  // Success, transport and parse failures report nothing.
  const none = [];
  await collect(async()=>{throw Error('down');},()=>time(23),s=>none.push(s));
  await collect(async()=>new Response('<html></html>',{status:200}),()=>time(23),s=>none.push(s));
  assert.deepEqual(none,[]);
});

test('a new period is distinct from a revision to an old period', () => {
  const next = sample(24);
  next.publishedOn='2026-12-23';
  next.nextReleaseOn='2027-01-26';
  next.values = [{period:'2026-10',quality:'preliminary',nv:9,tx:7},
    {period:'2025-10',quality:'final',nv:7,tx:6}];
  const view = replay([...seed,next],'seen','2026-12-24');
  assert.equal(view.checks.at(-1).changes[0].revisionOf,null);
  assert.equal(view.checks.at(-1).changes[1].revisionOf,'archive-2025-12-23');
  assert.equal(view.overdue,false);
});

test('strict evidence contract rejects ambiguous events and invalid values', () => {
  for (const edit of [
    r=>r.values.pop(),r=>r.values[1].period='2025-10',r=>r.values[0].tx=null,
    r=>r.values[0].nv=NaN,r=>r.values[0].nv=0,r=>r.values[0].nv=1080,
    r=>r.url='https://example.com/',r=>r.publishedOn='2027-11-24',
    r=>r.body='unapproved',r=>r.id='../wrong',r=>r.values[0].quality='estimate'
  ]) {
    const r = sample(22);
    edit(r);
    assert.throws(()=>validate(r));
  }
  assert.throws(()=>ordered([live,live]));
});

const row = cells => '<tr>'+cells.map(c=>'<td>'+c+'</td>').join('')+'</tr>';
const mock = [
  'Data for September 2026 Release Date: November 24, 2026 Next Release Date: December 23, 2026',
  'Table 5.6.A. Average Price of Electricity to Ultimate Customers by End-Use Sector,',
  'by State, September 2026 and 2025 (Cents per Kilowatthour)',
  '<table>',row(['&nbsp;','Residential','Commercial','Industrial','Transportation','All Sectors']),
  row(['Census Division<br>and State', ...Array(5).fill(['September 2026','September 2025']).flat()]),
  row(['Texas',1,2,3,4,'6.99','6.56',7,8,9,10]),
  row(['Nevada',1,2,3,4,'10.07','10.01',7,8,9,10]),'</table>',
  'Values for 2025 are final. Values for 2026 are preliminary estimates based on a cutoff model sample.'
].join(' ');

test('adapter recognizes scope, quality and dates, rejecting changed units, duplicate rows and shuffled columns', async () => {
  const parsed=parse(mock);
  assert.deepEqual(parsed.values,known.values);
  assert.equal(parsed.publishedOn,known.publishedOn);
  assert.equal(parsed.nextReleaseOn,known.nextReleaseOn);
  const prelim = mock.replace('Values for 2025 are final. Values for 2026','Values');
  assert.equal(parse(prelim).values[1].quality,'preliminary');
  for (const text of [mock.replace('Cents','Dollars'),mock.replace('Texas','Nevada'),
    mock.replace('6.56','--'),mock.replace('Commercial','Industrial'),
    mock.replace('2025 are final','2025 were revised'),mock.replace('10.07','10.07<td>1</td>')]) {
    const r=await collect(async()=>new Response(text),()=>time(22));
    assert.equal(r.reason,'format');
    assert.equal(r.status,'unavailable');
  }
  const success=await collect(async()=>new Response(mock),()=>time(22));
  validate(success);
  assert.equal(success.status,'ok');
});

test('staging a downloaded candidate twice is idempotent and changing it is rejected', t => {
  const dir=scratch(t), dest=scratch(t);
  const r = sample(22);
  r.capturedAt='2025-12-22T08:30:00.000Z';
  r.publishedOn='2025-11-25';
  r.nextReleaseOn='2025-12-23';
  r.values=seed[0].values;
  r.id=checkId(r.capturedAt);
  const candidate=path.join(dir,r.id+'.json');
  fs.writeFileSync(candidate,JSON.stringify(r));
  assert.equal(stage(dir,dest),1);
  assert.equal(stage(dir,dest),0);
  const altered=structuredClone(r);
  altered.values[0].nv=8.1;
  fs.writeFileSync(candidate,JSON.stringify(altered));
  assert.throws(()=>stage(dir,dest));
});

test('SQLite is disposable and preserves both vintages and null failures', t => {
  const filename=path.join(scratch(t),'electricity.sqlite');
  const exportDB=require('../scripts/history/sqlite');
  const failure={id:checkId(time(23)),capturedAt:time(23),adapter:'html-v1',url:live.url,
    status:'unavailable',reason:'network',values:null};
  exportDB([...seed,failure],filename);
  assert.throws(()=>exportDB(seed,filename));
  const db=new (require('node:sqlite').DatabaseSync)(filename,{readOnly:true});
  try {
    assert.equal(db.prepare('SELECT COUNT(*) n FROM prices').get().n,52);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM checks WHERE status='unavailable'").get().n,1);
    const rows=db.prepare("SELECT cents_per_kwh FROM prices WHERE period='2025-09' AND state='NV' ORDER BY event_id").all();
    assert.deepEqual(rows.map(r=>r.cents_per_kwh),[9.83,10.01]);
  } finally { db.close(); }
});

test('a late archive restores older periods without displacing the latest release', () => {
  const delayed = structuredClone(seed);
  delayed[0].capturedAt=time(24);
  const early=replay(delayed,'seen','2026-12-23');
  assert.equal(early.series.size,24);
  const seen=replay(delayed,'seen','2026-12-24');
  assert.equal(seen.series.size,25);
  assert.equal(seen.latest.eventId,known.id);
  assert.equal(seen.series.get('2025-09').revisionOf,seed[0].id);
  assert.equal(replay(delayed,'issue','2025-11-25').series.size,2);
});

test('a refreshed banner over an old table cannot clear the overdue flag', () => {
  const stale=sample(24);
  stale.publishedOn='2026-12-23';
  stale.nextReleaseOn='2027-01-26';
  const view=replay([...seed,stale],'seen','2026-12-24');
  assert.equal(view.checks.at(-1).status,'review');
  assert.equal(view.overdue,true);
  assert.equal(view.lastSuccess,known.id);
});
