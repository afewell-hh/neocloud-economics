const test=require('node:test');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const E=require('../economy/model');
const {book}=require('../scripts/catalog');
const {analyze,render,parse}=require('../scripts/rental-cost');

const close=(a,b)=>assert(Math.abs(a-b)<=1e-6*Math.max(1,Math.abs(a),Math.abs(b)),a+' vs '+b);
const model=(fabric,changes={})=>E.project(E.params(book,changes),fabric);
const sum=a=>a.reduce((x,y)=>x+y,0);

test('default is Spectrum-X and reconciles to model TCO and unit cost',()=>{
  const a=analyze(),r=model('sx');
  assert.equal(a.fabric,'sx');
  close(sum(a.lines.map(l=>l.usd)),r.tco);
  close(a.tco,r.tco);
  close(a.unitCost,r.unitCost);
  close(a.calendar.billed,r.billed);
  close(sum(a.lines.map(l=>l.share)),1);
  close(sum(a.lines.map(l=>l.perGpuHour)),r.unitCost);
  close(a.perServer.unitCost,r.unitCost*8);
  close(a.avgReceipt,r.received/r.billed);
  close(a.initialRate,7*0.9);
  close(a.spread,a.avgReceipt-a.unitCost);
  assert(a.avgReceipt<a.initialRate,'decay lowers the weighted average');
  const md=render(a);
  assert.match(md,/before concessions/);
  assert.match(md,/pre-financing and undiscounted/);
  assert.match(md,/Unbilled \(online minus billed\)/);
  assert.match(md,/A billed reservation can sit idle/);
  assert.match(md,/neither physical GPU use nor billed idle time is known/);
  assert.match(md,/Fill is only a load proxy/);
  assert.match(md,/eight GPU-hours, a unit conversion that does not imply how the hours were sold/);
  assert.doesNotMatch(md,/Billed idle \(|not measured idleness|sold in fragments/);
  assert.doesNotMatch(md,/NaN|Infinity|undefined/);
});

test('calendar: installed, online and billed hours come from months and capacity',()=>{
  const a=analyze({fabric:'ib'}),p=E.params(book);
  const gpus=256,h=8760/12;
  close(a.calendar.installed,gpus*h*36);
  close(a.calendar.online,gpus*h*(36-p.ibDelay));
  close(a.calendar.billed,a.calendar.online*0.85);
  close(a.calendar.unbilled,a.calendar.online-a.calendar.billed);
  assert.equal(a.calendar.idle,undefined);
});

test('lower fill, rate and nonzero resale match the model',()=>{
  const a=analyze({fill:40,rate:5,resale:30}),r=model('sx',{fill:40,reserved:5,resale:30});
  close(a.tco,r.tco);close(a.unitCost,r.unitCost);close(a.receipts,r.received);
  const credit=a.lines.find(l=>l.name==='Resale credit');
  assert(credit.usd<0&&credit.usd===-r.residual);
  assert(analyze({fill:40}).unitCost>analyze().unitCost,'lower fill raises unit cost');
});

test('zero fill gives unavailable rates, not NaN or Infinity',()=>{
  const a=analyze({fill:0});
  assert.equal(a.calendar.billed,0);
  assert.equal(a.unitCost,null);assert.equal(a.avgReceipt,null);assert.equal(a.spread,null);
  assert(a.lines.every(l=>l.perGpuHour===null&&l.perServerHour===null));
  close(a.tco,model('sx',{fill:0}).tco);
  const md=render(a);
  assert.match(md,/n\/a/);
  assert.doesNotMatch(md,/NaN|Infinity/);
});

test('zero billed volume keeps the quoted input as a price term and shows no realized receipt',()=>{
  for(const [opts,quoted,term] of [[{fill:0},'$7.0000','$6.3000'],[{fill:0,rate:5},'$5.0000','$4.5000']]){
    const a=analyze(opts);
    assert.equal(a.inputs.rate,opts.rate===undefined?7:opts.rate);
    close(a.priceTerm,a.inputs.rate*0.9);
    assert.equal(a.initialRate,null);assert.equal(a.perServer.initial,null);
    assert.equal(a.avgReceipt,null);assert.equal(a.perServer.avg,null);
    assert.equal(a.spread,null);assert.equal(a.perServer.spread,null);
    const md=render(a);
    assert(md.includes('Entered wholesale rate: **'+quoted+' per GPU-hour, before concessions**'),md);
    assert(md.includes('scheduled year-1 rate is **'+term+'** (a price term only: no hours are billed, so nothing is realized)'),md);
    assert.doesNotMatch(md,/initial realized rate is/);
    for(const label of ['Initial realized receipt (year 1)','Volume-weighted average receipt (36 months)','Net TCO unit cost','Spread: average receipt − unit cost'])
      assert(md.includes('| '+label+' | n/a | n/a |'),label);
    assert.doesNotMatch(md,/NaN|Infinity|undefined/);
  }
  const billed=analyze();
  assert.equal(billed.initialRate,billed.priceTerm);
  assert.match(render(billed),/initial realized rate is \*\*\$6\.3000\*\*/);
});

test('all three fabrics reconcile and differ',()=>{
  const costs=Object.keys(E.fabrics).map(k=>{
    const a=analyze({fabric:k}),r=model(k);
    close(a.tco,r.tco);close(a.unitCost,r.unitCost);
    return a.tco;
  });
  assert.equal(new Set(costs).size,3);
});

test('zero rate keeps cost and shows negative spread',()=>{
  const a=analyze({rate:0});
  assert.equal(a.avgReceipt,0);assert(a.spread<0);
});

test('rejects invalid inputs',()=>{
  for(const bad of [{fabric:'xx'},{rate:-1},{rate:101},{fill:101},{fill:-1},{fill:NaN},{rate:Infinity},{resale:101}])
    assert.throws(()=>analyze(bad),bad.fabric?/Unknown fabric/:/Check/);
  for(const argv of [['--rate','abc'],['--rate',''],['--rate'],['--bogus','1'],['--fill','--rate']])
    assert.throws(()=>parse(argv));
  assert.deepEqual(parse(['--fabric','oc','--rate','6.5','--fill','70']),{fabric:'oc',rate:6.5,fill:70});
});

test('CLI prints Markdown and exits nonzero on bad input',()=>{
  const out=execFileSync(process.execPath,['scripts/rental-cost.js','--rate','6','--fill','60']),text=out.toString();
  assert.match(text,/^## Wholesale rental rate/);
  assert.match(text,/\| \*\*Net TCO\*\*/);
  assert.throws(()=>execFileSync(process.execPath,['scripts/rental-cost.js','--fill','200'],{stdio:'pipe'}));
});
