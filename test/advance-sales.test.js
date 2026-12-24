const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../economy/model');
const {book} = require('../scripts/catalog');
const {compareServices,campaignLimits,powerPoints} = require('../web/services');
const {library,changes} = require('../web/decisions');

const base = {opening:75,months:6};
const campaign = {months:2,conversion:80,spend:100000};
function run(terms={},rate=9,ramp=base,share=95,fabric='sx') {
  return compareServices(E,book,fabric,rate,share,false,undefined,{...ramp,campaign:{...campaign,...terms}});
}
const close = (v,x) => assert.ok(Math.abs(v-x)<1e-5,v+' vs '+x);

test('monthly reconstruction of sales uplift, idle load, one-time spend and funding',()=>{
  for (const fabric of Object.keys(E.fabrics)) {
    for (const [months,conversion,spend] of [[2,80,100000],[4,100,0],[1,0,250000],[3,50,2000000]]) {
      const result = run({months,conversion,spend},9,base,95,fabric);
      const {paths,p,decision} = result;
      const normal = compareServices(E,book,fabric,9,95,false,undefined,base);
      assert.deepEqual(paths.slice(0,3),normal.paths);
      const q = E.quote(p,fabric), platform = E.platform(p,'build');
      const launch = decision+platform.lead+1;
      let npv=-q.capex,cash=q.cash,lowest=cash,tco=q.capex,received=0,billed=0,power=0;
      for (let m=1;m<=E.months;m++) {
        const age = m-q.delay;
        // Two cohorts with different start dates. Neither can bill managed hours before launch.
        const salesAt = j => Math.min(0.95,0.75+j*0.20/6);
        const managed = m>=launch;
        const fill = managed ? (salesAt(m-launch)*(100-conversion)+salesAt(m-launch+months)*conversion)/100 :
          age>0 ? p.fill/100 : 0;
        const rate = (managed ? 9 : p.reserved*(1-p.haircut/100))*(1-p.decay/100)**Math.max(0,Math.floor((age-1)/12));
        const hours = q.gpus*E.hours*fill;
        const kwh = (p.nodes*p.power*(fill+(1-fill)*p.idle/100)+p.extra)*p.pue*E.hours;
        const costs = q.rent+q.support+q.repairs+p.staff+p.other+kwh*p.energy+
          (managed?platform.monthly:0)+(m===decision?spend+platform.fee:0);
        const sale = m===E.months ? q.servers*p.resale/100 : 0;
        const net = hours*rate-costs+sale;
        billed+=hours; received+=hours*rate; tco+=costs-sale; power+=kwh*p.energy;
        npv+=net/(1+p.hurdle/100)**(m/12);
        cash+=net; lowest=Math.min(lowest,cash);
      }
      const early = paths[3];
      for (const [k,v] of Object.entries({npv,lowest,billed,received,tco,cost:tco/billed})) close(early[k],v);
      close(early.costs.Electricity,power);
      close(Object.values(early.costs).reduce((s,x)=>s+x,0),tco);
      assert.equal(early.feasible,q.enough && lowest>=0);
    }
  }
});

test('the next dollar fails the binding comparison, return or cash test',()=>{
  for (const [rate,ramp,terms,bound,expected] of [
    [9,base,campaign,'ranking',106389],
    [8.9,base,{months:4,conversion:100},'target',319057],
    [11,{opening:20,months:9},{months:4,conversion:100},'available',1805681]
  ]) {
    const caps = campaignLimits(run(terms,rate,ramp));
    assert.equal(caps.ceiling,expected);
    assert.equal(Math.floor(caps[bound]),expected);
    const passes = spend => {
      const paths = run({...terms,spend},rate,ramp).paths;
      return paths[3].feasible && paths[3].npv>=Math.max(0,...paths.slice(0,3).map(x=>x.npv));
    };
    assert.equal(passes(expected),true);
    assert.equal(passes(expected+1),false);
  }
});

test('conversion risk can reverse the winner and a failed campaign still costs cash',()=>{
  for (const c of [75,78,79,80]) {
    const paths = run({conversion:c}).paths;
    assert.equal(paths[3].npv>paths[1].npv,c>=79);
  }
  assert.equal(campaignLimits(run({conversion:40})).ceiling,null);
  const {paths,p,decision} = run({conversion:0});
  close(paths[3].npv,paths[2].npv-campaign.spend/(1+p.hurdle/100)**(decision/12));
  close(paths[3].billed,paths[2].billed);
  close(run({spend:0,conversion:100}).paths[3].npv,305853.2744568848);
  const noLift = run({spend:0},9,{opening:95,months:6});
  close(noLift.paths[2].npv,noLift.paths[3].npv);
  assert.equal(campaignLimits(run({},0)).alternative.name,'Wholesale');
});

test('early sales terms replay across price revisions without silently changing old saves',()=>{
  const points = powerPoints(require('../history/eia/backfill.json'));
  const lib = library(E,book,'engine',points);
  const raw = {fabric:'sx',rate:9,share:95,gap:false,region:'nv',
    point:points.find(p=>p.period==='2025-09' && p.quality==='preliminary')};
  const c = lib.make({...raw,ramp:{...base,campaign}});
  assert.equal(c.format,3);
  assert.equal(lib.make({...raw,ramp:base}).format,2);
  assert.equal(lib.make(raw).format,1);
  assert.deepEqual(lib.read(JSON.parse(JSON.stringify(c))),c);
  const newer = lib.revision(c);
  assert.deepEqual(newer.ramp,c.ramp);
  assert.equal(changes(c,newer).revised,true);
  const changed = {...newer,ramp:{...base,campaign:{...campaign,months:1}}};
  assert.equal(changes(c,changed).revised,false);
  assert.equal(lib.run(newer,compareServices).length,4);
  for (const invalid of [null,{months:5},{conversion:101},{spend:-1},{spend:.5}]) {
    assert.throws(()=>lib.read({...c,ramp:{...base,campaign:invalid && {...campaign,...invalid}}}));
  }
  assert.throws(()=>lib.read({...c,format:2}));
  assert.throws(()=>lib.read({...c,ramp:base}));
});
