'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {collect, unpack, summarize, store, replay, render} = require('../scripts/history/market');
const book = require('../economy/releases/2026-12-21.1.json');
const treasury = 'treasury_3year_par_yield';
const oracle = 'oci_b300_B112237_pay_as_you_go';

function packet(day = '2026-12-25') {
  const events = [
    {source:treasury, unit:'percent_per_year', comparison:'previous_published_observation',
      status:'unchanged', baseline:{date:'2026-12-23',value:4.82},
      current:{date:'2026-12-24',value:4.86}, changeBps:4, pinned:4.86},
    {source:oracle, status:'unavailable', reason:'unexpected_format'},
    ...book.inputs.filter(i => i.sku).map(i => ({source:i.id, status:'unchanged',
      sku:i.sku, field:i.field, unit:i.unit, value:i.value, baseline:i.value, url:book.sources.router.url}))
  ];
  const data = {checkedAt:day+'T13:30:00.000Z', snapshot:book.version, events};
  identify(data);
  return data;
}
function identify(data) {
  for (const e of data.events) e.eventId = [data.snapshot, e.source,
    e.current?.date || data.checkedAt.slice(0,10), e.current?.value ?? e.value ?? e.reason].join('/');
}
function receipt(n, day) {
  const data = packet(day);
  return {version:1,runId:n,trigger:'schedule',checkedAt:data.checkedAt,
    availableAt:day+'T13:30:04Z',...summarize(data,book)};
}

test('failed check retains context, separate baselines and no commercial amounts', () => {
  const data = packet();
  const result = summarize(data,book);
  assert.equal(result.yieldCheck.dailyBp,4);
  assert.equal(result.yieldCheck.releaseBp,0);
  assert.equal(result.failures[oracle],'unexpected_format');
  assert.equal(Object.keys(result.coverage).length,8);
  assert.doesNotMatch(JSON.stringify(result), /rawUsdPerToken|USD per|deepseek|token50\//);
  const t = data.events[0];
  t.daily = {changeBps:4};
  t.release = {changeBps:0};
  assert.deepEqual(summarize(data,book),result);
  t.daily.changeBps = -1;
  assert.throws(() => summarize(data,book), /inconsistent moves/);
});

test('unavailable Treasury and router are gaps, never a fresh value', () => {
  const data = packet();
  data.events = [{source:treasury,status:'unavailable',reason:'request_failed'},data.events[1],
    {source:'router',status:'unavailable',reason:'request_or_schema_failed'}];
  identify(data);
  const r = summarize(data,book);
  assert.equal(r.yieldCheck,null);
  assert.equal(Object.keys(r.failures).length,8);
  assert.equal(r.coverage.token55,'unavailable');
});

test('duplicate or malformed fields stop capture', () => {
  for (const change of [
    x => x.events.push(x.events[0]), x => x.events.pop(), x => x.events[0].changeBps++,
    x => x.events[0].current.date='2026-12-26', x => x.events[1].value=1,
    x => x.events[2].field='wrong', x => x.events[3].eventId='wrong',
    x => x.checkedAt='2026-04-31T13:30:00Z'
  ]) {
    const data = packet();
    change(data);
    assert.throws(() => summarize(data,book));
  }
});

test('a holiday repeat preserves three scheduled checks and one distinct Treasury observation', () => {
  const a = receipt(1,'2026-12-25'), b = receipt(2,'2026-12-26'), c = receipt(3,'2026-12-27');
  const rows = replay([c,a,b,a],'2026-12-25','2026-12-27');
  assert.deepEqual(rows.map(x => x.scheduled),[1,1,1]);
  assert.deepEqual(rows.flatMap(x => x.checks.map(y => y.repeated)),[false,true,true]);
  assert.equal(replay([b,a],'2026-12-26','2026-12-26')[0].checks[0].repeated,true);
  assert.throws(() => replay([a,{...a,trigger:'workflow_dispatch'}],'2026-12-25','2026-12-27'));
});

test('a late upload appears only at its availability cutoff and manual coverage stays separate', () => {
  const a = receipt(1,'2026-12-25'), b = receipt(2,'2026-12-26');
  a.checkedAt = '2026-12-25T23:59:59.500Z';
  a.availableAt = '2026-12-26T00:00:01Z';
  b.trigger = 'workflow_dispatch';
  assert.equal(replay([b,a],'2026-12-25','2026-12-25')[0].checks.length,0);
  const rows = replay([b,a],'2026-12-25','2026-12-27');
  assert.deepEqual(rows.map(x => x.scheduled),[1,0,0]);
  assert.deepEqual(rows.map(x => x.checks.length),[1,1,0]);
  assert.match(render(rows),/workflow_dispatch .*no scheduled record/);
  assert.match(render(rows),/No archived check/);
  assert.throws(() => replay([], '2026-12-27','2026-12-25'));
});

test('append is idempotent and conflicts leave the original intact', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'market-review-'));
  t.after(() => fs.rmSync(dir,{recursive:true,force:true}));
  const a = receipt(7,'2026-12-25');
  assert.equal(store(dir,a),'saved');
  assert.equal(store(dir,a),'already verified');
  assert.throws(() => store(dir,{...a,trigger:'workflow_dispatch'}),/conflicting receipt/);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir,'7.json'),'utf8')),a);
});

test('reject wrong workflow, reruns, absent archives, wrong commit and damaged ZIP before use', () => {
  const repo = {full_name:'afewell-hh/neocloud-economics'};
  const run = {id:123, repository:repo, head_repository:repo, path:'.github/workflows/observe.yml',
    head_branch:'main', head_sha:'a'.repeat(40), run_attempt:1, event:'schedule', status:'completed', conclusion:'failure'};
  const a = {id:456,name:'market-events-123',workflow_run:{id:123,head_branch:'main',head_sha:run.head_sha}};
  const get = (r,artifacts) => key => key === 'runs/123' ? r : {total_count:artifacts.length,artifacts};
  for (const edit of [{path:'other'}, {head_branch:'other'}, {run_attempt:2}, {status:'queued'}])
    assert.throws(() => collect(123,get({...run,...edit},[a])),/unexpected run/);
  for (const files of [[],[a,a],[{...a,expired:true}],[{...a,workflow_run:{...a.workflow_run,head_sha:'b'.repeat(40)}}]])
    assert.throws(() => collect(123,get(run,files)),/artifact/);
  const bytes = Buffer.from('damaged');
  assert.throws(() => unpack(bytes,{size_in_bytes:bytes.length,digest:'wrong'}),/digest/);
});
