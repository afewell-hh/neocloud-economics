const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../economy/model');
const {book} = require('../scripts/catalog');
const {analyze} = require('../scripts/service-choice');
const {analyze:wholesale} = require('../scripts/rental-cost');
const {compareServices,demandCurve} = require('../web/services');

function close(actual,expected) {
  assert.ok(Number.isFinite(actual) && Math.abs(actual-expected)<1e-5, actual+' vs '+expected);
}

test('service view agrees with both reports, including idle and full demand', () => {
  for (const fabric of Object.keys(E.fabrics)) {
    for (const rate of [0,7.25,9,100]) {
      for (const fill of [0,65,75,95,100]) {
        const report = analyze({fabric,rate,fill});
        const {paths} = compareServices(E,book,fabric,rate,fill,false);
        close(paths[0].cost,wholesale({fabric}).unitCost);
        paths.forEach((path,i) => {
          const expected = report.paths[i];
          for (const key of ['npv','billed','monthly','fee','launch','feasible']) {
            assert.equal(path[key],expected[key]);
          }
          const ledger = E.project(E.params(book,{premium:rate,managedFill:fill}),fabric,expected.kind,report.decision);
          close(path.cost,ledger.unitCost);
          close(path.received,ledger.received);
          close(Object.values(path.costs).reduce((a,b) => a+b),ledger.tco);
        });
      }
    }
  }
});

test('one empty license month retains platform charges and idle power, changing the leader', () => {
  const p = E.params(book,{premium:9,managedFill:95});
  const normal = compareServices(E,book,'sx',9,95,false).paths;
  const delayed = compareServices(E,book,'sx',9,95,true).paths;
  assert.deepEqual(delayed[0],normal[0]);
  assert.deepEqual(delayed[2],normal[2]);
  assert.ok(normal[1].npv > normal[2].npv && delayed[1].npv < delayed[2].npv);
  assert.equal(delayed[1].npv.toFixed(2),'-312088.02');
  assert.equal(delayed[1].costs['Platform operations'],normal[1].costs['Platform operations']);
  const license = E.project(p,'sx','buy',3);
  const idle = E.project({...p,managedFill:0},'sx','buy',3).rows[5];
  assert.equal(idle.kw,285);
  const rows = license.rows.map(x => x.m===6 ? idle : x);
  const total = key => rows.reduce((v,row)=>v+row[key],0);
  close(delayed[1].received,total('sales'));
  close(delayed[1].billed,total('volume'));
  close(delayed[1].costs.Electricity,total('energy'));
  close(delayed[1].cost,(license.q.capex+total('op')+total('fee')-total('sale'))/total('volume'));
});

test('chart, switch points and target shares replay against monthly results', () => {
  for (const fabric of Object.keys(E.fabrics)) {
    for (const rate of [0,6.3,9,100]) for (const gap of [false,true]) {
      const curve = demandCurve(E,book,fabric,rate,gap);
      const at = share => compareServices(E,book,fabric,rate,share,gap).paths.map(p=>p.npv);
      for (const share of [0,1,60,75,89,95,100]) {
        const values = at(share);
        values.forEach((v,i) => close(curve.at(share)[i],v));
        close(values[curve.leaders.filter(x=>x.start<=share).at(-1).best], Math.max(...values));
      }
      curve.leaders.forEach(({start,best},i) => {
        if (!i) return;
        const v = at(start);
        close(v[best],v[curve.leaders[i-1].best]);
        close(v[best],Math.max(...v));
      });
      curve.targets.forEach((x,i) => {
        if (x===null) assert.ok(at(0)[i]<0 && at(100)[i]<0);
        else close(at(x)[i],0);
      });
    }
  }
});
test('saved power references resolve to their own publication and capture, ignoring imported links',()=>{
  const {powerPoints} = require('../web/services');
  const {library} = require('../web/decisions');
  const points = powerPoints(require('../history/eia/backfill.json'));
  const lib = library(E,book,'test',points);
  const point = points.find(p=>p.period==='2025-09' && p.quality==='preliminary');
  const original = lib.make({fabric:'sx',rate:8.71,share:95,gap:false,region:'nv',point});
  const imported = lib.read({...original,power:{...original.power,calendar:'https://example.org/',capturedAt:'2000-01-01'}});
  assert.deepEqual(imported,original);
  const revised = lib.revision(imported);
  for (const [c,issued,month] of [[imported,'2025-11-25','november2025'],[revised,'2026-11-24','november2026']]) {
    const source = lib.locate(c.power);
    assert.equal(source.publishedOn,issued);
    assert.equal(source.calendar,'https://www.eia.gov/electricity/monthly/update/archive/'+month+'/');
    assert.equal(source.capturedAt,'2026-12-22T09:22:25.945Z');
    assert.equal(Object.hasOwn(c.power,'calendar'),false);
  }
  const missing = library(E,book,'test',points.filter(p=>p.publishedOn!==original.power.issued));
  assert.throws(()=>missing.read(original),/missing or has changed/);
});

test('replay distinct price vintages in dollars per kWh without changing the release', () => {
  const {powerPoints,reviewDate} = require('../web/services');
  const archive = require('../scripts/history/ledger').ordered(require('../history/eia/backfill.json'));
  const points = powerPoints(archive);
  const sep = quality => points.find(v => v.period==='2025-09' && v.quality===quality);
  const first = sep('preliminary'), final = sep('final');
  assert.equal(first.publishedOn,'2025-11-25');
  assert.equal(final.publishedOn,'2026-11-24');
  close(first.nv,0.0983);
  close(final.nv,0.1001);
  close(first.tx,0.0674);
  close(final.tx,0.0656);
  const original = E.params(book);
  for (const energy of [first.nv,final.nv,first.tx,final.tx]) {
    const replay = compareServices(E,book,'sx',9,75,false,energy);
    const curve = demandCurve(E,book,'sx',9,false,energy);
    const r = E.project({...original,premium:9,managedFill:75,energy},'sx','build',original.sxDelay+1);
    close(replay.paths[2].npv,r.npv);
    close(curve.at(75)[2],r.npv);
    close(replay.paths[2].cost,r.unitCost);
  }
  assert.deepEqual(E.params(book),original);
  assert.equal(reviewDate({checked:'2026-12-21',reviewDays:14}),'2027-01-04');
});

test('billed share changes energy above idle even when the managed price is zero', () => {
  const paths = share => compareServices(E,book,'sx',0,share,false).paths;
  const idle = paths(0), full = paths(100);
  const p = E.params(book,{});
  for (const i of [1,2]) {
    const months = E.months-full[i].launch+1;
    close(full[i].received,idle[i].received);
    close(full[i].costs.Electricity-idle[i].costs.Electricity,
      months*E.hours*p.nodes*p.power*(1-p.idle/100)*p.pue*p.energy);
  }
});
