'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {collect, unpack, summarize, store, replay, render, list, sync, renderSync} = require('../scripts/history/market');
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

// Offline listing fixtures: creation dates are run dates, not evidence cutoffs.
const repoName = {full_name:'afewell-hh/neocloud-economics'};
function run(id, created, extra = {}) {
  return {id, created_at:created, path:'.github/workflows/observe.yml', head_branch:'main', repository:repoName,
    head_repository:repoName, head_sha:'a'.repeat(40), event:'schedule', status:'completed', conclusion:'success', run_attempt:1, ...extra};
}
function pages(runs, calls = []) {
  return route => {
    calls.push(route);
    const page = Number(/&page=(\d+)/.exec(route)[1]);
    return {total_count:runs.length, workflow_runs:runs.slice((page-1)*10, page*10)};
  };
}
function privateDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'market-sync-'));
  t.after(() => fs.rmSync(dir,{recursive:true,force:true}));
  return dir;
}

test('listing pages at 10 runs, pads the query and keeps only the exact creation window', () => {
  const runs = Array.from({length:23}, (_, i) => run(100 + i, '2026-12-23T13:23:00Z'));
  runs.push(run(200,'2026-12-21T23:59:59Z'), run(201,'2026-12-25T00:00:00Z'));
  const calls = [];
  const got = list('2026-12-22','2026-12-24',pages(runs,calls));
  assert.equal(got.length,23);
  assert.equal(calls.length,3);
  assert.match(calls[0],/per_page=10&page=1&created=2026-12-21\.\.2026-12-25/);
  assert.match(calls[0],/branch=main/);
  assert.throws(() => list('2026-12-01','2026-12-31',pages([])),/at most 30/);
  assert.equal(list('2026-12-01','2026-12-30',pages([])).length,0);
});

test('incomplete, duplicate, shifting or out-of-scope listings are rejected', () => {
  const ok = Array.from({length:12}, (_, i) => run(1 + i, '2026-12-23T13:23:00Z'));
  assert.throws(() => list('2026-12-22','2026-12-24',route => ({total_count:12, workflow_runs:
    /&page=1/.test(route) ? ok.slice(0,10) : []})),/incomplete/);
  assert.throws(() => list('2026-12-22','2026-12-24',route => ({total_count:11, workflow_runs:/&page=1/.test(route) ? ok.slice(0,10) : []})),/incomplete/);
  assert.throws(() => list('2026-12-22','2026-12-24',route => ({total_count:/&page=1/.test(route) ? 12 : 13,
    workflow_runs:ok.slice(/&page=1/.test(route) ? 0 : 10, /&page=1/.test(route) ? 10 : 12)})),/changed/);
  assert.throws(() => list('2026-12-22','2026-12-24',pages([ok[0],ok[0]])),/duplicate/);
  for (const edit of [{path:'other.yml'}, {head_branch:'dev'}, {repository:{full_name:'x/y'}}, {created_at:'bad'}])
    assert.throws(() => list('2026-12-22','2026-12-24',pages([{...ok[0],...edit}])),/scope/);
  assert.throws(() => list('2026-12-22','2026-12-24',() => ({total_count:1})),/incomplete/);
});

test('sync keeps good runs through partial failures, reports gaps and repeats without rewriting', t => {
  const dir = privateDir(t);
  const runs = [
    run(1,'2026-12-22T13:23:00Z'),
    run(2,'2026-12-22T15:00:00Z',{event:'workflow_dispatch',conclusion:'failure'}),
    run(3,'2026-12-24T13:23:00Z',{status:'in_progress',conclusion:null}),
    run(4,'2026-12-24T14:00:00Z',{event:'workflow_dispatch',conclusion:'cancelled'}),
    run(5,'2026-12-24T14:30:00Z',{event:'workflow_dispatch'})
  ];
  const gather = id => {
    if (id === 5) throw new Error('wrong or expired artifact\nstack detail');
    return {...receipt(id,'2026-12-25'), runId:id, commit:'a'.repeat(40), trigger:id === 2 ? 'workflow_dispatch' : 'schedule',
      conclusion:id === 2 ? 'failure' : 'success'};
  };
  const first = sync(dir,'2026-12-22','2026-12-24',pages(runs),gather);
  assert.deepEqual(first.results.map(x => x.result),['saved','saved','deferred','no evidence','IMPORT FAILED']);
  assert.equal(first.failed,1);
  assert.match(first.results[1].note,/collector failed; evidence verified/);
  assert.match(first.results[4].note,/^wrong or expired artifact$/);
  assert.deepEqual(first.days.map(d => [d.scheduled,d.manual,d.imported]),[[1,1,2],[0,0,0],[1,2,0]]);
  const text = renderSync(first);
  assert.match(text,/2026-12-23 \| No scheduled run in the selected list/);
  assert.match(text,/not a source outage/);
  assert.doesNotMatch(text,/USD|price|rawUsd/i);
  assert.deepEqual(fs.readdirSync(dir).sort(),['1.json','2.json']);
  const before = fs.statSync(path.join(dir,'1.json')).mtimeMs;
  const again = sync(dir,'2026-12-22','2026-12-24',pages(runs),gather);
  assert.deepEqual(again.results.map(x => x.result),['already verified','already verified','deferred','no evidence','IMPORT FAILED']);
  assert.equal(fs.statSync(path.join(dir,'1.json')).mtimeMs,before);
  // A conflicting existing file is a failed import and stays untouched.
  fs.writeFileSync(path.join(dir,'1.json'),'{}\n');
  const bad = sync(dir,'2026-12-22','2026-12-22',pages(runs),gather);
  assert.match(bad.results[0].note,/conflicting receipt for 1 \(existing local file not re-verified\)/);
  assert.equal(fs.readFileSync(path.join(dir,'1.json'),'utf8'),'{}\n');
});

test('sync CLI rejects a bad window before any request and listing errors write nothing', t => {
  const dir = privateDir(t);
  assert.throws(() => sync(dir,'2026-12-24','2026-12-22',pages([])),/ordered/);
  assert.throws(() => sync(dir,'2026-12-22','2026-12-24',() => ({total_count:1,workflow_runs:[]})));
  assert.deepEqual(fs.readdirSync(dir),[]);
});

test('sync rejects a receipt that disagrees with the listing or a rerun, and writes nothing for it', t => {
  const dir = privateDir(t);
  const sha = 'c'.repeat(40);
  const runs = [run(11,'2026-12-23T13:23:00Z',{head_sha:sha}), run(12,'2026-12-23T13:24:00Z',{head_sha:sha}),
    run(13,'2026-12-23T13:25:00Z',{head_sha:sha}), run(14,'2026-12-23T13:26:00Z',{head_sha:sha,run_attempt:2}),
    run(15,'2026-12-23T13:27:00Z',{head_sha:sha})];
  const good = id => ({...receipt(id,'2026-12-25'), runId:id, commit:sha, conclusion:'success'});
  const gather = id => ({
    11:{...good(11), trigger:'workflow_dispatch', conclusion:'failure'}, // other run's shape for the same id
    12:{...good(12), commit:'d'.repeat(40)},
    13:{...good(13), runId:99},
    14:good(14),
    15:good(15)
  })[id];
  const out = sync(dir,'2026-12-23','2026-12-23',pages(runs),gather);
  assert.deepEqual(out.results.map(x => x.result),['IMPORT FAILED','IMPORT FAILED','IMPORT FAILED','IMPORT FAILED','saved']);
  assert.match(out.results[0].note,/^receipt does not match the run listing$/);
  assert.match(out.results[3].note,/^rerun/);
  assert.equal(out.results[0].trigger,'schedule');
  assert.deepEqual(out.days.map(d => [d.scheduled,d.imported]),[[5,1]]);
  assert.deepEqual(fs.readdirSync(dir),['15.json']);
  // The listing itself must carry a known trigger and a 40-hex head commit.
  for (const edit of [{event:'push'}, {head_sha:'abc'}, {head_sha:undefined}])
    assert.throws(() => list('2026-12-22','2026-12-24',pages([{...runs[0],...edit}])),/scope/);
});

test('sync never prints exception text from loaders, parsers or assertions', t => {
  const dir = privateDir(t);
  const secret = 'USD 1.2345 per million';
  const runs = [1,2,3,4,5].map(n => run(20 + n,'2026-12-23T13:2' + n + ':00Z'));
  const gather = id => {
    if (id === 21) JSON.parse('{"price": ' + secret + '}');
    if (id === 22) throw new Error('boom ' + secret);
    if (id === 23) assert.equal(1.2345, 4.86);
    if (id === 24) throw new Error('wrong or expired artifact\n' + secret);
    return {...receipt(id,'2026-12-25'), runId:id, commit:'a'.repeat(40), conclusion:'success'};
  };
  const out = sync(dir,'2026-12-23','2026-12-23',pages(runs),gather);
  assert.deepEqual(out.results.map(x => x.result),['IMPORT FAILED','IMPORT FAILED','IMPORT FAILED','IMPORT FAILED','saved']);
  assert.equal(out.results[0].note,'unreadable data');
  assert.equal(out.results[1].note,'could not be verified (details withheld)');
  assert.equal(out.results[2].note,'could not be verified (details withheld)');
  assert.equal(out.results[3].note,'wrong or expired artifact'); // expiry stays actionable
  assert.doesNotMatch(renderSync(out),/1\.2345|boom|USD/);
  // A conflict stays actionable and untouched.
  fs.writeFileSync(path.join(dir,'25.json'),'{}\n');
  const again = sync(dir,'2026-12-23','2026-12-23',pages(runs),gather);
  assert.match(again.results[4].note,/^conflicting receipt for 25 \(existing local file not re-verified\)$/);
  // Listing failures: parser text and unknown errors become fixed categories.
  for (const [boom, want] of [[() => JSON.parse('USD 1.2345'),/^unreadable data$/],
      [() => { throw new Error('gh: ' + secret); },/^run listing unavailable or unverifiable; nothing was written$/]])
    assert.throws(() => sync(dir,'2026-12-23','2026-12-23',boom), err => want.test(err.message) && !/1\.2345/.test(err.message));
});
