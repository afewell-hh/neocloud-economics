'use strict';
// Only the workflow calls this adapter. All GitHub operations below are GETs.
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const assert=require('node:assert/strict');
const {load}=require('./ledger');
const {shift,windowFor,proposal,verify,basePath}=require('./weekly');
const {day,validate}=require('./eia');

const repo='afewell-hh/neocloud-economics';
const prefix='repos/'+repo+'/actions/';
const exec=(cmd,args,opts={})=>execFileSync(cmd,args,{encoding:'utf8',maxBuffer:8*1024*1024,...opts});
const get=url=>JSON.parse(exec('gh',['api',prefix+url]));
const git=(...args)=>exec('git',args);
const checkPath=/^history\/eia\/checks\/epm-\d{8}T\d{9}Z\.json$/;
const positive=n=>Number.isSafeInteger(n) && n>0;

function readArtifact(artifact, bytes) {
  assert(bytes.length<=32768 && bytes.length===artifact.size_in_bytes, 'unexpected artifact size');
  assert.equal('sha256:'+createHash('sha256').update(bytes).digest('hex'),artifact.digest,'artifact digest');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'weekly-eia-'));
  try {
    const zip=path.join(dir,'check.zip');
    fs.writeFileSync(zip,bytes);
    // Stream exactly one known member. Never extract a path from an archive.
    const entry=exec('unzip',['-Z1',zip],{maxBuffer:256});
    assert(/^epm-\d{8}T\d{9}Z\.json\n$/.test(entry),'unexpected ZIP member');
    const content=exec('unzip',['-p',zip],{maxBuffer:8192});
    const record=JSON.parse(content);
    validate(record);
    assert.equal(entry,record.id+'.json\n');
    assert.equal(content,JSON.stringify(record,null,2)+'\n','noncanonical daily check');
    return record;
  } finally { fs.rmSync(dir,{recursive:true,force:true}); }
}

function runsSince(start,api) {
  // A rerun keeps the original run creation date. Filter on attempt times later.
  const root='workflows/eia.yml/runs?branch=main&per_page=100&created=%3E%3D'+shift(start,-55);
  const runs=new Map();
  for (let page=1;page<=10;page++) {
    const response=api(root+'&page='+page);
    for (const r of response.workflow_runs) runs.set(r.id,r);
    if (runs.size===response.total_count) return runs.values();
    assert(response.workflow_runs.length===100,'incomplete collector run list');
  }
  throw Error('too many runs, reconcile manually');
}

function gather(start,end,api=get,download=id=>exec('gh',['api',prefix+'artifacts/'+id+'/zip'],
  {encoding:'buffer',maxBuffer:32768})) {
  const candidates=[], missingAttempts=[];
  for (const run of runsSince(start,api)) {
    if (!['schedule','workflow_dispatch'].includes(run.event)) continue;
    assert(positive(run.id) && positive(run.run_attempt) && run.run_attempt<=20);
    assert(run.repository.full_name===repo && run.head_repository.full_name===repo &&
      run.head_branch==='main' && run.path==='.github/workflows/eia.yml','unexpected collector origin');
    const created=run.created_at.slice(0,10);
    const latest=run.updated_at.slice(0,10);
    if (created>end || latest<start) continue;
    assert.equal(run.status,'completed','collector still running');
    const response=api('runs/'+run.id+'/artifacts?per_page=100');
    assert.equal(response.total_count,response.artifacts.length,'incomplete artifact list');
    for (let attempt=1;attempt<=run.run_attempt;attempt++) {
      const matches=response.artifacts.filter(a=>a.name==='eia-check-'+run.id+'-'+attempt);
      assert(matches.length<=1,'duplicate artifact');
      if (!matches.length || matches[0].expired) {
        const when=run.run_attempt===1 ? run : api('runs/'+run.id+'/attempts/'+attempt);
        const date=(when.run_started_at || when.created_at).slice(0,10);
        if (date>=start && date<=end) missingAttempts.push(run.id+'.'+attempt);
        continue;
      }
      const a=matches[0];
      if (a.created_at.slice(0,10)<start) continue;
      assert(positive(a.id) && a.size_in_bytes<=32768 && a.workflow_run.id===run.id &&
        a.workflow_run.head_sha===run.head_sha && a.workflow_run.head_branch==='main','artifact origin');
      const record=readArtifact(a,download(a.id));
      const t=Date.parse(record.capturedAt);
      assert(t>=Date.parse(run.created_at)-2000 && t<=Date.parse(a.created_at)+2000 &&
        t>=Date.parse(a.created_at)-10*60000,'capture outside run');
      const date=record.capturedAt.slice(0,10);
      if (date>=start && date<=end) candidates.push({record,run:run.id,attempt,artifact:a.id});
    }
  }
  return {candidates,missingAttempts:missingAttempts.sort()};
}

function main(env) {
  const today=new Date().toISOString().slice(0,10);
  const yesterday=shift(today,-1);
  const pr=env.GITHUB_EVENT_NAME==='pull_request';
  let end=yesterday;
  let records=load();
  let diff;
  if (pr) {
    assert(/^[a-f0-9]{40}$/.test(env.BASE_SHA));
    const changes=git('diff','--name-status','--no-renames',env.BASE_SHA,'HEAD').trim().split('\n')
      .map(row=>{const [status,path]=row.split('\t');return {status,path};});
    if (changes.some(x=>x.path?.startsWith(basePath)) || env.GITHUB_HEAD_REF.startsWith('review/eia-')) {
      const branch=/^review\/eia-(\d{4}-\d{2}-\d{2})$/.exec(env.GITHUB_HEAD_REF);
      assert(branch && day(branch[1]) && branch[1]<=yesterday,'expected review/eia-YYYY-MM-DD for a completed UTC day');
      end=branch[1];
      assert(changes.every(x=>x.status==='A' && checkPath.test(x.path)), 'checks only');
      diff=changes.map(x=>({...x,mode:git('ls-tree','HEAD','--',x.path).slice(0,6),content:git('show','HEAD:'+x.path)}));
      const ids=new Set(diff.map(x=>path.basename(x.path,'.json')));
      records=records.filter(r=>!ids.has(r.id));
    }
  }
  const {candidates,missingAttempts}=gather(windowFor(records,end),end);
  const batch=proposal(records,end,candidates,missingAttempts);
  if (diff) verify(batch,diff);
  fs.appendFileSync(env.GITHUB_STEP_SUMMARY,batch.summary+'\n');
  if (!pr) {
    assert(env.GITHUB_REF==='refs/heads/main' && ['schedule','workflow_dispatch'].includes(env.GITHUB_EVENT_NAME));
    const packet={version:1,base:env.GITHUB_SHA,...batch};
    fs.writeFileSync(path.join(env.RUNNER_TEMP,'eia-weekly.json'),JSON.stringify(packet,null,2)+'\n',{flag:'wx'});
  }
}
if (require.main===module) main(process.env);
module.exports={readArtifact,gather,main};
