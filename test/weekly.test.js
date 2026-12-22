'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const {checkId}=require('../scripts/history/eia');
const {windowFor,proposal,verify}=require('../scripts/history/weekly');
const {gather,readArtifact}=require('../scripts/history/weekly-actions');
const seed=require('../history/eia/backfill.json');
const live=require('../history/eia/checks/epm-20261222T092403362Z.json');
const records=[...seed,live];
const at=d=>'2026-12-'+d+'T21:41:20.000Z';

function item(d,nv=10.07) {
  const r=structuredClone(live);
  r.capturedAt=at(d);
  r.id=checkId(r.capturedAt);
  r.values[0].nv=nv;
  return {run:d,attempt:1,artifact:d*100,record:r};
}
function pack(t,candidate,extra=false) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'batch-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const name=candidate.record.id+'.json';
  fs.writeFileSync(path.join(dir,name),JSON.stringify(candidate.record,null,2)+'\n');
  const names=[name];
  if (extra) { fs.writeFileSync(path.join(dir,'extra'),'x'); names.push('extra'); }
  execFileSync('zip',['-q','check.zip',...names],{cwd:dir});
  const bytes=fs.readFileSync(path.join(dir,'check.zip'));
  const meta={id:candidate.artifact,name:'eia-check-'+candidate.run+'-'+candidate.attempt,
    created_at:at(22),workflow_run:{id:candidate.run,head_sha:'abc',head_branch:'main'},
    digest:'sha256:'+createHash('sha256').update(bytes).digest('hex'),size_in_bytes:bytes.length,expired:false};
  return {bytes,meta};
}
test('the weekly batch includes the last stored date, catches up, and stops before retention loss',()=>{
  assert.equal(windowFor(records,'2026-12-27'),'2026-12-22');
  assert.equal(windowFor(records,'2027-01-10'),'2026-12-22');
  assert.throws(()=>windowFor(records,'2027-03-05'),/recover/);
  assert.equal(proposal(records,'2026-12-21',[]).files.length,0);
  const same=item(22);
  const p=proposal(records,'2026-12-22',[same,same]);
  assert.equal(p.files.length,1);
  assert.deepEqual(p.flags,[]);
  assert.match(p.summary,/unchanged/);
  assert.match(p.summary,/−\$638\.61/);
  assert.equal(proposal([...records,same.record],p.end,[same]).files.length,0);
  assert.throws(()=>proposal(records,p.end,[same,item(22,10.08)]),/conflicting/);
  assert.throws(()=>proposal(records,p.end,[item(23)]),/outside/);
});

test('reversals within a week are visible even when leading values finish unchanged',()=>{
  const first=item(23,10.30), repeat=item(24,10.30), back=item(25);
  const p=proposal(records,'2026-12-25',[back,repeat,first]);
  assert.deepEqual(p,proposal(records,'2026-12-25',[first,repeat,back]));
  assert(p.flags.includes('decision reversal') && p.flags.includes('revision'));
  assert(p.flags.includes('release overdue'));
  assert.equal((p.summary.match(/revised from/g)||[]).length,2);
  assert.match(p.summary,/\$396.49/);
  assert.deepEqual(p.files.map(x=>x.run),[23,24,25]);
});

test('missing days, a missing artifact, a failed attempt and a stale table are distinct',()=>{
  const failed=item(23), stale=item(25);
  const r=failed.record;
  failed.record={id:r.id,capturedAt:r.capturedAt,adapter:r.adapter,url:r.url,
    status:'unavailable',reason:'http',values:null};
  stale.record.publishedOn='2026-12-23';
  stale.record.nextReleaseOn='2027-01-25';
  const p=proposal(records,'2026-12-25',[failed,stale],['24.1']);
  assert.deepEqual(p.missing,['2026-12-24']);
  assert.deepEqual(p.missingAttempts,['24.1']);
  for(const flag of ['missing run artifacts','review','unavailable','release overdue']) assert(p.flags.includes(flag));
  assert.match(p.summary,/unavailable \| http/);
  assert.match(p.summary,/After replay — 2026-09/);
});

test('a new issue can revise the year-ago value without moving the leading decision',()=>{
  const c=item(23);
  Object.assign(c.record,{publishedOn:'2026-12-23',nextReleaseOn:'2027-01-26',values:[
    {period:'2026-10',quality:'preliminary',nv:9,tx:7},
    {period:'2025-10',quality:'final',nv:11,tx:5}
  ]});
  const p=proposal(records,'2026-12-23',[c]);
  assert(p.flags.includes('new period') && p.flags.includes('revision'));
  assert(!p.flags.includes('release overdue'));
  assert.match(p.summary,/2025-10 final NV 11.00 \/ TX 5.00¢ revised/);
});

test('verification requires the exact expected files, bytes and modes, with no extras',()=>{
  const p=proposal(records,'2026-12-22',[item(22)]);
  const x={...p.files[0],mode:'100644',status:'A'};
  verify(p,[x]);
  for (const changes of [[],[x,x],[{...x,content:x.content+' '}],[{...x,mode:'120000'}],
    [{...x,status:'M'}],[{...x,path:'other'}]]) assert.throws(()=>verify(p,changes));
  assert.throws(()=>verify({files:[]},[]));
});

test('daily provenance includes failed runs and retries but rejects foreign and corrupt inputs',t=>{
  const c=item(22);
  const {meta,bytes}=pack(t,c);
  const repository={full_name:'afewell-hh/neocloud-economics'};
  const run={event:'schedule',repository,head_repository:repository,head_branch:'main',id:22,
    head_sha:'abc',path:'.github/workflows/eia.yml',created_at:at(22),updated_at:at(22),
    status:'completed',conclusion:'failure',run_attempt:2};
  const api=url=>url.includes('/attempts/') ? {run_started_at:at(22)} :
    url.startsWith('workflows/') ? {total_count:1,workflow_runs:[run]} :
    {total_count:1,artifacts:[meta]};
  const fetch=()=>gather('2026-12-22','2026-12-22',api,id=>{assert.equal(id,c.artifact);return bytes;});
  assert.deepEqual(fetch(),{candidates:[c],missingAttempts:['22.2']});
  run.created_at='2026-12-01T10:00:00Z';
  assert.deepEqual(gather('2026-12-22','2026-12-22',url=>{
    if (url.startsWith('workflows/')) assert.match(url,/created=%3E%3D2026-10-28/);
    return api(url);
  },()=>bytes).candidates,[c]);
  meta.expired=true;
  assert.deepEqual(fetch().missingAttempts,['22.1','22.2']);
  meta.expired=false;
  meta.workflow_run.head_sha='def';
  assert.throws(fetch,/origin/);
  meta.workflow_run.head_sha='abc';
  run.head_branch='other';
  assert.throws(fetch,/origin/);
  run.head_branch='main';
  run.event='pull_request';
  assert.equal(fetch().candidates.length,0);
  const multi=pack(t,c,true);
  assert.throws(()=>readArtifact(multi.meta,multi.bytes),/member/);
  bytes[5]^=1;
  assert.throws(()=>readArtifact(meta,bytes),/digest/);
});

test('a deferred calendar with identical rates needs attention even after recovery',()=>{
  const moved=item(23);
  moved.record.nextReleaseOn='2027-01-26';
  const p=proposal(records,'2026-12-23',[moved]);
  assert.deepEqual(p.flags,['calendar shift']);
  assert.match(p.summary,/2026-12-23 → 2027-01-26/);
  const back=proposal(records,'2026-12-24',[moved,item(24)]);
  assert.match(back.summary,/2027-01-26 → 2026-12-23/);
});

test('a late deviation displays its already-stored recovery without proposing it twice',()=>{
  const earlier=item(22,10.22);
  earlier.record.capturedAt='2026-12-22T12:00:00.000Z';
  earlier.record.id=checkId(earlier.record.capturedAt);
  const p=proposal([...records,item(22).record],'2026-12-22',[earlier]);
  assert.equal(p.files.length,1);
  assert.match(p.summary,/Already stored .*revised from \$36.45 to −\$638.61/);
  assert.equal((p.summary.match(/revised from/g)||[]).length,2);
});
