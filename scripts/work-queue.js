'use strict';
const fs = require('node:fs');
const {execFileSync} = require('node:child_process');
const labels = require('../docs/agents/labels.json');

function field(body, name) {
  const parts = (body || '').split(/^### +/m).slice(1)
    .map(s => s.split(/\r?\n/)).filter(([key]) => key.trim() === name);
  return parts.length === 1 ? parts[0].slice(1).join('\n').trim() : '';
}
function facts(issue) {
  const get = name => field(issue.body, name);
  const type = get('Work type'), area = get('Primary area'), key = get('Work key');
  const assets = get('Shared assets').split(',').map(s => s.trim())
    .filter(s => /^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,159}$/.test(s) && s !== 'unknown');
  return {
    type: labels.type.includes(type) ? type : null,
    area: labels.area.includes(area) ? area : null,
    key: /^[a-z0-9][a-z0-9-]{2,79}$/.test(key) && key !== 'unknown' ? key : null,
    assets: [...new Set(assets)]
  };
}
function facet(issue, name) {
  return issue.labels.map(l => l.name).filter(n => n.startsWith(name + ':'))
    .map(n => n.slice(name.length + 1));
}
// Add only missing facets. An issue body cannot grant a state above intake.
function intake(issue) {
  const f = facts(issue);
  const suggested = {type:f.type, area:f.area, state:'intake'};
  return Object.entries(suggested).filter(([k,v]) => v && !facet(issue,k).length)
    .map(([k,v]) => k + ':' + v);
}
function summary(issues, repo, run) {
  const out = ['# Economics work queue', '',
    'Open the issue for the latest grant, evidence and next action. Matches are prompts for review.',''];
  if (run) {
    const role = run.name === 'Review market evidence' ? 'market' : 'electricity';
    const status = run.conclusion === 'success' ? 'completed' : 'needs inspection';
    out.push('**Data steward** · [' + role + ' collection ' + status + '](https://github.com/' +
      repo + '/actions/runs/' + Number(run.id) + '). Inspect the artifact for gaps or changes. A green run alone cannot qualify evidence.','');
  }
  out.push('| Issue | Type | Area | State | Work key | Check |','|---|---|---|---|---|---|');
  const records = issues.map(i => ({i, ...facts(i)}));
  for (const r of records) {
    const flags = [];
    const values = Object.keys(labels).map(k => {
      const found = facet(r.i,k);
      if (found.length !== 1 || !labels[k].includes(found[0])) {
        flags.push('triage '+k);
        return '—';
      }
      if (r[k] && r[k] !== found[0]) flags.push('check '+k);
      return found[0];
    });
    if (!r.key) flags.push('confirm key');
    for (const other of records) {
      if (other.i.number === r.i.number) continue;
      if (r.key && r.key === other.key) flags.push('same topic #'+other.i.number);
      if (r.assets.some(a => other.assets.includes(a))) flags.push('shared asset #'+other.i.number);
    }
    const n = Number(r.i.number);
    out.push('| [#'+n+'](https://github.com/'+repo+'/issues/'+n+') | '+values.join(' | ')+
      ' | '+(r.key || '—')+' | '+flags.join(', ')+' |');
  }
  out.push('', '[Inspect open PRs and their files](https://github.com/'+repo+'/pulls) before granting writes. Check closed history and off-form work manually.');
  return out.join('\n')+'\n';
}
function main() {
  const repo = process.env.GITHUB_REPOSITORY;
  const event = JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH,'utf8'));
  const api = (...args) => JSON.parse(execFileSync('gh',['api', ...args],{encoding:'utf8',maxBuffer:32*1024*1024}));
  const path = 'repos/'+repo+'/issues';
  if (process.argv[2] === 'intake') {
    if (process.env.GITHUB_EVENT_NAME !== 'issues' || event.action !== 'opened' || event.issue.pull_request)
      throw Error('Expected a new issue');
    const item = path+'/'+Number(event.issue.number);
    const issue = api(item);
    const add = issue.state === 'open' ? intake(issue) : [];
    if (add.length) api(item+'/labels','--method','POST',...add.flatMap(l=>['-f','labels[]='+l]));
    return;
  }
  const issues = api('--paginate','--slurp',path+'?state=open&per_page=100').flat().filter(i=>!i.pull_request);
  const report = summary(issues, repo, event.workflow_run);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,report);
  else process.stdout.write(report);
}
if (require.main === module) main();
module.exports = {facts, intake, summary};
