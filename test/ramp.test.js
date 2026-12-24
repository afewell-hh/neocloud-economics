const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../economy/model');
const {book} = require('../scripts/catalog');
const {compareServices,demandCurve,powerPoints} = require('../web/services');
const {library,changes} = require('../web/decisions');

function close(actual,expected) {
  assert.ok(Math.abs(actual-expected)<1e-5,actual+' vs '+expected);
}

// Replay each month directly at its own billed share, independent of the view's
// interpolation and running adjustments. This includes the fleet repricing steps.
function replay(fabric,kind,rate,steady,energy,opening,months) {
  const p = E.params(book,{premium:rate,managedFill:steady,energy});
  const day = p[fabric+'Delay']+1;
  const r = E.project(p,fabric,kind,day);
  const launch = day+r.sw.lead+1;
  let npv = -r.q.capex, tco = r.q.capex, cash = r.q.cash, lowest = cash;
  let billed = 0, received = 0, electricity = 0;
  for (let i=0;i<E.months;i++) {
    const age = i+1-launch;
    const managedFill = age<0 || age>=months ? steady : opening+(steady-opening)*age/months;
    const row = E.project({...p,managedFill},fabric,kind,day).rows[i];
    npv += (row.sales-row.op-row.fee+row.sale)/(1+p.hurdle/100)**((i+1)/12);
    tco += row.op+row.fee-row.sale;
    cash += row.net;
    lowest = Math.min(lowest,cash);
    billed += row.volume;
    received += row.sales;
    electricity += row.energy;
  }
  return {npv,tco,billed,received,electricity,feasible:r.q.enough && lowest>=-1e-5};
}

test('ramp totals match individual month replays, from idle to steady sales',()=>{
  for (const fabric of Object.keys(E.fabrics)) {
    for (const [rate,opening,steady,months,energy] of [
      [9,75,95,6,0.1007],[9,0,95,1,0.0983],[7,0,100,12,0.0656],[0,0,0,3,0.1007],
      [0,50,95,9,0.1001],[12,80,80,4,0.1],[100,0,100,12,0.1]
    ]) {
      const {paths} = compareServices(E,book,fabric,rate,steady,false,energy,{opening,months});
      const flat = compareServices(E,book,fabric,rate,steady,false,energy).paths;
      assert.deepEqual(paths[0],flat[0]);
      if (opening===steady) assert.deepEqual(paths,flat);
      const curve = demandCurve(E,book,fabric,rate,false,energy,{steady,months});
      for (const [i,kind] of [[1,'buy'],[2,'build']]) {
        const r = replay(fabric,kind,rate,steady,energy,opening,months);
        for (const key of ['npv','received','billed']) close(paths[i][key],r[key]);
        close(paths[i].costs.Electricity,r.electricity);
        close(paths[i].cost,r.tco/r.billed);
        close(Object.values(paths[i].costs).reduce((a,b)=>a+b),r.tco);
        close(curve.at(opening)[i],r.npv);
        assert.equal(paths[i].feasible,r.feasible);
        const minimum = curve.targets[i];
        if (minimum===null) assert.ok(curve.at(steady)[i]<0 && curve.at(0)[i]<0);
        else if (!minimum) assert.ok(curve.at(0)[i]>=0);
        else close(replay(fabric,kind,rate,steady,energy,minimum,months).npv,0);
      }
      for (const {start,best} of curve.leaders) {
        const at = compareServices(E,book,fabric,rate,steady,false,energy,{opening:start,months}).paths;
        close(at[best].npv,Math.max(...at.map(r=>r.npv)));
      }
    }
  }
});

test('minimum whole hours just clear the return, one fewer misses it',()=>{
  const {targets} = demandCurve(E,book,'sx',9,false,0.1007,{steady:95,months:6});
  const p = E.params(book);
  const capacity = p.nodes*p.perNode*E.hours;
  for (const [i,kind,expected] of [[1,'buy',136847],[2,'build',148463]]) {
    const hours = Math.ceil(targets[i]*capacity/100);
    assert.equal(hours,expected);
    const value = n=>replay('sx',kind,9,95,0.1007,n*100/capacity,6).npv;
    assert.ok(value(hours)>=0 && value(hours-1)<0);
  }
});

test('ramp saves preserve timing across revisions and leave older saves readable',()=>{
  const points = powerPoints(require('../history/eia/backfill.json'));
  const lib = library(E,book,'engine',points);
  const params = {fabric:'sx',rate:9,share:95,gap:false,region:'nv',
    point:points.find(p=>p.period==='2025-09' && p.quality==='preliminary')};
  const old = lib.make(params);
  assert.equal(old.format,1);
  assert.deepEqual(lib.read(old),old);
  const ramp = {opening:75,months:6};
  const saved = lib.make({...params,ramp});
  assert.equal(saved.format,2);
  assert.deepEqual(lib.read(JSON.parse(JSON.stringify(saved))),saved);
  const updated = lib.revision(saved);
  assert.deepEqual(updated.ramp,ramp);
  assert.equal(changes(saved,updated).revised,true);
  assert.equal(changes(old,updated).revised,false);
  assert.equal(changes(saved,{...updated,ramp:{...ramp,months:7}}).revised,false);
  close(lib.run(updated,compareServices)[1].npv,replay('sx','buy',9,95,0.1001,75,6).npv);
  for (const bad of [{...saved,format:1},{...old,format:2},{...saved,gap:true},{...saved,share:60},
    ...[{opening:0,months:0},{opening:0,months:13},{opening:-1,months:3},{opening:0,months:2.5}].map(ramp=>({...saved,ramp}))]) {
    assert.throws(()=>lib.read(bad));
  }
});
