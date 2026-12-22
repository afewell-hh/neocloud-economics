'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {source, collect, validate, day} = require('./history/eia');
const {load, replay, gaps, example, stage} = require('./history/ledger');
const print = x => console.log(JSON.stringify(x,null,2));

async function main([cmd='summary', a,b,c]) {
  if (cmd === 'stage') return print({added:stage(a)});
  const records = load();
  if (cmd === 'collect') {
    const r = await collect();
    validate(r);
    fs.mkdirSync(a,{recursive:true});
    const name = r.id+'.json';
    fs.writeFileSync(path.join(a,name),JSON.stringify(r,null,2)+'\n',{flag:'wx'});
    const view = replay([...records,r],'seen',r.capturedAt.slice(0,10));
    const event = view.checks.find(e => e.id === r.id);
    const valid = ['changed','unchanged'].includes(event.status);
    print({file:name,comparison:'candidate versus committed history',event,
      expectedOn:view.expectedOn,overdue:view.overdue,
      versusReference:valid ? view.versusReference : null,scenario:valid ? example(view.latest) : null});
    if (!valid || view.overdue) process.exitCode = 1;
    return;
  }
  if (cmd === 'sqlite') return require('./history/sqlite')(records, a);
  if (cmd === 'gaps') return print({missingLiveChecksUTC:gaps(records,a,b)});
  if (cmd === 'changes') {
    if (!day(a) || !day(b) || a>b) throw Error('expected first and last UTC dates');
    const view = replay(records,'seen',b);
    const window = new Set(records.filter(r=>r.capturedAt.slice(0,10)>=a).map(r=>r.id));
    return print(view.checks.filter(e=>window.has(e.id) && e.status!=='unchanged'));
  }
  if (!['summary','replay'].includes(cmd)) throw Error('Expected summary, replay, gaps, changes, collect, stage or sqlite');
  const summary = cmd === 'summary';
  if (!summary && c && !day(c+'-01')) throw Error('expected YYYY-MM');
  const clock = summary ? 'seen' : a;
  const cutoff = summary ? new Date().toISOString().slice(0,10) : b;
  const view = replay(records,clock,cutoff);
  const {series,checks,...state} = view;
  const value = c ? series.get(c) ?? null : view.latest;
  print({scope:source.scope,clock,cutoff,checks:checks.length,periods:series.size,
    ...state,lastAttempt:checks.at(-1)??null,requested:c??null,value,example:example(value)});
}
main(process.argv.slice(2)).catch(error => { console.error(error.message); process.exitCode=1; });
