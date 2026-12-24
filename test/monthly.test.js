const test = require('node:test');
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const {candidate,readZip,review} = require('../scripts/history/monthly');
const {replay,gaps} = require('../scripts/history/ledger');
const {checkId,source} = require('../scripts/history/eia');
const seed = require('../history/eia/backfill.json');
const live = require('../history/eia/checks/epm-20261222T092403362Z.json');

// Synthetic values and dates. No download or staging.
const date='2026-12-23', captured='2026-12-25T01:00:00.000Z';
const calendar='Data for October 2026 Release Date: December 23, 2026 Next Release Date: January 26, 2027';
const table={
  A1:'Table 5.6.A. Average Price of Electricity to Ultimate Customers by End-Use Sector,',
  A2:'by State, October 2026 and 2025 (Cents per Kilowatthour)',
  F3:'Industrial', F4:'October 2026', G4:'October 2025',
  A49:'Texas', F49:5, G49:5.5, A55:'Nevada', F55:9, G55:6,
  A67:'Values for 2025 are final. Values for 2026 are preliminary estimates based on a cutoff model sample.'
};
const make=(cells=table,html=calendar)=>candidate(date,'current_month',html,
  {cells,sha256:'a'.repeat(64)},captured);
function packet(cells) {
  return execFileSync('python3',['-c',String.raw`
import json,sys,io,zipfile
from xml.sax.saxutils import escape
def pack(items):
    out=io.BytesIO()
    with zipfile.ZipFile(out,'w') as z:
        for name,text in items.items():
            z.writestr(name,text)
    return out.getvalue()
strings=[]
rows=[]
for cell,v in json.loads(sys.stdin.read()).items():
    kind='n'
    if isinstance(v,str):
        kind='s'
        strings.append('<si><t>'+escape(v)+'</t></si>')
        v=len(strings)-1
    rows.append(f'<row><c r="{cell}" t="{kind}"><v>{v}</v></c></row>')
wb=pack({'xl/sharedStrings.xml':'<sst>'+''.join(strings)+'</sst>',
         'xl/worksheets/sheet1.xml':'<worksheet><sheetData>'+''.join(rows)+'</sheetData></worksheet>'})
sys.stdout.buffer.write(pack({'Table_5_06_A.xlsx':wb}))
`],{input:JSON.stringify(cells)});
}

test('monthly ZIP and workbook map the exact state, sector, month and quality',()=>{
  const workbook=readZip(packet(table));
  assert.deepEqual(workbook.cells,table);
  const r=candidate(date,'archive',calendar,workbook,captured);
  assert.match(r.sha256,/^[0-9a-f]{64}$/);
  assert.deepEqual(r.values,[
    {period:'2026-10',quality:'preliminary',nv:9,tx:5},
    {period:'2025-10',quality:'final',nv:6,tx:5.5}
  ]);
  assert.match(r.url,/archive\/december2026\.zip$/);
  assert.match(r.calendar,/update\/archive\/december2026\/$/);
});

test('inconsistent source, invalid date, and incomplete workbook fail closed',()=>{
  for(const changed of [{A1:'Other table'},{F3:'Residential'},{A49:'Nevada'},{F4:'September 2026'},
    {A2:'USD per megawatt-hour'},{F49:0},{G55:null},{A67:'Unclear quality'}])
    assert.throws(()=>make({...table,...changed}));
  for(const bad of ['',calendar+calendar,calendar.replace('23,','24,'),calendar.replace('October','July'),
    calendar.replace('January 26, 2027','November 30, 2026')]) assert.throws(()=>make(table,bad));
  const partial={...table};
  delete partial.F49;
  assert.throws(()=>readZip(packet(partial)));
});

test('publication and capture remain distinct, failures and gaps survive the preview',()=>{
  const r=make(), failedAt='2026-12-24T09:00:00.000Z';
  const failure={id:checkId(failedAt),adapter:'html-v1',url:source.live,
    status:'unavailable',capturedAt:failedAt,reason:'http',values:null};
  const records=[...seed,live,failure], original=structuredClone(records);
  const report=review(records,r);
  assert.deepEqual(records,original);
  assert.deepEqual(report.changes.map(p=>p.status),['new period','revision']);
  assert.equal(report.changes[1].before.event,'archive-2025-12-23');
  assert.equal(report.existingHistory.period,'2026-09');
  assert.equal(report.withCandidate.monthlySavingsUSD,3501.8);
  assert.equal(report.dailyChecksAdded,0);
  assert.equal(replay([...records,r],'issue',date).latest.period,'2026-10');
  assert.equal(replay([...records,r],'seen','2026-12-24').latest.period,'2026-09');
  assert.equal(replay([...records,r],'seen','2026-12-25').checks.at(-1).status,'unavailable');
  assert.deepEqual(gaps([...records,r],date,'2026-12-25'),[date,'2026-12-25']);
});

test('repeat evidence does not count as a new observation and conflicting IDs stop review',()=>{
  const r=make();
  const repeat={...r,url:r.url.replace('current_month','archive'),capturedAt:'2026-12-26T01:00:00.000Z'};
  assert.ok(review([...seed,r],repeat).changes.every(c=>c.status==='already recorded'));
  assert.throws(()=>review([...seed,r],{...repeat,sha256:'b'.repeat(64)}),/conflicting/);
  const observed={...live,publishedOn:date,nextReleaseOn:r.nextReleaseOn,
    capturedAt:captured,id:checkId(captured),values:r.values};
  assert.ok(review([...seed,observed],r).changes.every(c=>c.status==='already recorded'));
});

test('invalid archive stops with a workbook diagnostic',()=>{
  assert.throws(()=>readZip(Buffer.from('not a zip')),error=>
    error.status !== 0 && /Workbook review stopped:/.test(String(error.stderr)) &&
    !/Traceback|NameError/.test(String(error.stderr)));
});

test('a same-day observation of an older issue has ambiguous publication timing',()=>{
  const sameDay=candidate('2026-12-22','current_month',calendar.replace('23,','22,'),
    {cells:table,sha256:'a'.repeat(64)},captured);
  const report=review([...seed,live],sameDay);
  assert.deepEqual(report.timingWarnings.map(w=>w.check),[live.id]);
  assert.match(report.timingWarnings[0].reason,/Publication time unknown/);
  assert.deepEqual(review([...seed,live],make()).timingWarnings,[]);
  assert.equal(report.withCandidate.monthlySavingsUSD,3501.8);
});
