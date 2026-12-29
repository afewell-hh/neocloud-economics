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

const {phasedServices}=require('../web/services');
const migration={locked:16,through:12,target:24,batch:8,support:0,credit:0};
const phase=(terms={},price=9,share=75,ramp=null)=>phasedServices(E,
  E.params(book,{premium:price,managedFill:share}),'sx',false,ramp,{...migration,...terms});

test('full migration preserves the published service paths, with ramp or gap',()=>{
  for(const fabric of Object.keys(E.fabrics))for(const share of [0,75,100]){
    for(const [gap,ramp] of [[true,null],[false,null],[false,{opening:0,months:6}]]){
      const {p,paths}=compareServices(E,book,fabric,9,share,gap,.14,ramp);
      const result=phasedServices(E,p,fabric,gap,ramp,{...migration,locked:0,batch:32,target:32});
      for(const [i,x] of result.paths.entries()){
        const old=paths[i>2?i-2:i];
        for(const key of ['npv','lowest','received','billed','tco','cost'])close(old[key],x[key]);
        assert.equal(old.feasible,x.feasible);
        assert.equal(x.eligible,true);
      }
    }
  }
});

test('a zero limit or fully locked term defers setup and operations',()=>{
  for(const terms of [{target:0},{locked:32,through:36}]){
    const {paths}=phase({...terms,support:67000,credit:10});
    for(const x of paths.slice(1,3)){
      assert.equal(x.invest,false);
      assert.equal(x.firstPayment,null);
      assert.equal(x.floor,null);
      close(x.npv,paths[0].npv);
      assert.ok(x.rows.every(r=>r.setup+r.fees+r.extra+r.migrated===0));
    }
  }
});

test('capacity comes free after expiry and unsold managed hours stay idle',()=>{
  const {paths}=phase();
  const [base,buy,build,full]=paths;
  assert.equal(full.eligible,false);
  assert.deepEqual(buy.rows.slice(4,13).map(r=>r.migrated),[0,8,16,16,16,16,16,16,24]);
  assert.deepEqual([buy.firstPayment,build.firstPayment],[6,10]);
  assert.equal(phase({locked:32}).paths[1].firstPayment,13);
  assert.ok(phase({through:5}).paths[3].eligible);
  assert.equal(phase({through:6}).paths[3].eligible,false);
  for(const x of [buy,build]){
    for(const r of x.rows){
      assert.equal(r.migrated+r.wholesaleNodes,32);
      assert.ok(r.migrated<=r.released);
      assert.ok(r.managedHours<=r.demand && r.managedHours<=r.migrated*5840);
    }
    close(x.npv,base.npv+x.rows.reduce((sum,r)=>sum+(r.managed-r.displaced-
      r.managedHours*15*.65*1.25*.1007/8-r.setup-r.fees)/1.12**(r.m/12),0));
  }
  const empty=phase({},9,0).paths[1].rows[12];
  close(empty.rent,8*5840*.85*6.3);
  assert.equal(empty.managed,0);
  assert.equal(phase({support:10000,credit:10}).paths[1].rows[5].extra,10000);
  const adjusted=phase({support:10000,credit:10}).paths[1];
  close(buy.received-adjusted.received,buy.managedSales*.1);
  close(adjusted.tco-buy.tco,31*10000);
});

test('price boundaries are the first winning cents and campaign terms stay separate',()=>{
  const {paths,crossing}=phase();
  assert.deepEqual(crossing,{rate:10.71,above:'License'});
  for(const [i,price] of [[1,6.93],[2,6.42]]){
    assert.equal(paths[i].floor,price);
    assert.ok(phase({},price).paths[i].npv>paths[0].npv);
    assert.ok(phase({},price-.01).paths[i].npv<=paths[0].npv);
  }
  assert.equal(phase({},10.70).leaders[0].kind,'build');
  assert.equal(phase({},10.71).leaders[0].kind,'buy');
  const ramp={opening:10,months:4};
  assert.deepEqual(phase({},9,80,ramp),phase({},9,80,{...ramp,campaign:{spend:100000}}));
  for(const v of [{locked:33},{batch:0},{target:1.5},{credit:-1},{through:37}])assert.throws(()=>phase(v));
});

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

test('Services distinguishes a cash shortfall from insufficient reserved IT capacity',()=>{
  const {serviceCheck}=require('../web/services');
  for (const [capacity,budget,expected] of [
    [540,25000000,'Pass'],[540,1,'Cash shortfall'],
    [539.99,25000000,'IT capacity shortfall'],[539.99,1,'Cash and IT capacity shortfalls']
  ]) {
    const catalog=structuredClone(book);
    for (const x of catalog.inputs) x.value=({capacity,budget})[x.id]??x.value;
    const {paths,p}=compareServices(E,catalog,'sx',8,85,false);
    const design=E.itCapacity(p);
    assert.equal(design.exact,'540');
    for(const path of paths) {
      assert.equal(serviceCheck(path,design.fits),expected);
      assert.equal(path.feasible,expected==='Pass');
    }
  }
});
