'use strict';
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const source = require('../../history/eia/source.json');

const months = 'January February March April May June July August September October November December'.split(' ');
const day = s => /^\d{4}-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s)) &&
  new Date(s).toISOString().slice(0, 10) === s;
const stamp = s => s.replace(/[-:.]/g, '');
const checkId = s => 'epm-' + stamp(s);

function fields(obj, names) {
  assert.deepEqual(Object.keys(obj).sort(), names.split(' ').sort(), 'unexpected fields');
}

// A complete release has two comparable state pairs. Never represent a gap as zero.
function validate(r) {
  const archive = r.adapter === 'xlsx-v1';
  const common = 'id capturedAt adapter url status';
  assert(archive || r.adapter === 'html-v1');
  assert.equal(new Date(r.capturedAt).toISOString(), r.capturedAt);
  assert.equal(r.id, archive ? 'archive-' + r.publishedOn : checkId(r.capturedAt));
  if (!archive) assert.equal(r.url, source.live);
  if (r.status === 'unavailable') {
    fields(r, common + ' reason values');
    assert(!archive && r.values === null && ['network','http','format'].includes(r.reason));
    return;
  }
  fields(r, common + ' sha256 publishedOn nextReleaseOn values' + (archive ? ' calendar' : ''));
  assert.equal(r.status, 'ok');
  assert.match(r.sha256, /^[0-9a-f]{64}$/);
  assert(day(r.publishedOn) && day(r.nextReleaseOn) && r.publishedOn < r.nextReleaseOn);
  assert(r.publishedOn <= r.capturedAt.slice(0,10), 'future issue');
  if (archive) {
    const m = months[Number(r.publishedOn.slice(5,7))-1].toLowerCase() + r.publishedOn.slice(0,4);
    const base = 'https://www.eia.gov/electricity/monthly/';
    assert.equal(r.calendar, base + 'update/archive/' + m + '/');
    assert(['archive', 'current_month'].some(d => r.url === base + d + '/' + m + '.zip'));
  }
  assert(Array.isArray(r.values) && r.values.length === 2);
  for (const v of r.values) {
    fields(v, 'period quality nv tx');
    assert(day(v.period + '-01') && v.period < r.publishedOn.slice(0,7));
    assert(['preliminary','final'].includes(v.quality));
    for (const n of [v.nv,v.tx]) {
      assert(Number.isFinite(n) && n > 0 && n < 100 && n === Number(n.toFixed(2)), 'invalid cents/kWh');
    }
  }
  const [lead, prior] = r.values;
  assert.equal(prior.period, String(Number(lead.period.slice(0,4))-1) + lead.period.slice(4));
}

function only(list) {
  assert.equal(list.length, 1, 'missing or duplicate field');
  return list[0];
}
function parseDay(text) {
  const [,name,d,y] = /^(\w+) (\d{1,2}), (\d{4})$/.exec(text);
  return y + '-' + String(months.indexOf(name)+1).padStart(2,'0') + '-' + d.padStart(2,'0');
}
const plain = s => s.replace(/<[^>]+>/g,' ').replaceAll('&nbsp;', ' ').replace(/\s+/g,' ').trim();

function parse(html) {
  const text = plain(html);
  const [,label,issue,next] = only([...text.matchAll(/Data for (\w+ \d{4}) Release Date: (\w+ \d{1,2}, \d{4}) Next Release Date: (\w+ \d{1,2}, \d{4})/g)]);
  const [month,year] = label.split(' ');
  assert(months.includes(month));
  const prior = String(Number(year)-1);
  assert(text.includes('Table 5.6.A. Average Price of Electricity to Ultimate Customers by End-Use Sector, by State, ' +
    label + ' and ' + prior + ' (Cents per Kilowatthour)'));
  const table = only([...html.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/gi)]
    .filter(m => m[1].includes('Industrial') && m[1].includes('Residential')))[1];
  const rows = [...table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(m =>
    [...m[1].matchAll(/<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/gi)].map(c => plain(c[1])));
  assert.deepEqual(rows[0], ['', 'Residential', 'Commercial', 'Industrial', 'Transportation', 'All Sectors']);
  assert.deepEqual(rows[1], ['Census Division and State', ...Array(5).fill([label,month+' '+prior]).flat()]);
  const pair = name => {
    const row = only(rows.filter(row => row[0] === name));
    assert.equal(row.length, 11);
    const cells = row.slice(5,7);
    for (const cell of cells) assert.match(cell, /^\d+\.\d{2}$/);
    return cells.map(Number);
  };
  const nv = pair('Nevada'), tx = pair('Texas');
  const allPrelim = text.includes('Values are preliminary estimates based on a cutoff model sample.');
  const priorFinal = text.includes('Values for ' + prior + ' are final. Values for ' + year +
    ' are preliminary estimates based on a cutoff model sample.');
  assert(allPrelim !== priorFinal, 'unrecognized finality');
  const suffix = '-' + String(months.indexOf(month)+1).padStart(2,'0');
  return {
    publishedOn:parseDay(issue), nextReleaseOn:parseDay(next),
    values:[year, prior].map((y,i) => ({
      period:y+suffix, quality:i===1 && priorFinal ? 'final' : 'preliminary', nv:nv[i], tx:tx[i]
    }))
  };
}

// Diagnostic only: emit a validated three-digit status. Nothing here may alter the recorded result.
function reportStatus(status, write = text => process.stderr.write(text)) {
  try {
    if (Number.isInteger(status) && status >= 100 && status <= 599) write('EIA collection HTTP status ' + status + '\n');
  } catch {}
}

async function collect(request = fetch, time = () => new Date().toISOString(), report = reportStatus) {
  let reason = 'network';
  const base = () => {
    const capturedAt = time();
    return {id:checkId(capturedAt), capturedAt, adapter:'html-v1', url:source.live};
  };
  try {
    const response = await request(source.live, {signal:AbortSignal.timeout(20000), redirect:'error'});
    if (!response.ok) { reason = 'http'; try { report(response.status); } catch {} throw Error(); }
    reason = 'format';
    const chunks = [];
    let size = 0;
    for await (const chunk of response.body) {
      size += chunk.length;
      assert(size <= 1024 * 1024);
      chunks.push(chunk);
    }
    const bytes = Buffer.concat(chunks);
    const values = parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
    const record = {...base(),status:'ok',sha256:createHash('sha256').update(bytes).digest('hex'),...values};
    validate(record);
    return record;
  } catch {
    return {...base(),status:'unavailable',reason,values:null};
  }
}
module.exports = {validate, source, checkId, day, collect, parse};
