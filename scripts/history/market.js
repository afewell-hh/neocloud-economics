'use strict';
// Private, derived review receipts. No source requests, price feed or release edits.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');

const repo = 'afewell-hh/neocloud-economics';
const root = path.resolve(__dirname, '../..');
const treasury = 'treasury_3year_par_yield';
const oracle = 'oci_b300_B112237_pay_as_you_go';
const id = n => Number.isSafeInteger(n) && n > 0;
const date = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) &&
  Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10) === s;
const stamp = s => typeof s === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(s) &&
  Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,19) === s.slice(0,19);
const hash = bytes => 'sha256:' + createHash('sha256').update(bytes).digest('hex');
const api = (route, bytes = false) => {
  const out = execFileSync('gh', ['api', 'repos/' + repo + '/actions/' + route], {maxBuffer: 256 * 1024});
  return bytes ? out : JSON.parse(out);
};

function unpack(bytes, a) {
  assert(bytes.length <= 65536 && bytes.length === a.size_in_bytes && hash(bytes) === a.digest,
    'archive size or digest mismatch');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'market-'));
  try {
    const file = path.join(dir, 'events.zip');
    fs.writeFileSync(file, bytes, {mode: 0o600});
    const read = arg => execFileSync('unzip', [arg, file], {encoding:'utf8', maxBuffer:65536});
    assert.equal(read('-Z1'), 'events.json\n', 'expected one events.json');
    return JSON.parse(read('-p'));
  } finally {
    fs.rmSync(dir, {recursive:true, force:true});
  }
}

function collect(runId, get = api, decode = unpack) {
  assert(id(runId), 'expected a numeric run ID');
  const r = get('runs/' + runId);
  assert(r.id === runId && r.repository.full_name === repo && r.head_repository.full_name === repo &&
    r.path === '.github/workflows/observe.yml' && r.head_branch === 'main' &&
    /^[a-f0-9]{40}$/.test(r.head_sha) && r.run_attempt === 1 &&
    ['schedule','workflow_dispatch','repository_dispatch'].includes(r.event) &&
    r.status === 'completed' && ['success','failure'].includes(r.conclusion), 'unexpected run or rerun');
  const list = get('runs/' + runId + '/artifacts');
  assert(list.total_count === 1 && list.artifacts.length === 1, 'expected one artifact');
  const a = list.artifacts[0];
  assert(id(a.id) && !a.expired && a.name === 'market-events-' + runId &&
    a.workflow_run.id === runId && a.workflow_run.head_sha === r.head_sha &&
    a.workflow_run.head_branch === 'main', 'wrong or expired artifact');
  const data = decode(get('artifacts/' + a.id + '/zip', true), a);
  assert([r.run_started_at, data.checkedAt, a.created_at, r.updated_at].every(stamp) &&
    Date.parse(r.run_started_at) <= Date.parse(data.checkedAt) &&
    Math.floor(Date.parse(data.checkedAt)/1000) <= Date.parse(a.created_at)/1000 &&
    Date.parse(a.created_at) <= Date.parse(r.updated_at), 'inconsistent check timing');
  const git = file => execFileSync('git',['show', r.head_sha + ':economy/' + file], {cwd:root,encoding:'utf8'});
  const snapshot = git('CURRENT').trim();
  assert(/^\d{4}-\d\d-\d\d\.\d+$/.test(snapshot) && data.snapshot === snapshot, 'wrong snapshot');
  const book = JSON.parse(git('releases/' + snapshot + '.json'));
  const evidence = summarize(data, book);
  assert(r.conclusion !== 'success' || !Object.values(evidence.coverage).includes('unavailable'),
    'successful run marked a source unavailable');
  return {version:1, runId, commit:r.head_sha, trigger:r.event, conclusion:r.conclusion,
    artifact:a.id, digest:a.digest, snapshot, checkedAt:data.checkedAt, availableAt:a.created_at, ...evidence};
}

function summarize(data, book) {
  assert(data.snapshot === book.version && stamp(data.checkedAt) && Array.isArray(data.events));
  const day = data.checkedAt.slice(0,10);
  const events = new Map(data.events.map(e => [e.source,e]));
  const tokens = book.inputs.filter(x => x.sku);
  const routerDown = events.has('router');
  const sources = [treasury,oracle,...(routerDown ? ['router'] : tokens.map(x => x.id))];
  assert(events.size === data.events.length && events.size === sources.length, 'unexpected or duplicate source');
  const coverage = {}, failures = {};
  for (const key of sources) {
    const e = events.get(key);
    assert(e && ['unchanged','proposed','review','unavailable'].includes(e.status), 'missing or invalid source');
    const missing = e.status === 'unavailable';
    const value = missing ? e.reason : e.current?.value ?? e.value;
    assert(missing ? typeof value === 'string' && /^[a-z_]{1,50}$/.test(value) && !e.current && e.value == null :
      Number.isFinite(value), 'inconsistent observation');
    assert.equal(e.eventId,[data.snapshot,key,e.current?.date || day,value].join('/'), 'event identity');
    if (key === 'router') assert(missing, 'ambiguous router coverage');
    else if (!missing && key === oracle) {
      assert(e.unit === 'USD_per_GPU_hour' && e.comparison === 'dated_list_price' &&
        e.current.retrievedOn === day && value > 0, 'wrong Oracle basis');
    } else if (!missing && key !== treasury) {
      const input = tokens.find(x => x.id === key);
      assert(input && e.sku === input.sku && e.field === input.field && e.unit === input.unit &&
        e.baseline === input.value && e.url === book.sources.router.url, 'wrong token listing');
    }
    for (const field of key === 'router' ? tokens.map(x => x.id) : [key]) {
      coverage[field] = e.status;
      if (missing) failures[field] = e.reason;
    }
  }
  const t = events.get(treasury);
  if (t.status === 'unavailable') return {coverage, failures, yieldCheck:null};
  const {current,baseline,pinned} = t;
  assert(t.unit === 'percent_per_year' && t.comparison === 'previous_published_observation' &&
    date(current.date) && date(baseline.date) && baseline.date < current.date && current.date <= day &&
    Number.isFinite(baseline.value) && pinned === book.inputs.find(x => x.id === 'yield3y').value,
    'wrong Treasury basis');
  const dailyBp = Math.round((current.value - baseline.value) * 100);
  const releaseBp = Math.round((current.value - pinned) * 100);
  assert.equal(t.changeBps, dailyBp);
  if (t.daily || t.release) {
    assert(t.daily?.changeBps === dailyBp && t.release?.changeBps === releaseBp, 'inconsistent moves');
  }
  return {coverage, failures, yieldCheck:{date:current.date, prior:baseline.date, dailyBp, releaseBp,
    eventId:t.eventId}};
}

function store(dir, receipt) {
  const file = path.join(dir, receipt.runId + '.json');
  const bytes = JSON.stringify(receipt, null, 2) + '\n';
  try {
    fs.writeFileSync(file, bytes, {flag:'wx', mode:0o600});
    return 'saved';
  } catch (err) {
    if (err.code !== 'EEXIST') throw err;
    assert(fs.readFileSync(file,'utf8') === bytes, 'conflicting receipt for ' + receipt.runId);
    return 'already verified';
  }
}

function replay(receipts, from, through) {
  assert(date(from) && date(through) && from <= through, 'expected two ordered UTC dates');
  const days = new Map(), seen = new Set(), runs = new Map();
  for (let ms = Date.parse(from); ms <= Date.parse(through); ms += 86400000) {
    const day = new Date(ms).toISOString().slice(0,10);
    days.set(day,{day, scheduled:0, checks:[]});
  }
  const ordered = receipts.slice().sort((a,b) => Date.parse(a.checkedAt)-Date.parse(b.checkedAt) || a.runId-b.runId);
  for (const r of ordered) {
    assert(r.version === 1 && id(r.runId) && stamp(r.checkedAt) && stamp(r.availableAt), 'invalid receipt');
    if (r.availableAt.slice(0,10) > through || r.checkedAt.slice(0,10) > through) continue;
    if (runs.has(r.runId)) {
      assert.deepEqual(r,runs.get(r.runId),'conflicting run');
      continue;
    }
    runs.set(r.runId,r);
    const y = r.yieldCheck;
    // A different release changes the event ID prefix, not the economic observation.
    const key = y && y.eventId.split('/').slice(1).join('/');
    const repeated = y ? seen.has(key) : null;
    if (y) seen.add(key);
    const row = days.get(r.checkedAt.slice(0,10));
    if (!row) continue;
    if (r.trigger === 'schedule') row.scheduled++;
    row.checks.push({...r, repeated});
  }
  return [...days.values()];
}

function render(days) {
  const lines = ['UTC check date | Run / trigger | Treasury date, previous / release (bp) | Oracle | Router fields available | Unavailable',
    '---|---|---|---|---|---'];
  for (const {day,scheduled,checks} of days) {
    if (!checks.length) lines.push(day + ' | No archived check | — | — | — | —');
    for (const r of checks) {
      const y = r.yieldCheck;
      const move = !y ? 'unavailable' : y.date + ' · ' + y.dailyBp + ' / ' + y.releaseBp +
        (r.repeated ? ' (repeat)' : '');
      const tokens = Object.keys(r.coverage).filter(k => k.startsWith('token'));
      const available = tokens.filter(k => r.coverage[k] !== 'unavailable').length;
      const failed = Object.entries(r.failures).map(([k,v]) => k + ' ' + v).join(', ');
      lines.push([day, r.runId + ' ' + r.trigger + (scheduled ? '' : ' (no scheduled record)'),
        move, r.coverage[oracle], available + '/' + tokens.length, failed || '—'].join(' | '));
    }
  }
  return lines.join('\n');
}

function main([cmd, folder, ...args]) {
  assert(folder && ['capture','report'].includes(cmd), 'use capture DIR RUN_ID... or report DIR FROM THROUGH');
  const dir = fs.realpathSync(folder);
  const stat = fs.statSync(dir);
  assert(stat.isDirectory() && !(stat.mode & 0o077), 'use a private directory (mode 700)');
  for (let p = dir; ; p = path.dirname(p)) {
    assert(!fs.existsSync(path.join(p,'.git')), 'keep receipts outside Git');
    if (p === path.dirname(p)) break;
  }
  if (cmd === 'capture') {
    assert(args.length && args.every(s => /^[1-9]\d*$/.test(s)), 'supply run IDs');
    for (const s of args) console.log(s, store(dir, collect(Number(s))));
  } else {
    assert.equal(args.length, 2, 'expected FROM THROUGH');
    const receipts = fs.readdirSync(dir).filter(f => f.endsWith('.json')).map(f => {
      const record = JSON.parse(fs.readFileSync(path.join(dir,f),'utf8'));
      assert.equal(f, record.runId + '.json');
      return record;
    });
    console.log(render(replay(receipts,...args)));
  }
}
if (require.main === module) {
  try { main(process.argv.slice(2)); }
  catch (err) { console.error(err.message); process.exitCode = 1; }
}
module.exports = {unpack, collect, summarize, store, replay, render};
